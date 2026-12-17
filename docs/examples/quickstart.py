"""Start a live Surety investigation, follow its event stream, and read the report. Standard library only."""
import json
import os
import urllib.request

API = os.environ.get("SURETY_API", "https://surety-api.fly.dev")


def call(method, path, body=None):
    req = urllib.request.Request(API + path, method=method, headers={"Content-Type": "application/json"},
                                 data=json.dumps(body).encode() if body is not None else None)
    with urllib.request.urlopen(req) as r:
        return json.load(r)


started = call("POST", "/api/investigations", {"corpus": "sample-port-rules", "task": "contradictions", "budget_usd": 0.05})
print("investigation", started["id"])  # keep started["control_token"] private: it cancels or resumes the run

after = -1
while True:  # Server-Sent Events; on a dropped connection, reconnect from the last sequence number received
    with urllib.request.urlopen(f"{API}/api/investigations/{started['id']}/events?after={after}") as stream:
        kind = None
        for raw in stream:
            line = raw.decode().strip()
            if line.startswith("event: "):
                kind = line[7:]
            elif line.startswith("data: ") and kind != "end":
                event = json.loads(line[6:])
                after = event["seq"]
                print(f"  {event['seq']:>3} {event['type']}")
            if kind == "end":
                break
    if kind == "end":
        break

report = call("GET", f"/api/investigations/{started['id']}")
print(report["phase"], report["counts"], f"${report['usage']['cost_usd']:.4f}")
for finding in report["findings"].get("supported", []):
    print("  -", finding["claim"])
