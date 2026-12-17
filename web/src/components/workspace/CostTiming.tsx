import { formatDuration, formatInt, formatUsd } from "@/lib/format";
import type { InvestigationState } from "@/lib/investigation";

/** Cost and timing exactly as the journal records them; mirrors the report's usage and timing blocks. */
export function CostTiming({ state }: { state: InvestigationState }) {
  const since = (t: number | null) => (t === null ? null : Math.round((t - state.t0) * 10) / 10);
  const u = state.usage;
  return (
    <div className="text-sm">
      <div className="flex items-baseline justify-between gap-4">
        <p className="num font-serif text-[2.25rem] leading-none">{formatUsd(u.cost_usd)}</p>
        <p className="text-ink-3">
          {formatInt(u.calls)} model call{u.calls === 1 ? "" : "s"} · budget {formatUsd(state.spec.budget_usd)}
        </p>
      </div>
      <dl className="mt-4 grid grid-cols-3 border-y border-rule">
        <Cell label="Input tokens" value={formatInt(u.input_tokens)} />
        <Cell label="of which cached" value={formatInt(u.cached_tokens)} />
        <Cell label="Output tokens" value={formatInt(u.output_tokens)} />
      </dl>
      <dl className="mt-4 divide-y divide-rule border-b border-rule">
        <Line label="To first information" value={formatDuration(since(state.firstInformationT))} />
        <Line label="To first supported finding" value={formatDuration(since(state.firstSupportedT))} />
        <Line label="To decision" value={formatDuration(since(state.concludedT))} />
      </dl>
    </div>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-r border-rule py-3 pr-2 last:border-r-0 [&:not(:first-child)]:pl-3">
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="num mt-1 font-mono text-[0.9375rem] text-ink">{value}</dd>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-ink-2">{label}</dt>
      <dd className="num font-mono text-ink">{value}</dd>
    </div>
  );
}
