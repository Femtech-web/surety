"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { API_BASE, ApiError, api } from "@/lib/api";
import type { Phase } from "@/lib/contract";
import { forget, useHistory } from "@/lib/local";
import { TASK } from "@/lib/vocabulary";
import { PhaseChip } from "@/components/ui/Status";

/** Investigations started in this browser, with their current phase from the API. */
export function History() {
  const history = useHistory();
  const [phases, setPhases] = useState<Record<string, Phase | "expired">>({});

  useEffect(() => {
    if (!API_BASE || history.length === 0) return;
    let live = true;
    for (const h of history) {
      api.phase(API_BASE, h.id).then(
        (p) => live && setPhases((x) => ({ ...x, [h.id]: p as Phase })),
        (e: unknown) => live && e instanceof ApiError && e.status === 404 && setPhases((x) => ({ ...x, [h.id]: "expired" })),
      );
    }
    return () => {
      live = false;
    };
  }, [history]);

  if (history.length === 0) {
    return (
      <div className="card flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[15px] font-medium">No investigations yet</p>
          <p className="mt-1 text-[14px] text-fg-2">Investigations you start are listed here, in this browser, with their current status.</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link href="/new/" className="btn btn-primary">Start an investigation</Link>
          <Link href="/new/?sample=1" className="btn">Run the sample</Link>
        </div>
      </div>
    );
  }
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {history.map((h) => {
        const phase = phases[h.id];
        return (
          <li key={h.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5">
            <div className="min-w-0 flex-1">
              <Link href={`/run/?id=${encodeURIComponent(h.id)}`} className="text-[14px] font-medium hover:underline">
                {TASK[h.task].label} in {h.record}
              </Link>
              <p className="mt-0.5 truncate text-[12px] text-fg-3">{new Date(h.at).toLocaleString()} · {h.objective}</p>
            </div>
            {phase === "expired" ? (
              <span className="flex items-center gap-2">
                <span className="chip">Expired</span>
                <button type="button" className="text-[12px] text-fg-3 hover:text-fg" onClick={() => forget(h.id)}>Remove</button>
              </span>
            ) : phase ? <PhaseChip phase={phase} /> : <span className="chip">Checking</span>}
          </li>
        );
      })}
    </ul>
  );
}
