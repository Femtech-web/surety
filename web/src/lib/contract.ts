import { z } from "zod";

/*
 * The recording contract, validated at the boundary. Shapes mirror surety/engine (report.py, investigation.py,
 * recording.py). Unknown keys are dropped, so only the fields the workspace reads travel to the browser.
 */

const count = z.number();
const nullableNumber = z.number().nullable();

export const Location = z.object({
  doc: z.string(),
  line_start: z.number().int(),
  line_end: z.number().int(),
  page: z.number().int().nullable().default(null),
});
export type Location = z.infer<typeof Location>;

export const QuoteStatus = z.enum(["exact", "normalized", "elsewhere", "missing"]);
export type QuoteStatus = z.infer<typeof QuoteStatus>;

export const QuoteCheck = z.object({
  status: QuoteStatus,
  cited: Location,
  found: Location.nullable().default(null),
});
export type QuoteCheck = z.infer<typeof QuoteCheck>;

export const SupportCheck = z.object({
  verdict: z.enum(["supported", "unsupported", "uncertain"]),
  method: z.string(),
  reason: z.string().default(""),
  score: z.number().nullable().default(null),
  checks: z.record(z.string(), z.string()).nullable().default(null),
  challenge: z.string().nullable().default(null),
});
export type SupportCheck = z.infer<typeof SupportCheck>;

export const FindingStatus = z.enum(["proposed", "evidence_failed", "evidence_verified", "supported", "unsupported", "unresolved"]);
export type FindingStatus = z.infer<typeof FindingStatus>;

export const Phase = z.enum(["created", "investigating", "certified", "refused", "escalated", "cancelled", "failed"]);
export type Phase = z.infer<typeof Phase>;

export const Strategy = z.object({
  family: z.string(),
  lens: z.string().nullable().default(null),
});
export type Strategy = z.infer<typeof Strategy>;

export const Usage = z.object({
  input_tokens: count.default(0),
  cached_tokens: count.default(0),
  output_tokens: count.default(0),
  cost_usd: count.default(0),
  calls: count.default(0),
  estimated_usd: count.default(0),
});
export type Usage = z.infer<typeof Usage>;

export const Estimate = z.object({
  method: z.string(),
  observed: count,
  estimate: count,
  ci95: z.tuple([count, count]),
  remaining_upper: count,
  detail: z.record(z.string(), z.union([z.number(), z.boolean()])).default({}),
});
export type Estimate = z.infer<typeof Estimate>;

export const Assessment = z.object({
  supported_items: count,
  estimates: z.array(Estimate),
  families: z.record(z.string(), count),
  evidence_validity: count,
  support_rate: count,
  reasons: z.array(z.string()),
  certifiable: z.boolean(),
});
export type Assessment = z.infer<typeof Assessment>;

export const Thresholds = z
  .object({
    tolerance: count,
    min_families: count,
    min_validity: count,
    min_support_rate: count,
    max_unresolved_share: count,
  })
  .catchall(z.union([count, z.boolean()]));
export type Thresholds = z.infer<typeof Thresholds>;

export const Policy = z.object({ version: z.string(), thresholds: Thresholds });
export type Policy = z.infer<typeof Policy>;

export const Decision = z.object({
  action: z.enum(["run", "certify", "refuse", "escalate"]),
  rule: z.string(),
  explanation: z.string(),
  strategy: Strategy.nullable().default(null),
});
export type Decision = z.infer<typeof Decision>;

export const Finding = z.object({
  id: z.string(),
  claim: z.string(),
  anchors: z.array(Location),
  evidence: z.array(z.object({ location: Location, text: z.string() })),
  run_id: z.string(),
});
export type Finding = z.infer<typeof Finding>;

/* ---------------------------------------------------------------- events.jsonl: the hash-chained journal */

const Spec = z.object({
  kind: z.enum(["contradictions", "change_impact"]),
  question: z.string().nullable().default(null),
  change: z.string().nullable().default(null),
  budget_usd: count,
  escalation_available: z.boolean().default(false),
});
export type Spec = z.infer<typeof Spec>;

const Manifest = z.object({
  name: z.string(),
  sha256: z.string(),
  documents: count,
  chars: count,
  files: z.array(z.object({ path: z.string(), lines: count })),
});
export type Manifest = z.infer<typeof Manifest>;

/** One model call, exactly as the engine journalled it: which model, how much context, how fast. */
export const Call = z.object({
  model: z.string().default(""),
  finish: z.string().nullable().default(null),
  first_token_seconds: nullableNumber.default(null),
  from_response_cache: z.boolean().default(false),
  usage: Usage,
});
export type Call = z.infer<typeof Call>;

