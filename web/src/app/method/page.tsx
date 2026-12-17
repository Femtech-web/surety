import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadResults } from "@/lib/recordings";
import { JUDGE_CHECKS, describeRule } from "@/lib/vocabulary";

export const metadata: Metadata = {
  title: "How it works",
  description: "How Surety investigates with SubQ Savant, verifies evidence, decides when to stop, and what it measured, including its limits.",
};

const RULES = ["P1-certify", "P2-replicate", "P3-complement", "P4-resample", "P5-escalate", "P6-refuse"];

const READINGS = [
  ["Whole-record reading", "Savant reads every document in one request, so two passages millions of tokens apart are in view together."],
  ["Focused whole-record readings", "The same whole record, with attention on unexplored areas, either half, or exhaustive coverage."],
  ["Follow-up reading", "The whole record again, starting from what is already established, to find what connects to it."],
  ["Section-by-section sweep", "Bounded windows across the record. Strong for questions that can be answered locally, blind to far-apart pairs."],
];

const LIMITS = [
  "Stopping is a policy decision, not a coverage guarantee. Every reading uses the same model, so a blind spot they share is invisible to every estimate.",
  "Capture–recapture estimates assume independent detection. Readings by one model are positively dependent, which biases estimates low; Surety flags dependent pairs and requires either two methods that each find something new or every item re-found.",
  "Semantic support is judged by a model. Code establishes only that quotes exist where cited.",
  "The Nightshift benchmark was built to place conflicting passages far apart, which disadvantages windows and retrieval by design. It shows what whole-record reading adds there; it does not show Savant beats every retrieval agent.",
  "On the Medicare change-impact case a strong search agent found more than Savant reading the whole record; Surety's policy uses section sweeps there and refuses rather than overclaiming.",
  "No search-agent baseline was run on Nightshift.",
];

async function signingKey(): Promise<{ key_id: string; public_key: string } | null> {
  try {
    return JSON.parse(await readFile(path.join(process.cwd(), "..", "docs", "release", "receipt-signing-key.json"), "utf8"));
  } catch {
    return null;
  }
}

export default async function MethodPage() {
  const [results, key] = await Promise.all([loadResults(), signingKey()]);
  return (
    <div className="wrap max-w-4xl pb-10 pt-10">
      <p className="eyebrow">How it works</p>
      <h1 className="title mt-3 text-[34px] sm:text-[44px]">From a question to a defensible answer</h1>
      <p className="mt-4 text-[16px] leading-relaxed text-fg-2">
        Surety answers four questions about any investigation: what it found, what evidence supports each finding, what it might have missed, and
        whether there is enough to stop. Savant does the reading. Deterministic code does the checking, the counting and the deciding.
      </p>

      <Section title="Readings">
        <ul className="grid gap-3 sm:grid-cols-2">
          {READINGS.map(([t, d]) => (
            <li key={t} className="card p-4"><p className="text-[14px] font-medium">{t}</p><p className="mt-1 text-[13px] leading-relaxed text-fg-2">{d}</p></li>
          ))}
        </ul>
      </Section>

      <Section title="Verification">
        <p className="text-[14px] leading-relaxed text-fg-2">
          Every quote is checked by code against the cited lines. A finding whose quote is not there never counts. A finding whose quotes exist is then judged:
          Savant answers separate questions with the whole record in view, a second sceptical reading tries to refute it, and code combines the answers. Counter-evidence counts only if its passage exists.
        </p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {JUDGE_CHECKS.map((c) => <li key={c.key} className="rounded-lg border border-line px-3 py-2 text-[13px]"><span className="font-medium">{c.label}.</span> <span className="text-fg-2">{c.question}</span></li>)}
        </ul>
      </Section>

      <Section title="Deciding when to stop">
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {RULES.map((r) => <li key={r} className="flex gap-4 px-4 py-3 text-[14px]"><span className="w-28 shrink-0 font-mono text-[12px] text-fg-3">{r}</span><span>{describeRule(r)}</span></li>)}
        </ul>
        <p className="mt-3 text-[13px] leading-relaxed text-fg-2">
          To stop, at least two independent methods must contribute, quotes must hold up, most findings must be supported, and every estimator&apos;s upper bound
          on what remains must be within 10%. Since policy v2.2, methods that only confirm each other count as one unless every item has been found at least twice.
        </p>
      </Section>

      <Section title="Measured results">
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {results.rows.map((r) => (
            <li key={r.measure} className="grid gap-1 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)] md:gap-6">
              <div><p className="text-[14px]">{r.measure}</p><p className="mt-0.5 break-words font-mono text-[11px] text-fg-3">{r.source}</p></div>
              <p className="num text-[14px] font-medium">{r.value}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[13px] text-fg-2">{results.snap.statement}</p>
      </Section>

      <Section title="Receipts">
        <p className="text-[14px] leading-relaxed text-fg-2">
          The journal is the receipt. Its hash chain shows it was not edited after the fact (integrity). Anyone can build a self-consistent chain, so the
          deployment also signs the head of every concluded receipt with its Ed25519 key (authenticity).
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg border border-line bg-surface-2 p-3 font-mono text-[12px]">uv run surety verify events.jsonl &lt;record&gt; --signature signature.json</pre>
        {key ? <p className="mt-2 break-all font-mono text-[11px] text-fg-3">signing key {key.key_id} · {key.public_key}</p> : null}
      </Section>

      <Section title="Limits">
        <ul className="space-y-2 text-[14px] leading-relaxed text-fg-2">{LIMITS.map((l) => <li key={l} className="flex gap-2"><span aria-hidden="true" className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-fg-3" />{l}</li>)}</ul>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="text-[20px] font-medium tracking-tight">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}
