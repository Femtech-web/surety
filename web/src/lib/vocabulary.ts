import type { FindingStatus, Phase, QuoteStatus } from "./contract";

/** How each finding status reads and is drawn. Colour is never the only cue: each also has a label and a stroke pattern. */
export type StatusStyle = {
  label: string;
  meaning: string;
  color: string;
  wash: string;
  dash: string | undefined;
  width: number;
  opacity: number;
  linecap: "butt" | "round";
};

export const STATUS: Record<FindingStatus, StatusStyle> = {
  supported: {
    label: "Supported", meaning: "The quoted passages exist where cited, and the judge found they establish the claim.",
    color: "var(--ok)", wash: "var(--ok-wash)", dash: undefined, width: 2, opacity: 1, linecap: "round",
  },
  unresolved: {
    label: "Needs review", meaning: "The passages exist, but the judge could not settle whether they establish the claim.",
    color: "var(--warn)", wash: "var(--warn-wash)", dash: "0.1 4", width: 2.5, opacity: 1, linecap: "round",
  },
  unsupported: {
    label: "Rejected", meaning: "The passages exist but do not establish the claim, so it never counts.",
    color: "var(--bad)", wash: "var(--bad-wash)", dash: "6 4", width: 1.5, opacity: 0.9, linecap: "butt",
  },
  evidence_failed: {
    label: "Quote not found", meaning: "A quoted passage is not in the record where it was cited, so the finding never counts.",
    color: "var(--muted)", wash: "var(--surface-2)", dash: "2 3", width: 1.25, opacity: 0.7, linecap: "butt",
  },
  evidence_verified: {
    label: "Being judged", meaning: "The quotes exist; whether they establish the claim is being judged.",
    color: "var(--fg-3)", wash: "var(--surface-2)", dash: undefined, width: 1, opacity: 0.7, linecap: "butt",
  },
  proposed: {
    label: "Being checked", meaning: "Reported by a reading; its quotes are being checked against the record.",
    color: "var(--fg-3)", wash: "var(--surface-2)", dash: undefined, width: 1, opacity: 0.6, linecap: "butt",
  },
};

export const STATUS_ORDER: readonly FindingStatus[] = [
  "supported", "unresolved", "unsupported", "evidence_failed", "evidence_verified", "proposed",
];

export const PHASE: Record<Phase, { label: string; tone: string; wash: string; sentence: string }> = {
  created: { label: "Starting", tone: "var(--fg-2)", wash: "var(--surface-2)", sentence: "The investigation has been set up." },
  investigating: { label: "In progress", tone: "var(--accent)", wash: "var(--accent-wash)", sentence: "Reading, checking and deciding what to do next." },
  certified: {
    label: "Enough evidence to stop", tone: "var(--ok)", wash: "var(--ok-wash)",
    sentence: "Surety found enough evidence to stop looking. That is a judgement under stated assumptions, not proof that nothing was missed.",
  },
  refused: {
    label: "Not enough evidence", tone: "var(--bad)", wash: "var(--bad-wash)",
    sentence: "Surety could not show that the investigation was thorough enough, so it did not sign it off.",
  },
  escalated: { label: "Handed on", tone: "var(--warn)", wash: "var(--warn-wash)", sentence: "Nothing affordable could close the gap, so it was handed to another kind of search." },
  cancelled: { label: "Cancelled", tone: "var(--fg-2)", wash: "var(--surface-2)", sentence: "Stopped before a decision." },
  failed: { label: "Interrupted", tone: "var(--warn)", wash: "var(--warn-wash)", sentence: "The AI service failed repeatedly. The investigation can resume where it stopped, without repeating paid work." },
};

const STRATEGIES: Record<string, string> = {
  whole: "Whole-record reading",
  "lens/wide": "Whole record, exhaustive pass",
  "lens/gaps": "Whole record, focused on unexplored areas",
  "lens/front": "Whole record, focused on the first half",
  "lens/back": "Whole record, focused on the second half",
  expand: "Whole record, following up known findings",
  window: "Section-by-section sweep",
  retrieval: "Keyword retrieval",
  agent: "External search agent",
};

export function describeStrategy(name: string | null): string {
  if (!name) return "";
  return STRATEGIES[name] ?? STRATEGIES[name.split("/")[0]!] ?? name;
}

