import Link from "next/link";
import { formatInt, formatRecordedAt, formatUsd } from "@/lib/format";
import { loadCaseSummaries, loadRecording, type CaseSummary } from "@/lib/recordings";
import { PHASE } from "@/lib/vocabulary";
import { LatestVerdict } from "@/components/landing/LatestVerdict";

const QUESTIONS = [
  {
    q: "What did the investigation discover?",
    a: "Findings drawn on the record at their true positions: contradictions as arcs between two passages, affected locations as marks.",
    where: "Evidence map",
    anchor: "evidence-map",
  },
  {
    q: "What evidence supports it?",
    a: "Every quoted passage, in its source context. Whether it exists and whether it establishes the claim are judged separately.",
    where: "Evidence drawer",
    anchor: "findings",
  },
  {
    q: "What might it have missed?",
    a: "An estimate of how many items remain unfound, with a 95% interval and every assumption it rests on.",
    where: "Coverage",
    anchor: "coverage",
  },
  {
    q: "Is there enough evidence to stop?",
    a: "A decision by a named rule, with each condition shown as met or unmet. Refusal is one of the possible answers.",
    where: "Verdict",
    anchor: "verdict",
  },
];

const STEPS = [
  {
    title: "Discover across the whole record",
    body: "SubQ Savant reads the entire record in one context, so a single finding can join passages that sit millions of tokens apart.",
    by: "Savant",
  },
  {
    title: "Verify against the source",
    body: "Code checks that every quoted passage exists where it is cited; a separate judgement asks whether the passages establish the claim.",
    by: "Deterministic code, then a support judge",
  },
  {
    title: "Estimate what may be missing",
    body: "Capture–recapture statistics compare what independent methods found to estimate how many items no run has found yet.",
    by: "Statistics",
  },
  {
    title: "Continue, escalate, refuse or certify",
    body: "Named policy rules choose the next step from the recorded state. Anyone can recompute every decision from the receipt.",
    by: "Policy rules",
  },
];

const LESSONS = [
  ["Savant is not automatically better.", "Reading everything at once does not beat a search agent by default. It has to earn its place task by task."],
  ["Search agents win on locally decomposable tasks.", "When each item can be decided from a small excerpt, retrieval and search are cheaper and just as good."],
  ["Whole-record reading pays off when evidence is far apart.", "Its advantage shows when the two halves of a finding sit in different documents, far beyond any single window."],
  ["Repeated reads can share blind spots.", "Running the same method again tends to find the same things. Agreement between repeats is not coverage."],
  ["Quotes that exist are not proof.", "A passage can be quoted exactly and still not establish the claim, so support is judged as a separate step."],
  ["Statistical convergence is not a guarantee.", "Estimates describe what the methods used can detect. An item that every method misses lies outside every bound."],
] as const;

