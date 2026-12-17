import Link from "next/link";
import { layoutFromMap } from "@/lib/corpus";
import { formatInt, formatTokens } from "@/lib/format";
import { foldEvents, itemsOf } from "@/lib/investigation";
import { loadCaseSummaries, loadRecording, loadResults } from "@/lib/recordings";
import { PHASE, TASK } from "@/lib/vocabulary";
import { PhaseChip } from "@/components/ui/Status";
import { MiniMap } from "@/components/landing/MiniMap";

const STEPS = [
  { n: "01", title: "Ask", text: "Choose what to establish: statements that conflict across documents, or everything a change affects. Add the documents." },
  { n: "02", title: "Investigate", text: "SubQ Savant reads the whole collection at once, millions of tokens, repeatedly and with different methods, switching when one stops paying off." },
  { n: "03", title: "Verify", text: "Code checks every quote against the source. A judge checks subject, scope, period, figures and exceptions, and a second, sceptical reading tries to refute each finding." },
  { n: "04", title: "Decide", text: "Named rules decide whether to continue, change method, stop or refuse. Every step goes into a hash-chained receipt, signed by the deployment." },
];

export default async function Home() {
  const [cases, results] = await Promise.all([loadCaseSummaries(), loadResults()]);
  const featured = cases.find((c) => c.entry.slug === "nightshift-eu") ?? cases[0];
  const rec = featured ? await loadRecording(featured.entry.slug) : null;
  const state = rec ? foldEvents(rec.events) : null;
  const items = state ? itemsOf(state) : [];
  const remaining = featured?.report.assessment?.estimates.reduce((m, e) => Math.max(m, e.remaining_upper), 0) ?? null;
  const keyRows = results.rows.filter((r) => /one pass|stopped with|search agent|Support judge/i.test(r.measure)).slice(0, 4);

  return (
    <div>
      <section className="wrap grid items-center gap-10 pb-16 pt-14 sm:pt-20 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div>
          <p className="eyebrow">Whole-record investigation · SubQ Savant</p>
          <h1 className="title mt-5 text-[44px] sm:text-[60px]">Know when an investigation is finished.</h1>
          <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-fg-2">
            Surety reads an entire document collection at once, finds what conflicts or what a change affects, checks every quote against the source,
            and tells you whether the evidence is enough to stop. When it is not, it says exactly why.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/new/?sample=1" className="btn btn-primary h-11 px-5">Run the 3-minute sample</Link>
            {featured ? <Link href={`/investigations/${featured.entry.slug}/`} className="btn h-11 px-5">Open a finished investigation</Link> : null}
          </div>
          <p className="mt-5 text-[13px] text-fg-3">Real SubQ Savant calls, no key needed · every result has a receipt anyone can re-check offline</p>
        </div>

        {featured && rec && state ? (
          <Link href={`/investigations/${featured.entry.slug}/`} className="card group block overflow-hidden transition-colors hover:border-line-strong" style={{ boxShadow: "var(--shadow)" }}>
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
              <span className="truncate text-[13px] text-fg-2">{featured.entry.title}</span>
              <PhaseChip phase={featured.report.phase} />
            </div>
            <div className="px-5 pt-4">
              <MiniMap items={items} layout={layoutFromMap(rec.corpusMap)} excerpts={rec.excerpts} />
              <p className="mt-1 font-mono text-[11px] text-fg-3">{formatTokens(rec.corpusMap.tokens)} tokens · {formatInt(featured.report.corpus.documents)} documents · arcs join conflicting passages</p>
            </div>
            <dl className="mt-4 grid grid-cols-3 border-t border-line">
              <div className="px-5 py-4"><dt className="text-[11px] text-fg-3">Supported</dt><dd className="num mt-1 text-[22px] font-medium text-ok">{formatInt(featured.report.counts.supported ?? 0)}</dd></div>
              <div className="border-l border-line px-5 py-4"><dt className="text-[11px] text-fg-3">May remain</dt><dd className="num mt-1 text-[22px] font-medium">{remaining !== null ? `≤ ${remaining.toFixed(1)}` : "—"}</dd></div>
              <div className="border-l border-line px-5 py-4"><dt className="text-[11px] text-fg-3">Cost · time</dt><dd className="num mt-1 text-[15px] font-medium leading-[30px]">${featured.report.usage.cost_usd.toFixed(2)} · {Math.round((featured.report.timing.to_decision_s ?? 0) / 60)} min</dd></div>
            </dl>
            <p className="border-t border-line px-5 py-3 text-[12px] leading-relaxed text-fg-3">{PHASE[featured.report.phase].sentence}</p>
          </Link>
        ) : null}
      </section>

      <section className="border-y border-line bg-surface">
        <div className="wrap grid gap-px py-0 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <div key={s.n} className="py-8 pr-6 lg:border-l lg:border-line lg:pl-6 lg:first:border-l-0 lg:first:pl-0">
              <p className="font-mono text-[11px] text-fg-3">{s.n}</p>
              <h2 className="mt-3 text-[17px] font-medium tracking-tight">{s.title}</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-fg-2">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="wrap pt-16" aria-labelledby="recorded">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="recorded" className="title text-[28px]">Finished investigations</h2>
          <Link href="/investigations/" className="text-[14px] text-fg-2 hover:text-fg">All investigations →</Link>
        </div>
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          {cases.map(({ entry, report }) => (
            <Link key={entry.slug} href={`/investigations/${entry.slug}/`} className="card block p-5 transition-colors hover:border-line-strong">
              <div className="flex flex-wrap items-center gap-2"><span className="chip">{TASK[report.task].short}</span><PhaseChip phase={report.phase} /></div>
              <p className="mt-3 text-[17px] font-medium tracking-tight">{entry.title}</p>
              <p className="mt-2 text-[14px] leading-relaxed text-fg-2">{entry.summary}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="wrap pt-16" aria-labelledby="measured">
        <h2 id="measured" className="title text-[28px]">Measured, including where it falls short</h2>
        <ul className="mt-6 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {keyRows.map((r) => (
            <li key={r.measure} className="grid gap-1 px-5 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] md:gap-6">
              <p className="text-[14px] text-fg-2">{r.measure}</p>
              <p className="num text-[14px] font-medium">{r.value}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[13px] text-fg-3">Every figure comes from receipts and scorers in the repository. <Link className="link" href="/method/">Method, results and limits</Link></p>
      </section>

      <section className="wrap pt-16">
        <div className="card flex flex-col items-start justify-between gap-6 p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 className="text-[20px] font-medium tracking-tight">See it work on a real model, now.</h2>
            <p className="mt-1 text-[14px] text-fg-2">The sample runs live on SubQ Savant in about three minutes and costs under a cent of the shared budget.</p>
          </div>
          <Link href="/new/?sample=1" className="btn btn-primary h-11 shrink-0 px-5">Run the sample</Link>
        </div>
      </section>
    </div>
  );
}
