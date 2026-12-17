import Link from "next/link";
import { layoutFromMap } from "@/lib/corpus";
import { formatCount, formatDecimal, formatDuration, formatInt, formatRecordedAt, formatUsd } from "@/lib/format";
import { explanationText, foldEvents, itemsOf } from "@/lib/investigation";
import type { Recording } from "@/lib/recordings";
import { PHASE, describeEstimator } from "@/lib/vocabulary";
import { Assumptions } from "@/components/ui/Assumptions";
import { ArcsPreview } from "./ArcsPreview";

/** The landing page leads with a real artifact: the recorded verdict of the first case in the index. */
export function LatestVerdict({ rec }: { rec: Recording }) {
  const { report } = rec;
  const state = foldEvents(rec.events);
  const items = state ? itemsOf(state) : [];
  const phase = PHASE[report.phase];
  const estimates = report.assessment?.estimates ?? [];
  const widest = estimates.reduce<(typeof estimates)[number] | null>((a, e) => (a === null || e.remaining_upper > a.remaining_upper ? e : a), null);
  const decision = report.decision.rule ? { rule: report.decision.rule, explanation: report.decision.explanation ?? "" } : null;

  return (
    <section aria-labelledby="latest-verdict" className="border border-rule-2 bg-paper">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-rule px-5 py-3">
        <h2 id="latest-verdict" className="label">Latest verdict</h2>
        <p className="text-xs text-ink-3">
          {report.recorded ? "Recorded" : "Run"} {formatRecordedAt(rec.recordedAt)}
        </p>
      </div>

      <div className="px-5 pb-5 pt-4">
        <p className="font-serif text-xl leading-tight text-ink">{report.title}</p>
        <p className="mt-1 text-sm text-ink-3">{report.summary}</p>

        <div className="mt-5">
          <ArcsPreview items={items} layout={layoutFromMap(rec.corpusMap)} excerpts={rec.excerpts} />
          <p className="mt-1 flex justify-between font-mono text-[10.5px] text-ink-3">
            <span>{report.corpus.name}</span>
            <span>{formatInt(rec.corpusMap.tokens)} tokens</span>
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="display text-[2.75rem]" style={{ color: phase.tone }}>{phase.label}</p>
          {decision ? <p className="font-mono text-sm text-ink-2">by rule {decision.rule}</p> : null}
        </div>
        <p className="mt-2 text-ink">{decision ? explanationText(decision) : report.decision.explanation ?? phase.sentence}</p>

        <dl className="mt-5 grid grid-cols-2 border-y border-rule sm:grid-cols-4">
          <Cell label="Supported findings" value={formatInt(report.counts.supported ?? 0)} />
          <Cell
            label="May remain unfound"
            value={widest ? `≤ ${formatCount(widest.remaining_upper)}` : "—"}
            tone="var(--estimated)"
            note={
              widest
                ? `estimated ${formatDecimal(Math.max(0, widest.estimate - widest.observed))}; 95% interval ${formatDecimal(Math.max(0, widest.ci95[0] - widest.observed))}–${formatDecimal(widest.remaining_upper)} (${describeEstimator(widest.method)})`
                : "no estimate"
            }
          />
          <Cell label="Cost" value={formatUsd(report.usage.cost_usd)} />
          <Cell label="Time to decision" value={formatDuration(report.timing.to_decision_s)} />
        </dl>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Link href={`/investigations/${rec.entry.slug}/`} className="btn btn-primary">
            Open the replay <span aria-hidden="true">→</span>
          </Link>
          <span className="font-mono text-xs text-ink-3">receipt {report.receipt.head.slice(0, 12)}…</span>
        </div>
        {widest ? <Assumptions items={report.assumptions} className="mt-5" /> : null}
      </div>
    </section>
  );
}

function Cell({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: string }) {
  return (
    <div className="border-b border-rule py-3 pr-3 sm:border-b-0 [&:nth-child(n+3)]:border-b-0">
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="num mt-1 font-serif text-[1.625rem] leading-none" style={tone ? { color: tone } : undefined}>{value}</dd>
      {note ? <dd className="mt-1.5 text-[11px] leading-snug text-ink-3">{note}</dd> : null}
    </div>
  );
}
