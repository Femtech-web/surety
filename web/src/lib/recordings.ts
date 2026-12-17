import { readFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import { CaseIndex, CorpusMap, Excerpts, Report, parseJournal, type CaseEntry, type JournalEvent } from "./contract";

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
  return { entry, report, corpusMap, excerpts, events, recordedAt: events[0].t };
}
