"use client";

import { useMemo, useState } from "react";
import { CONTEXT_WINDOW, arcPath, farthestSupported, placeItems, windowBoundaries, type Placed } from "@/lib/evidence-geometry";
import { formatInt, formatTokens } from "@/lib/format";
import type { Item } from "@/lib/investigation";
import { useElementWidth } from "@/lib/use-element-width";
import { STATUS } from "@/lib/vocabulary";
import type { WorkspaceProps } from "./Workspace";

type Props = WorkspaceProps & { items: Item[]; onOpen: (key: string) => void };

const H = 240;
const BASE = 196;

/** The whole record as one line, every finding at its true position. Two-passage findings are arcs: the farther apart
 * the passages, the higher the arc. Ticks mark where 128K-token windows would cut the record. */
export function EvidenceView({ items, layout, excerpts, onOpen }: Props) {
  const [ref, width] = useElementWidth<HTMLDivElement>(960, 280);
  const [windows, setWindows] = useState(true);
  const [hover, setHover] = useState<Placed | null>(null);
  const placed = useMemo(() => placeItems(items, layout, excerpts, width, BASE - 24), [items, layout, excerpts, width]);
  const far = farthestSupported(items, layout, excerpts);
  const beyond = placed.filter((p) => p.kind === "arc" && p.item.status === "supported" && p.distance > CONTEXT_WINDOW).length;
  const scale = width / Math.max(1, layout.tokens);

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Fact label="Record" value={`${formatTokens(layout.tokens)} tokens`} hint={`${formatInt(layout.documents.length)} documents${layout.approximate ? " · positions estimated" : ""}`} />
        <Fact label="Farthest supported pair" value={far !== null ? `${formatTokens(far)} tokens apart` : "—"} hint="distance between its two passages" />
        <Fact label="Beyond a 128K window" value={formatInt(beyond)} hint="supported pairs no single window could hold" />
      </div>

      <div className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-fg-2" aria-label="Legend">
            {(["supported", "unresolved", "unsupported", "evidence_failed"] as const).map((s) => (
              <li key={s} className="flex items-center gap-1.5">
                <svg width="18" height="6" aria-hidden="true"><line x1="0" y1="3" x2="18" y2="3" stroke={STATUS[s].color} strokeWidth="2" strokeDasharray={STATUS[s].dash} /></svg>
                {STATUS[s].label}
              </li>
            ))}
          </ul>
          <label className="flex items-center gap-2 text-[12px] text-fg-2">
            <input type="checkbox" checked={windows} onChange={(e) => setWindows(e.target.checked)} className="accent-(--accent)" />
            Show 128K windows
          </label>
        </div>
        <div ref={ref} className="relative mt-4">
          <svg width={width} height={H} role="img" aria-label={`Evidence map of ${items.length} findings across the record`} className="block overflow-visible">
            {layout.documents.map((d, i) => (
              <rect key={d.path} x={d.start_token * scale} y={BASE + 6} width={Math.max(1, d.tokens * scale - 1)} height={10} rx={2}
                fill={i % 2 ? "var(--line-strong)" : "var(--line)"}><title>{d.path}</title></rect>
            ))}
            {windows ? windowBoundaries(layout.tokens).map((t) => <line key={t} x1={t * scale} x2={t * scale} y1={BASE + 2} y2={BASE + 20} stroke="var(--fg-3)" strokeWidth="1" opacity="0.5" />) : null}
            {placed.map((p) => {
              const s = STATUS[p.item.status];
              const active = hover?.item.key === p.item.key;
              const common = { stroke: s.color, strokeWidth: active ? s.width + 1.5 : s.width, strokeDasharray: s.dash, strokeLinecap: s.linecap, opacity: hover && !active ? 0.25 : s.opacity };
              const handlers = { onMouseEnter: () => setHover(p), onMouseLeave: () => setHover(null), onClick: () => onOpen(p.item.key), style: { cursor: "pointer" } as const };
              return p.kind === "arc" ? (
                <g key={p.item.key} {...handlers}>
                  <path d={arcPath(p.x1, p.x2, BASE, p.height)} fill="none" stroke="transparent" strokeWidth={10} />
                  <path d={arcPath(p.x1, p.x2, BASE, p.height)} fill="none" {...common} />
                </g>
              ) : (
                <g key={p.item.key} {...handlers}>
                  <line x1={p.x} x2={p.x} y1={BASE} y2={BASE - 14 - p.level * 12} {...common} />
                  <circle cx={p.x} cy={BASE - 14 - p.level * 12} r={3} fill={s.color} opacity={common.opacity} />
                </g>
              );
            })}
          </svg>
          {hover ? (
            <div className="pointer-events-none absolute left-0 right-0 top-0 rounded-lg border border-line bg-surface/95 p-3 text-[13px] shadow-sm backdrop-blur sm:right-auto sm:max-w-md">
              <p className="font-medium" style={{ color: STATUS[hover.item.status].color }}>{STATUS[hover.item.status].label}</p>
              <p className="mt-1 line-clamp-3 leading-snug">{hover.item.claim}</p>
              {hover.kind === "arc" ? <p className="mt-1 font-mono text-[11px] text-fg-3">{formatTokens(hover.distance)} tokens apart · click to open</p> : null}
            </div>
          ) : null}
        </div>
        <p className="mt-3 text-[12px] text-fg-3">
          The bar is the record, one segment per document. Select an arc or mark to open the finding.
        </p>
      </div>
    </div>
  );
}

function Fact({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="card p-4">
      <p className="text-[12px] text-fg-3">{label}</p>
      <p className="num mt-1 text-[18px] font-medium tracking-tight">{value}</p>
      <p className="mt-1 text-[12px] text-fg-3">{hint}</p>
    </div>
  );
}
