"use client";

import { useState } from "react";
import { API_BASE } from "@/lib/api";
import { formatInt, formatUsd } from "@/lib/format";
import { verifySignature, type SignatureResult } from "@/lib/receipt-check";
import type { Item } from "@/lib/investigation";
import { useReviews } from "@/lib/local";
import { reportFacts, reportMarkdown } from "@/lib/report-md";
import { PHASE, STATUS, TASK } from "@/lib/vocabulary";
import { StatusChip } from "@/components/ui/Status";
import type { WorkspaceProps } from "./Workspace";

const REVIEW = { accepted: "Accepted", rejected: "Rejected by reviewer", follow_up: "Follow up" } as const;

/** The actionable report: what was found, what supports it, what the reviewer decided, and what remains uncertain. */
export function ReportView({ state, title, excerpts, downloads, items }: WorkspaceProps & { items: Item[] }) {
  const reviews = useReviews(state.id);
  const f = reportFacts(state, title);
  const phase = PHASE[state.phase];
  const unit = TASK[state.spec.kind];

  function download() {
    const md = reportMarkdown(state, { title, reviews, excerpts, signatureKey: downloads.signatureKey });
    const url = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `surety-report-${state.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const section = (heading: string, list: Item[], empty: string) => (
    <section className="mt-8">
      <h3 className="text-[15px] font-medium">{heading} <span className="num text-fg-3">{list.length}</span></h3>
      {list.length === 0 ? <p className="mt-2 text-[13px] text-fg-3">{empty}</p> : (
        <ol className="mt-3 space-y-4">
          {list.map((i) => {
            const r = reviews[i.key];
            return (
              <li key={i.key} className="break-inside-avoid border-t border-line pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusChip status={i.status} />
                  {r ? <span className="chip">{REVIEW[r.decision]}</span> : null}
                </div>
                <p className="mt-2 text-[14px] font-medium leading-snug">{i.claim}</p>
                <ul className="mt-2 space-y-1.5">
                  {i.evidence.map((e, n) => (
                    <li key={n} className="text-[13px] text-fg-2">
                      <span className="font-mono text-[11px] text-fg-3">{e.location.doc}:{e.location.line_start}{e.location.page ? ` · p. ${e.location.page}` : ""}</span>
                      <blockquote className="quote mt-0.5">{e.quote}</blockquote>
                    </li>
                  ))}
                </ul>
                {i.verdict?.reason ? <p className="mt-2 text-[12px] text-fg-3">Judge: {i.verdict.reason}</p> : null}
                {r?.note ? <p className="mt-1 text-[12px] text-fg-3">Reviewer: {r.note}</p> : null}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
      <article className="card p-6 sm:p-8 print:border-0 print:p-0" aria-labelledby="report-title">
        <p className="eyebrow">Investigation report</p>
        <h2 id="report-title" className="title mt-2 text-[26px]">{f.title}</h2>
        <p className="mt-3 text-[14px]">
          <span className="font-medium" style={{ color: phase.tone }}>{f.outcome}.</span> <span className="text-fg-2">{f.outcomeSentence}</span>
        </p>
        <dl className="mt-5 grid gap-x-6 gap-y-3 border-y border-line py-4 text-[13px] sm:grid-cols-2">
          <div><dt className="text-fg-3">Record</dt><dd>{state.manifest.name} · {formatInt(state.manifest.documents)} documents</dd></div>
          <div><dt className="text-fg-3">Review type</dt><dd>{unit.label}</dd></div>
          <div><dt className="text-fg-3">Supported</dt><dd className="num">{formatInt(f.counts.supported)} {f.counts.supported === 1 ? unit.unit : unit.units}</dd></div>
          <div><dt className="text-fg-3">May remain unfound</dt><dd className="num">{f.bound ? `up to ${f.bound.remaining.toFixed(2)} (allowed ${f.bound.allowed.toFixed(2)})` : "not estimated"}</dd></div>
          <div><dt className="text-fg-3">Spent</dt><dd className="num">{formatUsd(f.spent)} of {formatUsd(state.spec.budget_usd)}</dd></div>
          <div><dt className="text-fg-3">Receipt</dt><dd className="truncate font-mono text-[11px]">{state.head.slice(0, 24)}…</dd></div>
        </dl>
        {f.unmet.length ? (
          <section className="mt-6">
            <h3 className="text-[15px] font-medium">Why the investigation did not stop</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-fg-2">{f.unmet.map((u) => <li key={u}>{u}</li>)}</ul>
          </section>
        ) : null}
        {section("Supported findings", f.supported, `No supported ${unit.units}.`)}
        {section("Needs review", f.review, "Nothing is waiting on a judgement.")}
        {section("Rejected and unverified (never counted)", f.rejected, "None.")}
        <section className="mt-8 border-t border-line pt-4 text-[12px] leading-relaxed text-fg-3">
          <p>Stopping is a policy decision, not a guarantee of coverage: items every reading is structurally unable to see fall outside every estimate. Semantic support is judged by a model; deterministic code only establishes that each quote exists where cited.</p>
          <p className="mt-2">Investigation {state.id} · {formatInt(state.events)} journal events · policy v{state.policy.version} · judge {state.supportJudge}</p>
        </section>
      </article>
      <aside className="space-y-3 print:hidden">
        <div className="card p-5">
          <h3 className="text-[15px] font-medium">Export</h3>
          <div className="mt-3 grid gap-2">
            <button type="button" className="btn btn-primary" onClick={download}>Download report (.md)</button>
            <button type="button" className="btn" onClick={() => window.print()}>Print or save as PDF</button>
            {downloads.receipt ? <a className="btn" href={downloads.receipt} download>Receipt (.jsonl)</a> : null}
            {downloads.signature ? <a className="btn" href={downloads.signature} download>Signature (.json)</a> : null}
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-fg-3">
            The receipt is the full hash-chained journal: re-check every quote and decision offline with <code className="font-mono">surety verify</code>.
            {downloads.signatureKey ? ` The signature (key ${downloads.signatureKey}) shows this deployment produced it.` : " This receipt is not signed yet: it is signed once the investigation concludes."}
          </p>
        </div>
        {downloads.receipt ? <Checks receipt={downloads.receipt} signature={downloads.signature} corpus={state.manifest.name} /> : null}
        <p className="px-1 text-[12px] text-fg-3">{items.length} findings in total, {STATUS.supported.label.toLowerCase()} first.</p>
      </aside>
    </div>
  );
}

type Integrity = { ok: boolean; checks: { name: string; verdict: string; detail: string }[] } | { error: string };

/** Integrity is re-derived by the API; authenticity is checked here, against the key built into this app. */
function Checks({ receipt, signature, corpus }: { receipt: string; signature: string | null; corpus: string }) {
  const [integrity, setIntegrity] = useState<Integrity | null>(null);
  const [authentic, setAuthentic] = useState<SignatureResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function checkIntegrity() {
    if (!API_BASE) return;
    setBusy("integrity");
    try {
      const body = await fetch(receipt).then((r) => r.text());
      const r = await fetch(`${API_BASE}/api/verify?corpus=${encodeURIComponent(corpus)}`, { method: "POST", body });
      setIntegrity(r.ok ? await r.json() : { error: `The API answered ${r.status}.` });
    } catch {
      setIntegrity({ error: "The API could not be reached." });
    }
    setBusy(null);
  }

  async function checkSignature() {
    if (!signature) return;
    setBusy("signature");
    setAuthentic(await verifySignature(receipt, signature).catch(() => ({ ok: false, detail: "The receipt or signature could not be fetched." })));
    setBusy(null);
  }

  return (
    <div className="card p-5">
      <h3 className="text-[15px] font-medium">Verify</h3>
      <div className="mt-3 grid gap-2">
        {API_BASE ? <button type="button" className="btn" onClick={checkIntegrity} disabled={busy !== null}>{busy === "integrity" ? "Re-deriving" : "Check integrity"}</button> : null}
        {signature ? <button type="button" className="btn" onClick={checkSignature} disabled={busy !== null}>{busy === "signature" ? "Checking" : "Verify signature"}</button> : null}
      </div>
      {integrity ? (
        "error" in integrity ? <p className="mt-3 text-[12px] text-bad">{integrity.error}</p> : (
          <ul className="mt-3 space-y-1 text-[12px]">
            {integrity.checks.map((c) => (
              <li key={c.name} className="flex gap-2" title={c.detail}>
                <span className="font-mono" style={{ color: c.verdict === "PASS" ? "var(--ok)" : c.verdict === "SKIP" ? "var(--warn)" : "var(--bad)" }}>{c.verdict}</span>
                <span className="text-fg-2">{c.name}</span>
              </li>
            ))}
          </ul>
        )
      ) : null}
      {authentic ? <p className="mt-3 text-[12px]" style={{ color: authentic.ok ? "var(--ok)" : "var(--bad)" }}>{authentic.detail}</p> : null}
      <p className="mt-3 text-[12px] leading-relaxed text-fg-3">
        Integrity: the API re-derives every check from the receipt. Authenticity: your browser checks the signature against the published key.
      </p>
    </div>
  );
}
