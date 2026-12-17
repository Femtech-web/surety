"use client";

import { useMemo, useState } from "react";
import type { Excerpts } from "@/lib/contract";
import type { CorpusLayout } from "@/lib/corpus";
import { countByStatus, itemsOf, runContributions, unresolvedCount, type InvestigationState, type Item } from "@/lib/investigation";
import { Region } from "@/components/ui/Region";
import { CostTiming } from "./CostTiming";
import { CoveragePanel } from "./CoveragePanel";
import { DecisionTrail } from "./DecisionTrail";
import { EvidenceDrawer } from "./EvidenceDrawer";
import { EvidenceMap } from "./EvidenceMap";
import { FindingsList } from "./FindingsList";
import { ReceiptPanel } from "./ReceiptPanel";
import { VerdictPanel } from "./VerdictPanel";

export type WorkspaceProps = {
  state: InvestigationState;
  layout: CorpusLayout;
  excerpts: Excerpts | null;
  assumptions: readonly string[] | null;
  /** Total events in a recording; null while a live journal is still growing. */
  totalEvents: number | null;
  download: { href: string; filename: string } | null;
};

/** The investigation workspace. It renders one folded state, whether that state comes from a replay or a live stream. */
export function Workspace({ state, layout, excerpts, assumptions, totalEvents, download }: WorkspaceProps) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const items = useMemo(() => itemsOf(state), [state]);
  const contributions = useMemo(() => runContributions(state), [state]);
  const counts = countByStatus(items);
  const unresolved = unresolvedCount(state);
  const documents = useMemo(() => {
    const cited = new Set(items.flatMap((i) => i.anchors.map((a) => a.doc)));
    const supported = new Set(items.filter((i) => i.status === "supported").flatMap((i) => i.anchors.map((a) => a.doc)));
    return { total: state.manifest.documents, withSupported: supported.size, neverCited: Math.max(0, state.manifest.documents - cited.size) };
  }, [items, state.manifest.documents]);

  return (
    <div className="space-y-16">
      <Region id="verdict" label="Verdict" title="Is there enough evidence to stop?">
        <VerdictPanel state={state} supported={counts.supported} unresolved={unresolved} />
      </Region>

      <Region id="evidence-map" label="Evidence map" title="What did the investigation discover?">
        <EvidenceMap
          items={items}
          layout={layout}
          excerpts={excerpts}
          task={state.spec.kind}
          activeKey={activeKey ?? openKey}
          onActivate={setActiveKey}
          onOpen={setOpenKey}
        />
      </Region>

      <div className="grid grid-cols-1 gap-16 lg:grid-cols-12 lg:gap-12">
        <Region id="decisions" label="Decision trail" title="Why it continued, changed method, and stopped" className="lg:col-span-7">
          <DecisionTrail state={state} contributions={contributions} />
        </Region>
        <Region id="coverage" label="Coverage" title="What might it have missed?" className="lg:col-span-5">
          <CoveragePanel
            assessment={state.assessments.at(-1) ?? null}
            policy={state.policy}
            unresolved={unresolved}
            documents={documents}
            assumptions={assumptions}
          />
        </Region>
      </div>

      <div className="grid grid-cols-1 gap-16 lg:grid-cols-12 lg:gap-12">
        <Region id="findings" label="Findings" title="What evidence supports it?" className="lg:col-span-7">
          <FindingsList items={items} activeKey={activeKey} onActivate={setActiveKey} onOpen={setOpenKey} />
        </Region>
        <div className="space-y-16 lg:col-span-5">
          <Region id="cost" label="Cost and time" title={state.conclusion ? "As recorded" : "So far"}>
            <CostTiming state={state} />
          </Region>
          <Region id="receipt" label="Receipt" title="Check it yourself">
            <ReceiptPanel state={state} total={totalEvents} download={download} />
          </Region>
        </div>
      </div>

      <EvidenceDrawer
        item={openKey ? findItem(items, state, openKey) : null}
        openKey={openKey}
        excerpts={excerpts}
        onClose={() => setOpenKey(null)}
      />
    </div>
  );
}

/** A proposal opened in the drawer keeps its drawer when it is verified and merged into an item. */
function findItem(items: Item[], state: InvestigationState, key: string): Item | null {
  const exact = items.find((i) => i.key === key);
  if (exact) return exact;
  const merged = key.startsWith("unverified:") ? state.itemOf[key.slice("unverified:".length)] : undefined;
  return merged ? items.find((i) => i.key === merged) ?? null : null;
}
