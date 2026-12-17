import { z } from "zod";
import { Excerpts, parseEvent, type EventType, type JournalEvent } from "./contract";

/* Client for the Surety API (surety/api/server.py). Every response is validated before it reaches the workspace. */

export const API_BASE = (process.env.NEXT_PUBLIC_SURETY_API ?? "").replace(/\/+$/, "") || null;

const Health = z.object({
  ok: z.boolean(),
  max_budget_usd: z.number(),
  shared_budget_left_usd: z.number().nullable().default(null),
  build: z.string().nullable().default(null),
  model: z.string().nullable().default(null),
  retention_days: z.number().nullable().default(null),
  signing_key_id: z.string().nullable().default(null),
  live_large: z.number().nullable().default(null),
});
export type Health = z.infer<typeof Health>;

const CorpusOption = z.object({
  name: z.string(),
  description: z.string().nullable().default(null),
  task: z.enum(["contradictions", "change_impact"]).nullable().default(null),
  question: z.string().nullable().default(null),
  change: z.string().nullable().default(null),
  documents: z.number().nullable().default(null),
  tokens: z.number().nullable().default(null),
  uploaded: z.boolean().nullable().default(false),
  kind: z.enum(["sample", "benchmark", "case"]).nullable().default(null),
  minutes: z.number().nullable().default(null),
});
export type CorpusOption = z.infer<typeof CorpusOption>;

const Started = z.object({ id: z.string(), control_token: z.string() });
const Uploaded = z.object({ corpus: z.string(), sha256: z.string(), documents: z.number(), estimated_tokens: z.number() });
export type Uploaded = z.infer<typeof Uploaded>;

export type UploadRequest = { name: string; description: string; files: { path: string; text: string }[] };
const LiveReport = z.object({ assumptions: z.array(z.string()) });
const Signature = z.object({ key_id: z.string(), head: z.string(), events: z.number(), signed_at: z.string(), signature: z.string() });
export type Signature = z.infer<typeof Signature>;

export type StartRequest = {
  corpus: string;
  task: "contradictions" | "change_impact";
  question: string | null;
  change: string | null;
  budget_usd: number;
};

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request<T>(base: string, path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(base + path, init);
  } catch {
    throw new Error(`The API at ${base} could not be reached.`);
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(errorMessage(body) ?? `The API answered ${res.status} ${res.statusText}.`, res.status);
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new Error(`The API returned an unexpected response for ${path}.`);
  return parsed.data;
}

/** FastAPI errors carry {detail: string} or, for validation errors, {detail: [{msg}]}. */
function errorMessage(body: unknown): string | null {
  if (!body || typeof body !== "object" || !("detail" in body)) return null;
  const d = (body as { detail: unknown }).detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => (x && typeof x === "object" && "msg" in x ? String(x.msg) : String(x))).join("; ");
  return null;
}

export const api = {
  health: (base: string) => request(base, "/api/health", Health),
  corpora: (base: string) => request(base, "/api/corpora", z.array(CorpusOption)),
  upload: (base: string, req: UploadRequest) =>
    request(base, "/api/corpora", Uploaded, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req) }),
  start: async (base: string, req: StartRequest, subqKey: string | null) => {
    const started = await request(base, "/api/investigations", Started, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(subqKey ? { "X-SubQ-Key": subqKey } : {}) },
      body: JSON.stringify(req),
    });
    rememberControl(started.id, started.control_token);
    return { id: started.id };
  },
  assumptions: async (base: string, id: string) => (await request(base, `/api/investigations/${encodeURIComponent(id)}`, LiveReport)).assumptions,
  cancel: (base: string, id: string) =>
    request(base, `/api/investigations/${encodeURIComponent(id)}/cancel`, z.object({ cancelling: z.string() }), {
      method: "POST",
      headers: { "X-Control-Token": controlToken(id) ?? "" },
    }),
  resume: (base: string, id: string) =>
    request(base, `/api/investigations/${encodeURIComponent(id)}/resume`, z.object({ resuming: z.string() }), {
      method: "POST",
      headers: { "X-Control-Token": controlToken(id) ?? "" },
    }),
  receiptUrl: (base: string, id: string) => `${base}/api/investigations/${encodeURIComponent(id)}/receipt`,
  signatureUrl: (base: string, id: string) => `${base}/api/investigations/${encodeURIComponent(id)}/signature`,
  excerpts: (base: string, id: string) => request(base, `/api/investigations/${encodeURIComponent(id)}/excerpts`, Excerpts),
  signature: (base: string, id: string) => request(base, `/api/investigations/${encodeURIComponent(id)}/signature`, Signature),
  phase: async (base: string, id: string) =>
    (await request(base, `/api/investigations/${encodeURIComponent(id)}`, z.object({ phase: z.string() }))).phase,
};

/* Only the browser tab that started an investigation holds its control token, so only it can cancel. */
function rememberControl(id: string, token: string) {
  try {
    sessionStorage.setItem(`surety-control:${id}`, token);
  } catch {
    /* storage unavailable: the investigation runs, but this tab cannot cancel it after a reload */
  }
}

export function controlToken(id: string): string | null {
  try {
    return sessionStorage.getItem(`surety-control:${id}`);
  } catch {
    return null;
  }
}

const STREAMED: EventType[] = [
  "created", "assessed", "decided", "run_started", "run_progress", "run_completed", "run_failed", "evidence_checked",
  "support_judged", "support_failed", "concluded", "cancelled", "failed", "resumed",
];

export type StreamStatus = "connecting" | "streaming" | "reconnecting" | "ended";

/**
 * Follows an investigation's journal over Server-Sent Events. On a dropped connection it reconnects from the last
 * event received (the `after` cursor), so no event is skipped or applied twice. The status starts as "connecting".
 * Returns a function that stops following.
 */
export function followEvents(
  base: string,
  id: string,
  handlers: { onEvent: (ev: JournalEvent) => void; onStatus: (s: StreamStatus) => void; onError: (message: string) => void },
): () => void {
  let after = -1;
  let source: EventSource | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let attempts = 0;

  const connect = () => {
    source = new EventSource(`${base}/api/investigations/${encodeURIComponent(id)}/events?after=${after}`);
    source.onopen = () => {
      attempts = 0;
      handlers.onStatus("streaming");
    };
    for (const type of STREAMED) {
      source.addEventListener(type, (m) => {
        try {
          const ev = parseEvent(JSON.parse((m as MessageEvent<string>).data));
          if (ev && ev.seq > after) {
            after = ev.seq;
            handlers.onEvent(ev);
          }
        } catch (e) {
          handlers.onError(`An event could not be read: ${e instanceof Error ? e.message : String(e)}`);
        }
      });
    }
    source.addEventListener("end", () => {
      stopped = true;
      source?.close();
      handlers.onStatus("ended");
    });
    source.onerror = () => {
      source?.close();
      if (stopped) return;
      attempts += 1;
      handlers.onStatus("reconnecting");
      retry = setTimeout(connect, Math.min(15_000, 1_000 * 2 ** attempts));
    };
  };

  connect();
  return () => {
    stopped = true;
    clearTimeout(retry);
    source?.close();
  };
}
