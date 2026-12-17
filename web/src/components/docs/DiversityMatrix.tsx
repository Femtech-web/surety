type Row = { label: string; kind: string; found: string[] };

/** Which planted contradictions each single read and each whole investigation found, from the recorded data. */
export function DiversityMatrix({ items, rows }: { items: string[]; rows: Row[] }) {
  const cell = 14;
  const labelW = 236;
  const missedByAllInvestigations = items.filter((p) => rows.filter((r) => r.kind === "investigation").some((r) => !r.found.includes(p)));
  return (
    <figure className="overflow-x-auto rounded-xl border border-line bg-surface p-4">
      <svg width={labelW + items.length * cell + 8} height={rows.length * cell + 40} role="img"
        aria-label="Matrix of which planted contradictions each reading and investigation found" className="font-mono">
        {items.map((p, j) => (
          <text key={p} x={labelW + j * cell + cell / 2} y={12} fontSize={8} textAnchor="middle" fill={missedByAllInvestigations.includes(p) ? "var(--bad)" : "var(--fg-3)"}>
            {p.replace("P", "").replace(/^0/, "")}
          </text>
        ))}
        {rows.map((r, i) => {
          const y = 22 + i * cell + (r.kind === "investigation" ? 8 : 0);
          return (
            <g key={r.label}>
              <text x={labelW - 8} y={y + cell - 4} fontSize={10} textAnchor="end" fill={r.kind === "investigation" ? "var(--fg)" : "var(--fg-2)"}>
                {r.label} · {r.found.length}
              </text>
              {items.map((p, j) => (
                <rect key={p} x={labelW + j * cell + 1} y={y + 1} width={cell - 2} height={cell - 2} rx={2}
                  fill={r.found.includes(p) ? (r.kind === "investigation" ? "var(--ok)" : "var(--fg-3)") : "var(--surface-2)"}
                  stroke={r.found.includes(p) ? "none" : "var(--line-strong)"} strokeWidth={0.5}>
                  <title>{`${r.label}: ${p} ${r.found.includes(p) ? "found" : "missed"}`}</title>
                </rect>
              ))}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-3 text-[12px] leading-relaxed text-fg-3">
        Columns are the 30 planted contradictions; filled cells were found. Grey rows are single whole-record reads (Experiment E); green rows are whole
        investigations. Red numbers were missed by at least one investigation.
      </figcaption>
    </figure>
  );
}
