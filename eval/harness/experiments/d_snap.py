"""Decision-model screening arm: SubQ Snap 1.3 judges every page and table, one noul question each, in windows that fit
its 384K context (state = the change plus one window of the record). No inventory, no long context.

Usage: python3 -I d_snap.py --exp <exp dir> [--window-chars 700000] [--threshold 0.5]
Outputs <exp>/runs/snap-1.json (common schema), snap-1.probs.json and snap-1.log.json.
"""
import argparse, concurrent.futures as cf, json, os, re, ssl, time, urllib.request

SSL_CTX = ssl.create_default_context(cafile="/etc/ssl/cert.pem" if os.path.exists("/etc/ssl/cert.pem") else None)
URL = "https://api.subq.ai/v1/systemone"


def decide(key, state, questions):
    body = json.dumps({"model": "subq-snap-1.3", "state": state, "questions": questions}).encode()
    for attempt in range(4):
        try:
            req = urllib.request.Request(URL, data=body, headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
            t0 = time.time()
            with urllib.request.urlopen(req, timeout=300, context=SSL_CTX) as r:
                d = json.load(r)
            return d, time.time() - t0
        except urllib.error.HTTPError as e:
            err = f"{e.code} {e.read().decode()[:300]}"
        except Exception as e:
            err = repr(e)
        time.sleep(10 * (attempt + 1))
    return {"error": err}, 0.0


def windows(root, limit):
    out = []
    for d, _, fs in os.walk(root):
        for f in sorted(fs):
            p = os.path.join(d, f); rel = os.path.relpath(p, root); t = open(p, encoding="utf-8", errors="replace").read()
            if "[[Page" in t:
                pages = [(int(m.group(1)), m.start()) for m in re.finditer(r"\[\[Page (\d+)\]\]", t)]
                spans = [(pg, t[s:pages[i + 1][1] if i + 1 < len(pages) else len(t)]) for i, (pg, s) in enumerate(pages)]
                cur, size = [], 0
                for pg, txt in spans:
                    if cur and (size + len(txt) > limit or len(cur) >= 250):
                        out.append((rel, cur)); cur, size = [], 0
                    cur.append((pg, txt)); size += len(txt)
                if cur: out.append((rel, cur))
            else:
                out.append((rel, [(None, t[:limit])]))
    return out


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--exp", required=True)
    ap.add_argument("--window-chars", type=int, default=700_000); ap.add_argument("--threshold", type=float, default=0.5)
    a = ap.parse_args(); key = os.environ["SUBQ_API_KEY"]
    task = open(f"{a.exp}/task.md").read()
    change = task.split("## The change", 1)[1].split("## What to determine", 1)[0].strip()
    os.makedirs(f"{a.exp}/runs", exist_ok=True)
    ws = windows(f"{a.exp}/record", a.window_chars)

    def run(w):
        rel, parts = w
        if parts[0][0] is None:
            state = f"THE CHANGE:\n{change}\n\nTABLE FILE {rel} (possibly truncated):\n{parts[0][1]}"
            qs = {"table": {"type": "noul", "instructions": f"Must any published value in table file {rel} change as a result of the change?",
                            "criteria": {"true": "At least one published value in this table must change", "false": "No published value in this table changes"}}}
        else:
            state = f"THE CHANGE:\n{change}\n\nEXCERPT OF {rel}:\n" + "".join(txt for _, txt in parts)
            qs = {f"p{pg}": {"type": "noul", "instructions": f"Must any published value or statement on Federal Register page {pg} (the text after [[Page {pg}]] up to the next page marker) change as a result of the change?",
                             "criteria": {"true": f"Page {pg} publishes a value or statement that must change", "false": f"Nothing published on page {pg} changes"}} for pg, _ in parts}
        d, secs = decide(key, state, qs)
        return rel, parts, d, secs

    log, probs, findings, t0 = {"calls": []}, {}, [], time.time()
    with cf.ThreadPoolExecutor(4) as ex:
        for rel, parts, d, secs in ex.map(run, ws):
            log["calls"].append({"file": rel, "pages": len(parts), "secs": round(secs, 2), "usage": d.get("usage"), "error": d.get("error")})
            for name, ans in (d.get("answers") or {}).items():
                p = ans.get("noul"); loc = {"page": int(name[1:]), "table_file": None} if name.startswith("p") else {"page": None, "table_file": rel}
                probs[f"{rel}:{name}"] = p
                if p is not None and p >= a.threshold:
                    findings.append({"location": loc, "artifact": f"{rel} {name}", "what_changes": "", "scope": "", "dependency_path": [],
                                     "evidence": [], "confidence": p})
    inp = sum((c.get("usage") or {}).get("input_tokens", 0) for c in log["calls"])
    log.update({"wall_secs": round(time.time() - t0, 1), "tokens": {"input": inp, "cached": 0, "output": 0},
                "cost_usd_list": round(inp * 0.04e-6, 4), "windows": len(ws), "flagged": len(findings)})
    json.dump({"affected": findings, "unaffected_checked": [], "uncertain": [], "notes": f"threshold {a.threshold}"}, open(f"{a.exp}/runs/snap-1.json", "w"), indent=1)
    json.dump(probs, open(f"{a.exp}/runs/snap-1.probs.json", "w"), indent=1)
    json.dump(log, open(f"{a.exp}/runs/snap-1.log.json", "w"), indent=1)
    print(a.exp, {k: log[k] for k in ("wall_secs", "tokens", "cost_usd_list", "windows", "flagged")}, [c["error"] for c in log["calls"] if c.get("error")][:3], flush=True)


if __name__ == "__main__":
    main()
