import type {
  Assessment,
  Call,
  Decision,
  Finding,
  FindingStatus,
  JournalEvent,
  Location,
  Manifest,
  Phase,
  Policy,
  QuoteCheck,
  Spec,
  Strategy,
  SupportCheck,
  Usage,
} from "./contract";
import { describeEstimator } from "./vocabulary";

/*
 * Investigation state is a fold over the journal, exactly as in surety/engine/investigation.py. Replay folds a prefix of
 * a recorded journal; live folds events as they stream in. Both use applyEvent.
 */

export type Run = {
  runId: string;
  strategy: string;
  startedSeq: number | null;
  startedT: number | null;
  projectedCostUsd: number | null;
  status: "running" | "completed" | "failed";
  /** Seconds until the model had processed its whole input and began writing (first streamed token), if recorded. */
  readSeconds: number | null;
  endedSeq: number | null;
  endedT: number | null;
  usage: Usage | null;
  calls: Call[];
  wallSeconds: number | null;
  findingIds: string[];
  error: string | null;
};

export type DecisionEntry = Decision & {
  seq: number;
  t: number;
  remainingBudgetUsd: number | null;
  projectedCosts: Record<string, number>;
  assessment: Assessment | null;
  runId: string | null;
};

export type AssessmentEntry = Assessment & { seq: number; t: number };

export type Conclusion =
  | { phase: "certified" | "refused" | "escalated"; seq: number; decision: Decision }
  | { phase: "cancelled" | "failed"; seq: number; reason: string };

export type InvestigationState = {
  id: string;
  spec: Spec;
  manifest: Manifest;
  policy: Policy;
  supportJudge: string;
  model: string;
  t0: number;
  phase: Phase;
  cursor: number;
  head: string;
  events: number;
  lastEvent: { seq: number; type: JournalEvent["type"]; t: number };
  findings: Record<string, Finding & { seq: number }>;
  findingOrder: string[];
  checks: Record<string, QuoteCheck[]>;
  itemOf: Record<string, string>;
  verdictOfItem: Record<string, SupportCheck & { seq: number }>;
  runs: Run[];
  decisions: DecisionEntry[];
  assessments: AssessmentEntry[];
  usage: Usage;
  firstInformationT: number | null;
  firstSupportedT: number | null;
  conclusion: Conclusion | null;
  concludedT: number | null;
};

const ZERO_USAGE: Usage = { input_tokens: 0, cached_tokens: 0, output_tokens: 0, cost_usd: 0, calls: 0, estimated_usd: 0 };

function addUsage(a: Usage, b: Usage): Usage {
  return {
    input_tokens: a.input_tokens + b.input_tokens,
    cached_tokens: a.cached_tokens + b.cached_tokens,
    output_tokens: a.output_tokens + b.output_tokens,
    cost_usd: a.cost_usd + b.cost_usd,
    calls: a.calls + b.calls,
    estimated_usd: a.estimated_usd + b.estimated_usd,
  };
}

export function strategyName(s: Strategy | null): string | null {
  return s ? s.family + (s.lens ? `/${s.lens}` : "") : null;
}

function updateRun(runs: Run[], runId: string, patch: Partial<Run>, strategy: string): Run[] {
  const i = runs.findIndex((r) => r.runId === runId);
  if (i < 0) {
    const fresh: Run = {
      runId, strategy, startedSeq: null, startedT: null, projectedCostUsd: null, status: "running", readSeconds: null,
      endedSeq: null, endedT: null, usage: null, calls: [], wallSeconds: null, findingIds: [], error: null,
    };
    return [...runs, { ...fresh, ...patch }];
  }
  const next = runs.slice();
  next[i] = { ...runs[i]!, ...patch };
  return next;
}

