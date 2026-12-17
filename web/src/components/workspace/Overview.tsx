import { formatDuration, formatInt, formatTokens, formatUsd } from "@/lib/format";
import { explanationText, runContributions, type InvestigationState, type Item } from "@/lib/investigation";
import { useReviews } from "@/lib/local";
import { reportFacts } from "@/lib/report-md";
import { PHASE, QUOTE_CHECK, STATUS, TASK, describeStrategy } from "@/lib/vocabulary";
import { Disclosure, StatusChip } from "@/components/ui/Status";
import type { Truth, WorkspaceProps } from "./Workspace";

type Props = WorkspaceProps & {
  items: Item[];
  counts: Record<Item["status"], number>;
  onOpen: (key: string) => void;
  onGo: (view: "findings" | "evidence" | "activity" | "report") => void;
};

/** The decision's own sentence, without the list of unmet conditions the uncertainty card already shows. */
function decisionSentence(text: string): string {
  const cut = text.indexOf(" Still unmet:");
  if (cut > 0) return text.slice(0, cut);
  const colon = text.indexOf(": ");
  return colon > 0 && /^Coverage cannot be shown|^No affordable method/.test(text) ? `${text.slice(0, colon)}.` : text;
}

const NEXT: Partial<Record<string, string[]>> = {
  certified: [
    "Read the supported findings and their passages, and record your own decision on each.",
    "Export the report with its receipt so anyone can re-check it offline.",
  ],
  refused: [
    "The supported findings are still verified and usable. What is missing is evidence that the search was thorough.",
    "To go further: raise the budget, narrow the record, or hand the remaining gap to a different kind of search.",
    "\"Why it did not stop\" says what would have to change.",
  ],
  escalated: ["Hand the remaining gap to a search agent or a human reviewer; the conditions below say what is open."],
  failed: ["The model failed repeatedly. The journal is intact and the investigation can resume without repeating paid work."],
  cancelled: ["Stopped before a decision. Findings checked so far are shown as they stood."],
};

