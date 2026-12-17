"use client";

import { useId } from "react";
import type { Estimate, Policy } from "@/lib/contract";
import { formatDecimal, formatInt, plural } from "@/lib/format";
import type { AssessmentEntry } from "@/lib/investigation";
import { useElementWidth } from "@/lib/use-element-width";
import { describeEstimator } from "@/lib/vocabulary";
import { Assumptions } from "@/components/ui/Assumptions";

type Props = {
  assessment: AssessmentEntry | null;
  policy: Policy;
  unresolved: number;
  documents: { total: number; withSupported: number; neverCited: number };
  assumptions: readonly string[] | null;
};

const BAR = 12;

function allowed(e: Estimate, policy: Policy): number {
  return Math.max(1, policy.thresholds.tolerance * e.estimate);
}

export function CoveragePanel({ assessment, policy, unresolved, documents, assumptions }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [ref, width] = useElementWidth<HTMLDivElement>(420, 200);
  const supported = assessment?.supported_items ?? 0;
  const estimates = assessment?.estimates ?? [];
  const max = Math.max(1, supported + unresolved, ...estimates.flatMap((e) => [e.ci95[1], e.observed + allowed(e, policy)])) * 1.06;
  const x = (v: number) => (v / max) * width;
  const widest = estimates.reduce<Estimate | null>((a, e) => (a === null || e.remaining_upper > a.remaining_upper ? e : a), null);

  return (
    <div>
      <p className="text-[1.0625rem] font-medium text-ink">
        {widest
          ? `Up to ${formatInt(Math.round(widest.remaining_upper))} more may remain unfound`
          : "Not enough runs to estimate what remains"}
      </p>
      <p className="mt-1 text-sm text-ink-3">
        {widest
          ? `The upper end of the 95% interval, from the more cautious of ${plural(estimates.length, "estimator")}. Only supported items are counted.`
          : "An estimate needs at least two independent investigations of the record."}
      </p>

      <div ref={ref} className="mt-5 space-y-5">
        <Lane label="Supported items" value={formatInt(supported)}>
          <svg width={width} height={BAR} className="block h-auto max-w-full" aria-hidden="true">
            <line x1={0} x2={width} y1={BAR / 2} y2={BAR / 2} stroke="var(--rule)" />
            <rect x={0} y={1} width={x(supported)} height={BAR - 2} fill="var(--supported)" />
          </svg>
        </Lane>

        {estimates.map((e, i) => {
          const hatch = `hatch-${uid}-${i}`;
          const limit = e.observed + allowed(e, policy);
          const lo = Math.max(e.ci95[0], e.observed);
          const over = e.remaining_upper > allowed(e, policy);
          return (
            <Lane
              key={e.method}
              label={describeEstimator(e.method)}
              value={`${formatDecimal(e.estimate)} (95%: ${formatDecimal(e.ci95[0])}–${formatDecimal(e.ci95[1])})`}
              note={
                <>
                  Up to {formatInt(Math.round(e.remaining_upper))} may remain unfound; the policy allows {formatInt(Math.round(allowed(e, policy)))}.{" "}
                  <span className={over ? "text-refused" : "text-supported"}>{over ? "Over the limit." : "Within the limit."}</span>
                </>
              }
            >
              <svg width={width} height={BAR + 8} className="block h-auto max-w-full" aria-hidden="true">
                <defs>
                  <pattern id={hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <line x1="0" y1="0" x2="0" y2="5" stroke="var(--estimated)" strokeWidth="1.6" />
                  </pattern>
                </defs>
                <line x1={0} x2={width} y1={4 + BAR / 2} y2={4 + BAR / 2} stroke="var(--rule)" />
                <rect x={0} y={4 + 3} width={x(e.observed)} height={BAR - 6} fill="var(--rule-2)" />
                <rect
                  x={x(lo)} y={5} width={Math.max(2, x(e.ci95[1]) - x(lo))} height={BAR - 2}
                  fill={`url(#${hatch})`} stroke="var(--estimated)" strokeWidth={1}
                />
                <line x1={x(e.estimate)} x2={x(e.estimate)} y1={2} y2={BAR + 6} stroke="var(--estimated)" strokeWidth={2} />
                <line x1={x(limit)} x2={x(limit)} y1={0} y2={BAR + 8} stroke="var(--ink)" strokeWidth={1} strokeDasharray="2 2" />
              </svg>
            </Lane>
          );
        })}

        <Lane label="Unresolved" value={formatInt(unresolved)} note="Neither established nor refuted. Never counted in an estimate.">
          <svg width={width} height={BAR} className="block h-auto max-w-full" aria-hidden="true">
            <line x1={0} x2={width} y1={BAR / 2} y2={BAR / 2} stroke="var(--rule)" />
            {unresolved > 0 ? (
              <line x1={2} x2={Math.max(2, x(unresolved))} y1={BAR / 2} y2={BAR / 2} stroke="var(--unresolved)" strokeWidth={3} strokeDasharray="0.1 5" strokeLinecap="round" />
            ) : null}
          </svg>
        </Lane>
      </div>

      {estimates.length > 0 ? (
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-3" aria-label="Chart key">
          <li className="flex items-center gap-1.5"><Key kind="band" /> 95% interval of the total</li>
          <li className="flex items-center gap-1.5"><Key kind="estimate" /> point estimate</li>
          <li className="flex items-center gap-1.5"><Key kind="limit" /> most the policy allows</li>
        </ul>
      ) : null}

      <p className="mt-5 text-sm text-ink-2">
        {formatInt(documents.withSupported)} of {plural(documents.total, "document")} hold a supported finding;{" "}
        {formatInt(documents.neverCited)} {documents.neverCited === 1 ? "was" : "were"} never cited by any finding.
      </p>

      <Assumptions items={assumptions} className="mt-5" />
    </div>
  );
}

function Lane({ label, value, note, children }: { label: string; value: string; note?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-ink-2">{label}</span>
        <span className="num font-mono text-[0.8125rem] text-ink">{value}</span>
      </div>
      {children}
      {note ? <p className="mt-1.5 text-xs leading-relaxed text-ink-3">{note}</p> : null}
    </div>
  );
}

function Key({ kind }: { kind: "band" | "estimate" | "limit" }) {
  return (
    <svg width="18" height="10" viewBox="0 0 18 10" aria-hidden="true">
      {kind === "band" ? (
        <>
          <defs>
            <pattern id="key-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="4" stroke="var(--estimated)" strokeWidth="1.4" />
            </pattern>
          </defs>
          <rect x="0.5" y="1.5" width="17" height="7" fill="url(#key-hatch)" stroke="var(--estimated)" />
        </>
      ) : kind === "estimate" ? (
        <line x1="9" x2="9" y1="0" y2="10" stroke="var(--estimated)" strokeWidth="2" />
      ) : (
        <line x1="9" x2="9" y1="0" y2="10" stroke="var(--ink)" strokeDasharray="2 2" />
      )}
    </svg>
  );
}