export function applyEvent(state: InvestigationState | null, ev: JournalEvent): InvestigationState {
  if (ev.type === "created") {
    const p = ev.payload;
    return {
      id: p.id, spec: p.spec, manifest: p.manifest, policy: p.policy, supportJudge: p.support_judge, model: p.model,
      t0: ev.t, phase: "investigating", cursor: ev.seq, head: ev.hash, events: 1,
      lastEvent: { seq: ev.seq, type: ev.type, t: ev.t },
      findings: {}, findingOrder: [], checks: {}, itemOf: {}, verdictOfItem: {}, runs: [], decisions: [], assessments: [],
      usage: ZERO_USAGE, firstInformationT: null, firstSupportedT: null, conclusion: null, concludedT: null,
    };
  }
  if (!state) throw new Error(`the journal must start with a "created" event, not "${ev.type}"`);
  if (ev.seq <= state.cursor) return state;
  const s: InvestigationState = {
    ...state, cursor: ev.seq, head: ev.hash, events: state.events + 1, lastEvent: { seq: ev.seq, type: ev.type, t: ev.t },
  };
  switch (ev.type) {
    case "assessed":
      s.assessments = [...s.assessments, { ...ev.payload, seq: ev.seq, t: ev.t }];
      break;
    case "decided": {
      const { projected_costs, remaining_budget_usd, ...decision } = ev.payload;
      s.decisions = [...s.decisions, {
        ...decision, seq: ev.seq, t: ev.t, remainingBudgetUsd: remaining_budget_usd, projectedCosts: projected_costs,
        assessment: s.assessments.at(-1) ?? null, runId: null,
      }];
      break;
    }
    case "run_started": {
      const p = ev.payload;
      s.runs = updateRun(s.runs, p.run_id, {
        startedSeq: ev.seq, startedT: ev.t, projectedCostUsd: p.projected_cost_usd, status: "running",
      }, strategyName(p.strategy)!);
      const last = s.decisions.at(-1);
      if (last && last.action === "run" && last.runId === null) {
        s.decisions = [...s.decisions.slice(0, -1), { ...last, runId: p.run_id }];
      }
      break;
    }
    case "run_progress": {
      const p = ev.payload;
      const run = s.runs.find((r) => r.runId === p.run_id);
      if (run && run.readSeconds === null) {
        s.runs = s.runs.map((r) => (r.runId === p.run_id ? { ...r, readSeconds: p.first_token_seconds } : r));
      }
      break;
    }
    case "run_completed": {
      const p = ev.payload;
      s.runs = updateRun(s.runs, p.run_id, {
        status: "completed", endedSeq: ev.seq, endedT: ev.t, usage: p.usage, calls: p.calls, wallSeconds: p.wall_seconds,
        findingIds: p.findings.map((f) => f.id),
      }, strategyName(p.strategy)!);
      const findings = { ...s.findings };
      const order = s.findingOrder.slice();
      for (const f of p.findings) {
        if (!findings[f.id]) order.push(f.id);
        findings[f.id] = { ...f, seq: ev.seq };
      }
      s.findings = findings;
      s.findingOrder = order;
      s.usage = addUsage(s.usage, p.usage);
      s.firstInformationT ??= ev.t;
      break;
    }
    case "run_failed": {
      const p = ev.payload;
      s.runs = updateRun(s.runs, p.run_id, { status: "failed", endedSeq: ev.seq, endedT: ev.t, error: p.error, calls: p.calls }, strategyName(p.strategy)!);
      s.usage = p.calls.reduce((u, c) => addUsage(u, c.usage), s.usage);
      break;
    }
    case "evidence_checked":
      s.checks = { ...s.checks, ...ev.payload.checks };
      s.itemOf = { ...s.itemOf, ...ev.payload.items };
      break;
    case "support_judged": {
      const verdicts = { ...s.verdictOfItem };
      for (const [fid, v] of Object.entries(ev.payload.verdicts)) {
        const item = s.itemOf[fid];
        if (item && !verdicts[item]) verdicts[item] = { ...v, seq: ev.seq };
      }
      s.verdictOfItem = verdicts;
      s.usage = addUsage(s.usage, ev.payload.usage);
      if (s.firstSupportedT === null && Object.values(ev.payload.verdicts).some((v) => v.verdict === "supported")) {
        s.firstSupportedT = ev.t;
      }
      break;
    }
    case "concluded":
      s.phase = ev.payload.phase;
      if (ev.payload.phase === "certified" || ev.payload.phase === "refused" || ev.payload.phase === "escalated") {
        s.conclusion = { phase: ev.payload.phase, seq: ev.seq, decision: ev.payload.decision };
      }
      s.concludedT ??= ev.t;
      break;
    case "cancelled":
      s.phase = "cancelled";
      s.conclusion = { phase: "cancelled", seq: ev.seq, reason: ev.payload.reason };
      s.concludedT ??= ev.t;
      break;
    case "failed":
      s.phase = "failed";
      s.conclusion = { phase: "failed", seq: ev.seq, reason: ev.payload.reason };
      s.concludedT ??= ev.t;
      break;
    case "resumed":
      s.phase = "investigating";
      s.conclusion = null;
      s.concludedT = null;
      break;
    case "support_failed":
      if (ev.payload.usage) s.usage = addUsage(s.usage, ev.payload.usage);
      break;
  }
  return s;
}

