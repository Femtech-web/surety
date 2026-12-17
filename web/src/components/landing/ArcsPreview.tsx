import type { Excerpts } from "@/lib/contract";
import type { CorpusLayout } from "@/lib/corpus";
import { arcPath, placeItems, windowBoundaries } from "@/lib/evidence-geometry";
import type { Item } from "@/lib/investigation";
import { STATUS } from "@/lib/vocabulary";

const W = 560;
const ARC = 96;
const BASE = ARC + 8;

/** A static, server-rendered miniature of the evidence map. */
export function ArcsPreview({ items, layout, excerpts }: { items: Item[]; layout: CorpusLayout; excerpts: Excerpts | null }) {
  const placed = placeItems(items, layout, excerpts, W, ARC);
  const scale = W / Math.max(1, layout.tokens);
  return (
    <svg viewBox={`0 0 ${W} ${BASE + 12}`} className="block h-auto w-full" aria-hidden="true">
      {layout.documents.map((d) => (
        <rect key={d.path} x={d.start_token * scale} y={BASE} width={Math.max(0.5, d.tokens * scale - (d.tokens * scale >= 3 ? 1 : 0))} height={8} fill="var(--paper-3)" />
      ))}
      <line x1={0} x2={W} y1={BASE + 8.5} y2={BASE + 8.5} stroke="var(--ink)" />
      {windowBoundaries(layout.tokens).map((t) => (
        <line key={t} x1={t * scale} x2={t * scale} y1={BASE - 4} y2={BASE + 11} stroke="var(--ink-3)" strokeDasharray="1 2" />
      ))}
      {placed.map((p) => {
        const s = STATUS[p.item.status];
        const common = { stroke: s.color, strokeWidth: s.width * 0.85, strokeDasharray: s.dash, strokeLinecap: s.linecap, opacity: s.opacity, fill: "none" } as const;
        return p.kind === "arc" ? (
          <path key={p.item.key} d={arcPath(p.x1, p.x2, BASE, p.height)} {...common} />
        ) : (
          <line key={p.item.key} x1={p.x} x2={p.x} y1={BASE} y2={BASE - 12 - p.level * 9} {...common} />
        );
      })}
    </svg>
  );
}
