"use client";

import { useMemo } from "react";
import type { Excerpts } from "@/lib/contract";
import { locationLabel, type CorpusLayout } from "@/lib/corpus";
import { CONTEXT_WINDOW, arcPath, farthestSupported, placeItems, windowBoundaries, type Placed } from "@/lib/evidence-geometry";
import { formatInt, formatTokens, plural } from "@/lib/format";
import { countByStatus, type Item } from "@/lib/investigation";
import { STATUS, STATUS_ORDER, TASK } from "@/lib/vocabulary";
import { StatusSwatch } from "@/components/ui/StatusSwatch";
import { useElementWidth } from "@/lib/use-element-width";

const STRIP = 14;
const BELOW = 50;
const MARK_STEP = 12;

type Props = {
  items: Item[];
  layout: CorpusLayout;
  excerpts: Excerpts | null;
  task: "contradictions" | "change_impact";
  activeKey: string | null;
  onActivate: (key: string | null) => void;
  onOpen: (key: string) => void;
};

export function EvidenceMap({ items, layout, excerpts, task, activeKey, onActivate, onOpen }: Props) {
  const [ref, width] = useElementWidth<HTMLDivElement>(1000, 280);
  const placed = useMemo(() => {
    const maxArc = Math.round(Math.min(210, Math.max(80, width * 0.2)));
    return { maxArc, list: placeItems(items, layout, excerpts, width, maxArc) };
  }, [items, layout, excerpts, width]);
  const hasArcs = placed.list.some((p) => p.kind === "arc");
  const arcSpace = hasArcs ? placed.maxArc : 16 + 6 * MARK_STEP;
  const base = arcSpace + 12;
  const height = base + STRIP + BELOW;
  const scale = width / Math.max(1, layout.tokens);
  const boundaries = windowBoundaries(layout.tokens);
  const counts = countByStatus(items);
  const active = placed.list.find((p) => p.item.key === activeKey) ?? null;

  return (
    <figure className="m-0">
      <figcaption className="mb-4 max-w-3xl text-[0.9375rem] leading-relaxed text-ink-2">
        <Caption items={items} layout={layout} excerpts={excerpts} task={task} />
      </figcaption>

      <div ref={ref} className="relative w-full select-none">
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block h-auto max-w-full overflow-visible"
          role="group"
          aria-label={`Evidence map of ${layout.name}: ${layout.documents.length} documents drawn to scale, ${plural(items.length, "finding")}`}
        >
          <Record layout={layout} scale={scale} base={base} boundaries={boundaries} width={width} />
          {placed.list.map((p) => (
            <Finding
              key={p.item.firstFinding}
              p={p}
              base={base}
              dimmed={activeKey !== null && activeKey !== p.item.key}
              active={activeKey === p.item.key}
              onActivate={onActivate}
              onOpen={onOpen}
            />
          ))}
        </svg>
        {active ? <Tip p={active} base={base} width={width} /> : null}
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-2" aria-label="Legend">
        {STATUS_ORDER.filter((s) => counts[s] > 0 || ["supported", "unsupported", "unresolved", "evidence_failed"].includes(s)).map((s) => (
          <li key={s} className="flex items-center gap-2">
            <StatusSwatch status={s} />
            <span>{STATUS[s].label}</span>
            <span className="num text-ink-3">{counts[s]}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function Caption({ items, layout, excerpts, task }: Pick<Props, "items" | "layout" | "excerpts" | "task">) {
  const supported = items.filter((i) => i.status === "supported");
  const unit = TASK[task].unit;
  const parts: string[] = [];
  if (task === "contradictions") {
    parts.push(`${plural(supported.length, `supported ${unit}`)}, drawn as arcs between the two passages; an arc's height grows with the distance between them.`);
    const far = farthestSupported(items, layout, excerpts);
    if (far !== null && far > 0) {
      parts.push(
        far > CONTEXT_WINDOW
          ? `The farthest pair is ${formatTokens(far)} tokens apart, ${(far / CONTEXT_WINDOW).toFixed(1)} times a 128K-token context window.`
          : `The farthest pair is ${formatInt(Math.round(far))} tokens apart.`,
      );
    }
  } else {
    const docs = new Set(supported.flatMap((i) => i.anchors.map((a) => a.doc))).size;
    parts.push(`${plural(supported.length, `supported ${unit}`)} across ${plural(docs, "document")}, marked where they sit in the record.`);
  }
  if (layout.tokens <= CONTEXT_WINDOW) {
    parts.push(`This record (${formatInt(layout.tokens)} tokens) would fit inside a single 128K-token window.`);
  }
  if (layout.approximate) parts.push("Positions are estimated from line counts.");
  return <>{parts.join(" ")}</>;
}

function Record({ layout, scale, base, boundaries, width }: { layout: CorpusLayout; scale: number; base: number; boundaries: number[]; width: number }) {
  const bracketEnd = Math.min(width, CONTEXT_WINDOW * scale);
  const bracketY = base + STRIP + 8;
  const labelInside = bracketEnd > 190;
  return (
    <g>
      {layout.documents.map((d) => {
        const x = d.start_token * scale;
        const w = d.tokens * scale;
        return (
          <rect key={d.path} x={x} y={base} width={Math.max(0.5, w >= 3 ? w - 1 : w)} height={STRIP} fill="var(--paper-3)">
            <title>{`${d.path} · ${formatInt(d.tokens)} tokens · ${formatInt(d.lines)} lines`}</title>
          </rect>
        );
      })}
      <line x1={0} x2={width} y1={base + STRIP + 0.5} y2={base + STRIP + 0.5} stroke="var(--ink)" strokeWidth={1} />
      {boundaries.map((t) => (
        <line
          key={t}
          x1={t * scale} x2={t * scale} y1={base - 6} y2={base + STRIP + 5}
          stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="1 2"
        />
      ))}
      {layout.tokens > CONTEXT_WINDOW ? (
        <g className="font-mono" fill="var(--ink-3)" fontSize={10.5}>
          <path d={`M0.5 ${bracketY} v5 H${bracketEnd - 0.5} v-5`} fill="none" stroke="var(--ink-2)" strokeWidth={1} />
          <text x={labelInside ? 4 : bracketEnd + 6} y={bracketY + (labelInside ? 18 : 8)} fill="var(--ink-2)">
            one 128K-token context window
          </text>
        </g>
      ) : null}
      <g className="font-mono" fill="var(--ink-3)" fontSize={10.5}>
        <text x={0} y={base + STRIP + BELOW - 4}>0</text>
        <text x={width} y={base + STRIP + BELOW - 4} textAnchor="end">{`${layout.tokens >= 1_000_000 ? formatTokens(layout.tokens) : formatInt(layout.tokens)} tokens`}</text>
      </g>
    </g>
  );
}

function ariaFor(p: Placed): string {
  const where = p.item.anchors.map(locationLabel).join(" and ");
  return `${STATUS[p.item.status].label}: ${p.item.claim}. ${where}. Open the evidence.`;
}

function Finding({
  p, base, dimmed, active, onActivate, onOpen,
}: { p: Placed; base: number; dimmed: boolean; active: boolean; onActivate: (k: string | null) => void; onOpen: (k: string) => void }) {
  const s = STATUS[p.item.status];
  const stroke = {
    stroke: s.color,
    strokeWidth: s.width + (active ? 1.25 : 0),
    strokeDasharray: s.dash,
    strokeLinecap: s.linecap,
    opacity: dimmed ? s.opacity * 0.22 : s.opacity,
    fill: "none",
    style: { transition: "stroke 400ms, stroke-width 200ms, opacity 200ms" },
  } as const;
  const handlers = {
    role: "button",
    tabIndex: 0,
    "aria-label": ariaFor(p),
    className: "cursor-pointer outline-none",
    onMouseEnter: () => onActivate(p.item.key),
    onMouseLeave: () => onActivate(null),
    onFocus: () => onActivate(p.item.key),
    onBlur: () => onActivate(null),
    onClick: () => onOpen(p.item.key),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onOpen(p.item.key);
      }
    },
  };

  if (p.kind === "arc") {
    const d = arcPath(p.x1, p.x2, base, p.height);
    return (
      <g {...handlers}>
        <path d={d} stroke="transparent" strokeWidth={14} fill="none" pointerEvents="stroke" />
        {active ? <path d={d} stroke="var(--ink)" strokeWidth={s.width + 5} fill="none" opacity={0.12} /> : null}
        <path d={d} className="animate-rise" {...stroke} />
        <circle cx={p.x1} cy={base} r={active ? 2.5 : 1.75} fill={s.color} opacity={stroke.opacity} />
        <circle cx={p.x2} cy={base} r={active ? 2.5 : 1.75} fill={s.color} opacity={stroke.opacity} />
      </g>
    );
  }

  const top = base - 16 - p.level * MARK_STEP;
  return (
    <g {...handlers}>
      <rect x={p.x - 6} y={top - 6} width={12} height={base - top + 6} fill="transparent" />
      <g className="animate-rise">
        <line x1={p.x} x2={p.x} y1={base} y2={top} {...stroke} />
        <MarkHead status={p.item.status} x={p.x} y={top} color={s.color} opacity={stroke.opacity} />
      </g>
    </g>
  );
}

function MarkHead({ status, x, y, color, opacity }: { status: Item["status"]; x: number; y: number; color: string; opacity: number }) {
  switch (status) {
    case "supported":
      return <rect x={x - 3.5} y={y - 3.5} width={7} height={7} fill={color} opacity={opacity} />;
    case "unsupported":
      return <rect x={x - 3.5} y={y - 3.5} width={7} height={7} fill="var(--paper)" stroke={color} strokeWidth={1.5} opacity={opacity} />;
    case "unresolved":
      return <circle cx={x} cy={y} r={3.5} fill="var(--paper)" stroke={color} strokeWidth={1.5} opacity={opacity} />;
    case "evidence_failed":
      return <path d={`M${x - 3} ${y - 3} l6 6 m0 -6 l-6 6`} stroke={color} strokeWidth={1.25} opacity={opacity} />;
    default:
      return <circle cx={x} cy={y} r={2.5} fill="var(--paper)" stroke={color} strokeWidth={1} opacity={opacity} />;
  }
}

function Tip({ p, base, width }: { p: Placed; base: number; width: number }) {
  const x = p.kind === "arc" ? (p.x1 + p.x2) / 2 : p.x;
  const y = p.kind === "arc" ? base - p.height - 8 : base - 24 - p.level * MARK_STEP;
  const half = Math.min(160, width / 2);
  return (
    <div
      className="pointer-events-none absolute z-10 w-[20rem] max-w-[calc(100vw-2rem)] border border-rule-2 bg-paper px-3 py-2 text-sm"
      style={{ left: Math.min(Math.max(x, half), width - half), top: Math.max(0, y), transform: "translate(-50%, -100%)" }}
      aria-hidden="true"
    >
      <p className="flex items-center gap-2 text-xs text-ink-2">
        <StatusSwatch status={p.item.status} width={20} />
        {STATUS[p.item.status].label}
        {p.item.item ? <span className="font-mono text-ink-3">{p.item.item}</span> : null}
      </p>
      <p className="mt-1 line-clamp-3 text-ink">{p.item.claim}</p>
      <p className="mt-1 font-mono text-[11px] text-ink-3">{p.item.anchors.map(locationLabel).join("  ↔  ")}</p>
    </div>
  );
}
