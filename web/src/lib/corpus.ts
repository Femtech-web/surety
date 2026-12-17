import type { CorpusMap, Excerpt, Excerpts, Location, Manifest } from "./contract";

export type CorpusLayout = {
  name: string;
  sha256: string;
  tokens: number;
  /** True when token positions are estimated from line counts (live runs, which have no corpus map). */
  approximate: boolean;
  documents: { path: string; lines: number; start_token: number; tokens: number }[];
};

const CHARS_PER_TOKEN = 3.8;

export function layoutFromMap(map: CorpusMap): CorpusLayout {
  return { name: map.name, sha256: map.sha256, tokens: map.tokens, approximate: false, documents: map.documents };
}

export function layoutFromManifest(m: Manifest): CorpusLayout {
  const tokens = Math.round(m.chars / CHARS_PER_TOKEN);
  const lines = m.files.reduce((n, f) => n + f.lines, 0) || 1;
  let start = 0;
  const documents = m.files.map((f) => {
    const t = (f.lines / lines) * tokens;
    const doc = { path: f.path, lines: f.lines, start_token: Math.round(start), tokens: Math.round(t) };
    start += t;
    return doc;
  });
  return { name: m.name, sha256: m.sha256, tokens, approximate: true, documents };
}

export function excerptFor(excerpts: Excerpts | null, loc: Location): Excerpt | null {
  return excerpts?.[`${loc.doc}:${loc.line_start}`] ?? null;
}

/** Token offset of a cited line: exact from the recording's excerpts when present, otherwise interpolated within its document. */
export function tokenAt(layout: CorpusLayout, excerpts: Excerpts | null, loc: Location): number | null {
  const ex = excerptFor(excerpts, loc);
  if (ex) return ex.token;
  const d = layout.documents.find((x) => x.path === loc.doc);
  if (!d) return null;
  return d.start_token + (Math.max(0, loc.line_start - 1) / Math.max(1, d.lines)) * d.tokens;
}

export function locationLabel(loc: Location): string {
  const span = loc.line_start === loc.line_end ? `${loc.line_start}` : `${loc.line_start}–${loc.line_end}`;
  return `${loc.doc}:${span}${loc.page ? ` (p. ${loc.page})` : ""}`;
}
