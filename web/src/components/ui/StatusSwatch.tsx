import type { FindingStatus } from "@/lib/contract";
import { STATUS } from "@/lib/vocabulary";

/** A short stroke drawn exactly as the status is drawn on the evidence map. */
export function StatusSwatch({ status, width = 28 }: { status: FindingStatus; width?: number }) {
  const s = STATUS[status];
  return (
    <svg width={width} height="10" viewBox={`0 0 ${width} 10`} aria-hidden="true" className="shrink-0 overflow-visible">
      <line
        x1="1" y1="5" x2={width - 1} y2="5"
        stroke={s.color} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinecap={s.linecap} opacity={s.opacity}
      />
    </svg>
  );
}

export function StatusLabel({ status, className = "" }: { status: FindingStatus; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <StatusSwatch status={status} />
      <span>{STATUS[status].label}</span>
    </span>
  );
}