const payloads = {
  created: z.object({ id: z.string(), spec: Spec, manifest: Manifest, policy: Policy, support_judge: z.string(), model: z.string().default("") }),
  assessed: Assessment,
  decided: Decision.extend({
    projected_costs: z.record(z.string(), count).default({}),
    remaining_budget_usd: nullableNumber.default(null),
  }),
  run_started: z.object({ run_id: z.string(), strategy: Strategy, projected_cost_usd: nullableNumber.default(null) }),
  run_progress: z.object({
    run_id: z.string(),
    call: z.string().default(""),
    first_token_seconds: count,
    meaning: z.string().default(""),
  }),
  run_completed: z.object({
    run_id: z.string(),
    strategy: Strategy,
    usage: Usage,
    wall_seconds: count,
    calls: z.array(Call).default([]),
    findings: z.array(Finding),
  }),
  run_failed: z.object({
    run_id: z.string(),
    strategy: Strategy,
    error: z.string(),
    calls: z.array(Call).default([]),
  }),
  evidence_checked: z.object({
    run_id: z.string(),
    checks: z.record(z.string(), z.array(QuoteCheck)),
    items: z.record(z.string(), z.string()),
    item_anchors: z.record(z.string(), z.array(Location)),
  }),
  support_judged: z.object({
    run_id: z.string(),
    method: z.string(),
    usage: Usage,
    verdicts: z.record(z.string(), SupportCheck),
  }),
  support_failed: z.object({ run_id: z.string(), error: z.string(), usage: Usage.optional() }),
  concluded: z.object({ phase: Phase, decision: Decision }),
  cancelled: z.object({ reason: z.string().default("cancelled") }),
  failed: z.object({ reason: z.string().default("failed") }),
  resumed: z.object({}),
} as const;

export type EventType = keyof typeof payloads;
type PayloadOf<T extends EventType> = z.infer<(typeof payloads)[T]>;

const Envelope = z.object({
  seq: z.number().int().nonnegative(),
  type: z.string(),
  t: count,
  payload: z.unknown(),
  prev: z.string(),
  hash: z.string(),
});

export type JournalEvent = {
  [T in EventType]: { seq: number; type: T; t: number; prev: string; hash: string; payload: PayloadOf<T> };
}[EventType];

function isEventType(type: string): type is EventType {
  return Object.hasOwn(payloads, type);
}

/** Parses one journal event. Returns null for event types this workspace does not know, so a newer engine degrades gracefully. */
export function parseEvent(raw: unknown): JournalEvent | null {
  const env = Envelope.parse(raw);
  if (!isEventType(env.type)) return null;
  const payload = payloads[env.type].parse(env.payload);
  return { ...env, type: env.type, payload } as JournalEvent;
}

export function parseJournal(text: string): JournalEvent[] {
  const events: JournalEvent[] = [];
  text.split("\n").forEach((line, i) => {
    if (!line.trim()) return;
    try {
      const ev = parseEvent(JSON.parse(line));
      if (ev) events.push(ev);
    } catch (e) {
      throw new Error(`events.jsonl line ${i + 1}: ${e instanceof Error ? e.message : String(e)}`);
    }
  });
  return events;
}

/* ---------------------------------------------------------------- report.json, corpus-map.json, excerpts.json, index.json */

export const Report = z.object({
  title: z.string(),
  summary: z.string(),
  recorded: z.boolean().default(false),
  id: z.string(),
  task: Spec.shape.kind,
  question: z.string().nullable().default(null),
  change: z.string().nullable().default(null),
  corpus: z.object({ name: z.string(), sha256: z.string(), documents: count, chars: count }),
  phase: Phase,
  decision: z.object({ action: z.string(), rule: z.string().optional(), explanation: z.string().nullable().default(null) }),
  counts: z.partialRecord(FindingStatus, count),
  assessment: Assessment.nullable(),
  assumptions: z.array(z.string()),
  timing: z.object({
    to_first_information_s: nullableNumber,
    to_first_supported_finding_s: nullableNumber,
    to_decision_s: nullableNumber,
  }),
  usage: Usage,
  receipt: z.object({ events: count, head: z.string(), policy: Policy, support_judge: z.string() }),
});
export type Report = z.infer<typeof Report>;

export const CorpusMap = z.object({
  name: z.string(),
  sha256: z.string(),
  tokens: count,
  documents: z.array(
    z.object({
      path: z.string(),
      lines: count,
      start_token: count,
      tokens: count,
      pages: z.tuple([count, count]).nullable().default(null),
    }),
  ),
});
export type CorpusMap = z.infer<typeof CorpusMap>;

export const Excerpts = z.record(
  z.string(),
  z.object({
    doc: z.string(),
    start: z.number().int(),
    lines: z.array(z.string()),
    token: count,
    page: z.number().int().nullable().default(null),
  }),
);
export type Excerpts = z.infer<typeof Excerpts>;
export type Excerpt = Excerpts[string];

export const CaseEntry = z.object({
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "slugs are lowercase letters, digits and hyphens"),
  title: z.string(),
  summary: z.string(),
  outcome: Phase,
});
export type CaseEntry = z.infer<typeof CaseEntry>;

export const CaseIndex = z.array(CaseEntry);

/* public/results.json: every published number, computed by scripts/build_results.py from receipts and scorers. */
export const ResultRow = z.object({ measure: z.string(), value: z.string(), source: z.string() });
const Case = z.object({ key: z.string(), unit: z.string(), found: z.number(), of: z.number(), wrong: z.number(), missed: z.array(z.string()).nullable() });
const Side = z.object({ cost_usd: z.number(), found: z.number(), wrong: z.number().nullable(), reads: z.number().optional(), wrong_reports: z.number().optional() });

export const Results = z.object({
  generated: z.string(),
  rows: z.array(ResultRow),
  snap: z.object({ used: z.boolean(), statement: z.string(), source: z.string() }),
  cases: z.record(z.string(), Case).default({}),
  diversity: z.object({ record: z.string(), items: z.array(z.string()), rows: z.array(z.object({ label: z.string(), kind: z.string(), found: z.array(z.string()) })) }).nullable().default(null),
  merging: z.array(z.object({ run: z.string(), policy: z.string(), outcome: z.string(), unit: z.string(), of: z.number(), adaptive: Side, merged: Side })).default([]),
});
export type Results = z.infer<typeof Results>;
