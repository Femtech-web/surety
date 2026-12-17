"use client";

import { useState } from "react";
import { formatInt, formatTokens } from "@/lib/format";

export type PickedRecord = {
  files: { path: string; text: string }[];
  skipped: { path: string; why: string }[];
  chars: number;
  suggestedName: string;
};

/* What the API accepts (surety/api/server.py, UploadFile and UploadRequest). The server has the final word. */
const PATH_OK = /^[\p{L}\p{N}_ .()/-]+\.(txt|md)$/u;
const MAX_FILES = 2000;
const USUAL_LIMIT_CHARS = 13_000_000;
const CHARS_PER_TOKEN = 3.8;

async function read(list: FileList): Promise<PickedRecord> {
  const files: PickedRecord["files"] = [];
  const skipped: PickedRecord["skipped"] = [];
  for (const f of Array.from(list)) {
    const path = f.webkitRelativePath || f.name;
    const name = path.split("/").pop() ?? path;
    if (name.startsWith(".")) continue;
    if (!/\.(txt|md)$/i.test(path)) skipped.push({ path, why: "not a .txt or .md file" });
    else if (!PATH_OK.test(path) || path.length > 300 || path.split("/").includes("..")) skipped.push({ path, why: "the name has characters the API does not accept" });
    else files.push({ path, text: await f.text() });
  }
  files.sort((a, b) => a.path.localeCompare(b.path));
  const first = files[0]?.path ?? "";
  const suggestedName = first.includes("/") ? first.split("/")[0]! : first.replace(/\.(txt|md)$/i, "");
  return { files, skipped, chars: files.reduce((n, f) => n + f.text.length, 0), suggestedName };
}

export function RecordPicker({ value, onChange }: { value: PickedRecord | null; onChange: (r: PickedRecord | null) => void }) {
  const [reading, setReading] = useState(false);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const list = e.target.files;
    if (!list || list.length === 0) return;
    setReading(true);
    try {
      onChange(await read(list));
    } finally {
      setReading(false);
      e.target.value = "";
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <label className="btn cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
          Choose files
          <input type="file" multiple accept=".txt,.md,text/plain,text/markdown" onChange={pick} className="sr-only" />
        </label>
        <label className="btn cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
          Choose a folder
          <input type="file" multiple onChange={pick} className="sr-only" {...{ webkitdirectory: "" }} />
        </label>
        {value ? (
          <button type="button" className="px-2 text-sm text-ink-2 underline decoration-rule-2 underline-offset-4 hover:text-ink" onClick={() => onChange(null)}>
            Clear
          </button>
        ) : null}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-ink-3">
        Plain text only: .txt or .md files, read here in your browser and sent to the API. Up to {formatInt(MAX_FILES)} files and about{" "}
        {formatInt(USUAL_LIMIT_CHARS / 1_000_000)} million characters (about 3.5M tokens).
      </p>

      <div role="status" className="mt-4">
        {reading ? <p className="text-sm text-ink-2">Reading the files.</p> : value ? <Summary r={value} /> : null}
      </div>
    </div>
  );
}

function Summary({ r }: { r: PickedRecord }) {
  const over = r.chars > USUAL_LIMIT_CHARS;
  return (
    <div className="border-y border-rule py-3 text-sm">
      <p className="num text-ink">
        {formatInt(r.files.length)} document{r.files.length === 1 ? "" : "s"} · {formatInt(r.chars)} characters · about{" "}
        {formatTokens(Math.round(r.chars / CHARS_PER_TOKEN))} tokens
      </p>
      {r.files.length > MAX_FILES ? <p className="mt-1 text-refused">The API accepts at most {formatInt(MAX_FILES)} files.</p> : null}
      {over ? <p className="mt-1 text-refused">This is over the usual size limit; the API will probably refuse it.</p> : null}
      {r.files.length > 0 ? (
        <ul className="mt-2 space-y-0.5 font-mono text-xs text-ink-2">
          {r.files.slice(0, 6).map((f) => <li key={f.path} className="truncate">{f.path}</li>)}
          {r.files.length > 6 ? <li className="text-ink-3">and {formatInt(r.files.length - 6)} more</li> : null}
        </ul>
      ) : (
        <p className="mt-1 text-ink-2">No .txt or .md files were found in that selection.</p>
      )}
      {r.skipped.length > 0 ? (
        <details className="mt-2 text-xs text-ink-3">
          <summary>{formatInt(r.skipped.length)} file{r.skipped.length === 1 ? "" : "s"} left out</summary>
          <ul className="mt-1 space-y-0.5">
            {r.skipped.slice(0, 20).map((s) => (
              <li key={s.path}><span className="font-mono">{s.path}</span>: {s.why}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

export function isSendable(r: PickedRecord | null): r is PickedRecord {
  return !!r && r.files.length > 0 && r.files.length <= MAX_FILES;
}
