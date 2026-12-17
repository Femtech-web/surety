# D4 (post-hoc, pre-registered 2026-12-17 before running)

Question: does Savant, used as the model inside the Codex agent harness (SubQ's documented setup), discover the
downstream consequences as well as the strongest search agent? Same task.md, same record, same codex_arm prompt, one
run per record; only the model provider changes (subq-savant-1.4 via the Responses API instead of gpt-6.1-sol).

Pass: keyword-free recall >= 17/21 and strict precision >= 0.85 on BOTH the original and the renamed record.
Reported either way, with cost and time.
Run 1 on the original record ended after 144 s with a tool call written as plain text (no JSON). One retry (run 2) allowed to separate harness flakiness from a systematic failure; both reported.
