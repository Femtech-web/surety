"use client";

import { useState } from "react";

export function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="rounded px-2 py-1 font-mono text-[11px] text-fg-3 transition-colors hover:bg-surface hover:text-fg"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }, () => undefined);
      }}
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}
