"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { API_BASE } from "@/lib/api";
import type { CaseEntry } from "@/lib/contract";
import { PHASE } from "@/lib/vocabulary";
import { LiveInvestigation } from "./LiveInvestigation";
import { StartForm } from "./StartForm";

export function LiveConsole({ replays }: { replays: CaseEntry[] }) {
  const params = useSearchParams();
  const [id, setId] = useState<string | null>(params.get("id"));

  if (!API_BASE) return <Unconfigured replays={replays} />;

  function attach(next: string | null) {
    setId(next);
    window.history.replaceState(null, "", next ? `?id=${encodeURIComponent(next)}` : window.location.pathname);
  }

  if (id) return <LiveInvestigation key={id} base={API_BASE} id={id} onNew={() => attach(null)} />;
  return <StartForm base={API_BASE} onStarted={attach} />;
}

function Unconfigured({ replays }: { replays: CaseEntry[] }) {
  return (
    <div className="wrap pt-4">
      <div className="max-w-3xl border-t border-ink pt-6">
        <h2 className="font-serif text-[1.75rem] leading-tight">No API is connected to this site.</h2>
        <p className="mt-4 leading-relaxed text-ink-2">
          Starting an investigation needs the Surety API, which reads the record and calls SubQ Savant. This build of the site was made
          without one, so nothing can be started here, and this page will not simulate a run.
        </p>
        <p className="mt-3 leading-relaxed text-ink-2">
          To connect one, run the API and build the site with{" "}
          <code className="bg-paper-2 px-1 font-mono text-[0.875rem] text-ink">NEXT_PUBLIC_SURETY_API</code> set to its base URL.
        </p>
      </div>
      {replays.length > 0 ? (
        <div className="mt-10 max-w-3xl">
          <h3 className="label">Recorded investigations use the same workspace</h3>
          <ul className="mt-3 border-t border-rule">
            {replays.map((r) => (
              <li key={r.slug} className="border-b border-rule">
                <Link href={`/investigations/${r.slug}/`} className="group flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-4">
                  <span className="text-ink group-hover:underline">{r.title}</span>
                  <span className="text-sm" style={{ color: PHASE[r.outcome].tone }}>{PHASE[r.outcome].label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
