"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import type { Excerpts } from "@/lib/contract";
import type { CorpusLayout } from "@/lib/corpus";
import { countByStatus, itemsOf, type InvestigationState } from "@/lib/investigation";
import { Activity } from "./Activity";
import { EvidenceView } from "./EvidenceView";
import { Findings } from "./Findings";
import { Overview } from "./Overview";
import { ReportView } from "./ReportView";

export type Downloads = { receipt: string | null; signature: string | null; signatureKey: string | null };
export type Truth = { key: string; unit: string; found: number; of: number; wrong: number; missed: string[] | null };

export type WorkspaceProps = {
  state: InvestigationState;
  layout: CorpusLayout;
  excerpts: Excerpts | null;
  assumptions: string[] | null;
  title: string;
  mode: "replay" | "live";
  downloads: Downloads;
  truth?: Truth | null;
};

const VIEWS = [
  { id: "overview", label: "Overview" },
  { id: "findings", label: "Findings" },
  { id: "evidence", label: "Evidence map" },
  { id: "activity", label: "Activity" },
  { id: "report", label: "Report" },
] as const;
type View = (typeof VIEWS)[number]["id"];

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function currentView(): View {
  const h = window.location.hash.slice(1);
  return (VIEWS.find((v) => v.id === h)?.id ?? "overview") as View;
}

/** One investigation, five views. Replays and live runs share it: every view is derived from the same folded journal. */
export function Workspace(props: WorkspaceProps) {
  const view = useSyncExternalStore(subscribe, currentView, () => "overview" as View);
  const [selected, setSelected] = useState<string | null>(null);
  const items = useMemo(() => itemsOf(props.state), [props.state]);
  const counts = useMemo(() => countByStatus(items), [items]);

  function go(v: View) {
    window.history.replaceState(null, "", `#${v}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }

  function open(key: string) {
    setSelected(key);
    go("findings");
  }

  return (
    <div>
      <div role="tablist" aria-label="Investigation views" className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0 print:hidden">
        {VIEWS.map((v) => {
          const active = v.id === view;
          const badge = v.id === "findings" ? counts.supported + counts.unresolved : null;
          return (
            <button
              key={v.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => go(v.id)}
              className={`relative -mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm transition-colors ${
                active ? "border-fg text-fg" : "border-transparent text-fg-3 hover:text-fg"
              }`}
            >
              {v.label}
              {badge ? <span className="num rounded-full bg-surface-2 px-1.5 text-[11px] text-fg-2">{badge}</span> : null}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" className="pt-6">
        {view === "overview" ? <Overview {...props} items={items} counts={counts} onOpen={open} onGo={go} /> : null}
        {view === "findings" ? <Findings {...props} items={items} counts={counts} selected={selected} onSelect={setSelected} /> : null}
        {view === "evidence" ? <EvidenceView {...props} items={items} onOpen={open} /> : null}
        {view === "activity" ? <Activity {...props} /> : null}
        {view === "report" ? <ReportView {...props} items={items} /> : null}
      </div>
    </div>
  );
}
