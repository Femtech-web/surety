import Link from "next/link";
import { layoutFromMap } from "@/lib/corpus";
import { formatInt, formatTokens } from "@/lib/format";
import { foldEvents, itemsOf } from "@/lib/investigation";
import { loadCaseSummaries, loadRecording, loadResults } from "@/lib/recordings";
import { TASK } from "@/lib/vocabulary";
import { PhaseChip } from "@/components/ui/Status";
import { MiniMap } from "@/components/landing/MiniMap";

const STEPS = [
  { n: "01", title: "Read everything at once", text: "SubQ Savant reads the whole collection in one request, millions of tokens, so passages that disagree from opposite ends of it are in view together." },
  { n: "02", title: "Check every finding", text: "Code confirms each quote is where it is cited. Savant judges whether the passages establish the claim. You accept or reject." },
  { n: "03", title: "Read again, differently", text: "Repeated and differently focused readings show what one pass missed, and estimate what may still be missing." },
  { n: "04", title: "Know when to keep looking", text: "Named rules decide whether to continue, stop or refuse, and say why. Every step is in a signed receipt anyone can re-check." },
];

export default async function Home() {
  const [cases, results] = await Promise.all([loadCaseSummaries(), loadResults()]);
  const featured = cases.find((c) => c.entry.slug === "nightshift-eu") ?? cases[0];
  const rec = featured ? await loadRecording(featured.entry.slug) : null;
  const state = rec ? foldEvents(rec.events) : null;
  const items = state ? itemsOf(state) : [];
  const truth = featured ? results.cases[featured.entry.slug] : undefined;
  const remaining = featured?.report.assessment?.estimates.reduce((m, e) => Math.max(m, e.remaining_upper), 0) ?? null;

  return (
    <div>
      <section className="wrap grid items-center gap-10 pb-16 pt-14 sm:pt-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div>
          <p className="eyebrow">Investigation across large document collections</p>
          <h1 className="title mt-5 text-[42px] sm:text-[58px]">Find what doesn&apos;t agree. Know when to keep looking.</h1>
          <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-fg-2">
            Surety reads entire document collections with SubQ Savant, finds conflicting statements or everything a change affects, checks every
            finding against the source, and tells you whether the evidence supports stopping, or exactly what is still uncertain.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/new/" className="btn btn-primary h-11 px-5">Start an investigation</Link>
            {featured ? <Link href={`/investigations/${featured.entry.slug}/`} className="btn h-11 px-5">Explore an investigation</Link> : null}
          </div>
          <p className="mt-5 text-[14px] text-fg-3">
            New here? <a href="https://youtu.be/3aaYwFuV_V8" className="link">Watch the demo</a> (2 min), or <Link href="/new/?sample=1" className="link">run the two-minute sample</Link>, live on Savant, no key needed.
          </p>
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
              <div className="border-l border-line px-5 py-4"><dt className="text-[11px] text-fg-3">Might be missed</dt><dd className="num mt-1 text-[22px] font-medium">{remaining !== null ? remaining.toFixed(1) : "—"}</dd></div>
              <div className="border-l border-line px-5 py-4"><dt className="text-[11px] text-fg-3">Known answers found</dt><dd className="num mt-1 text-[22px] font-medium">{truth ? `${truth.found}/${truth.of}` : "—"}</dd></div>
            </dl>
            <p className="border-t border-line px-5 py-3 text-[12px] leading-relaxed text-fg-3">
              {truth?.missed?.length
                ? `Every reading agreed, so nothing more was estimated, yet the known answers show one conflict (${truth.missed.join(", ")}) that every reading missed. Surety says so: a stop is never a guarantee.`
                : "Stopping is a decision under stated assumptions, not a guarantee of completeness."}
            </p>
          </Link>
        ) : null}
      </section>

      <section className="border-y border-line bg-surface">
        <div className="wrap grid sm:grid-cols-2 lg:grid-cols-4">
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
          <h2 id="recorded" className="title text-[28px]">Explore a finished investigation</h2>
          <Link href="/investigations/" className="text-[14px] text-fg-2 hover:text-fg">All investigations →</Link>
        </div>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          {cases.map(({ entry, report }) => (
            <Link key={entry.slug} href={`/investigations/${entry.slug}/`} className="card flex flex-col p-5 transition-colors hover:border-line-strong">
              <div className="flex flex-wrap items-center gap-2"><span className="chip">{TASK[report.task].short}</span><PhaseChip phase={report.phase} /></div>
              <p className="mt-3 text-[16px] font-medium tracking-tight">{entry.title}</p>
              <p className="mt-2 line-clamp-4 text-[13px] leading-relaxed text-fg-2">{entry.summary}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="wrap pt-16" aria-labelledby="evidence">
        <h2 id="evidence" className="title text-[28px]">What the evidence shows</h2>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          <Claim title="Distant evidence defeats windows" text="With conflicting passages placed far apart in 2.9M tokens, reading the whole record found 21–29 of 30; reading it in sections found 2; fixed retrieval found 0." qualifier="A search agent with tools did as well: an isolated Codex agent found 29 and 23 of 30, matching Surety's 29." />
          <Claim title="Knowing when to stop is the hard part" text="Repeating reads until one adds nothing usually stops too early: with items still missing in 61% to 87% of cases." qualifier="Simply merging reads found as much or more for the same cost; Surety adds checked evidence and an honest decision to stop or keep looking." />
          <Claim title="It is not always the right tool" text="Tracing a Medicare correction through an 884-page rule, a search agent found 19 of 21 consequences; reading the whole record found 4 to 13." qualifier="Surety reads that kind of record in sections, and said it did not have enough evidence rather than overclaim." />
        </div>
        <p className="mt-4 text-[13px] text-fg-3">Every figure comes from receipts and scorers in the repository. <Link className="link" href="/docs/evaluation/">Evaluation</Link></p>
      </section>

      <section className="wrap grid gap-3 pt-16 md:grid-cols-2">
        <div className="card flex flex-col justify-between gap-5 p-6">
          <div>
            <h2 className="text-[19px] font-medium tracking-tight">Don&apos;t take our word for it.</h2>
            <p className="mt-1 text-[14px] leading-relaxed text-fg-2">
              Savant reads and judges; everything else is recomputed from a signed receipt, with no model. Check a real one, then try to break it.
            </p>
          </div>
          <Link href="/verify/" className="btn self-start">Verify an investigation</Link>
        </div>
        <div className="card flex flex-col justify-between gap-5 p-6">
          <div>
            <h2 className="text-[19px] font-medium tracking-tight">Build it into your own workflow.</h2>
            <p className="mt-1 text-[14px] leading-relaxed text-fg-2">An HTTP API with streaming, a CLI and a Python library, documented and checked against the implementation.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/docs/quickstart/" className="btn">Quickstart</Link>
            <Link href="/docs/api/" className="btn">API reference</Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function Claim({ title, text, qualifier }: { title: string; text: string; qualifier: string }) {
  return (
    <div className="card p-5">
      <p className="text-[15px] font-medium tracking-tight">{title}</p>
      <p className="mt-2 text-[14px] leading-relaxed text-fg-2">{text}</p>
      <p className="mt-3 border-t border-line pt-3 text-[12px] leading-relaxed text-fg-3">{qualifier}</p>
    </div>
  );
}
