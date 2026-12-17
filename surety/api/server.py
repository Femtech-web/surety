"""HTTP API for the workspace: start investigations, stream their journals, fetch reports and receipts, verify receipts.

Long investigations run in background threads; clients follow them over Server-Sent Events, resuming from any event
sequence number. Live runs are guarded by a per-run budget cap and a concurrency cap.
"""
from __future__ import annotations

import json
import os
import threading
import time

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

from .. import app as composition
from ..corpus.corpus import Corpus
from ..engine.investigation import Investigation, Spec
from ..engine.report import build_report
from ..engine.verify import verify_receipt

VAR = os.environ.get("SURETY_VAR", "var")
MAX_BUDGET = float(os.environ.get("SURETY_MAX_BUDGET_USD", "1.5"))
MAX_LIVE = int(os.environ.get("SURETY_MAX_LIVE", "2"))
DAILY_BUDGET = float(os.environ.get("SURETY_DAILY_BUDGET_USD", "5"))
CORPORA_FILE = os.environ.get("SURETY_CORPORA", "corpora.json")


def load_corpora() -> dict:
    if not os.path.exists(CORPORA_FILE):
        return {}
    with open(CORPORA_FILE) as f:
        return json.load(f)


class StartRequest(BaseModel):
    corpus: str
    task: str = Field(pattern="^(contradictions|change_impact)$")
    question: str | None = None
    change: str | None = None
    budget_usd: float = Field(default=1.0, gt=0)


class Manager:
    def __init__(self):
        self.live: dict[str, Investigation] = {}
        self.cond = threading.Condition()

    def corpus_dir(self, name: str) -> str:
        c = load_corpora().get(name)
        if not c:
            raise HTTPException(404, f"unknown corpus {name}")
        return c["path"]

    def spent_today(self) -> float:
        today = time.strftime("%Y%m%d")
        return sum(i.fold().spent + (i.spec.budget_usd if not i.fold().phase.terminal else 0.0)
                   for k, i in self.live.items() if k.startswith(today))

    def start(self, req: StartRequest, api_key: str | None) -> Investigation:
        if req.budget_usd > MAX_BUDGET:
            raise HTTPException(400, f"budget is capped at ${MAX_BUDGET:.2f} per investigation")
        if not api_key and self.spent_today() + req.budget_usd > DAILY_BUDGET:
            raise HTTPException(429, "today's shared demo budget is used up; send your own SubQ key in the X-SubQ-Key header, or watch a replay")
        if sum(1 for i in self.live.values() if not i.fold().phase.terminal) >= MAX_LIVE:
            raise HTTPException(429, "the maximum number of live investigations is running; try again shortly")
        spec = Spec(kind=req.task, question=req.question, change=req.change, budget_usd=req.budget_usd)
        try:
            inv = composition.start(self.corpus_dir(req.corpus), spec, VAR, api_key=api_key, name=req.corpus)
        except ValueError as e:
            raise HTTPException(400, str(e)) from None
        inv.journal.listeners.append(lambda ev: self._notify())
        self.live[inv.id] = inv
        threading.Thread(target=inv.run, name=f"inv-{inv.id}", daemon=True).start()
        return inv

    def _notify(self):
        with self.cond:
            self.cond.notify_all()

    def get(self, inv_id: str) -> Investigation:
        if inv_id in self.live:
            return self.live[inv_id]
        root = os.path.join(VAR, "investigations", inv_id)
        events = os.path.join(root, "events.jsonl")
        if not os.path.exists(events):
            raise HTTPException(404, "no such investigation")
        with open(events) as f:
            created = json.loads(f.readline())["payload"]
        savant, judge = composition.models()
        inv = Investigation(root, Corpus.load(self.corpus_dir(created["manifest"]["name"]), created["manifest"]["name"]), savant, judge)
        return inv


def create_app(manager: Manager | None = None) -> FastAPI:
    api = FastAPI(title="Surety", version="0.1.0")
    api.add_middleware(CORSMiddleware, allow_origins=os.environ.get("SURETY_CORS", "*").split(","), allow_methods=["*"], allow_headers=["*"])
    m = manager or Manager()

    @api.get("/api/health")
    def health():
        return {"ok": True, "live": len(m.live), "max_budget_usd": MAX_BUDGET,
                "shared_budget_left_usd": round(max(0.0, DAILY_BUDGET - m.spent_today()), 2)}

    @api.get("/api/corpora")
    def corpora():
        return [{"name": k, **{x: v.get(x) for x in ("description", "task", "question", "change", "documents", "tokens")}} for k, v in load_corpora().items()]

    @api.post("/api/investigations", status_code=202)
    def start(req: StartRequest, x_subq_key: str | None = Header(default=None)):
        inv = m.start(req, x_subq_key)
        return {"id": inv.id}

    @api.get("/api/investigations/{inv_id}")
    def report(inv_id: str):
        return build_report(m.get(inv_id))

    @api.post("/api/investigations/{inv_id}/cancel")
    def cancel(inv_id: str):
        m.get(inv_id).cancel()
        return {"cancelling": inv_id}

    @api.get("/api/investigations/{inv_id}/receipt")
    def receipt(inv_id: str):
        inv = m.get(inv_id)
        return FileResponse(os.path.join(inv.root, "events.jsonl"), media_type="application/x-ndjson", filename=f"surety-{inv_id}.jsonl")

    @api.get("/api/investigations/{inv_id}/events")
    def events(inv_id: str, request: Request, after: int = -1):
        inv = m.get(inv_id)

        def stream():
            sent = after
            while True:
                phase = inv.fold().phase
                finished = phase.terminal or phase.value == "failed"
                for ev in inv.journal.events[sent + 1:]:
                    yield f"id: {ev.seq}\nevent: {ev.type}\ndata: {json.dumps(ev.as_dict())}\n\n"
                    sent = ev.seq
                if finished:
                    yield "event: end\ndata: {}\n\n"
                    return
                with m.cond:
                    m.cond.wait(timeout=5)
                yield ": keep-alive\n\n"
        return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    @api.post("/api/verify")
    async def verify(request: Request, corpus: str):
        body = await request.body()
        path = os.path.join(VAR, "uploads", f"receipt-{int(time.time() * 1000)}.jsonl")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(body)
        checks = verify_receipt(path, Corpus.load(m.corpus_dir(corpus), corpus))
        return {"ok": all(c.ok for c in checks), "checks": [c.__dict__ for c in checks]}

    return api


app = create_app()