export function foldEvents(events: readonly JournalEvent[]): InvestigationState | null {
  return events.reduce<InvestigationState | null>(applyEvent, null);
}

/* ---------------------------------------------------------------- derived views (mirror surety/engine/report.py) */

export type Item = {
  key: string;
  item: string | null;
  status: FindingStatus;
  claim: string;
  anchors: Location[];
  foundBy: string[];
  evidence: { quote: string; location: Location; check: QuoteCheck }[];
  verdict: SupportCheck | null;
  firstSeq: number;
  /** The first finding behind this item: a stable identity while a proposal becomes a verified item. */
  firstFinding: string;
};

export function statusOf(s: InvestigationState, fid: string): FindingStatus {
  const checks = s.checks[fid];
  if (!checks) return "proposed";
  const item = s.itemOf[fid];
  if (!item) return "evidence_failed";
  const v = s.verdictOfItem[item];
  if (!v) return "evidence_verified";
  return v.verdict === "supported" ? "supported" : v.verdict === "unsupported" ? "unsupported" : "unresolved";
}

function runFamilies(s: InvestigationState): Map<string, string> {
  return new Map(s.runs.filter((r) => r.status === "completed").map((r) => [r.runId, r.strategy]));
}

export function itemsOf(s: InvestigationState): Item[] {
  const families = runFamilies(s);
  const byKey = new Map<string, Item>();
  for (const fid of s.findingOrder) {
    const f = s.findings[fid]!;
    const item = s.itemOf[fid] ?? null;
    const key = item ?? `unverified:${fid}`;
    let entry = byKey.get(key);
    if (!entry) {
      const v = item ? s.verdictOfItem[item] : undefined;
      entry = {
        key, item, status: statusOf(s, fid), claim: f.claim, anchors: f.anchors, foundBy: [], evidence: [],
        verdict: v ? { verdict: v.verdict, method: v.method, reason: v.reason, score: v.score, checks: v.checks, challenge: v.challenge } : null,
        firstSeq: f.seq, firstFinding: fid,
      };
      byKey.set(key, entry);
    }
    const family = families.get(f.run_id.split(".")[0]!);
    if (family && !entry.foundBy.includes(family)) entry.foundBy.push(family);
    const checks = s.checks[fid];
    if (entry.evidence.length === 0 && checks) {
      entry.evidence = f.evidence.slice(0, checks.length).map((q, i) => ({ quote: q.text, location: q.location, check: checks[i]! }));
    }
  }
  return [...byKey.values()];
}

/** What each completed run added, measured on supported items (policy_state in investigation.py). */
export type Contribution = { supported: number; newSupported: number; pending: number };

export function runContributions(s: InvestigationState): Map<string, Contribution> {
  const seen = new Set<string>();
  const out = new Map<string, Contribution>();
  for (const r of s.runs) {
    if (r.status !== "completed") continue;
    const sup = new Set<string>();
    let pending = 0;
    for (const fid of r.findingIds) {
      const item = s.itemOf[fid];
      if (!s.checks[fid] || (item && !s.verdictOfItem[item])) pending += 1;
      if (item && s.verdictOfItem[item]?.verdict === "supported") sup.add(item);
    }
    let fresh = 0;
    for (const k of sup) if (!seen.has(k)) fresh += 1;
    sup.forEach((k) => seen.add(k));
    out.set(r.runId, { supported: sup.size, newSupported: fresh, pending });
  }
  return out;
}

