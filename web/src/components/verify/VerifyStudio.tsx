"use client";

import { useState } from "react";
import { API_BASE } from "@/lib/api";
import { CHECK_MEANING, checkIntegrity, checkSignature, type CheckResult } from "@/lib/receipt-check";

export type Challenge = { id: string; title: string; change: string; lesson: string; file: string; expected: Record<string, string> };
type Replay = { slug: string; title: string; corpus: string };
type Outcome = { checks: CheckResult[]; error: string | null };

const TONE = { PASS: "var(--ok)", FAIL: "var(--bad)", SKIP: "var(--warn)" } as const;

async function run(receipt: string, corpus: string, signature: unknown | null): Promise<Outcome> {
  const integrity = API_BASE ? await checkIntegrity(API_BASE, receipt, corpus) : { error: "No API is connected to this site." };
  const checks: CheckResult[] = "error" in integrity ? [] : integrity.checks;
  if (signature) {
    const s = await checkSignature(receipt, signature as Parameters<typeof checkSignature>[1]);
    checks.push({ name: "signature", verdict: s.ok ? "PASS" : "FAIL", detail: s.detail });
  }
  return { checks, error: "error" in integrity ? integrity.error : null };
}

function Results({ outcome }: { outcome: Outcome }) {
  return (
    <div className="mt-3">
      {outcome.error ? <p className="text-[13px] text-bad">{outcome.error}</p> : null}
      <ul className="divide-y divide-line rounded-lg border border-line">
        {outcome.checks.map((c) => (
          <li key={c.name} className="flex items-start gap-3 px-3 py-2 text-[13px]" title={c.detail}>
            <span className="w-11 shrink-0 font-mono text-[12px] font-medium" style={{ color: TONE[c.verdict] }}>{c.verdict}</span>
            <span className="min-w-0">
              <span className="text-fg">{CHECK_MEANING[c.name] ?? c.name}</span>
              <span className="block truncate font-mono text-[11px] text-fg-3">{c.name}: {c.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function VerifyStudio({ replays, challenges, signatureUrl, record }: { replays: Replay[]; challenges: Challenge[]; signatureUrl: string; record: string }) {
  const [slug, setSlug] = useState(replays[0]?.slug ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, Outcome>>({});
  const [own, setOwn] = useState<{ receipt: string | null; signature: unknown | null; corpus: string }>({ receipt: null, signature: null, corpus: record });

  async function go(key: string, receiptUrl: string, corpus: string, sigUrl: string | null) {
    setBusy(key);
    try {
      const [receipt, sig] = await Promise.all([fetch(receiptUrl).then((r) => r.text()), sigUrl ? fetch(sigUrl).then((r) => r.json()) : null]);
      const outcome = await run(receipt, corpus, sig);
      setResults((r) => ({ ...r, [key]: outcome }));
    } catch {
      setResults((r) => ({ ...r, [key]: { checks: [], error: "The receipt could not be fetched." } }));
    }
    setBusy(null);
  }

  async function goOwn() {
    if (!own.receipt) return;
    setBusy("own");
    setResults((r) => ({ ...r, own: { checks: [], error: null } }));
    const outcome = await run(own.receipt, own.corpus.trim(), own.signature);
    setResults((r) => ({ ...r, own: outcome }));
    setBusy(null);
  }

  const replay = replays.find((r) => r.slug === slug);
  return (
    <div className="space-y-6">
      <section className="card p-5 sm:p-6" aria-labelledby="genuine">
        <h2 id="genuine" className="text-[17px] font-medium tracking-tight">1. Check a genuine investigation</h2>
        <p className="mt-1 text-[14px] text-fg-2">The verifier rebuilds every quote check, estimate and decision from the receipt, with no AI model involved. Your browser checks the signature.</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="replay">Recorded investigation</label>
          <select id="replay" className="field h-10 w-auto py-1.5" value={slug} onChange={(e) => setSlug(e.target.value)}>
            {replays.map((r) => <option key={r.slug} value={r.slug}>{r.title}</option>)}
          </select>
          <button type="button" className="btn btn-primary" disabled={busy !== null || !replay}
            onClick={() => replay && go(`replay:${replay.slug}`, `/recordings/${replay.slug}/events.jsonl`, replay.corpus, `/recordings/${replay.slug}/signature.json`)}>
            {busy?.startsWith("replay") ? "Checking" : "Verify"}
          </button>
        </div>
        {replay && results[`replay:${replay.slug}`] ? <Results outcome={results[`replay:${replay.slug}`]!} /> : null}
      </section>

      <section className="card p-5 sm:p-6" aria-labelledby="challenge">
        <h2 id="challenge" className="text-[17px] font-medium tracking-tight">2. Try to break it</h2>
        <p className="mt-1 text-[14px] text-fg-2">
          Copies of the signed sample receipt, each altered the way a forger might, using Surety&apos;s own code to re-seal them. Every check runs live; nothing here is precomputed.
        </p>
        <ul className="mt-4 space-y-3">
          {challenges.map((c) => {
            const key = `challenge:${c.id}`;
            const outcome = results[key];
            return (
              <li key={c.id} className="rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium">{c.title}</p>
                    <p className="mt-0.5 text-[13px] text-fg-2">{c.change}</p>
                  </div>
                  <button type="button" className="btn btn-sm shrink-0" disabled={busy !== null} onClick={() => go(key, c.file, record, signatureUrl)}>
                    {busy === key ? "Checking" : "Run the checks"}
                  </button>
                </div>
                {outcome ? (
                  <>
                    <Results outcome={outcome} />
                    <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-[13px] leading-relaxed text-fg-2">{c.lesson}</p>
                  </>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card p-5 sm:p-6" aria-labelledby="own">
        <h2 id="own" className="text-[17px] font-medium tracking-tight">3. Check your own receipt</h2>
        <p className="mt-1 text-[14px] text-fg-2">Download a receipt and its signature from any investigation&apos;s Report, edit them if you like, and check them here.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="block text-[13px]">
            <span className="text-fg-2">Receipt (.jsonl)</span>
            <input type="file" accept=".jsonl,.json,.txt" className="mt-1 block w-full text-[12px]"
              onChange={async (e) => { const f = e.target.files?.[0]; setOwn((o) => ({ ...o, receipt: null })); if (f) { const text = await f.text(); setOwn((o) => ({ ...o, receipt: text })); } }} />
          </label>
          <label className="block text-[13px]">
            <span className="text-fg-2">Signature (.json, optional)</span>
            <input type="file" accept=".json" className="mt-1 block w-full text-[12px]"
              onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return setOwn((o) => ({ ...o, signature: null })); try { const s = JSON.parse(await f.text()); setOwn((o) => ({ ...o, signature: s })); } catch { setOwn((o) => ({ ...o, signature: null })); } }} />
          </label>
          <label className="block text-[13px]">
            <span className="text-fg-2">Record it was made on</span>
            <input className="field mt-1 h-9 py-1.5 font-mono text-[12px]" value={own.corpus} onChange={(e) => setOwn((o) => ({ ...o, corpus: e.target.value }))} placeholder="sample-port-rules or upload-…" />
          </label>
        </div>
        <button type="button" className="btn mt-4" disabled={!own.receipt || busy !== null} onClick={goOwn}>{busy === "own" ? "Checking" : "Verify my receipt"}</button>
        {results.own ? <Results outcome={results.own} /> : null}
      </section>
    </div>
  );
}
