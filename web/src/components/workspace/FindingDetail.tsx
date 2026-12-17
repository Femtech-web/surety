"use client";

import { useState } from "react";
import type { Excerpts, Location, QuoteCheck } from "@/lib/contract";
import { excerptFor, tokenAt } from "@/lib/corpus";
import { CONTEXT_WINDOW } from "@/lib/evidence-geometry";
import { formatTokens } from "@/lib/format";
import type { Item } from "@/lib/investigation";
import { setReview, useReviews, type Decision } from "@/lib/local";
import { JUDGE_CHECKS, QUOTE_CHECK, STATUS, describeStrategy } from "@/lib/vocabulary";
import { Disclosure, StatusChip } from "@/components/ui/Status";
import type { WorkspaceProps } from "./Workspace";

type Props = WorkspaceProps & { item: Item; onBack: () => void };

const DECISIONS: { id: Decision; label: string }[] = [
  { id: "accepted", label: "Accept" },
  { id: "rejected", label: "Reject" },
  { id: "follow_up", label: "Follow up" },
];

const CHECK_TONE: Record<string, string> = { pass: "var(--ok)", fail: "var(--bad)", unclear: "var(--warn)" };

export function FindingDetail({ item, state, layout, excerpts, onBack }: Props) {
  const reviews = useReviews(state.id);
  const review = reviews[item.key];
  const [note, setNote] = useState(review?.note ?? "");
  const positions = item.anchors.map((a) => tokenAt(layout, excerpts, a)).filter((t): t is number => t !== null);
  const distance = positions.length > 1 ? Math.max(...positions) - Math.min(...positions) : null;
  const v = item.verdict;

  function decide(d: Decision | null) {
    setReview(state.id, item.key, d ? { decision: d, note, at: new Date().toISOString() } : null);
  }

  return (
    <article className="space-y-5" aria-labelledby="finding-claim">
      <button type="button" onClick={onBack} className="text-[13px] text-fg-2 hover:text-fg lg:hidden">← All findings</button>
      <header className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip status={item.status} />
          {item.foundBy.length ? (
            <span className="text-[12px] text-fg-3" title={item.foundBy.map((f) => describeStrategy(f)).join(", ")}>
              Found by {item.foundBy.length} {item.foundBy.length === 1 ? "way of reading" : "ways of reading"}
            </span>
          ) : null}
        </div>
        <h2 id="finding-claim" className="mt-3 text-[19px] font-medium leading-snug tracking-tight">{item.claim}</h2>
        <p className="mt-2 text-[13px] text-fg-3">{STATUS[item.status].meaning}</p>
      </header>

      <section aria-label="Passages">
        <div className={`grid gap-3 ${item.evidence.length > 1 ? "md:grid-cols-2" : ""}`}>
          {item.evidence.map((e, n) => (
            <Passage key={n} location={e.location} quote={e.quote} check={e.check} excerpts={excerpts} />
          ))}
        </div>
        {distance !== null ? (
          <p className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-fg-2">
            <span aria-hidden="true" className="h-px w-6 bg-fg-3" />
            These passages are {formatTokens(distance)} tokens apart in the record
            {distance > CONTEXT_WINDOW ? <span className="chip border-accent/40 text-accent">too far apart for a 128K-token AI window</span> : null}
          </p>
        ) : null}
      </section>

      <section className="card p-5" aria-labelledby="judgement">
        <h3 id="judgement" className="text-[15px] font-medium">Does the evidence support this finding?</h3>
        {v ? (
          <>
            <p className="mt-2 text-[14px] leading-relaxed text-fg-2">{v.reason || "No reason recorded."}</p>
            {v.checks ? (
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {JUDGE_CHECKS.map((c) => {
                  const r = v.checks?.[c.key] ?? "unclear";
                  return (
                    <li key={c.key} className="flex items-start gap-2.5 rounded-lg border border-line px-3 py-2" title={c.question}>
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: CHECK_TONE[r] ?? "var(--fg-3)" }} aria-hidden="true" />
                      <span className="text-[13px]">
                        {c.label} <span className="font-mono text-[11px] text-fg-3">{r}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            {v.challenge ? (
              <p className="mt-3 text-[13px] text-fg-2">
                A separate sceptical reading tried to refute it: <span className="font-medium" style={{ color: v.challenge === "stands" ? "var(--ok)" : v.challenge === "falls" ? "var(--bad)" : "var(--warn)" }}>{v.challenge === "stands" ? "it stands" : v.challenge === "falls" ? "it falls" : "unclear"}</span>.
              </p>
            ) : null}
            <Disclosure summary="Judge details" className="mt-4">
              <p className="font-mono text-[12px] text-fg-3">
                {v.method}{v.score !== null ? ` · score ${v.score.toFixed(2)}` : ""} · verdict {v.verdict}
              </p>
            </Disclosure>
          </>
        ) : (
          <p className="mt-2 text-[14px] text-fg-2">
            {item.status === "evidence_failed" ? "Not judged: a quoted passage is not in the record where it was cited, so the finding never counts." : "Not judged yet."}
          </p>
        )}
      </section>

      <section className="card p-5" aria-labelledby="review">
        <h3 id="review" className="text-[15px] font-medium">Your review</h3>
        <p className="mt-1 text-[12px] text-fg-3">Saved in this browser only, and included in the report you export.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {DECISIONS.map((d) => (
            <button key={d.id} type="button" aria-pressed={review?.decision === d.id} onClick={() => decide(review?.decision === d.id ? null : d.id)}
              className={`btn btn-sm ${review?.decision === d.id ? "btn-primary" : ""}`}>
              {d.label}
            </button>
          ))}
        </div>
        <label className="mt-3 block">
          <span className="text-[12px] text-fg-3">Note</span>
          <textarea className="field mt-1 min-h-16" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => review && decide(review.decision)} placeholder="Why you accepted or rejected it" />
        </label>
      </section>
    </article>
  );
}

function Passage({ location, quote, check, excerpts }: { location: Location; quote: string; check: QuoteCheck; excerpts: Excerpts | null }) {
  const ex = excerptFor(excerpts, location);
  const q = QUOTE_CHECK[check.status];
  const [wide, setWide] = useState(false);
  const lines = ex ? ex.lines.map((text, i) => ({ n: ex.start + i, text })) : [];
  const shown = wide ? lines : lines.filter((l) => l.n >= location.line_start - 1 && l.n <= location.line_end + 1);
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <p className="min-w-0 truncate font-mono text-[12px]" title={location.doc}>
          {location.doc}
          <span className="text-fg-3">:{location.line_start}{location.line_end !== location.line_start ? `–${location.line_end}` : ""}{location.page ? ` · p. ${location.page}` : ""}</span>
        </p>
        <span className="chip shrink-0 border-transparent" style={{ background: q.ok ? "var(--ok-wash)" : "var(--bad-wash)", color: q.ok ? "var(--ok)" : "var(--bad)" }} title={q.meaning}>
          {q.ok ? "✓" : "✕"} {q.label}
        </span>
      </div>
      {ex ? (
        <>
          <ol className="py-2 font-mono text-[12px] leading-relaxed">
            {shown.map(({ n, text }) => {
              const hit = n >= location.line_start && n <= location.line_end;
              return (
                <li key={n} className={`flex gap-3 px-4 ${hit ? "bg-accent-wash py-0.5 text-fg" : "text-fg-3"}`}>
                  <span className="w-10 shrink-0 select-none text-right opacity-60">{n}</span>
                  <span className="min-w-0 whitespace-pre-wrap break-words">{text || " "}</span>
                </li>
              );
            })}
          </ol>
          {lines.length > shown.length || wide ? (
            <button type="button" className="w-full border-t border-line px-4 py-2 text-left text-[12px] text-fg-3 hover:text-fg" onClick={() => setWide(!wide)}>
              {wide ? "Less context" : "More context"}
            </button>
          ) : null}
        </>
      ) : (
        <blockquote className="quote m-4 text-[14px] leading-relaxed">{quote}</blockquote>
      )}
    </div>
  );
}
