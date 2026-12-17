"use client";

import { useState } from "react";
import type { FindingStatus } from "@/lib/contract";
import { locationLabel } from "@/lib/corpus";
import { formatInt } from "@/lib/format";
import { PENDING, type Item } from "@/lib/investigation";
import { STATUS, STATUS_ORDER } from "@/lib/vocabulary";
import { StatusLabel } from "@/components/ui/StatusSwatch";

type Filter = { id: string; label: string; match: (s: FindingStatus) => boolean; always?: boolean };

const FILTERS: Filter[] = [
  { id: "all", label: "All", match: () => true, always: true },
  { id: "supported", label: STATUS.supported.label, match: (s) => s === "supported", always: true },
  { id: "unresolved", label: STATUS.unresolved.label, match: (s) => s === "unresolved" },
  { id: "unsupported", label: STATUS.unsupported.label, match: (s) => s === "unsupported" },
  { id: "evidence_failed", label: STATUS.evidence_failed.label, match: (s) => s === "evidence_failed" },
  { id: "pending", label: "Being checked", match: (s) => PENDING.includes(s) },
];

type Props = {
  items: Item[];
  activeKey: string | null;
  onActivate: (key: string | null) => void;
  onOpen: (key: string) => void;
};

export function FindingsList({ items, activeKey, onActivate, onOpen }: Props) {
  const [filterId, setFilterId] = useState("all");
  const counts = new Map(FILTERS.map((f) => [f.id, items.filter((i) => f.match(i.status)).length]));
  const visibleFilters = FILTERS.filter((f) => f.always || (counts.get(f.id) ?? 0) > 0 || f.id === filterId);
  const filter = FILTERS.find((f) => f.id === filterId) ?? FILTERS[0]!;
  const shown = items
    .filter((i) => filter.match(i.status))
    .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.firstSeq - b.firstSeq);

  return (
    <div>
      <div role="group" aria-label="Filter findings by status" className="mb-3 flex flex-wrap gap-x-1 gap-y-2">
        {visibleFilters.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={f.id === filterId}
            onClick={() => setFilterId(f.id)}
            className={`border px-2.5 py-1 text-sm transition-colors ${
              f.id === filterId ? "border-ink bg-ink text-paper" : "border-rule text-ink-2 hover:border-rule-2 hover:text-ink"
            }`}
          >
            {f.label} <span className="num ml-1 opacity-70">{formatInt(counts.get(f.id) ?? 0)}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="border-t border-rule py-6 text-ink-3">
          {items.length === 0 ? "Nothing has been found at this point in the investigation." : "No findings with this status."}
        </p>
      ) : (
        <ul className="border-t border-rule">
          {shown.map((i) => (
            <li key={i.key} className="border-b border-rule">
              <button
                type="button"
                onClick={() => onOpen(i.key)}
                onMouseEnter={() => onActivate(i.key)}
                onMouseLeave={() => onActivate(null)}
                onFocus={() => onActivate(i.key)}
                onBlur={() => onActivate(null)}
                className={`grid w-full gap-x-4 gap-y-1 px-1 py-3 text-left transition-colors sm:grid-cols-[9.5rem_minmax(0,1fr)_auto] ${
                  activeKey === i.key ? "bg-paper-2" : "hover:bg-paper-2"
                }`}
              >
                <StatusLabel status={i.status} className="text-sm text-ink-2" />
                <span className="min-w-0">
                  <span className="block text-ink">{i.claim}</span>
                  <span className="mt-1 block break-words font-mono text-xs text-ink-3">{i.anchors.map(locationLabel).join("  ↔  ")}</span>
                </span>
                <span className="text-xs text-ink-3 sm:text-right">
                  {i.item ? <span className="font-mono">{i.item}</span> : null}
                  {i.foundBy.length > 0 ? <span className="block">{i.foundBy.join(" · ")}</span> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
