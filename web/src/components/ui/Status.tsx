import type { FindingStatus, Phase } from "@/lib/contract";
import { PHASE, STATUS } from "@/lib/vocabulary";

export function StatusChip({ status }: { status: FindingStatus }) {
  const s = STATUS[status];
  return (
    <span className="chip border-transparent" style={{ background: s.wash, color: s.color }} title={s.meaning}>
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ background: s.color }} />
      {s.label}
    </span>
  );
}

export function PhaseChip({ phase }: { phase: Phase }) {
  const p = PHASE[phase];
  return (
    <span className="chip border-transparent" style={{ background: p.wash, color: p.tone }}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${phase === "investigating" ? "animate-pulse" : ""}`} style={{ background: p.tone }} />
      {p.label}
    </span>
  );
}

export function Disclosure({ summary, children, className = "" }: { summary: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <details className={`group ${className}`}>
      <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] text-fg-2 hover:text-fg [&::-webkit-details-marker]:hidden">
        <svg viewBox="0 0 12 12" className="h-3 w-3 transition-transform group-open:rotate-90" aria-hidden="true">
          <path d="M4 2.5 L8 6 L4 9.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        {summary}
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

export function Stat({ label, value, tone, hint }: { label: string; value: React.ReactNode; tone?: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[12px] text-fg-3">{label}</p>
      <p className="num mt-1 text-[26px] font-medium leading-none tracking-tight" style={tone ? { color: tone } : undefined}>
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-[12px] leading-snug text-fg-3">{hint}</p> : null}
    </div>
  );
}
