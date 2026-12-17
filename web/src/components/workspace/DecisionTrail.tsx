import { formatDuration, formatInt, formatOffset, formatUsd, plural } from "@/lib/format";
import {
  explanationText,
  retiredFamilies,
  strategyName,
  withoutRetired,
  type Contribution,
  type DecisionEntry,
  type InvestigationState,
  type Run,
} from "@/lib/investigation";
import { PHASE, describeRule, describeStrategy } from "@/lib/vocabulary";

type Contributions = Map<string, Contribution>;

export function DecisionTrail({ state, contributions }: { state: InvestigationState; contributions: Contributions }) {
  if (state.decisions.length === 0) {
    return <p className="text-ink-3">No decision yet. The first assessment comes before the first run.</p>;
  }
  return (
    <ol className="space-y-0">
      {state.decisions.map((d, i) => (
        <DecisionItem
          key={d.seq}
          index={i + 1}
          d={d}
          t0={state.t0}
          run={d.runId ? state.runs.find((r) => r.runId === d.runId) ?? null : null}
          contributions={contributions}
        />
      ))}
      {state.conclusion && (state.conclusion.phase === "cancelled" || state.conclusion.phase === "failed") ? (
        <li className="animate-settle grid grid-cols-[2.25rem_1fr] gap-x-3 border-t border-rule py-4">
          <span aria-hidden="true" className="pt-0.5 font-mono text-xs text-ink-3">—</span>
          <div>
            <p className="font-medium" style={{ color: PHASE[state.conclusion.phase].tone }}>{PHASE[state.conclusion.phase].label}</p>
            <p className="mt-1 text-ink-2">{state.conclusion.reason}</p>
          </div>
        </li>
      ) : null}
    </ol>
  );
}

function actionPhrase(d: DecisionEntry): string {
  const s = strategyName(d.strategy);
  if (d.action === "run") return s ? `Run ${s}` : "Run";
  return d.action === "certify" ? "Certify" : d.action === "refuse" ? "Refuse" : "Escalate";
}

function DecisionItem({ index, d, t0, run, contributions }: { index: number; d: DecisionEntry; t0: number; run: Run | null; contributions: Contributions }) {
  const text = explanationText(d);
  const retired = retiredFamilies(text);
  const final = d.action !== "run";
  const tone = d.action === "certify" ? PHASE.certified.tone : d.action === "refuse" ? PHASE.refused.tone : d.action === "escalate" ? PHASE.escalated.tone : undefined;
  const open = d.assessment?.reasons ?? [];
  return (
    <li className="animate-settle grid grid-cols-[2.25rem_1fr] gap-x-3 border-t border-rule py-4 first:border-t-0 first:pt-1">
      <span className="num pt-0.5 font-mono text-xs text-ink-3">{String(index).padStart(2, "0")}</span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-[1.0625rem]">
            <span className="font-medium" style={tone ? { color: tone } : undefined}>{actionPhrase(d)}</span>
            <span className="ml-2 font-mono text-[0.8125rem] text-ink-2">{d.rule}</span>
          </p>
          <span className="num font-mono text-xs text-ink-3" title="Recorded time since the investigation was created">
            event {d.seq} · {formatOffset(d.t - t0)}
          </span>
        </div>
        <p className="mt-0.5 text-sm text-ink-3">{describeRule(d.rule)}</p>
        {d.action === "run" && d.strategy ? (
          <p className="mt-2 text-ink-2">{describeStrategy(strategyName(d.strategy))}.</p>
        ) : null}
        <p className={`mt-2 ${final ? "text-ink" : "text-ink-2"}`}>{withoutRetired(text)}</p>
        {retired.length > 0 ? (
          <ul className="mt-2 space-y-1 text-sm">
            {retired.map((r) => (
              <li key={r.family} className="text-ink-2">
                <span className="font-medium text-ink">Retired {r.family}:</span> {r.why}
              </li>
            ))}
          </ul>
        ) : null}
        {!final && open.length > 0 ? (
          <details className="mt-2 text-sm text-ink-3">
            <summary className="hover:text-ink-2">
              {plural(open.length, "condition")} still open when this was decided
            </summary>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {open.map((r) => <li key={r}>{r}</li>)}
            </ul>
          </details>
        ) : null}
        {run ? <RunLine run={run} t0={t0} contribution={contributions.get(run.runId)} /> : null}
      </div>
    </li>
  );
}

function RunLine({ run, t0, contribution }: { run: Run; t0: number; contribution: Contribution | undefined }) {
  return (
    <div className="mt-3 border-l-2 border-rule-2 pl-3 text-sm">
      <p className="font-mono text-xs text-ink-3">{run.runId}</p>
      {run.status === "running" ? (
        <p className="mt-1 text-ink-2">
          Running since {run.startedT !== null ? formatOffset(run.startedT - t0) : "—"}
          {run.projectedCostUsd !== null ? <> · projected {formatUsd(run.projectedCostUsd)}</> : null}
        </p>
      ) : run.status === "failed" ? (
        <p className="mt-1 text-refused">Failed: {run.error}</p>
      ) : (
        <p className="num mt-1 flex flex-wrap gap-x-3 gap-y-1 text-ink-2">
          <span>{formatUsd(run.usage?.cost_usd ?? 0)}</span>
          <span aria-hidden="true" className="text-rule-2">·</span>
          <span>{formatDuration(run.wallSeconds)}</span>
          <span aria-hidden="true" className="text-rule-2">·</span>
          <span>{plural(run.findingIds.length, "finding")}</span>
          <span aria-hidden="true" className="text-rule-2">·</span>
          {contribution && contribution.newSupported > 0 ? (
            <span className="font-medium text-supported">+{formatInt(contribution.newSupported)} new supported</span>
          ) : contribution && contribution.pending > 0 ? (
            <span className="text-ink-3">evidence still being checked</span>
          ) : (
            <span className="text-ink-3">no new supported items</span>
          )}
        </p>
      )}
    </div>
  );
}