export default async function Home() {
  const cases = await loadCaseSummaries();
  const first = cases[0] ? await loadRecording(cases[0].entry.slug) : null;
  const certified = cases.find((c) => c.entry.outcome === "certified") ?? null;
  const stopped = cases.find((c) => c.entry.outcome === "refused" || c.entry.outcome === "escalated") ?? null;

  return (
    <>
      <section className="wrap grid items-start gap-12 pb-20 pt-12 sm:pt-16 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)] lg:gap-16 lg:pt-24">
        <div className="lg:pt-6">
          <p className="label">Whole-record investigation and assurance</p>
          <h1 className="display mt-5 text-[clamp(2.75rem,6.2vw,5.25rem)]">
            Stop when the evidence is enough. <span className="italic text-ink-2">Refuse when it is not.</span>
          </h1>
          <p className="mt-7 max-w-xl text-[1.125rem] leading-relaxed text-ink">
            Surety reads a complete record of millions of tokens, checks every quoted passage against the source, estimates how much
            it may have missed, and then decides by named rules whether to continue, escalate, refuse or certify.
          </p>
          <p className="mt-4 max-w-xl leading-relaxed text-ink-2">
            Many tools show what an AI can find in a huge record. Surety shows whether the investigation was thorough enough to support
            a consequential decision, and says so plainly when it was not.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {first ? (
              <Link href={`/investigations/${first.entry.slug}/`} className="btn btn-primary">
                Open the replay <span aria-hidden="true">→</span>
              </Link>
            ) : null}
            <Link href="/method/" className="btn">How it decides</Link>
            <Link href="/live/" className="btn">Run one live</Link>
          </div>
          <p className="mt-6 text-sm text-ink-3">Built on SubQ Savant, a model with a 4M-token context. Deterministic code checks every quote, estimate and decision.</p>
        </div>
        {first ? <LatestVerdict rec={first} /> : <EmptyIndex />}
      </section>

      <section aria-labelledby="questions" className="wrap pb-20">
        <h2 id="questions" className="label border-t border-ink pt-4">Four questions every investigation answers</h2>
        <ol className="mt-6 grid border-t border-rule sm:grid-cols-2 lg:grid-cols-4">
          {QUESTIONS.map((x, i) => (
            <li key={x.q} className="flex flex-col border-b border-rule py-6 sm:pr-6 lg:border-b-0 lg:border-r lg:px-6 lg:first:pl-0 lg:last:border-r-0">
              <span className="num font-mono text-xs text-ink-3">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="mt-3 font-serif text-[1.5rem] leading-tight">{x.q}</h3>
              <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-2">{x.a}</p>
              {first ? (
                <Link href={`/investigations/${first.entry.slug}/#${x.anchor}`} className="mt-auto pt-4 text-sm text-ink-3 hover:text-ink">
                  {x.where} <span aria-hidden="true">→</span>
                </Link>
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="how" className="wrap pb-20">
        <div className="grid gap-8 border-t border-ink pt-4 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)]">
          <div>
            <h2 id="how" className="label">How an investigation works</h2>
            <p className="mt-4 max-w-xs font-serif text-[1.75rem] leading-tight">One loop, recorded step by step.</p>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-ink-2">
              The loop repeats with a different method until the policy certifies, escalates or refuses. Every step is appended to a
              hash-chained journal.
            </p>
          </div>
          <ol className="grid gap-px bg-rule sm:grid-cols-2">
            {STEPS.map((s, i) => (
              <li key={s.title} className="bg-paper p-6 sm:p-7">
                <p className="flex items-baseline justify-between gap-4">
                  <span className="num font-mono text-xs text-ink-3">{String(i + 1).padStart(2, "0")}</span>
                  <span className="text-xs text-ink-3">{s.by}</span>
                </p>
                <h3 className="mt-3 text-[1.1875rem] font-medium">{s.title}</h3>
                <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-2">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="outcomes" className="wrap pb-20">
        <h2 id="outcomes" className="label border-t border-ink pt-4">Two outcomes</h2>
        <div className="mt-6 grid divide-y divide-rule border-t border-rule md:grid-cols-2 md:divide-x md:divide-y-0">
          <Outcome
            phase="certified"
            headline="Certified: the search was thorough enough."
            body="Independent methods found the same items, few are likely to remain unfound, the quotes exist and the evidence establishes the claims. The investigation stops and shows every condition it met."
            example={certified}
          />
          <Outcome
            phase="refused"
            headline="Refused: it says so, and says why."
            body="When repeated reads keep finding different things, or no affordable method can close the gap, it refuses and lists every unmet condition. That is a result too: the record needs another method before anyone relies on it as complete."
            example={stopped}
          />
        </div>
      </section>

      <section aria-labelledby="learned" className="wrap pb-20">
        <div className="grid gap-8 border-t border-ink pt-4 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)]">
          <div>
            <h2 id="learned" className="label">What we learned</h2>
            <p className="mt-4 max-w-xs font-serif text-[1.75rem] leading-tight">What the experiments taught us, stated plainly.</p>
            <Link href="/method/#record" className="mt-4 inline-block text-sm text-ink-2 hover:text-ink">
              The experimental record <span aria-hidden="true">→</span>
            </Link>
          </div>
          <ol className="divide-y divide-rule border-y border-rule">
            {LESSONS.map(([head, body], i) => (
              <li key={head} className="grid gap-x-6 gap-y-1 py-5 sm:grid-cols-[2rem_minmax(0,0.9fr)_minmax(0,1.1fr)]">
                <span className="num font-mono text-xs text-ink-3 sm:pt-1">{String(i + 1).padStart(2, "0")}</span>
                <p className="font-serif text-[1.25rem] leading-snug">{head}</p>
                <p className="text-[0.9375rem] leading-relaxed text-ink-2">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="investigations" aria-labelledby="recorded" className="wrap scroll-mt-6">
        <h2 id="recorded" className="label border-t border-ink pt-4">Recorded investigations</h2>
        <p className="mt-4 max-w-2xl text-ink-2">
          Each replay is rebuilt in your browser from the investigation&apos;s own journal, the same file the offline verifier checks.
        </p>
        <ul className="mt-6 border-t border-rule">
          {cases.map((c) => (
            <CaseRow key={c.entry.slug} c={c} />
          ))}
        </ul>
      </section>
    </>
  );
}

function Outcome({ phase, headline, body, example }: { phase: "certified" | "refused"; headline: string; body: string; example: CaseSummary | null }) {
  const tone = PHASE[phase].tone;
  return (
    <article className="flex flex-col py-8 md:first:pr-10 md:last:pl-10">
      <div className="h-1 w-12" style={{ background: tone }} aria-hidden="true" />
      <h3 className="mt-5 font-serif text-[1.75rem] leading-tight">{headline}</h3>
      <p className="mt-3 leading-relaxed text-ink-2">{body}</p>
      <div className="mt-auto pt-6">
        {example ? (
          <Link href={`/investigations/${example.entry.slug}/`} className="group block border-t border-rule pt-4">
            <span className="text-xs text-ink-3">Replay</span>
            <span className="mt-1 block text-ink group-hover:underline">{example.entry.title}</span>
            <span className="mt-1 block text-sm text-ink-3">
              {PHASE[example.report.phase].label} · {formatInt(example.report.counts.supported ?? 0)} supported · {formatUsd(example.report.usage.cost_usd)}
            </span>
          </Link>
        ) : (
          <p className="border-t border-rule pt-4 text-sm text-ink-3">A recorded {phase === "certified" ? "certification" : "refusal"} will be listed here when its recording is added.</p>
        )}
      </div>
    </article>
  );
}

function CaseRow({ c }: { c: CaseSummary }) {
  const phase = PHASE[c.report.phase];
  return (
    <li className="border-b border-rule">
      <Link href={`/investigations/${c.entry.slug}/`} className="group grid gap-x-8 gap-y-2 py-5 transition-colors hover:bg-paper-2 sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:px-2">
        <span className="font-serif text-[1.375rem] leading-none" style={{ color: phase.tone }}>{phase.label}</span>
        <span className="min-w-0">
          <span className="block font-medium text-ink group-hover:underline">{c.entry.title}</span>
          <span className="mt-1 block text-[0.9375rem] text-ink-2">{c.entry.summary}</span>
        </span>
        <span className="num text-sm text-ink-3 sm:text-right">
          <span className="block">{formatInt(c.report.counts.supported ?? 0)} supported · {formatUsd(c.report.usage.cost_usd)}</span>
          <span className="block">{formatRecordedAt(c.recordedAt)}</span>
        </span>
      </Link>
    </li>
  );
}

function EmptyIndex() {
  return (
    <div className="border border-rule-2 p-6 text-ink-2">
      No recordings are listed in <code className="font-mono text-sm">public/recordings/index.json</code> yet.
    </div>
  );
}