export function Overview({ state, items, counts, onOpen, onGo, mode, truth }: Props) {
  const f = reportFacts(state);
  const phase = PHASE[state.phase];
  const decision = state.decisions.at(-1) ?? null;
  const running = state.conclusion === null;
  const current = state.runs.at(-1);
  const top = items.filter((i) => i.status === "supported").slice(0, 3);
  const review = items.filter((i) => i.status === "unresolved").slice(0, 3);
  const tokens = Math.max(0, ...state.runs.flatMap((r) => r.calls.map((c) => c.usage.input_tokens)));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-6">
        <section className="card p-5 sm:p-6" aria-labelledby="verdict">
          <p className="eyebrow">{running ? "In progress" : "Outcome"}</p>
          <h2 id="verdict" className="title mt-3 text-[28px] sm:text-[32px]" style={{ color: running ? undefined : phase.tone }}>
            {running ? (current?.status === "running" ? describeStrategy(current.strategy) : "Deciding the next step") : phase.label}
          </h2>
          <p className="mt-2 max-w-2xl text-fg-2">
            {running
              ? mode === "live"
                ? "Savant is reading the record. Findings appear as their quotes are checked; the decision comes when the stopping rule holds or nothing affordable is left."
                : "This is the state at this point of the replay."
              : phase.sentence}
          </p>
          {decision && !running && state.phase !== "certified" ? <p className="mt-4 border-t border-line pt-4 text-[14px] leading-relaxed text-fg-2">{decisionSentence(explanationText(decision))}</p> : null}
          {!running && NEXT[state.phase] ? (
            <ul className="mt-4 space-y-1.5 text-[14px] text-fg-2">
              {NEXT[state.phase]!.map((n) => (
                <li key={n} className="flex gap-2">
                  <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-fg-3" />
                  {n}
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <Ledger state={state} counts={counts} truth={truth ?? null} />

        {top.length || review.length ? (
          <section aria-labelledby="highlights">
            <div className="flex items-baseline justify-between">
              <h3 id="highlights" className="text-[15px] font-medium">Findings</h3>
              <button type="button" className="text-[13px] text-fg-2 hover:text-fg" onClick={() => onGo("findings")}>
                All {formatInt(items.length)} →
              </button>
            </div>
            <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
              {[...top, ...review].map((i) => (
                <li key={i.key}>
                  <button type="button" onClick={() => onOpen(i.key)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-2">
                    <span className="mt-0.5"><StatusChip status={i.status} /></span>
                    <span className="min-w-0 flex-1 text-[14px] leading-snug">{i.claim}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <aside className="space-y-6">
        <section className="card p-5" aria-labelledby="uncertainty">
          <h3 id="uncertainty" className="text-[15px] font-medium">{running ? "What is still open" : state.phase === "certified" ? "What could still be missed" : "Why it did not stop"}</h3>
          {f.unmet.length ? (
            <ul className="mt-3 space-y-2.5 text-[13px] leading-relaxed text-fg-2">
              {f.unmet.map((u) => (
                <li key={u} className="flex gap-2">
                  <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-bad" />
                  {u}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-[13px] leading-relaxed text-fg-2">
              {state.assessments.length ? "Every reading here used the same AI model, so a finding all of them overlooked would not show up in any estimate. Review the findings before relying on them." : "Nothing is assessed until a reading finishes."}
            </p>
          )}
          {f.unmetTechnical.length ? (
            <Disclosure summary="Technical detail" className="mt-3">
              <ul className="space-y-1 font-mono text-[11px] leading-relaxed text-fg-3">{f.unmetTechnical.map((u) => <li key={u}>{u}</li>)}</ul>
            </Disclosure>
          ) : null}
          <button type="button" className="mt-4 text-[13px] text-fg-2 hover:text-fg" onClick={() => onGo("activity")}>
            How each decision was made →
          </button>
        </section>

        <section className="card p-5" aria-labelledby="usage">
          <h3 id="usage" className="text-[15px] font-medium">Cost and time</h3>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
            <div><dt className="text-fg-3">Spent</dt><dd className="num mt-0.5">{formatUsd(state.usage.cost_usd)} <span className="text-fg-3">of {formatUsd(state.spec.budget_usd)}</span></dd></div>
            <div><dt className="text-fg-3">Readings</dt><dd className="num mt-0.5">{formatInt(state.runs.length)}</dd></div>
            <div><dt className="text-fg-3">Read at once</dt><dd className="num mt-0.5">{tokens ? `${formatTokens(tokens)} tokens` : "—"}</dd></div>
            <div><dt className="text-fg-3">First supported</dt><dd className="num mt-0.5">{state.firstSupportedT ? formatDuration(state.firstSupportedT - state.t0) : "—"}</dd></div>
            <div><dt className="text-fg-3">To decision</dt><dd className="num mt-0.5">{state.concludedT ? formatDuration(state.concludedT - state.t0) : "—"}</dd></div>
            <div><dt className="text-fg-3">Model</dt><dd className="mt-0.5 font-mono text-[12px]">{state.model || "subq-savant-1.4"}</dd></div>
          </dl>
          <Disclosure summary="Status meanings" className="mt-4">
            <ul className="space-y-2 text-[12px] leading-relaxed text-fg-2">
              {(["supported", "unresolved", "unsupported", "evidence_failed"] as const).map((s) => (
                <li key={s}><span className="font-medium" style={{ color: STATUS[s].color }}>{STATUS[s].label}.</span> {STATUS[s].meaning}</li>
              ))}
            </ul>
          </Disclosure>
        </section>
      </aside>
    </div>
  );
}

/** Six different kinds of assurance, kept apart: each answers its own question and is established by different means. */
function Ledger({ state, counts, truth }: { state: InvestigationState; counts: Record<Item["status"], number>; truth: Truth | null }) {
  const reviews = useReviews(state.id);
  const f = reportFacts(state);
  const checks = Object.values(state.checks).flat();
  const exact = checks.filter((c) => QUOTE_CHECK[c.status].ok).length;
  const decided = Object.values(reviews);
  const last = [...runContributions(state).values()].at(-1);
  const chao = state.assessments.at(-1)?.estimates.find((e) => e.method === "chao2");
  const singles = typeof chao?.detail.q1 === "number" ? chao.detail.q1 : null;
  const unit = TASK[state.spec.kind];
  const rows: { label: string; by: string; value: React.ReactNode; note?: string; tone?: string }[] = [
    { label: "Quotes found in the documents", by: "checked automatically, word for word", value: checks.length ? `${formatInt(exact)} of ${formatInt(checks.length)}` : "—" },
    { label: "Evidence supports the finding", by: "judged by Savant, an AI model", tone: "var(--ok)",
      value: `${formatInt(counts.supported)} supported`, note: `${formatInt(counts.unresolved)} need review · ${formatInt(counts.unsupported + counts.evidence_failed)} rejected, never counted` },
    { label: "Your review", by: "your decisions, saved in this browser",
      value: decided.length ? `${decided.filter((r) => r.decision === "accepted").length} accepted` : "not started",
      note: decided.length ? `${decided.filter((r) => r.decision === "rejected").length} rejected · ${decided.filter((r) => r.decision === "follow_up").length} to follow up` : "Open Findings to accept or reject" },
    { label: "Repeated readings agree", by: "comparing each reading with the last",
      value: last ? (last.newSupported ? `last added ${last.newSupported}` : "last added nothing new") : "—",
      note: singles !== null ? `${singles} item${singles === 1 ? "" : "s"} found by one reading only` : undefined },
    { label: "What might have been missed", by: "a statistical estimate",
      tone: f.bound && f.bound.remaining > f.bound.allowed ? "var(--bad)" : undefined,
      value: f.bound ? (f.bound.remaining === 0 ? "none estimated" : `up to ${f.bound.remaining.toFixed(1)}`) : "needs two readings",
      note: f.bound ? (f.bound.remaining === 0
        ? "The readings agreed, so the estimate finds nothing more. Readings by one model can still all miss the same thing."
        : `the stopping rule allows ${f.bound.allowed.toFixed(1)}; an estimate, not a guarantee`) : undefined },
    { label: "Checked against known answers", by: truth ? truth.key : "no answer key for this record",
      value: truth ? `${truth.found} of ${truth.of} ${truth.unit}` : "not available",
      note: truth ? `${truth.wrong} supported finding${truth.wrong === 1 ? "" : "s"} outside the key${truth.missed?.length ? `; missed ${truth.missed.join(", ")}` : ""}. Scored after the fact; the investigation never saw the key.` : `Your own documents have no answer key; this is what review is for. Unit: ${unit.units}.` },
  ];
  return (
    <section className="card overflow-hidden" aria-labelledby="ledger">
      <h3 id="ledger" className="border-b border-line px-5 py-3 text-[15px] font-medium">What is established, and how</h3>
      <dl className="divide-y divide-line">
        {rows.map((r) => (
          <div key={r.label} className="grid gap-1 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:gap-4">
            <dt>
              <p className="text-[14px]">{r.label}</p>
              <p className="font-mono text-[11px] text-fg-3">{r.by}</p>
            </dt>
            <dd>
              <p className="num text-[15px] font-medium" style={r.tone ? { color: r.tone } : undefined}>{r.value}</p>
              {r.note ? <p className="mt-0.5 text-[12px] leading-snug text-fg-3">{r.note}</p> : null}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
