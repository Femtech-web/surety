"use client";

import { useRef, useState } from "react";
import { formatInt } from "@/lib/format";

export type Picked = { files: { path: string; text: string }[]; chars: number; skipped: string[] };

const LIMIT_CHARS = 13_000_000;

/** Reads .txt and .md files (or a folder of them) in the browser; nothing is sent until the investigation starts. */
export function FilePicker({ value, onChange }: { value: Picked | null; onChange: (p: Picked | null) => void }) {
  const files = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);

  async function read(list: FileList | null) {
    if (!list || list.length === 0) return;
    setReading(true);
    const picked: Picked = { files: [], chars: 0, skipped: [] };
    for (const f of Array.from(list)) {
      const path = (f.webkitRelativePath || f.name).replace(/^\/+/, "");
      if (!/\.(txt|md)$/i.test(path)) {
        picked.skipped.push(path);
        continue;
      }
      const text = await f.text();
      picked.files.push({ path, text });
      picked.chars += text.length;
    }
    setReading(false);
    onChange(picked.files.length ? picked : null);
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-sm" onClick={() => files.current?.click()}>Choose files</button>
        <button type="button" className="btn btn-sm" onClick={() => folder.current?.click()}>Choose a folder</button>
        {value ? <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange(null)}>Clear</button> : null}
      </div>
      <input ref={files} type="file" multiple accept=".txt,.md,text/plain,text/markdown" className="sr-only" tabIndex={-1} onChange={(e) => read(e.target.files)} />
      <input ref={folder} type="file" multiple className="sr-only" tabIndex={-1} onChange={(e) => read(e.target.files)}
        {...({ webkitdirectory: "" } as Record<string, string>)} />
      <p className="mt-2 text-[13px] text-fg-2" aria-live="polite">
        {reading ? "Reading files." : value
          ? `${formatInt(value.files.length)} documents, about ${formatInt(Math.round(value.chars / 3.8))} tokens${value.skipped.length ? `; ${value.skipped.length} non-text files skipped` : ""}.`
          : "Plain text or Markdown, up to about 3.5M tokens in total."}
      </p>
      {value && value.chars > LIMIT_CHARS ? <p className="mt-1 text-[13px] text-bad">That is more than the limit of about 3.5M tokens.</p> : null}
    </div>
  );
}
