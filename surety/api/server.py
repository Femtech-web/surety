"""HTTP API for the workspace: start investigations, stream their journals, fetch reports and receipts, verify receipts.

Long investigations run in background threads; clients follow them over Server-Sent Events, resuming from any event
sequence number.

Security model (SECURITY.md):
- Investigation ids are unguessable (128 random bits) and act as read capabilities.
- Cancelling needs the control token returned at start.
- Uploaded records are never listed; their key is a capability.
- Shared spend is capped per run and per day, from the journals on disk.
- Requests are size-limited and rate-limited per client; the limits persist on disk across restarts.
- Uploads and investigations are deleted after the retention period.
- Concluded receipts are signed with the deployment's Ed25519 key (authenticity), on top of the hash chain (integrity).
- Documents and model outputs are treated as data, never as instructions.
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import sqlite3
import tempfile
import threading
import time
import uuid

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from .. import __version__
from .. import app as composition
from ..corpus.corpus import Corpus
from ..engine.investigation import Investigation, Spec
from ..engine import signing
from ..engine.recording import excerpts, measured_ratio
from ..engine.report import build_report
from ..engine.verify import verify_receipt

VAR = os.environ.get("SURETY_VAR", "var")
MAX_BUDGET = float(os.environ.get("SURETY_MAX_BUDGET_USD", "1.5"))
MAX_LIVE = int(os.environ.get("SURETY_MAX_LIVE", "2"))              # investigations of large records at once
MAX_LIVE_SMALL = int(os.environ.get("SURETY_MAX_LIVE_SMALL", "3"))  # small records (such as the sample) have their own slots
SMALL_TOKENS = 250_000
RETENTION_DAYS = float(os.environ.get("SURETY_RETENTION_DAYS", "7"))
SIGNING_KEY = signing.load_private(os.environ["SURETY_SIGNING_KEY"]) if os.environ.get("SURETY_SIGNING_KEY") else None
DAILY_BUDGET = float(os.environ.get("SURETY_DAILY_BUDGET_USD", "5"))
CORPORA_FILE = os.environ.get("SURETY_CORPORA", "corpora.json")
MAX_UPLOAD_CHARS = int(os.environ.get("SURETY_MAX_UPLOAD_CHARS", str(13_000_000)))  # about 3.5M tokens, Savant's practical window
MAX_BODY_BYTES = int(os.environ.get("SURETY_MAX_BODY_BYTES", str(40 * 1024 * 1024)))
MAX_STREAMS = int(os.environ.get("SURETY_MAX_STREAMS", "200"))
MAX_STREAM_SECONDS = 600  # clients reconnect from their cursor
MAX_UPLOAD_STORE = int(os.environ.get("SURETY_MAX_UPLOAD_STORE_BYTES", str(800 * 1024 * 1024)))
RATES = {"start": (20, 3600), "upload": (20, 3600), "verify": (60, 3600), "download": (20, 3600)}  # per window (seconds), per client; several judges may share one address
ID_RX = re.compile(r"^\d{8}-\d{6}-[0-9a-f]{32}$")


def build_fingerprint() -> str:
    """SHA-256 over the engine's source files: the deployed build can be matched to the build that passed acceptance."""
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    h = hashlib.sha256()
    for d, _, files in sorted(os.walk(root)):
        for f in sorted(files):
            if f.endswith(".py"):
                p = os.path.join(d, f)
                h.update(os.path.relpath(p, root).encode() + b"\0")
                with open(p, "rb") as fh:
                    h.update(fh.read())
    return h.hexdigest()[:16]


BUILD = os.environ.get("SURETY_BUILD") or build_fingerprint()


def _read(path: str) -> dict:
    if not os.path.exists(path):
        return {}
    with open(path) as f:
        return json.load(f)


def registered() -> dict:
    return _read(CORPORA_FILE)


def uploaded() -> dict:
    return _read(os.path.join(VAR, "corpora.json"))


class StartRequest(BaseModel):
    corpus: str = Field(min_length=1, max_length=80, pattern=r"^[\w.-]+$")
    task: str = Field(pattern="^(contradictions|change_impact)$")
    question: str | None = Field(default=None, max_length=4000)
    change: str | None = Field(default=None, max_length=8000)
    budget_usd: float = Field(default=1.0, gt=0)


