"use client";

import { useState } from "react";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button type="button" onClick={copy} className="shrink-0 px-2 py-1 text-xs text-ink-2 underline decoration-rule-2 underline-offset-4 hover:text-ink">
      {copied ? "Copied" : label}
      <span className="sr-only" aria-live="polite">{copied ? "Copied to the clipboard" : ""}</span>
    </button>
  );
}
