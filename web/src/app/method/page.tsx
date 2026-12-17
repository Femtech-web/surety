import type { Metadata } from "next";
import Link from "next/link";
import type { FindingStatus, QuoteStatus } from "@/lib/contract";
import { loadIndex, loadReport } from "@/lib/recordings";
import { QUOTE_CHECK, STATUS, STATUS_ORDER, describeRule, describeStrategy } from "@/lib/vocabulary";
import { StatusLabel } from "@/components/ui/StatusSwatch";
import { CopyButton } from "@/components/ui/CopyButton";
import { VERIFY_COMMAND } from "@/components/workspace/ReceiptPanel";

export const metadata: Metadata = {
  title: "Method",
  description: "How Surety investigates, verifies, estimates and decides, and what it can and cannot claim.",
};

const SECTIONS = [
  ["lifecycle", "The lifecycle"],
  ["roles", "Who does what"],
  ["evidence", "Evidence checks"],
  ["strategies", "Methods"],
  ["estimators", "Estimators and assumptions"],
  ["policy", "Policy rules"],
  ["claims", "What we can and cannot claim"],
  ["record", "Experimental record"],
  ["verify", "Verify a receipt"],
] as const;

const LOOP = [
  ["Assess", "Count supported items, compute estimates, and list every certification condition not yet met."],
  ["Decide", "A pure policy function picks the next action and names the rule that produced it."],
  ["Run", "One investigation method reads the record and reports findings with quoted evidence."],
  ["Check quotes", "Deterministic code finds each quote in the source and deduplicates findings into items by location."],
  ["Judge support", "Items whose quotes exist are judged on whether the passages establish the claim."],
] as const;

const ROLES = [
  ["Discover findings", "SubQ Savant", "Reads the entire record in one context, so both halves of a finding can be millions of tokens apart and still be seen together."],
  ["Sweep in windows", "SubQ Savant, over bounded windows", "A structurally different method for items that can be decided locally; it covers the record evenly."],
  ["Check that quotes exist", "Deterministic code", "Exact or normalised match at the cited lines, or found elsewhere, or missing. No model is trusted to say its own quote is real."],
  ["Deduplicate into items", "Deterministic code", "Findings within a location tolerance are one item (3 lines for contradictions, 40 for change impact)."],
  ["Judge support", "SubQ Savant, re-reading the whole record", "Whether the passages establish the claim is a separate question from whether they exist. The judge is named in every receipt."],
  ["Estimate what remains", "Deterministic statistics", "Chao2 and Chapman estimators over the supported items each run found."],
  ["Decide the next step", "Deterministic policy", "Same recorded state, same decision. Each decision names its rule, so it can be recomputed."],
  ["Record every step", "Hash-chained journal", "The journal is the receipt. State is never stored separately; it is rebuilt by folding the events."],
] as const;

const STRATEGIES = ["whole", "lens/wide", "lens/gaps", "lens/front", "lens/back", "expand", "window"] as const;

const RULES = ["P1-certify", "P2-replicate", "P3-complement", "P4-resample", "P5-escalate", "P6-refuse"] as const;

const THRESHOLDS: Record<string, string> = {
  tolerance: "Most items allowed to remain unfound, as a share of the estimate (at least one).",
  min_families: "Distinct methods that must each contribute supported items.",
  min_validity: "Share of cited quotes that must exist in the record.",
  min_support_rate: "Share of evidence-verified findings that must be supported.",
  max_unresolved_share: "Unresolved findings allowed, as a share of supported items (at least one).",
  whole_cap: "Repeated whole-record reads before that method must prove itself.",
  diminishing: "A run adding fewer new items than this share of what is known adds little.",
  rising: "An estimate growing this much between assessments is not converging.",
  unstable_jaccard: "Consecutive runs of one method overlapping less than this are sampling, not converging.",
};

/* Slots the engine team fills from machine-readable results. Never filled by hand-typed numbers. */
const RECORD: { measure: string; source: string; value: string | null }[] = [
  { measure: "Nightshift EU: planted contradictions found and supported (of 30)", source: "eval results, nightshift-eu", value: null },
  { measure: "Nightshift EU: supported findings that match no planted contradiction", source: "eval results, nightshift-eu", value: null },
  { measure: "Nightshift EU: cost and time to decision", source: "recordings/nightshift-eu/report.json", value: null },
  { measure: "Nightshift EU: search-agent baseline on the same benchmark", source: "eval results, baselines", value: null },
  { measure: "IPPS FY2027: affected locations found against the CMS correction", source: "eval results, ipps-fy2027", value: null },
  { measure: "IPPS FY2027: outcome and the rule that decided it", source: "recordings/ipps-fy2027/report.json", value: null },
  { measure: "Quote validity across all recorded runs", source: "eval results, evidence", value: null },
  { measure: "Support judge agreement with ground truth", source: "eval results, support", value: null },
];