class UploadFile(BaseModel):
    path: str = Field(min_length=1, max_length=300, pattern=r"^[\w .()/-]+\.(txt|md)$")
    text: str


class UploadRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=500)
    files: list[UploadFile] = Field(min_length=1, max_length=2000)


_upload_lock = threading.Lock()


def save_upload(req: UploadRequest) -> dict:
    if any(".." in f.path.split("/") or f.path.startswith("/") for f in req.files):
        raise HTTPException(400, "file paths must be relative and stay inside the corpus")
    chars = sum(len(f.text) for f in req.files)
    if chars > MAX_UPLOAD_CHARS:
        raise HTTPException(413, f"the record is {chars:,} characters; the limit is {MAX_UPLOAD_CHARS:,} (about 3.5M tokens)")
    if len({f.path for f in req.files}) != len(req.files):
        raise HTTPException(400, "two files have the same path")
    if _stored_bytes(os.path.join(VAR, "corpora")) + chars * 4 > MAX_UPLOAD_STORE:
        raise HTTPException(507, "the upload store is full; investigate a registered record instead")
    staging = os.path.join(VAR, "corpora", "staging-" + uuid.uuid4().hex)
    for f in req.files:
        dest = os.path.normpath(os.path.join(staging, f.path))
        if not dest.startswith(os.path.normpath(staging) + os.sep):
            shutil.rmtree(staging, ignore_errors=True)
            raise HTTPException(400, "file paths must stay inside the corpus")
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        with open(dest, "w", encoding="utf-8") as fh:
            fh.write(f.text)
    corpus = Corpus.load(staging, req.name)
    final = os.path.join(VAR, "corpora", corpus.sha256[:32])
    with _upload_lock:
        if os.path.exists(final):
            shutil.rmtree(staging)
        else:
            os.replace(staging, final)
        key = f"upload-{corpus.sha256[:32]}"
        registry = uploaded()
        registry[key] = {"path": final, "description": req.description or f"Uploaded record: {req.name}", "name": req.name,
                         "documents": len(corpus.documents), "tokens": round(corpus.chars / 3.8), "uploaded": True}
        tmp = os.path.join(VAR, "corpora.json.tmp")
        with open(tmp, "w") as fh:
            json.dump(registry, fh, indent=1)
        os.replace(tmp, os.path.join(VAR, "corpora.json"))
    return {"corpus": key, "sha256": corpus.sha256, "documents": len(corpus.documents), "estimated_tokens": round(corpus.chars / 3.8)}


def _stored_bytes(root: str) -> int:
    return sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(root) for f in fs)


class RateLimiter:
    """Sliding-window request limits per client and action, kept in SQLite so a restart does not reset them."""

    def __init__(self, rates: dict, clock=time.time, path: str = ":memory:"):
        self.rates, self.clock = rates, clock
        self.lock = threading.Lock()
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.execute("CREATE TABLE IF NOT EXISTS hits (client TEXT, action TEXT, t REAL)")
        self.db.execute("CREATE INDEX IF NOT EXISTS hits_by ON hits (client, action, t)")

    def check(self, client: str, action: str) -> None:
        limit, window = self.rates[action]
        with self.lock, self.db:
            now = self.clock()
            longest = max(w for _, w in self.rates.values())
            self.db.execute("DELETE FROM hits WHERE t <= ?", (now - longest,))  # clients who never return leave nothing behind
            self.db.execute("DELETE FROM hits WHERE client = ? AND action = ? AND t <= ?", (client, action, now - window))
            times = [t for (t,) in self.db.execute("SELECT t FROM hits WHERE client = ? AND action = ? ORDER BY t", (client, action))]
            if len(times) >= limit:
                raise HTTPException(429, f"too many {action} requests from this client; try again in {int(window - (now - times[0])) + 1} s")
            self.db.execute("INSERT INTO hits VALUES (?, ?, ?)", (client, action, now))


