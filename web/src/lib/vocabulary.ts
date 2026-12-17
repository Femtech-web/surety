import type { FindingStatus, Phase, QuoteStatus } from "./contract";

/** How each finding status is drawn. Colour is never the only cue: each status also has its own stroke pattern and label. */
export type StatusStyle = {
  label: string;
  meaning: string;
  color: string;
  dash: string | undefined;
  width: number;
  opacity: number;
  linecap: "butt" | "round";
};

export const STATUS: Record<FindingStatus, StatusStyle> = {
  supported: {
    label: "Supported", meaning: "The quoted passages exist and establish the claim.",
    color: "var(--supported)", dash: undefined, width: 2.25, opacity: 1, linecap: "butt",
  },
  unsupported: {
    label: "Unsupported", meaning: "The passages exist but do not establish the claim.",
    color: "var(--refused)", dash: "7 4", width: 1.75, opacity: 1, linecap: "butt",
  },
  unresolved: {
    label: "Unresolved", meaning: "The record does not settle it either way.",
    color: "var(--unresolved)", dash: "0.1 4.5", width: 2.5, opacity: 1, linecap: "round",
  },
  evidence_failed: {
    label: "Evidence failed", meaning: "A quoted passage is not in the record where it was cited.",
    color: "var(--ink-3)", dash: "2 3", width: 1.25, opacity: 0.6, linecap: "butt",
  },
  evidence_verified: {
    label: "Awaiting judgement", meaning: "The quotes exist; whether they establish the claim is not yet judged.",
    color: "var(--ink-2)", dash: undefined, width: 1, opacity: 0.7, linecap: "butt",
  },
  proposed: {
    label: "Proposed", meaning: "Reported by a run; the quotes are not yet checked.",
    color: "var(--ink-3)", dash: undefined, width: 1, opacity: 0.6, linecap: "butt",
  },
};

/** Display order: what was established first, what is still open last. */
export const STATUS_ORDER: readonly FindingStatus[] = [
  "supported", "unresolved", "unsupported", "evidence_failed", "evidence_verified", "proposed",
];

export const PHASE: Record<Phase, { label: string; tone: string; sentence: string }> = {
  created: { label: "Created", tone: "var(--ink-2)", sentence: "The investigation has been set up." },
  investigating: { label: "Investigating", tone: "var(--ink-2)", sentence: "No decision yet." },
  certified: { label: "Certified", tone: "var(--supported)", sentence: "Every assurance condition held, so the investigation stopped." },
  refused: { label: "Refused", tone: "var(--refused)", sentence: "Coverage could not be shown with the methods and budget available." },
  escalated: { label: "Escalated", tone: "var(--estimated)", sentence: "No affordable method could close the gap, so it was handed on." },
  cancelled: { label: "Cancelled", tone: "var(--ink-2)", sentence: "Stopped by the user before a decision." },
  failed: { label: "Failed", tone: "var(--refused)", sentence: "The model failed repeatedly; the investigation can be resumed." },
};

const STRATEGIES: Record<string, string> = {
  whole: "Read the entire record in one pass",
  "lens/wide": "Read the entire record, asked to be exhaustive, secondary findings included",
  "lens/gaps": "Read the entire record, attention on places where nothing is established yet",
  "lens/front": "Read the entire record, attention on its first half",
  "lens/back": "Read the entire record, attention on its second half",
  expand: "Read the entire record, starting from what is already known",
  window: "Sweep the record in consecutive bounded windows",
  retrieval: "Read keyword-retrieved excerpts",
  agent: "Hand over to an external search agent",
};

export function describeStrategy(name: string | null): string {
  if (!name) return "";
  return STRATEGIES[name] ?? STRATEGIES[name.split("/")[0]!] ?? name;
}

const RULES: Record<string, string> = {
  "P1-certify": "Certify: every assurance condition holds",
  "P2-replicate": "Replicate: an estimate needs two independent whole-record reads",
  "P3-complement": "Complement: try a method unlike those already tried",
  "P4-resample": "Resample: whole-record reads are still adding items",
  "P5-escalate": "Escalate: no affordable method left can close the gap",
  "P6-refuse": "Refuse: coverage cannot be shown within the methods and budget",
};

export function describeRule(rule: string): string {
  return RULES[rule] ?? rule;
}

export const QUOTE_CHECK: Record<QuoteStatus, { label: string; meaning: string; ok: boolean }> = {
  exact: { label: "Exact", meaning: "Verbatim at the cited lines.", ok: true },
  normalized: { label: "Normalised", meaning: "Verbatim at the cited lines once whitespace and quote marks are normalised.", ok: true },
  elsewhere: { label: "Elsewhere", meaning: "Verbatim in the document, but not at the cited lines.", ok: false },
  missing: { label: "Missing", meaning: "Not in the document.", ok: false },
};

export const TASK: Record<"contradictions" | "change_impact", { label: string; unit: string }> = {
  contradictions: { label: "Cross-document contradictions", unit: "contradiction" },
  change_impact: { label: "Change impact", unit: "affected location" },
};

const FAMILIES = ["whole", "lens", "expand", "window", "retrieval", "agent"];

/** "chapman:lensxwhole" pairs two family names joined by "x"; family names can contain "x" themselves. */
export function describeEstimator(method: string): string {
  if (method === "chao2") return "Chao2, across every run";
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