const RULES: Record<string, string> = {
  "P1-certify": "Stopped: the evidence was enough",
  "P2-replicate": "Read the documents again",
  "P3-complement": "Try a different way of reading",
  "P4-resample": "Repeat a reading that is still finding new evidence",
  "P5-escalate": "Hand the gap to another kind of search",
  "P6-refuse": "Stopped: not enough evidence",
};

export function describeRule(rule: string): string {
  return RULES[rule] ?? rule;
}

export const QUOTE_CHECK: Record<QuoteStatus, { label: string; meaning: string; ok: boolean }> = {
  exact: { label: "Exact match", meaning: "Verbatim at the cited lines.", ok: true },
  normalized: { label: "Match", meaning: "Verbatim at the cited lines once spacing and quote marks are normalised.", ok: true },
  elsewhere: { label: "Elsewhere", meaning: "Verbatim in the document, but not at the cited lines.", ok: false },
  missing: { label: "Not found", meaning: "Not in the document.", ok: false },
};

export const TASK: Record<"contradictions" | "change_impact", { label: string; short: string; unit: string; units: string }> = {
  contradictions: { label: "Conflicting statements", short: "Conflicts", unit: "conflict", units: "conflicts" },
  change_impact: { label: "Impact of a change", short: "Change impact", unit: "affected location", units: "affected locations" },
};

/** The judge's separate questions, in the order it answers them. */
export const JUDGE_CHECKS: { key: string; label: string; question: string }[] = [
  { key: "subject", label: "Same subject", question: "Do the passages and the claim concern the same specific thing?" },
  { key: "scope", label: "Same scope", question: "Does the claim apply to what the passages actually cover?" },
  { key: "temporal", label: "Same period", question: "Do they refer to the same period or version, not superseded?" },
  { key: "numbers", label: "Figures match", question: "Does every figure in the claim match the passages?" },
  { key: "qualifications", label: "No exception", question: "Does no exception or explanation elsewhere remove it?" },
  { key: "entailment", label: "Establishes the claim", question: "Do the passages establish the claim, not just its topic?" },
];

const FAMILIES = ["whole", "lens", "expand", "window", "retrieval", "agent"];

/** The engine's unmet conditions, said plainly. Estimator lines collapse into one: the largest bound is what matters. */
export function plainUnmet(reasons: readonly string[]): string[] {
  const out: string[] = [];
  let worst: { up: number; allowed: number } | null = null;
  for (const r of reasons) {
    const m = r.match(/up to ([\d.]+) items may remain unfound \(allowed ([\d.]+)\)/);
    if (m) {
      const up = Number(m[1]);
      if (!worst || up > worst.up) worst = { up, allowed: Number(m[2]) };
    } else if (r.includes("method(s)")) out.push("The different ways of reading have not yet confirmed each other.");
    else if (r.includes("at least two investigations")) out.push("More than one reading is needed before anything can be estimated.");
    else if (r.includes("no supported findings")) out.push("Nothing has been confirmed yet.");
    else if (r.includes("of cited quotes exist")) out.push("Too many quoted passages could not be found in the documents.");
    else if (r.includes("evidence-verified findings are supported")) out.push("Too many findings were not supported by their own evidence.");
    else if (r.includes("remain unresolved")) out.push(`${r.split(" ")[0]} findings still need a decision.`);
    else out.push(r);
  }
  if (worst) out.unshift(`Up to ${Math.round(worst.up)} more findings may exist; the stopping rule allows about ${Math.round(worst.allowed)}.`);
  return out;
}

export function describeEstimator(method: string): string {
  if (method === "chao2") return "Chao2 across every reading";
  if (method === "jackknife1") return "Jackknife across every reading";
  if (method.startsWith("chapman:")) {
    const pair = method.slice("chapman:".length);
    for (let i = pair.indexOf("x"); i >= 0; i = pair.indexOf("x", i + 1)) {
      const a = pair.slice(0, i);
      const b = pair.slice(i + 1);
      if (FAMILIES.includes(a) && FAMILIES.includes(b)) return `Chapman, ${a} against ${b}`;
    }
  }
  return method;
}

/** Interval ends exactly as the receipt records them (two decimals). Rounding either way could make an interval look as
 * if it covered a value it does not, or failed to cover one it does. */
export function interval(lo: number, hi: number): string {
  return `${lo.toFixed(2)}–${hi.toFixed(2)}`;
}