export default async function MethodPage() {
  const index = await loadIndex();
  const report = index[0] ? await loadReport(index[0].slug) : null;
  const policy = report?.receipt.policy ?? null;

  return (
    <div className="wrap pb-10 pt-12 sm:pt-16">
      <header className="max-w-3xl">
        <p className="label">Method</p>
        <h1 className="display mt-4 text-[clamp(2.5rem,5.5vw,4.25rem)]">How Surety decides, and what it can and cannot claim.</h1>
        <p className="mt-6 text-[1.125rem] leading-relaxed text-ink-2">
          Surety separates four questions that are easy to blur: what was found, whether the quoted evidence exists, whether it
          establishes the claim, and whether the search was thorough enough to stop. Models answer the first and third. Code answers the
          second and fourth, the same way every time.
        </p>
      </header>

      <div className="mt-14 grid gap-12 grid-cols-1 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="On this page" className="hidden lg:block">
          <ol className="sticky top-6 space-y-2 border-l border-rule pl-4 text-sm">
            {SECTIONS.map(([id, title]) => (
              <li key={id}>
                <a href={`#${id}`} className="text-ink-2 hover:text-ink">{title}</a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="min-w-0 space-y-20">
          <Section id="lifecycle" title="The lifecycle">
            <p>
              An investigation is created, then investigates until it reaches one of three conclusions: certified, refused or escalated.
              It can be cancelled at any point. If the model fails repeatedly it stops as failed, and can be resumed without paying twice
              for calls already made.
            </p>
            <ol className="mt-6 grid gap-px bg-rule sm:grid-cols-5">
              {LOOP.map(([name, body], i) => (
                <li key={name} className="bg-paper p-4">
                  <span className="num font-mono text-xs text-ink-3">{String(i + 1).padStart(2, "0")}</span>
                  <p className="mt-2 font-medium text-ink">{name}</p>
                  <p className="mt-1 text-sm text-ink-2">{body}</p>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-sm text-ink-3">The loop returns to Assess after every run, until a decision other than Run is made.</p>
          </Section>

          <Section id="roles" title="Who does what">
            <p>
              Each step is done by the cheapest thing that can be trusted with it. Where a model is used, its output is checked by code
              or by a second, independent reading before it counts.
            </p>
            <Table head={["Step", "Done by", "Why"]} rows={ROLES.map((r) => [...r])} />
            <Todo>
              SubQ Snap: the engine includes a Snap client for fast typed decisions. Name the step it serves in the recorded runs before
              publishing this page.
            </Todo>
          </Section>

          <Section id="evidence" title="Evidence checks">
            <p>Every quoted passage gets one of four results. Only the first two count as evidence that exists.</p>
            <Table
              head={["Quote check", "Meaning"]}
              rows={(Object.keys(QUOTE_CHECK) as QuoteStatus[]).map((k) => [QUOTE_CHECK[k].label, QUOTE_CHECK[k].meaning])}
            />
            <p className="mt-8">A finding then has one of these statuses. Only supported items enter an estimate.</p>
            <ul className="mt-4 divide-y divide-rule border-y border-rule">
              {STATUS_ORDER.map((s: FindingStatus) => (
                <li key={s} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[13rem_minmax(0,1fr)]">
                  <StatusLabel status={s} className="text-ink" />
                  <span className="text-ink-2">{STATUS[s].meaning}</span>
                </li>
              ))}
            </ul>
          </Section>

          <Section id="strategies" title="Methods">
            <p>
              Repeating one method finds the same things again, so the policy switches to a method that differs from those already tried
              once repeats stop adding items. Whole-record methods come first for contradictions; a window sweep comes first for change
              impact.
            </p>
            <Table head={["Method", "What it does"]} rows={STRATEGIES.map((s) => [s, describeStrategy(s)])} mono />
          </Section>

          <Section id="estimators" title="Estimators and assumptions">
            <p>
              Each run is treated as a sample: the set of supported items it found. Items found by many runs suggest few remain; items
              found only once suggest more are out there.
            </p>
            <dl className="mt-6 divide-y divide-rule border-y border-rule">
              <div className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[13rem_minmax(0,1fr)]">
                <dt className="font-medium">Chao2</dt>
                <dd className="text-ink-2">
                  Incidence-based richness across every run, with a log-normal 95% interval. A lower bound when items differ in how easy
                  they are to detect.
                </dd>
              </div>
              <div className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[13rem_minmax(0,1fr)]">
                <dt className="font-medium">Chapman</dt>
                <dd className="text-ink-2">
                  A two-method estimate between each pair of methods that contributed supported items. Meaningful only if the methods
                  detect items independently.
                </dd>
              </div>
            </dl>
            <h3 className="mt-8 text-sm font-medium">Assumptions, as recorded in every report</h3>
            {report ? (
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-ink-2 marker:font-mono marker:text-xs marker:text-ink-3">
                {report.assumptions.map((a) => <li key={a} className="pl-1">{a}</li>)}
              </ol>
            ) : (
              <p className="mt-3 text-ink-3">The assumptions are read from a recording; none is listed yet.</p>
            )}
          </Section>

          <Section id="policy" title="Policy rules">
            <p>
              The policy is two pure functions: one assesses the recorded state, the other decides. The first rule that applies wins, and
              its name is written into the journal with a plain explanation.
            </p>
            <Table head={["Rule", "When it applies"]} rows={RULES.map((r) => [r, describeRule(r).split(": ")[1] ?? ""])} mono />
            {policy ? (
              <>
                <h3 className="mt-8 text-sm font-medium">Thresholds in policy version {policy.version}</h3>
                <Table
                  head={["Threshold", "Value", "Meaning"]}
                  rows={Object.entries(policy.thresholds).map(([k, v]) => [k, String(v), THRESHOLDS[k] ?? ""])}
                  mono
                />
              </>
            ) : null}
          </Section>

          <Section id="claims" title="What we can and cannot claim">
            <div className="grid gap-px bg-rule md:grid-cols-2">
              <div className="bg-paper p-6">
                <h3 className="font-medium text-supported">We can claim</h3>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-ink-2">
                  <li>Every counted finding quotes passages that exist where they are cited.</li>
                  <li>Every counted finding was judged to be established by its passages, and the judge is named.</li>
                  <li>Every decision follows from the recorded state by a named rule, and can be recomputed offline.</li>
                  <li>When the conditions are not met, the investigation does not certify.</li>
                </ul>
              </div>
              <div className="bg-paper p-6">
                <h3 className="font-medium text-refused">We cannot claim</h3>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-ink-2">
                  <li>That a certified investigation found everything. An item no method can see is outside every estimate.</li>
                  <li>That the support judge is never wrong. It is a model, checked against ground truth where ground truth exists.</li>
                  <li>That whole-record reading beats search on every task. It does not.</li>
                  <li>That two runs agreeing means coverage. Repeats share blind spots.</li>
                </ul>
              </div>
            </div>
          </Section>

          <Section id="record" title="Experimental record">
            <p>
              The numbers below come from machine-readable results produced by the engine. Until they are filled in from those files,
              each slot says so.
            </p>
            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-[36rem] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-ink text-left">
                    <th scope="col" className="py-2 pr-4 font-medium">Measure</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Value</th>
                    <th scope="col" className="py-2 font-medium">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {RECORD.map((r) => (
                    <tr key={r.measure} className="border-b border-rule align-top">
                      <td className="py-3 pr-4 text-ink">{r.measure}</td>
                      <td className="py-3 pr-4">
                        {r.value ?? <span className="inline-block border border-dashed border-rule-2 px-2 py-0.5 font-mono text-xs text-ink-3">TODO</span>}
                      </td>
                      <td className="py-3 font-mono text-xs text-ink-3">{r.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-sm text-ink-3">
              The Nightshift EU benchmark is independently authored by Atropos Nightshift; its 30 contradictions were planted.
            </p>
          </Section>

          <Section id="verify" title="Verify a receipt">
            <p>
              Download a receipt from any replay and run the verifier against the same corpus. It needs no model and no API key. It
              re-derives the hash chain, the corpus fingerprint, every quote check, every deduplication, every assessment and every policy
              decision.
            </p>
            <div className="mt-5 flex items-center justify-between gap-2 bg-paper-2 py-2 pl-3 pr-1">
              <code className="overflow-x-auto whitespace-nowrap font-mono text-sm">{VERIFY_COMMAND}</code>
              <CopyButton text={VERIFY_COMMAND} />
            </div>
            {index[0] ? (
              <p className="mt-4 text-sm">
                <Link href={`/investigations/${index[0].slug}/#receipt`} className="link text-ink-2">Open a receipt</Link>
              </p>
            ) : null}
          </Section>
        </div>
      </div>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-8">
      <h2 id={`${id}-h`} className="border-t border-ink pt-4 font-serif text-[2rem] leading-tight">{title}</h2>
      <div className="mt-5 max-w-3xl leading-relaxed text-ink-2 [&>p]:max-w-prose">{children}</div>
    </section>
  );
}

function Table({ head, rows, mono }: { head: string[]; rows: string[][]; mono?: boolean }) {
  return (
    <div className="mt-6 overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-ink text-left">
            {head.map((h) => (
              <th key={h} scope="col" className="py-2 pr-4 font-medium text-ink">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-b border-rule align-top">
              {r.map((cell, i) => (
                <td key={i} className={`py-3 pr-4 ${i === 0 ? `text-ink ${mono ? "whitespace-nowrap font-mono text-[0.8125rem]" : "font-medium"}` : "text-ink-2"}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Todo({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-5 border border-dashed border-rule-2 px-4 py-3 text-sm text-ink-2">
      <span className="mr-2 font-mono text-xs text-ink-3">TODO</span>
      {children}
    </p>
  );
}
