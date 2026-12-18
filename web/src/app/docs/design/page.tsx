import type { Metadata } from "next";
import Link from "next/link";
import { DocPage, H2 } from "@/components/docs/Doc";

export const metadata: Metadata = { title: "Design decisions" };

type D = { title: string; what: string; why: string; problem: string; evidence: React.ReactNode; limits: string };

const DECISIONS: D[] = [
  {
    title: "Whole-record reasoning with Savant",
    what: "Every reading sends the entire record, line-numbered, in one Savant request, under a prompt-cache key derived from the record's fingerprint.",
    why: "A conflict or a dependency is a relation between two places. Windows and retrieval decide in advance which passages can meet; a whole-record read does not.",
    problem: "Errors that live between documents, millions of tokens apart, which no chunked pipeline can hold together.",
    evidence: "On Nightshift, one whole-record read found 21–29 of 30 planted contradictions; 128K windows found 2; retrieval found 0. In the published replay, 19 supported pairs are farther apart than a 128K window, the farthest 2.57M tokens.",
    limits: "A search agent is not bound by a window: on Nightshift an isolated Codex agent found 29 and 23 of 30 with nothing outside the key, matching Surety, and on the Medicare case it found more. Single reads also vary (21–29), which is why Surety reads more than once.",
  },
  {
    title: "An investigation that decides how to read next",
    what: "After each reading, a policy chooses the next one: read again, read differently (focused lenses, a follow-up, a section sweep), repeat what still pays, or stop. Methods retire on evidence: diminishing returns, failing quotes, unsupported findings, instability.",
    why: "A fixed number of reads either wastes money or stops too early, and the right way to read depends on the question: our experiments showed whole-record reads win on distant conflicts and section sweeps on change impact.",
    problem: "When to keep looking, and how, without a person deciding each step.",
    evidence: "On the Medicare record (v2.2) a section sweep raised supported findings from 8 to 30, and a second sweep, allowed while sweeps still add items, took them from 39 to 47; whole-record reads were retired after two when most of their quotes failed (13 of 21). Regression tests reproduce each policy flaw found in live runs.",
    limits: "At matched cost, merging repeated reads found as much or more. The adaptive policy's value is precision and its decision to stop or refuse, not extra recall.",
  },
  {
    title: "Capture–recapture, adapted to AI readings",
    what: "Each reading is treated as a sample of the findable items. Only supported findings count. Chao2 and a jackknife estimate what all readings together have not found; a Chapman estimate compares each pair of methods, flagged when one method only confirmed the other.",
    why: "Real investigations have no answer key, but repeated readings disagree, and how they disagree says something about what none of them has seen.",
    problem: "Turning \"we read it a few times\" into a stated, checkable estimate of what may remain, with its assumptions on the page.",
    evidence: "Policy v2.1 stopped on an estimate whose interval (28.00–29.52) missed the truth of 30; v2.2 added the jackknife (covering it), dependence flags and the single-reading rule. Then the v2.2 run converged on 29 with every estimate at zero while P29 was missed: the documented limit, observed live.",
    limits: "The estimators assume independent readings; readings by one model are not. A blind spot every reading shares is invisible. A stop is a decision under assumptions, never a guarantee.",
  },
  {
    title: "Event sourcing: the journal is the state",
    what: "Every step appends an event to a journal written with fsync. The investigation's state is a fold over that journal, by the same logic in the engine and, mirrored, in the web app, so a replay and a live run render identically.",
    why: "If state is derived, it cannot drift from the record of what happened, and an interrupted run can continue exactly where it stopped.",
    problem: "Long-running, paid model calls that fail, stall or get cancelled, and audit trails that disagree with the system's own state.",
    evidence: "Model responses are cached by investigation, run and call: a resumed run never pays twice, and a new run always samples afresh (tests for both). In production, restarting the server mid-run resumed the investigation, which concluded and verified.",
    limits: "A run on a visitor's own key cannot resume after a restart, because the key is never stored.",
  },
  {
    title: "Deterministic, versioned policy",
    what: "Assessment and decision are pure functions of the recorded evidence. Each decision records its projected costs; each receipt records its policy version and thresholds, and older versions re-derive under their own rules.",
    why: "If a decision can be recomputed by anyone, it can be audited, disputed and trusted without trusting us.",
    problem: "Opaque agent loops whose choices cannot be checked after the fact.",
    evidence: "make verify recomputes every decision in every kept receipt, under v2.1 and v2.2. On the Verify page, flipping an outcome and re-sealing the chain fails the decision check.",
    limits: "Determinism covers what is computed from the model's outputs, not the outputs themselves.",
  },
  {
    title: "Content-addressed documents",
    what: "A record's fingerprint is a SHA-256 over every document's path and content, written into the investigation's first event. Uploads are stored under their fingerprint.",
    why: "Evidence only means something relative to the exact documents it came from.",
    problem: "Findings quietly outliving the documents they cite, after an edit or a new version.",
    evidence: "Reopening an investigation on changed documents is refused as stale (tested). The published Nightshift receipt re-verifies against the record rebuilt from the benchmark's public source inside the production image: byte-identical.",
    limits: "It proves the bytes are the same, not where the documents came from or whether they are authentic.",
  },
  {
    title: "Signed, hash-chained receipts",
    what: "Each event is hashed with the previous one; the head and length of every concluded journal are signed with the deployment's Ed25519 key, published in the repository and checked by the CLI and in the browser.",
    why: "A hash chain shows nothing was edited, but anyone can build a consistent chain; a signature shows who produced it. They answer different questions, so Surety keeps them apart.",
    problem: "Reports that cannot be shown to be untampered, or to come from the system that claims them.",
    evidence: <>The <Link className="link" href="/verify/">Verify page</Link> runs both checks live against altered copies: an unsealed edit breaks the chain; a re-sealed edit breaks the signature.</>,
    limits: "The signature attests the deployment, not the model: the deployment could sign a journal it fabricated.",
  },
  {
    title: "Verification that needs no model",
    what: "The verifier treats model outputs as inputs and recomputes everything else: quote checks against the documents, merging into items, every estimate and every decision.",
    why: "The parts of an investigation that can be checked exactly should be checked exactly, by anyone, offline, for free.",
    problem: "Having to trust an AI system's account of its own work.",
    evidence: "surety verify and POST /api/verify run without a key; CI re-derives every published receipt on every push.",
    limits: "It cannot check semantic truth. On the Verify page, rewording what the model claimed and re-sealing passes every integrity check: claims are recorded, not re-derivable.",
  },
  {
    title: "Each operation done by what measured best",
    what: "Savant reads whole records and judges support; section sweeps handle local questions; code does everything exact. Candidates were measured before being adopted.",
    why: "Using a model for a job code does exactly, or a model that measures worse than an alternative, costs money and accuracy.",
    problem: "Architectures assembled from capabilities rather than evidence.",
    evidence: "SubQ Snap was measured as a page screener (no signal) and a support judge (AUC 0.37) and is not used. A structured adversarial judge measured no better than the whole-record judge (AUC 0.54 vs 0.51 on an untouched split) at 5–8× the cost, so it is not the default.",
    limits: "The default judge does not separate change-impact findings well either; protection there comes from requiring independent methods and from refusing.",
  },
  {
    title: "Cache-aware economics, concurrency and budgets",
    what: "Repeated readings reuse SubQ's prompt cache (about $0.04 against $0.30 for a cold 2.9M-token read). Projections price the cache cold once it may have expired, include the judging that follows, and refuse a step the budget cannot cover. Failed attempts are charged as estimates. A token-per-minute limiter matches SubQ's account limit; small and large records have separate live slots; cancel aborts the call in flight.",
    why: "Assurance needs several readings; it is only practical if repeats are cheap and spend is bounded honestly.",
    problem: "Long-context costs that run away, and demos that one large job can block.",
    evidence: "The Nightshift v2.2 investigation read 2.89M tokens four times for $0.48. Budget refusals, cold-cache pricing and failed-attempt charging have regression tests; a budget too small to finish refuses at $0 in production acceptance.",
    limits: "Projections assume 30K output tokens per reading against a 100K cap, so one reading can exceed its projection by about $0.035. The cache's expiry is observed, not documented by SubQ.",
  },
  {
    title: "Typed contracts and isolated evaluation",
    what: "Frozen, typed domain models in the engine; every journal event validated in the web app; an API reference checked against the implemented routes in CI. Answer keys and scorers live in eval/, which the engine never imports; benchmark keys are moved out of the records before any run.",
    why: "Contracts catch drift between parts that evolve separately; isolation keeps evaluation honest.",
    problem: "Silent mismatches between engine, API, documentation and UI, and benchmarks that leak into the system they measure.",
    evidence: "The web contract caught v2.2's new threshold types before they crashed live pages; the documentation test caught the control-token header's schema. The research record keeps every experiment, including the failed ones.",
    limits: "Reviews of this code are internal, not an external audit.",
  },
];

export default function Design() {
  return (
    <DocPage eyebrow="Under the hood" title="Design decisions"
      lead="Savant does the reading and the judging. Everything else is deterministic, recorded, and re-derivable by anyone. These are the decisions that make that division work, what each one establishes, and where it stops.">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/trust-boundary.png" alt="Savant reads, proposes findings and judges support; the deterministic engine checks quotes, estimates, decides, and seals and signs the receipt." className="w-full rounded-xl border border-line bg-white" />
      {DECISIONS.map((d) => (
        <section key={d.title} className="space-y-3">
          <H2>{d.title}</H2>
          <dl className="grid gap-3 text-[14px] sm:grid-cols-[150px_minmax(0,1fr)]">
            {([["What we built", d.what], ["Why", d.why], ["The problem", d.problem], ["Evidence", d.evidence], ["Where it stops", d.limits]] as const).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className={`font-mono text-[11px] uppercase tracking-wider ${k === "Where it stops" ? "text-bad" : "text-fg-3"} sm:pt-0.5`}>{k}</dt>
                <dd className="text-fg-2">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </DocPage>
  );
}
