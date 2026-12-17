import type { Excerpts } from "./contract";
import { formatDuration, formatInt, formatUsd } from "./format";
import { countByStatus, itemsOf, type InvestigationState, type Item } from "./investigation";
import type { Reviews } from "./local";
import { JUDGE_CHECKS, PHASE, STATUS, TASK, describeEstimator, describeRule, describeStrategy, interval, plainUnmet } from "./vocabulary";

/** Engine reasons name estimators by id ("chapman:expandxlens"); readers get their names. */
export function plainReason(reason: string): string {
  return reason.replace(/^(chao2|jackknife1|chapman:[a-z]+x[a-z]+): /, (_, id: string) => `${describeEstimator(id)}: `);
}

export type ReportFacts = {
  title: string;
  outcome: string;
  outcomeSentence: string;
  decided: boolean;
  counts: ReturnType<typeof countByStatus>;
  supported: Item[];
  review: Item[];
  rejected: Item[];
  bound: { remaining: number; allowed: number; method: string } | null;
  unmet: string[];
  unmetTechnical: string[];
  spent: number;
  seconds: number | null;
};

/** The facts every view of the report shares: the Report tab, the Markdown export and the Overview. */
export function reportFacts(s: InvestigationState, title?: string): ReportFacts {
  const items = itemsOf(s);
  const counts = countByStatus(items);
  const a = s.assessments.at(-1) ?? null;
  let bound: ReportFacts["bound"] = null;
  for (const e of a?.estimates ?? []) {
    const allowed = Math.max(1, s.policy.thresholds.tolerance * e.estimate);
    if (!bound || e.remaining_upper > bound.remaining) bound = { remaining: e.remaining_upper, allowed, method: describeEstimator(e.method) };
  }
  const unmet = a ? plainUnmet(a.reasons) : [];
  const unmetTechnical = a ? a.reasons.map(plainReason) : [];
  const phase = PHASE[s.phase];
  return {
    title: title ?? `${TASK[s.spec.kind].label} in ${s.manifest.name}`,
    outcome: phase.label,
    outcomeSentence: phase.sentence,
    decided: s.conclusion !== null,
    counts,
    supported: items.filter((i) => i.status === "supported"),
    review: items.filter((i) => i.status === "unresolved"),
    rejected: items.filter((i) => i.status === "unsupported" || i.status === "evidence_failed"),
    bound,
    unmet,
    unmetTechnical,
    spent: s.usage.cost_usd,
    seconds: s.concludedT !== null ? s.concludedT - s.t0 : null,
  };
}

const REVIEW_LABEL = { accepted: "accepted by the reviewer", rejected: "rejected by the reviewer", follow_up: "marked for follow-up" } as const;

function passages(i: Item): string {
  return i.evidence
    .map((e) => `   - \`${e.location.doc}:${e.location.line_start}\`${e.location.page ? ` (p. ${e.location.page})` : ""}: "${e.quote.replace(/\s+/g, " ").trim()}"`)
    .join("\n");
}

function judgement(i: Item): string {
  const v = i.verdict;
  if (!v) return "";
  const checks = v.checks
    ? " Checks: " + JUDGE_CHECKS.map((c) => `${c.label} ${v.checks?.[c.key] ?? "unclear"}`).join(", ") + (v.challenge ? `; sceptical reading: ${v.challenge}` : "") + "."
    : "";
  return `   - Judge: ${v.reason}${checks}`;
}

