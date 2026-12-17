import type { Excerpts } from "@/lib/contract";
import type { CorpusLayout } from "@/lib/corpus";
import { arcPath, placeItems } from "@/lib/evidence-geometry";
import type { Item } from "@/lib/investigation";
import { STATUS } from "@/lib/vocabulary";

/** A static miniature of a recorded investigation's evidence map, rendered at build time. */
export function MiniMap({ items, layout, excerpts, width = 440, height = 120 }: { items: Item[]; layout: CorpusLayout; excerpts: Excerpts; width?: number; height?: number }) {
  const base = height - 16;
  const placed = placeItems(items, layout, excerpts, width, base - 8);
  const scale = width / Math.max(1, layout.tokens);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label={`${items.length} findings drawn across the record`}>
      {layout.documents.map((d, i) => (
        <rect key={d.path} x={d.start_token * scale} y={base + 5} width={Math.max(1, d.tokens * scale - 1)} height={6} rx={1.5} fill={i % 2 ? "var(--line-strong)" : "var(--line)"} />
      ))}
      {placed.map((p) => {
        const s = STATUS[p.item.status];
        return p.kind === "arc" ? (
          <path key={p.item.key} d={arcPath(p.x1, p.x2, base, p.height * 0.9)} fill="none" stroke={s.color} strokeWidth={s.width * 0.75} strokeDasharray={s.dash} opacity={s.opacity * 0.9} />
        ) : (
          <line key={p.item.key} x1={p.x} x2={p.x} y1={base} y2={base - 10 - p.level * 8} stroke={s.color} strokeWidth={1.25} opacity={s.opacity} />
        );
      })}
    </svg>
  );
}