def journal_summary(path: str) -> dict:
    """Spend, budget, phase and corpus of a journal, read without loading its corpus (as Investigation.fold counts them)."""
    out = {"spent": 0.0, "budget": 0.0, "phase": "investigating", "corpus": None}
    with open(path) as f:
        for line in f:
            e = json.loads(line)
            p = e["payload"]
            if e["type"] == "created":
                out["budget"], out["corpus"] = p["spec"]["budget_usd"], p["manifest"]["name"]
            elif e["type"] in ("run_completed", "support_judged"):
                out["spent"] += p["usage"]["cost_usd"]
            elif e["type"] == "run_failed":
                out["spent"] += sum(c["usage"]["cost_usd"] for c in p.get("calls", []))
            elif e["type"] == "support_failed":
                out["spent"] += (p.get("usage") or {}).get("cost_usd", 0.0)
            elif e["type"] == "concluded":
                out["phase"] = p["phase"]
            elif e["type"] in ("cancelled", "failed"):
                out["phase"] = e["type"]
            elif e["type"] == "resumed":
                out["phase"] = "investigating"
    return out


def client_of(request: Request) -> str:
    return request.headers.get("fly-client-ip") or (request.client.host if request.client else "unknown")


class Manager:
    def __init__(self, clock=time.time):
        self.live: dict[str, Investigation] = {}
        self.small: set[str] = set()
        self.clock = clock
        self.streams = 0
        self.lock = threading.Lock()

    def running(self, small: bool | None = None) -> int:
        return sum(1 for k, i in list(self.live.items()) if (small is None or (k in self.small) == small)
                   and not i.fold().phase.terminal and i.fold().phase.value != "failed")

    def tokens_of(self, name: str) -> int:
        c = registered().get(name) or uploaded().get(name) or {}
        return int(c.get("tokens") or 0)

    def purge(self) -> int:
        """Delete investigations, uploads and cached responses older than the retention period."""
        cutoff = self.clock() - RETENTION_DAYS * 86400
        removed = 0
        root = os.path.join(VAR, "investigations")
        for inv_id in os.listdir(root) if os.path.isdir(root) else []:
            path = os.path.join(root, inv_id)
            inv = self.live.get(inv_id)
            running = inv is not None and not inv.fold().phase.terminal and inv.fold().phase.value != "failed"
            if not running and os.path.getmtime(path) < cutoff:
                shutil.rmtree(path, ignore_errors=True)
                self.live.pop(inv_id, None)
                self.small.discard(inv_id)
                removed += 1
        with _upload_lock:
            registry = uploaded()
            for key, entry in list(registry.items()):
                if os.path.isdir(entry["path"]) and os.path.getmtime(entry["path"]) < cutoff:
                    shutil.rmtree(entry["path"], ignore_errors=True)
                    del registry[key]
                    removed += 1
            if os.path.isdir(VAR):
                with open(os.path.join(VAR, "corpora.json.tmp"), "w") as fh:
                    json.dump(registry, fh, indent=1)
                os.replace(os.path.join(VAR, "corpora.json.tmp"), os.path.join(VAR, "corpora.json"))
        for d, _, files in os.walk(os.path.join(VAR, "responses")):
            for f in files:
                if os.path.getmtime(os.path.join(d, f)) < cutoff:
                    os.remove(os.path.join(d, f))
        return removed

    def corpus_dir(self, name: str) -> str:
        c = registered().get(name) or uploaded().get(name)
        if not c:
            raise HTTPException(404, f"unknown corpus {name}")
        return c["path"]

    def spent_today(self) -> float:
        """Recorded spend of today's shared-budget investigations, plus the unspent budget reserved by those still running."""
        today = time.strftime("%Y%m%d", time.gmtime(self.clock()))
        total = 0.0
        root = os.path.join(VAR, "investigations")
        for inv_id in os.listdir(root) if os.path.isdir(root) else []:
            if not inv_id.startswith(today) or os.path.exists(os.path.join(root, inv_id, "own-key")):
                continue
            s = journal_summary(os.path.join(root, inv_id, "events.jsonl"))
            running = s["phase"] == "investigating" and inv_id in self.live
            total += s["spent"] + (max(0.0, s["budget"] - s["spent"]) if running else 0.0)
        return total

    def start(self, req: StartRequest, api_key: str | None) -> tuple[Investigation, str]:
        if req.budget_usd > MAX_BUDGET:
            raise HTTPException(400, f"budget is capped at ${MAX_BUDGET:.2f} per investigation")
        if req.task == "change_impact" and not req.change:
            raise HTTPException(400, "a change_impact investigation needs a change description")
        self.purge()
        with self.lock:
            if not api_key and self.spent_today() + req.budget_usd > DAILY_BUDGET:
                raise HTTPException(429, "today's shared demo budget is used up; send your own SubQ key in the X-SubQ-Key header, or watch a replay")
            small = self.tokens_of(req.corpus) <= SMALL_TOKENS
            if small and self.running(small=True) >= MAX_LIVE_SMALL:
                raise HTTPException(429, "the maximum number of live investigations of small records is running; try again shortly")
            if not small and self.running(small=False) >= MAX_LIVE:
                raise HTTPException(429, "the maximum number of live investigations is running; a large record is being investigated. "
                                         "The sample record can still be started.")
            spec = Spec(kind=req.task, question=req.question, change=req.change, budget_usd=req.budget_usd)
            try:
                inv = composition.start(self.corpus_dir(req.corpus), spec, VAR, api_key=api_key, name=req.corpus)
            except ValueError as e:
                raise HTTPException(400, str(e)) from None
            token = secrets.token_urlsafe(24)
            with open(os.path.join(inv.root, "control.sha256"), "w") as fh:
                fh.write(hashlib.sha256(token.encode()).hexdigest())
            if api_key:
                open(os.path.join(inv.root, "own-key"), "w").close()
            self.live[inv.id] = inv
            if small:
                self.small.add(inv.id)
        threading.Thread(target=inv.run, name=f"inv-{inv.id}", daemon=True).start()
        return inv, token

    def recover(self) -> list[str]:
        """After a restart, resume shared-budget investigations that were interrupted. Their journals and cached responses make
        the resumption exact. Runs on a visitor's own key cannot resume: the key is never stored."""
        root = os.path.join(VAR, "investigations")
        if not os.environ.get("SUBQ_API_KEY") or not os.path.isdir(root):
            return []
        resumed = []
        for inv_id in sorted(os.listdir(root)):
            if not ID_RX.fullmatch(inv_id) or os.path.exists(os.path.join(root, inv_id, "own-key")):
                continue
            s = journal_summary(os.path.join(root, inv_id, "events.jsonl"))
            if s["phase"] != "investigating":
                continue
            inv = composition.reopen(os.path.join(root, inv_id), self.corpus_dir(s["corpus"]), VAR)
            self.live[inv_id] = inv
            threading.Thread(target=inv.resume, name=f"inv-{inv_id}", daemon=True).start()
            resumed.append(inv_id)
        return resumed

    def _read_only(self, inv_id: str) -> Investigation:
        root = os.path.join(VAR, "investigations", inv_id)
        with open(os.path.join(root, "events.jsonl")) as f:
            created = json.loads(f.readline())["payload"]
        name = created["manifest"]["name"]
        return Investigation(root, Corpus.load(self.corpus_dir(name), name), model=None, judge=None)

    def get(self, inv_id: str) -> Investigation:
        if not ID_RX.fullmatch(inv_id):
            raise HTTPException(404, "no such investigation")
        if inv_id in self.live:
            return self.live[inv_id]
        if not os.path.exists(os.path.join(VAR, "investigations", inv_id, "events.jsonl")):
            raise HTTPException(404, "no such investigation")
        return self._read_only(inv_id)

    def authorise(self, inv: Investigation, token: str | None) -> None:
        path = os.path.join(inv.root, "control.sha256")
        if not token or not os.path.exists(path):
            raise HTTPException(403, "this action needs the investigation's control token")
        with open(path) as fh:
            expected = fh.read().strip()
        if not hmac.compare_digest(expected, hashlib.sha256(token.encode()).hexdigest()):
            raise HTTPException(403, "this action needs the investigation's control token")


