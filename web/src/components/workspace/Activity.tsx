import { formatDuration, formatInt, formatOffset, formatTokens, formatUsd } from "@/lib/format";
import { explanationText, runContributions, type DecisionEntry, type InvestigationState, type Run } from "@/lib/investigation";
import { describeEstimator, describeRule, describeStrategy, interval } from "@/lib/vocabulary";
import { Disclosure } from "@/components/ui/Status";
import type { WorkspaceProps } from "./Workspace";

/** Every decision the policy made, the reading it led to, and what that reading cost and found. */
export function Activity({ state }: WorkspaceProps) {
  const contributions = runContributions(state);
  if (state.decisions.length === 0) return <p className="card p-6 text-fg-2">No decision yet. The first comes right after the investigation starts.</p>;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <ol className="relative space-y-4 border-l border-line pl-6">
        {state.decisions.map((d, n) => {
          const run = d.runId ? state.runs.find((r) => r.runId === d.runId) ?? null : null;
          return <Step key={d.seq} n={n + 1} d={d} run={run} state={state} added={run ? contributions.get(run.runId)?.newSupported ?? null : null} />;
        })}
      </ol>
      <aside className="space-y-4">
        <Estimates state={state} />
        <div className="card p-5 text-[13px]">
          <h3 className="text-[15px] font-medium">How decisions are made</h3>
          <p className="mt-2 leading-relaxed text-fg-2">
            Fixed rules decide each step from the evidence so far. Anyone can recompute every decision from the receipt.
          </p>
          <Disclosure summary={`Rules and thresholds (policy v${state.policy.version})`} className="mt-3">
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 font-mono text-[11px] text-fg-2">
              {Object.entries(state.policy.thresholds).map(([k, v]) => (
                <div key={k} className="contents"><dt className="text-fg-3">{k}</dt><dd className="text-right">{String(v)}</dd></div>
              ))}
            </dl>
          </Disclosure>
        </div>
      </aside>
    </div>
  );
}

function Step({ n, d, run, state, added }: { n: number; d: DecisionEntry; run: Run | null; state: InvestigationState; added: number | null }) {
  const tone = d.action === "certify" ? "var(--ok)" : d.action === "refuse" ? "var(--bad)" : d.action === "escalate" ? "var(--warn)" : "var(--fg)";
  return (
    <li className="relative">
      <span aria-hidden="true" className="absolute -left-[29px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-bg" style={{ background: tone }} />
      <div className="card p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[14px] font-medium" style={{ color: tone }}>{n}. {describeRule(d.rule)}</p>
          <span className="font-mono text-[11px] text-fg-3">{formatOffset(d.t - state.t0)}</span>
        </div>
        <p className="mt-1.5 text-[13px] leading-relaxed text-fg-2">{explanationText(d)}</p>
        {run ? (
          <div className="mt-3 rounded-lg bg-surface-2 px-3 py-2.5 text-[13px]">
            <p className="font-medium">{describeStrategy(run.strategy)}</p>
            <p className="num mt-1 flex flex-wrap gap-x-4 gap-y-1 text-fg-2">
              {run.status === "running" ? <span>in progress{run.readSeconds ? ` · input read in ${formatDuration(run.readSeconds)}` : ""}</span> : null}
              {run.status === "failed" ? <span className="text-bad">failed: {run.error}</span> : null}
              {run.status === "completed" ? <span>{formatInt(run.findingIds.length)} findings</span> : null}
              {added !== null && run.status === "completed" ? <span className={added ? "text-ok" : ""}>{added ? `+${added} new supported` : "nothing new supported"}</span> : null}
              {run.usage ? <span>{formatUsd(run.usage.cost_usd)}</span> : null}
              {run.wallSeconds !== null ? <span>{formatDuration(run.wallSeconds)}</span> : null}
            </p>
            {run.calls.length ? (
              <Disclosure summary="Model calls" className="mt-2">
                <ul className="space-y-1 font-mono text-[11px] text-fg-2">
                  {run.calls.map((c, i) => (
                    <li key={i}>
                      {c.model || "model"} · {formatTokens(c.usage.input_tokens)} context ({formatTokens(c.usage.cached_tokens)} cached) · {formatTokens(c.usage.output_tokens)} out
                      {c.first_token_seconds ? ` · first token ${formatDuration(c.first_token_seconds)}` : ""} · {formatUsd(c.usage.cost_usd)}
                      {c.usage.estimated_usd ? ` (incl. ${formatUsd(c.usage.estimated_usd)} estimated for failed attempts)` : ""}
                      {c.from_response_cache ? " · replayed after resume" : ""}
                    </li>
                  ))}
                </ul>
              </Disclosure>
            ) : null}
          </div>
        ) : null}
        <Disclosure summary="Inputs to this decision" className="mt-3">
          <dl className="grid gap-1 font-mono text-[11px] text-fg-2">
            <div>rule {d.rule}{d.strategy ? ` → ${d.strategy.family}${d.strategy.lens ? `/${d.strategy.lens}` : ""}` : ""}</div>
            {d.remainingBudgetUsd !== null ? <div>budget left {formatUsd(d.remainingBudgetUsd)}</div> : null}
            {Object.keys(d.projectedCosts).length ? <div>projected: {Object.entries(d.projectedCosts).map(([k, v]) => `${k} ≤ ${formatUsd(v)}`).join(", ")}</div> : null}
          </dl>
        </Disclosure>
      </div>
    </li>
  );
}

function Estimates({ state }: { state: InvestigationState }) {
  const a = state.assessments.at(-1);
  return (
    <div className="card p-5 text-[13px]">
      <h3 className="text-[15px] font-medium">What might have been missed</h3>
      {a && a.estimates.length ? (
        <>
          <p className="mt-2 text-fg-2">
            {(() => {
              const up = Math.max(...a.estimates.map((e) => e.remaining_upper));
              return up === 0 ? "The readings agree, so no further findings are estimated. They can still share a blind spot." : `Up to ${up.toFixed(1)} more findings may exist.`;
            })()}
          </p>
          <Disclosure summary="Statistical detail" className="mt-3">
          <ul className="space-y-3">
            {a.estimates.map((e) => (
              <li key={e.method}>
                <p className="flex items-baseline justify-between gap-3">
                  <span>{describeEstimator(e.method)}</span>
                  <span className="num font-mono text-[12px]">≤ {e.remaining_upper.toFixed(2)}</span>
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-fg-3">
                  {e.observed} found · estimate {e.estimate.toFixed(2)} · 95% {interval(e.ci95[0], e.ci95[1])}
                  {e.detail.dependent ? " · dependent: no evidence of coverage" : ""}
                </p>
              </li>
            ))}
          </ul>
          </Disclosure>
          <p className="mt-3 leading-relaxed text-fg-3">
            Estimates count only supported items and assume the readings detect items independently. Readings by one model can share a blind
            spot, which no estimate can see. Intervals are shown exactly as recorded.
          </p>
        </>
      ) : (
        <p className="mt-2 text-fg-2">Needs two finished readings.</p>
      )}
    </div>
  );
}