export function unresolvedCount(s: InvestigationState): number {
  return Object.values(s.verdictOfItem).filter((v) => v.verdict === "uncertain").length;
}

export const PENDING: readonly FindingStatus[] = ["proposed", "evidence_verified"];

export function countByStatus(items: readonly Item[]): Record<FindingStatus, number> {
  const out: Record<FindingStatus, number> = {
    proposed: 0, evidence_failed: 0, evidence_verified: 0, supported: 0, unsupported: 0, unresolved: 0,
  };
  for (const i of items) out[i.status] += 1;
  return out;
}

export type Condition = { name: string; met: boolean; detail: string };

/** The certification conditions of assess() in surety/assurance/policy.py, laid out one by one. */
export function conditionsOf(a: Assessment, policy: Policy, runs: number, unresolved: number): Condition[] {
  const th = policy.thresholds;
  const methods = Object.values(a.families).filter((n) => n > 0).length;
  const families = Object.entries(a.families).map(([f, n]) => `${f} ${n}`).join(", ");
  const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
  const allowedUnresolved = Math.max(1, th.max_unresolved_share * a.supported_items);
  const methodReason = a.reasons.find((r) => r.includes("method(s)"));
  const out: Condition[] = [
    { name: "Supported findings exist", met: a.supported_items > 0, detail: `${a.supported_items} supported item${a.supported_items === 1 ? "" : "s"}` },
    {
      name: "Independent methods",
      met: !methodReason,
      detail: methodReason ?? `${methods} methods contributed supported items${families ? ` (${families})` : ""}`,
    },
    { name: "Enough investigations to estimate", met: runs >= 2, detail: `${runs} completed run${runs === 1 ? "" : "s"}; 2 needed` },
  ];
  if (a.estimates.length === 0) {
    out.push({ name: "Few items likely remain unfound", met: false, detail: "no estimate yet" });
  } else {
    const over = a.estimates.filter((e) => e.remaining_upper > Math.max(1, th.tolerance * e.estimate));
    out.push({
      name: "Few items likely remain unfound",
      met: over.length === 0,
      detail: a.estimates
        .map((e) => `${describeEstimator(e.method)}: up to ${e.remaining_upper.toFixed(2)} (allowed ${Math.max(1, th.tolerance * e.estimate).toFixed(2)})${e.detail.dependent ? ", dependent, so no evidence of coverage" : ""}`)
        .join("; "),
    });
  }
  out.push(
    { name: "Quoted passages exist", met: a.evidence_validity >= th.min_validity, detail: `${pct(a.evidence_validity)} of quotes found (need ${pct(th.min_validity)})` },
    { name: "Evidence establishes the claims", met: a.support_rate >= th.min_support_rate, detail: `${pct(a.support_rate)} supported (need ${pct(th.min_support_rate)})` },
    {
      name: "Little left unresolved",
      met: a.supported_items === 0 || unresolved <= allowedUnresolved,
      detail: `${unresolved} unresolved (allowed ${Math.floor(allowedUnresolved)})`,
    },
  );
  return out;
}

/** Engine explanations sometimes repeat the rule name as a prefix ("P2-replicate: ..."); the rule is shown separately. */
export function explanationText(d: { rule: string; explanation: string }): string {
  const prefix = `${d.rule}: `;
  return d.explanation.startsWith(prefix) ? d.explanation.slice(prefix.length) : d.explanation;
}

/** Retired families named in a P3 explanation: "x differs from what has been tried (whole retired: why; lens retired: why)". */
export function retiredFamilies(explanation: string): { family: string; why: string }[] {
  const m = /\(([^()]*retired:.*)\)\s*$/.exec(explanation);
  if (!m) return [];
  return m[1]!.split("; ").flatMap((part) => {
    const r = /^(\S+) retired: (.*)$/.exec(part);
    return r ? [{ family: r[1]!, why: r[2]! }] : [];
  });
}

export function withoutRetired(explanation: string): string {
  return explanation.replace(/\s*\([^()]*retired:.*\)\s*$/, "");
}
