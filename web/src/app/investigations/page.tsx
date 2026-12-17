import type { Metadata } from "next";
import Link from "next/link";
import { formatRecordedAt } from "@/lib/format";
import { loadCaseSummaries } from "@/lib/recordings";
import { TASK } from "@/lib/vocabulary";
import { PhaseChip } from "@/components/ui/Status";
import { History } from "@/components/history/History";

export const metadata: Metadata = { title: "Investigations" };

export default async function InvestigationsPage() {
  const cases = await loadCaseSummaries();
  return (
    <div className="wrap pb-10 pt-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Investigations</p>
          <h1 className="title mt-3 text-[32px] sm:text-[40px]">Your investigations</h1>
        </div>
        <Link href="/new/" className="btn btn-primary">New investigation</Link>
      </div>
      <section className="mt-8" aria-labelledby="mine">
        <h2 id="mine" className="sr-only">Started in this browser</h2>
        <History />
      </section>
      <section className="mt-12" aria-labelledby="recorded">
        <h2 id="recorded" className="text-[15px] font-medium">Recorded investigations</h2>
        <p className="mt-1 text-[13px] text-fg-3">Full investigations on large records, replayed from their signed receipts. They never expire.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {cases.map(({ entry, report, recordedAt }) => (
            <Link key={entry.slug} href={`/investigations/${entry.slug}/`} className="card block p-5 transition-colors hover:border-line-strong">
              <div className="flex flex-wrap items-center gap-2">
                <span className="chip">Replay</span>
                <PhaseChip phase={report.phase} />
              </div>
              <p className="mt-3 text-[16px] font-medium tracking-tight">{entry.title}</p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-fg-2">{entry.summary}</p>
              <p className="mt-3 font-mono text-[11px] text-fg-3">{TASK[report.task].label} · recorded {formatRecordedAt(recordedAt)}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
