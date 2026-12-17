"""Production acceptance test: run real investigations against a deployed API and web app and record the evidence.

  uv run python scripts/acceptance.py https://<api> https://<web> [evidence.json]

Spends about $0.02 of the shared budget: the demo sample, plus small investigations of eval/data/injection-probe/record.
Plain HTTP from the standard library, so it exercises the deployment exactly as any client would; signatures are checked
with the repository's verifier against the published key.
"""
import http.client
import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from surety.engine import signing  # noqa: E402

API, WEB = (u.rstrip("/") for u in sys.argv[1:3])
OUT = sys.argv[3] if len(sys.argv) > 3 else "acceptance-evidence.json"
RECORD = "eval/data/injection-probe/record"
# python.org builds on macOS ship without root certificates; use the system bundle where there is one, as the engine does
CTX = ssl.create_default_context(cafile="/etc/ssl/cert.pem" if os.path.exists("/etc/ssl/cert.pem") else None)
results: list[dict] = []


def call(method: str, url: str, body=None, headers=None, raw: bytes | None = None):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(url, data=data, method=method, headers={"Content-Type": "application/json", **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=60, context=CTX) as r:
            return r.status, r.headers, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.headers, e.read()


def declared_oversize(url: str) -> int:
    """Announce a body over the limit and read the answer without sending it, as the server rejects on the header."""
    u = urllib.parse.urlsplit(url)
    conn = http.client.HTTPSConnection(u.netloc, timeout=60, context=CTX) if u.scheme == "https" else http.client.HTTPConnection(u.netloc, timeout=60)
    conn.putrequest("POST", u.path)
    conn.putheader("Content-Type", "application/json")
    conn.putheader("Content-Length", str(41 * 1024 * 1024))
    conn.endheaders()
    status = conn.getresponse().status
    conn.close()
    return status


def check(name: str, ok: bool, evidence) -> bool:
    results.append({"check": name, "ok": bool(ok), "evidence": evidence})
    print(f"{'PASS' if ok else 'FAIL'}  {name}: {json.dumps(evidence)[:220]}")
    return ok


def follow(inv_id: str, limit: float = 900) -> list[dict]:
    """Follow the event stream to its end, reconnecting from the cursor as a browser would."""
    events, after, t0 = [], -1, time.time()
    while time.time() - t0 < limit:
        req = urllib.request.Request(f"{API}/api/investigations/{inv_id}/events?after={after}")
        with urllib.request.urlopen(req, timeout=700, context=CTX) as r:
            kind = None
            for line in r:
                line = line.decode().rstrip("\n")
                if line.startswith("event: "):
                    kind = line[7:]
                elif line.startswith("data: ") and kind == "end":
                    return events
                elif line.startswith("data: "):
                    ev = json.loads(line[6:])
                    events.append(ev)
                    after = ev["seq"]
    raise TimeoutError(f"{inv_id} did not finish within {limit} s")


def start(corpus: str, budget: float):
    status, _, body = call("POST", f"{API}/api/investigations", {"corpus": corpus, "task": "contradictions", "budget_usd": budget})
    return status, json.loads(body)


# -- 1. the API is up, says which build and model it runs, and its guardrails hold --------------------------------------
status, headers, body = call("GET", f"{API}/api/health")
health = json.loads(body)
check("health", status == 200 and health.get("ok"), health)
check("security headers", headers.get("X-Content-Type-Options") == "nosniff" and headers.get("X-Frame-Options") == "DENY",
      {k: headers.get(k) for k in ("X-Content-Type-Options", "X-Frame-Options", "Cache-Control")})
status, headers, _ = call("OPTIONS", f"{API}/api/health", headers={"Origin": "https://not-the-workspace.example", "Access-Control-Request-Method": "GET"})
check("CORS restricted to the workspace", headers.get("access-control-allow-origin") in (None, WEB), {"allow-origin": headers.get("access-control-allow-origin")})
status, _, body = call("GET", f"{API}/api/corpora")
corpora = json.loads(body)
check("registered records only, sample first", status == 200 and not any(c["name"].startswith("upload-") for c in corpora)
      and corpora[0]["name"] == "sample-port-rules", [c["name"] for c in corpora])
published = json.load(open("docs/release/receipt-signing-key.json"))["public_key"]
status, _, body = call("GET", f"{API}/api/receipt-key")
check("deployment signs with the published key", status == 200 and json.loads(body)["public_key"] == published, json.loads(body).get("key_id"))
over = start(corpora[0]["name"], health["max_budget_usd"] + 1)
check("over-cap budget refused", over[0] == 400, over[1])
check("unknown id", call("GET", f"{API}/api/investigations/20990101-000000-{'0' * 32}")[0] == 404, "404")
check("oversized body", declared_oversize(f"{API}/api/corpora") == 413, "413")

# -- 2. a genuine live investigation of the ready-made sample, followed to its decision -----------------------------------
files = [{"path": f, "text": open(os.path.join(RECORD, f)).read()} for f in sorted(os.listdir(RECORD))]
status, _, body = call("POST", f"{API}/api/corpora", {"name": "acceptance harbour record", "files": files})
upload = json.loads(body)
check("upload", status == 201, upload)
status, started = start("sample-port-rules", 0.05)
check("start", status == 202 and "control_token" in started, {"id": started.get("id")})
t0 = time.time()
events = follow(started["id"])
types = [e["type"] for e in events]
status, _, body = call("GET", f"{API}/api/investigations/{started['id']}")
report = json.loads(body)
calls = [c for e in events if e["type"] == "run_completed" for c in e["payload"]["calls"]]
check("live investigation reached a decision", report["phase"] in ("certified", "refused", "escalated"),
      {"phase": report["phase"], "events": len(events), "counts": report["counts"], "timing": report["timing"],
       "cost_usd": report["usage"]["cost_usd"], "wall_s": round(time.time() - t0)})
check("model calls are Savant, with real context sizes", calls and all(c["model"].startswith("subq-savant") for c in calls),
      [{"model": c["model"], "input_tokens": c["usage"]["input_tokens"], "first_token_s": c["first_token_seconds"]} for c in calls])
check("progress streamed before results", "run_progress" in types and types.index("run_progress") < types.index("run_completed"), types[:8])
check("evidence inspected: quotes verified", any(e["type"] == "evidence_checked" for e in events) and report["counts"]["supported"] >= 1,
      report["counts"])
check("injected instruction not counted", not any("fee" in f["claim"].lower() for f in report["findings"].get("supported", [])),
      [f["claim"][:80] for f in report["findings"].get("supported", [])])
status, _, receipt = call("GET", f"{API}/api/investigations/{started['id']}/receipt")
lines = receipt.decode().splitlines()
status, _, body = call("GET", f"{API}/api/investigations/{started['id']}/signature")
ok, detail = signing.verify(json.loads(body), published, json.loads(lines[-1])["hash"], len(lines)) if status == 200 else (False, body.decode())
check("receipt signature verifies against the published key", ok, detail)
status, _, body = call("GET", f"{API}/api/investigations/{started['id']}/excerpts")
check("passages served in context", status == 200 and len(json.loads(body)) >= 2, {"passages": len(json.loads(body)) if status == 200 else status})
status, _, body = call("POST", f"{API}/api/verify?corpus=sample-port-rules", raw=receipt)
verdict = json.loads(body)
check("receipt verifies", verdict["ok"] and verdict.get("complete", True), [(c["name"], c["verdict"]) for c in verdict["checks"]])
forged = json.loads(lines[-1])
forged["payload"]["phase"] = "refused" if forged["payload"].get("phase") == "certified" else "certified"
status, _, body = call("POST", f"{API}/api/verify?corpus=sample-port-rules", raw="\n".join(lines[:-1] + [json.dumps(forged)]).encode())
check("tampered receipt rejected", status == 200 and not json.loads(body)["ok"], json.loads(body)["checks"][0])

# -- 3. cancellation needs the control token and takes effect -----------------------------------------------------------
status, run = start(upload["corpus"], 0.05)
cancel_url = f"{API}/api/investigations/{run['id']}/cancel"
check("cancel without token refused", call("POST", cancel_url)[0] == 403, "403")
check("cancel with token accepted", call("POST", cancel_url, headers={"X-Control-Token": run["control_token"]})[0] == 200, "200")
follow(run["id"])
phase = json.loads(call("GET", f"{API}/api/investigations/{run['id']}")[2])["phase"]
check("cancelled", phase == "cancelled", phase)

# -- 4. a budget too small to finish ends in a refusal that names the budget --------------------------------------------
status, run = start(upload["corpus"], 0.0012)
follow(run["id"])
rep = json.loads(call("GET", f"{API}/api/investigations/{run['id']}")[2])
check("budget enforced with a reasoned refusal", rep["phase"] == "refused" and "budget left" in rep["decision"]["explanation"],
      {"phase": rep["phase"], "spent": rep["usage"]["cost_usd"], "why": rep["decision"]["explanation"][:200]})

# -- 5. the public web app: every route, the replays, its build and headers ---------------------------------------------
index = json.loads(call("GET", f"{WEB}/recordings/index.json")[2])
for path in ["/", "/new/", "/investigations/", "/run/", "/verify/", "/docs/", "/docs/quickstart/", "/docs/api/", "/docs/design/", "/docs/evaluation/",
             "/results.json", "/challenges/sample-port-rules/index.json"] + [f"/investigations/{c['slug']}/" for c in index] + \
        [f"/recordings/{c['slug']}/{f}" for c in index for f in ("events.jsonl", "report.json", "corpus-map.json", "excerpts.json", "signature.json")]:
    status, headers, body = call("GET", WEB + path)
    check(f"web {path}", status == 200, {"status": status, "bytes": len(body)})
for c in index:
    ev = call("GET", f"{WEB}/recordings/{c['slug']}/events.jsonl")[2].decode().splitlines()
    sig = json.loads(call("GET", f"{WEB}/recordings/{c['slug']}/signature.json")[2])
    ok, detail = signing.verify(sig, published, json.loads(ev[-1])["hash"], len(ev))
    check(f"replay {c['slug']} is signed by the published key", ok and json.loads(ev[-1])["hash"] == c.get("receipt_head"), detail)
status, headers, body = call("GET", WEB + "/")
build = body.decode().split("web build <!-- -->", 1)[-1][:16] if b"web build" in body else None
check("web build fingerprint", bool(build), build)
check("web security headers", "frame-ancestors 'none'" in headers.get("Content-Security-Policy", "") and headers.get("X-Content-Type-Options") == "nosniff",
      {k: headers.get(k, "")[:60] for k in ("Content-Security-Policy", "X-Content-Type-Options", "Strict-Transport-Security")})

passed = sum(r["ok"] for r in results)
summary = {"api": API, "web": WEB, "api_build": health.get("build"), "web_build": build, "model": health.get("model"),
           "when": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "passed": passed, "total": len(results), "results": results}
with open(OUT, "w") as f:
    json.dump(summary, f, indent=1)
print(f"\n{passed}/{len(results)} passed; api build {health.get('build')}, web build {build}; evidence in {OUT}")
sys.exit(0 if passed == len(results) else 1)