export function reportMarkdown(s: InvestigationState, opts: { title?: string; reviews: Reviews; excerpts?: Excerpts | null; signatureKey?: string | null }): string {
  const f = reportFacts(s, opts.title);
  const task = TASK[s.spec.kind];
  const lines: string[] = [];
  lines.push(`# ${f.title}`, "");
  lines.push(`**Outcome: ${f.outcome}.** ${f.outcomeSentence}`, "");
  lines.push(`- Record: ${s.manifest.name}, ${formatInt(s.manifest.documents)} documents`);
  lines.push(`- Objective: ${s.spec.kind === "change_impact" ? `every location affected by this change: ${(s.spec.change ?? "").split("\n")[0]}` : s.spec.question ?? "every pair of passages, in different documents, that cannot both be true"}`);
  lines.push(`- Spent: ${formatUsd(f.spent)} of ${formatUsd(s.spec.budget_usd)}${f.seconds !== null ? ` over ${formatDuration(f.seconds)}` : ""}`);
  lines.push("", "## Summary", "");
  lines.push(`- ${formatInt(f.counts.supported)} supported ${f.counts.supported === 1 ? task.unit : task.units}`);
  lines.push(`- ${formatInt(f.counts.unresolved)} needing review; ${formatInt(f.counts.unsupported)} rejected by the judge; ${formatInt(f.counts.evidence_failed)} whose quotes were not found`);
  if (f.bound) lines.push(`- Up to ${f.bound.remaining.toFixed(2)} more may remain unfound (${f.bound.method}; the policy allows ${f.bound.allowed.toFixed(2)}). This estimate assumes the readings detect items independently; they share one model.`);
  const decision = s.decisions.at(-1);
  if (decision && f.decided) {
    lines.push("", "## Decision", "", `${describeRule(decision.rule)}.`, "", decision.explanation);
    if (f.unmet.length) lines.push("", "Why it did not stop with confidence:", ...f.unmet.map((u) => `- ${u}`), "", "Technical detail:", ...f.unmetTechnical.map((u) => `- ${u}`));
  }
  const section = (heading: string, items: Item[]) => {
    if (!items.length) return;
    lines.push("", `## ${heading}`, "");
    items.forEach((i, n) => {
      const r = opts.reviews[i.key];
      lines.push(`${n + 1}. **${i.claim}** (${STATUS[i.status].label}${r ? `; ${REVIEW_LABEL[r.decision]}` : ""})`);
      lines.push(passages(i));
      const j = judgement(i);
      if (j) lines.push(j);
      if (r?.note) lines.push(`   - Reviewer note: ${r.note}`);
    });
  };
  section("Supported findings", f.supported);
  section("Findings that need review", f.review);
  section("Rejected and unverified findings (never counted)", f.rejected);
  lines.push("", "## What this report does not establish", "");
  lines.push("- Stopping is a policy decision, not a guarantee of coverage. Items every reading is structurally unable to see are outside every estimate.");
  lines.push("- Semantic support is judged by a model; the deterministic checks only establish that quotes exist where cited.");
  lines.push("", "## Method and cost", "", "| Reading | Findings | Cost | Context tokens |", "|---|---|---|---|");
  for (const r of s.runs) {
    const ctx = Math.max(0, ...r.calls.map((c) => c.usage.input_tokens));
    lines.push(`| ${describeStrategy(r.strategy)} | ${r.status === "completed" ? formatInt(r.findingIds.length) : r.status} | ${formatUsd(r.usage?.cost_usd ?? 0)} | ${formatInt(ctx)} |`);
  }
  const a = s.assessments.at(-1);
  if (a?.estimates.length) {
    lines.push("", "| Estimator | Observed | Estimate | 95% interval |", "|---|---|---|---|");
    for (const e of a.estimates) lines.push(`| ${describeEstimator(e.method)} | ${e.observed} | ${e.estimate.toFixed(2)} | ${interval(e.ci95[0], e.ci95[1])} |`);
  }
  lines.push("", "## Provenance", "");
  lines.push(`- Investigation ${s.id}; ${formatInt(s.events)} journal events; head \`${s.head}\``);
  lines.push(`- Model ${s.model || "subq-savant-1.4"}; support judge ${s.supportJudge}; policy v${s.policy.version}`);
  if (opts.signatureKey) lines.push(`- Receipt signed by key ${opts.signatureKey}`);
  lines.push("- Re-check offline: `surety verify events.jsonl <record>`");
  return lines.join("\n") + "\n";
}
