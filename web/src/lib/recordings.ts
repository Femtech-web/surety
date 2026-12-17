import { readFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import { CaseIndex, CorpusMap, Excerpts, Report, Results, parseJournal, type CaseEntry, type JournalEvent } from "./contract";
import { countByStatus, foldEvents, itemsOf } from "./investigation";

/* Build-time access to public/recordings. A malformed recording fails the build with the file and field at fault. */

const ROOT = path.join(process.cwd(), "public", "recordings");

export type Recording = {
  entry: CaseEntry;
  report: Report;
  corpusMap: CorpusMap;
  excerpts: Excerpts;
  events: JournalEvent[];
  recordedAt: number;
};

async function readJson<T>(file: string, schema: z.ZodType<T>): Promise<T> {
  const text = await readFile(path.join(ROOT, file), "utf8");
  const parsed = schema.safeParse(JSON.parse(text));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`recordings/${file}: ${issue ? `${issue.path.join(".")}: ${issue.message}` : "invalid"}`);
  }
  return parsed.data;
}

/** public/results.json, one level above the recordings. */
export async function loadResults(): Promise<Results> {
  return readJson(path.join("..", "results.json"), Results);
}

export async function loadIndex(): Promise<CaseEntry[]> {
  return readJson("index.json", CaseIndex);
}

export async function loadReport(slug: string): Promise<Report> {
  return readJson(`${slug}/report.json`, Report);
}

/** The first journal event's timestamp: when the investigation was created. */
async function loadRecordedAt(slug: string): Promise<number> {
  const text = await readFile(path.join(ROOT, slug, "events.jsonl"), "utf8");
  const first = parseJournal(text.split("\n", 1)[0] ?? "")[0];
  if (!first) throw new Error(`recordings/${slug}/events.jsonl is empty`);
  return first.t;
}

export type CaseSummary = { entry: CaseEntry; report: Report; recordedAt: number };

export async function loadCaseSummaries(): Promise<CaseSummary[]> {
  const index = await loadIndex();
  return Promise.all(
    index.map(async (entry) => ({ entry, report: await loadReport(entry.slug), recordedAt: await loadRecordedAt(entry.slug) })),
  );
}

export async function loadRecording(slug: string): Promise<Recording> {
  const entry = (await loadIndex()).find((c) => c.slug === slug);
  if (!entry) throw new Error(`no case "${slug}" in recordings/index.json`);
  const [report, corpusMap, excerpts, journal] = await Promise.all([
    loadReport(slug),
    readJson(`${slug}/corpus-map.json`, CorpusMap),
    readJson(`${slug}/excerpts.json`, Excerpts),
    readFile(path.join(ROOT, slug, "events.jsonl"), "utf8"),
  ]);
  let events: JournalEvent[];
  try {
    events = parseJournal(journal);
  } catch (e) {
    throw new Error(`recordings/${slug}/${e instanceof Error ? e.message : String(e)}`);
  }
  if (events[0]?.type !== "created") throw new Error(`recordings/${slug}/events.jsonl must start with a "created" event`);
  warnOnce(slug, disagreements(events, report));
  return { entry, report, corpusMap, excerpts, events, recordedAt: events[0].t };
}

/** Where the workspace's fold of the journal disagrees with the engine's report.json. Both are projections of the same events. */
function disagreements(events: JournalEvent[], report: Report): string[] {
  const s = foldEvents(events);
  if (!s) return ["the journal is empty"];
  const since = (t: number | null) => (t === null ? null : Math.round((t - s.t0) * 10) / 10);
  const counts = countByStatus(itemsOf(s));
  const checks: [string, unknown, unknown][] = [
    ["phase", s.phase, report.phase],
    ["events", s.events, report.receipt.events],
    ["head", s.head, report.receipt.head],
    ["supported", counts.supported, report.counts.supported ?? 0],
    ["cost_usd", Math.round(s.usage.cost_usd * 1e4) / 1e4, Math.round(report.usage.cost_usd * 1e4) / 1e4],
    ["input_tokens", s.usage.input_tokens, report.usage.input_tokens],
    ["to_decision_s", since(s.concludedT), report.timing.to_decision_s],
  ];
  return checks.filter(([, a, b]) => a !== b).map(([name, a, b]) => `${name}: journal gives ${String(a)}, report.json says ${String(b)}`);
}

const warned = new Set<string>();

function warnOnce(slug: string, problems: string[]) {
  if (problems.length === 0 || warned.has(slug)) return;
  warned.add(slug);
  console.warn(`recordings/${slug}: the replay and report.json disagree\n  ${problems.join("\n  ")}`);
}