class BodyLimit:
    """ASGI middleware: refuse request bodies over the limit, whether or not a Content-Length was sent."""

    def __init__(self, app, limit: int):
        self.app, self.limit = app, limit

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        declared = dict(scope.get("headers") or []).get(b"content-length", b"0")
        if not declared.isdigit() or int(declared) > self.limit:
            return await JSONResponse({"detail": f"request body over {self.limit:,} bytes"}, status_code=413)(scope, receive, send)
        seen = 0

        async def limited():
            nonlocal seen
            message = await receive()
            if message["type"] == "http.request":
                seen += len(message.get("body", b""))
                if seen > self.limit:
                    raise HTTPException(413, f"request body over {self.limit:,} bytes")
            return message
        return await self.app(scope, limited, send)


SECURITY_HEADERS = {"X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY",
                    "Cross-Origin-Resource-Policy": "cross-origin", "Cache-Control": "no-store"}


def create_app(manager: Manager | None = None, limiter: RateLimiter | None = None) -> FastAPI:
    api = FastAPI(title="Surety", version=__version__, docs_url=None, redoc_url=None)
    api.add_middleware(BodyLimit, limit=MAX_BODY_BYTES)
    origins = [o for o in os.environ.get("SURETY_CORS", "*").split(",") if o]
    api.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"],
                       allow_headers=["Content-Type", "X-SubQ-Key", "X-Control-Token"])
    m = manager or Manager()
    os.makedirs(VAR, exist_ok=True)
    rl = limiter or RateLimiter(RATES, path=os.path.join(VAR, "limits.sqlite"))
    m.purge()
    m.recover()

    @api.middleware("http")
    async def headers(request: Request, call_next):
        response = await call_next(request)
        for k, v in SECURITY_HEADERS.items():
            response.headers.setdefault(k, v)
        return response

    @api.get("/api/health")
    def health():
        return {"ok": True, "version": __version__, "build": BUILD, "model": "subq-savant-1.4", "live": m.running(),
                "live_large": m.running(small=False), "max_budget_usd": MAX_BUDGET,
                "shared_budget_left_usd": round(max(0.0, DAILY_BUDGET - m.spent_today()), 2), "retention_days": RETENTION_DAYS,
                "signing_key_id": signing.key_id(signing.public_of(SIGNING_KEY)) if SIGNING_KEY else None}

    @api.get("/api/receipt-key")
    def receipt_key():
        if not SIGNING_KEY:
            raise HTTPException(404, "this deployment does not sign receipts")
        public = signing.public_of(SIGNING_KEY)
        return {"algorithm": signing.ALGORITHM, "public_key": public, "key_id": signing.key_id(public)}

    @api.get("/api/investigations/{inv_id}/signature")
    def signature(inv_id: str):
        inv = m.get(inv_id)
        if not SIGNING_KEY:
            raise HTTPException(404, "this deployment does not sign receipts")
        phase = inv.fold().phase
        if not (phase.terminal or phase.value == "failed"):
            raise HTTPException(409, "the journal is still growing; it is signed once the investigation concludes")
        events = inv.journal.events
        path = os.path.join(inv.root, "signature.json")
        if os.path.exists(path):
            with open(path) as fh:
                sig = json.load(fh)
            if sig.get("head") == events[-1].hash and sig.get("events") == len(events):
                return sig
        sig = signing.sign(SIGNING_KEY, inv.id, events[-1].hash, len(events))
        with open(path, "w") as fh:
            json.dump(sig, fh)
        return sig

    @api.get("/api/corpora")
    def corpora():
        return [{"name": k, **{x: v.get(x) for x in ("description", "task", "question", "change", "documents", "tokens", "kind", "minutes")}}
                for k, v in registered().items()]

    @api.get("/api/corpora/{name}/files")
    def corpus_files(name: str, request: Request):
        """A registered record's documents as the engine reads them, so its receipts can be re-checked without the repository."""
        rl.check(client_of(request), "download")
        entry = registered().get(name)
        if not entry:
            raise HTTPException(404, f"unknown corpus {name}")
        corpus = Corpus.load(entry["path"], name)
        files = []
        for d in corpus.documents:
            with open(os.path.join(entry["path"], d.path), encoding="utf-8", errors="replace") as fh:  # as Corpus.load reads it
                files.append({"path": d.path, "text": fh.read()})
        return JSONResponse({"name": name, "sha256": corpus.sha256, "documents": len(files), "files": files})

    @api.post("/api/corpora", status_code=201)
    def upload(req: UploadRequest, request: Request):
        rl.check(client_of(request), "upload")
        return save_upload(req)

    @api.post("/api/investigations", status_code=202)
    def start(req: StartRequest, request: Request, x_subq_key: str | None = Header(default=None)):
        rl.check(client_of(request), "start")
        inv, token = m.start(req, x_subq_key or None)
        return {"id": inv.id, "control_token": token}

    @api.get("/api/investigations/{inv_id}")
    def report(inv_id: str):
        return build_report(m.get(inv_id))

    @api.get("/api/investigations/{inv_id}/excerpts")
    def passages(inv_id: str):
        """The lines around every cited passage, so a reviewer can read each quote in its context."""
        inv = m.get(inv_id)
        return excerpts(inv, measured_ratio(inv))

    @api.post("/api/investigations/{inv_id}/cancel")
    def cancel(inv_id: str, x_control_token: str | None = Header(default=None)):
        inv = m.get(inv_id)
        m.authorise(inv, x_control_token)
        inv.cancel()
        return {"cancelling": inv_id}

    @api.post("/api/investigations/{inv_id}/resume", status_code=202)
    def resume(inv_id: str, x_control_token: str | None = Header(default=None)):
        """Continue an interrupted investigation from its journal; responses already paid for are not paid again."""
        inv = m.get(inv_id)
        m.authorise(inv, x_control_token)
        if inv.fold().phase.value != "failed":
            raise HTTPException(409, "only an interrupted investigation can be resumed")
        if os.path.exists(os.path.join(inv.root, "own-key")):
            raise HTTPException(409, "this investigation ran on its own SubQ key, which is never stored; start it again")
        with open(os.path.join(inv.root, "events.jsonl")) as fh:
            name = json.loads(fh.readline())["payload"]["manifest"]["name"]
        live = composition.reopen(inv.root, m.corpus_dir(name), VAR)
        m.live[inv_id] = live
        threading.Thread(target=live.resume, name=f"inv-{inv_id}", daemon=True).start()
        return {"resuming": inv_id}

    @api.get("/api/investigations/{inv_id}/receipt")
    def receipt(inv_id: str):
        inv = m.get(inv_id)
        return FileResponse(os.path.join(inv.root, "events.jsonl"), media_type="application/x-ndjson", filename=f"surety-{inv_id}.jsonl")

    @api.get("/api/investigations/{inv_id}/events")
    async def events(inv_id: str, after: int = -1):
        inv = m.get(inv_id)
        if m.streams >= MAX_STREAMS:
            raise HTTPException(429, "too many open streams; try again shortly")

        async def stream():
            sent, idle, opened = after, 0.0, time.monotonic()
            with m.lock:
                m.streams += 1  # counted only once the body runs, so its finally always releases the slot
            try:
                while time.monotonic() - opened < MAX_STREAM_SECONDS:
                    phase = inv.fold().phase
                    finished = phase.terminal or phase.value == "failed" or inv_id not in m.live
                    fresh = inv.journal.events[sent + 1:]
                    for ev in fresh:
                        yield f"id: {ev.seq}\nevent: {ev.type}\ndata: {json.dumps(ev.as_dict())}\n\n"
                        sent = ev.seq
                    if finished:
                        yield "event: end\ndata: {}\n\n"
                        return
                    idle = 0.0 if fresh else idle + 1.0
                    if idle >= 15:
                        yield ": keep-alive\n\n"
                        idle = 0.0
                    await asyncio.sleep(1.0)
            finally:
                with m.lock:
                    m.streams -= 1
        return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    @api.post("/api/verify")
    async def verify(request: Request, corpus: str):
        rl.check(client_of(request), "verify")
        body = await request.body()
        with tempfile.NamedTemporaryFile(suffix=".jsonl", delete=False) as fh:
            fh.write(body)
            path = fh.name
        try:
            target = Corpus.load(m.corpus_dir(corpus), corpus)
            checks = verify_receipt(path, target)
        except HTTPException:
            raise
        except Exception as e:  # a hostile receipt must never become a server error
            raise HTTPException(400, f"not a readable receipt: {type(e).__name__}") from None
        finally:
            os.remove(path)
        return {"ok": all(c.ok for c in checks), "complete": not any(c.skipped for c in checks),
                "checks": [{**c.__dict__, "verdict": c.verdict} for c in checks],
                "scope": "integrity: the hash chain and everything re-derivable from the journal against the record",
                "authenticity": "not checked here: a server cannot vouch for its own signature. Verify signature.json offline "
                                "against the published key: surety verify events.jsonl <record> --signature signature.json"}

    return api


app = create_app()
