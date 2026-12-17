"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import type { FindingStatus } from "@/lib/contract";
import { formatInt } from "@/lib/format";
import type { Item } from "@/lib/investigation";
import { useReviews } from "@/lib/local";
import { STATUS, STATUS_ORDER } from "@/lib/vocabulary";
import { StatusChip } from "@/components/ui/Status";
import { FindingDetail } from "./FindingDetail";
import type { WorkspaceProps } from "./Workspace";

type Props = WorkspaceProps & {
  items: Item[];
  counts: Record<FindingStatus, number>;
  selected: string | null;
  onSelect: (key: string | null) => void;
};

const FILTERS: { id: string; label: string; match: (s: FindingStatus) => boolean }[] = [
  { id: "all", label: "All", match: () => true },
  { id: "supported", label: STATUS.supported.label, match: (s) => s === "supported" },
  { id: "review", label: STATUS.unresolved.label, match: (s) => s === "unresolved" },
  { id: "rejected", label: "Rejected", match: (s) => s === "unsupported" || s === "evidence_failed" },
  { id: "open", label: "In progress", match: (s) => s === "proposed" || s === "evidence_verified" },
];

function subscribeWide(onChange: () => void) {
  const m = window.matchMedia("(min-width: 1024px)");
  m.addEventListener("change", onChange);
  return () => m.removeEventListener("change", onChange);
}

const REVIEW_MARK = { accepted: "Accepted", rejected: "Rejected by you", follow_up: "Follow up" } as const;

export function Findings(props: Props) {
  const { items, selected, onSelect, state } = props;
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const reviews = useReviews(state.id);
  const shown = useMemo(() => {
    const f = FILTERS.find((x) => x.id === filter)!;
    const q = query.trim().toLowerCase();
    return items
      .filter((i) => f.match(i.status) && (!q || i.claim.toLowerCase().includes(q) || i.anchors.some((a) => a.doc.toLowerCase().includes(q))))
      .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.firstSeq - b.firstSeq);
  }, [items, filter, query]);
  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia("(min-width: 1024px)").matches, () => false);
  // on a wide screen the detail pane is visible anyway, so open the first finding worth reading
  const fallback = wide ? shown.find((i) => i.status === "supported" || i.status === "unresolved") ?? shown[0] ?? null : null;
  const current = items.find((i) => i.key === selected) ?? fallback;
  const position = current ? shown.findIndex((i) => i.key === current.key) : -1;
  const step = (d: number) => {
    const next = shown[position + d];
    if (next) onSelect(next.key);
  };

  if (items.length === 0) {
    return <p className="card p-6 text-fg-2">No findings yet. They appear here as soon as a reading reports them and their quotes are checked.</p>;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <div className={selected ? "hidden lg:block" : ""}>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter findings">
          {FILTERS.map((f) => {
            const n = items.filter((i) => f.match(i.status)).length;
            if (f.id !== "all" && n === 0) return null;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`chip h-7 px-2.5 text-[12px] ${filter === f.id ? "border-fg bg-fg text-bg" : "hover:border-fg-3"}`}
              >
                {f.label} <span className="num opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
        <label className="mt-3 block">
          <span className="sr-only">Search findings</span>
          <input className="field h-9 py-1.5" placeholder="Search claims or documents" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <ul className="mt-3 max-h-[70vh] divide-y divide-line overflow-y-auto rounded-xl border border-line bg-surface">
          {shown.map((i) => {
            const r = reviews[i.key];
            return (
              <li key={i.key}>
                <button
                  type="button"
                  onClick={() => onSelect(i.key)}
                  aria-current={i.key === current?.key}
                  className={`block w-full px-4 py-3 text-left transition-colors hover:bg-surface-2 ${i.key === current?.key ? "bg-surface-2" : ""}`}
                >
                  <span className="flex flex-wrap items-center gap-1.5">
                    <StatusChip status={i.status} />
                    {r ? <span className="chip">{REVIEW_MARK[r.decision]}</span> : null}
                  </span>
                  <span className="mt-2 line-clamp-3 block text-[14px] leading-snug">{i.claim}</span>
                  <span className="mt-1.5 block truncate font-mono text-[11px] text-fg-3">
                    {i.anchors.map((a) => `${a.doc}:${a.line_start}`).join("  ↔  ")}
                  </span>
                </button>
              </li>
            );
          })}
          {shown.length === 0 ? <li className="px-4 py-6 text-[13px] text-fg-3">Nothing matches.</li> : null}
        </ul>
        <p className="mt-2 text-[12px] text-fg-3">{formatInt(shown.length)} of {formatInt(items.length)} shown</p>
      </div>
      <div>
        {current ? (
          <>
            <div className="mb-3 flex items-center justify-end gap-2 text-[12px] text-fg-3">
              {position >= 0 ? <span className="num">{position + 1} of {shown.length}</span> : null}
              <button type="button" className="btn btn-sm" disabled={position <= 0} onClick={() => step(-1)} aria-label="Previous finding">←</button>
              <button type="button" className="btn btn-sm" disabled={position < 0 || position >= shown.length - 1} onClick={() => step(1)} aria-label="Next finding">→</button>
            </div>
            <FindingDetail key={current.key} {...props} item={current} onBack={() => onSelect(null)} />
          </>
        ) : (
          <div className="card hidden h-full min-h-60 items-center justify-center p-6 text-center text-fg-3 lg:flex">
            Select a finding to see its passages, the checks and the judgement.
          </div>
        )}
      </div>
    </div>
  );
}
