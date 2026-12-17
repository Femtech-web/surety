import { formatCount, formatDuration, formatInt, formatOffset, formatUsd } from "@/lib/format";
import { conditionsOf, explanationText, type InvestigationState } from "@/lib/investigation";
import { PHASE, describeRule } from "@/lib/vocabulary";

type Props = { state: InvestigationState; supported: number; unresolved: number };

export function VerdictPanel({ state, supported, unresolved }: Props) {
  const phase = PHASE[state.phase];
  const assessment = state.assessments.at(-1) ?? null;
  const runsAtAssessment = assessment ? state.runs.filter((r) => r.status === "completed" && (r.endedSeq ?? Infinity) < assessment.seq).length : 0;
  const conditions = assessment ? conditionsOf(assessment, state.policy, runsAtAssessment, unresolved) : [];
  const unmet = conditions.filter((c) => !c.met);
  const c = state.conclusion;
  const decision = c && "decision" in c ? c.decision : null;
  const widest = assessment?.estimates.reduce((m, e) => Math.max(m, e.remaining_upper), 0);
  const stoppedShort = state.phase === "refused" || state.phase === "escalated";

  return (
    <div className="grid gap-x-12 gap-y-8 grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div>
        <p className="display text-[clamp(2.75rem,6vw,4.25rem)]" style={{ color: phase.tone }}>
          {phase.label}
        </p>
        {decision ? (
          <p className="mt-3 text-sm text-ink-2">
            by rule <span className="font-mono text-ink">{decision.rule}</span>
            <span className="text-ink-3"> · {describeRule(decision.rule)}</span>
          </p>
        ) : null}
        <p className="mt-4 max-w-prose text-[1.0625rem] leading-relaxed text-ink">
          {decision ? explanationText(decision) : c && "reason" in c ? c.reason : phase.sentence}
        </p>
        {stoppedShort ? (
          <p className="mt-3 max-w-prose text-sm leading-relaxed text-ink-2">
            A refusal is a result, not an error. The findings below are still verified and usable; what is missing is evidence that
            the search was thorough enough to rely on them as complete. Each unmet condition says what would have to change.
          </p>
        ) : null}
        {c ? (
          <p className="num mt-3 font-mono text-xs text-ink-3">
            decided at event {c.seq}
            {state.concludedT !== null ? ` · ${formatOffset(state.concludedT - state.t0)} after the start` : ""}
          </p>
        ) : null}

        <dl className="mt-7 grid grid-cols-2 border-t border-rule sm:grid-cols-4">
          <Figure label="Supported findings" value={formatInt(supported)} />
          <Figure
            label="May remain unfound"
            value={widest === undefined || assessment?.estimates.length === 0 ? "—" : `≤ ${formatCount(widest)}`}
            note="95% upper bound"
            tone="var(--estimated)"
          />
          <Figure label="Cost" value={formatUsd(state.usage.cost_usd)} note={state.conclusion ? "total" : "so far"} />
          <Figure
            label="Time to decision"
            value={state.concludedT !== null ? formatDuration(Math.round((state.concludedT - state.t0) * 10) / 10) : "—"}
          />
        </dl>
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-4 border-b border-rule pb-2">
          <h3 className="text-sm font-medium text-ink">
            {stoppedShort ? `Unmet conditions (${unmet.length})` : "Conditions for certification"}
          </h3>
          <span className="font-mono text-xs text-ink-3">policy v{state.policy.version}</span>
        </div>
        {conditions.length === 0 ? (
          <p className="pt-3 text-sm text-ink-3">The conditions are assessed before each decision; none has been made yet.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {(stoppedShort ? [...unmet, ...conditions.filter((x) => x.met)] : conditions).map((x) => (
              <li key={x.name} className="grid grid-cols-[1.5rem_1fr] gap-x-2 py-2.5 text-sm">
                <span aria-hidden="true" className={`font-mono ${x.met ? "text-supported" : "text-refused"}`}>{x.met ? "✓" : "✕"}</span>
                <div>
                  <p className={x.met ? "text-ink" : "font-medium text-ink"}>
                    {x.name}
                    <span className="sr-only">{x.met ? ": met" : ": not met"}</span>
                  </p>
                  <p className="num mt-0.5 text-ink-3">{x.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {assessment ? (
          <p className="mt-2 font-mono text-xs text-ink-3">from the assessment at event {assessment.seq}</p>
        ) : null}
      </div>
    </div>
  );
}

function Figure({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: string }) {
  return (
    <div className="border-b border-rule py-3 pr-3 sm:border-b-0">
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="num mt-1 font-serif text-[1.75rem] leading-none" style={tone ? { color: tone } : undefined}>{value}</dd>
      {note ? <dd className="mt-1 text-xs text-ink-3">{note}</dd> : null}
    </div>
  );
}
