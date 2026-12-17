"use client";

import { useEffect, useMemo, useState } from "react";
import type { CorpusMap, Excerpts, JournalEvent } from "@/lib/contract";
import { layoutFromMap } from "@/lib/corpus";
import { describeEvent, dwellMs } from "@/lib/event-text";
import { formatOffset } from "@/lib/format";
import { foldEvents } from "@/lib/investigation";
import { Workspace, type Truth } from "./Workspace";

type Props = {
  slug: string; title: string; events: JournalEvent[]; corpusMap: CorpusMap; excerpts: Excerpts; assumptions: string[];
  signatureKey: string | null; truth: Truth | null;
};
const SPEEDS = [1, 2, 4, 8] as const;

/** A recorded investigation, replayed: every view shows the state folded from the journal up to the playback position. */
export function ReplayWorkspace({ slug, title, events, corpusMap, excerpts, assumptions, signatureKey, truth }: Props) {
  const last = events.length - 1;
  const [cursor, setCursor] = useState(last);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(4);
  const state = useMemo(() => foldEvents(events.slice(0, cursor + 1)), [events, cursor]);
  const layout = useMemo(() => layoutFromMap(corpusMap), [corpusMap]);

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      const next = Math.min(last, cursor + 1);
      setCursor(next);
      if (next >= last) setPlaying(false);
    }, dwellMs(events[cursor]!.type) / speed);
    return () => clearTimeout(id);
  }, [playing, cursor, speed, events, last]);

  if (!state) return null;
  const current = events[cursor]!;
  return (
    <>
      <div className="sticky top-14 z-30 border-b border-line bg-bg/90 backdrop-blur print:hidden">
        <div className="wrap flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
          <button type="button" className="btn btn-sm btn-primary w-24" onClick={() => {
            if (playing) return setPlaying(false);
            if (cursor >= last) setCursor(0);
            setPlaying(true);
          }}>
            {playing ? "Pause" : cursor >= last ? "Replay" : "Play"}
          </button>
          <label className="flex min-w-40 flex-1 items-center gap-3">
            <span className="sr-only">Position in the journal</span>
            <input type="range" min={0} max={last} value={cursor} onChange={(e) => { setPlaying(false); setCursor(Number(e.target.value)); }}
              className="h-1 w-full cursor-pointer accent-(--fg)" />
          </label>
          <div className="flex items-center gap-1" role="group" aria-label="Playback speed">
            {SPEEDS.map((s) => (
              <button key={s} type="button" aria-pressed={speed === s} onClick={() => setSpeed(s)}
                className={`rounded px-1.5 font-mono text-[11px] ${speed === s ? "bg-fg text-bg" : "text-fg-3 hover:text-fg"}`}>{s}×</button>
            ))}
          </div>
          <p className="w-full truncate font-mono text-[11px] text-fg-3 sm:w-auto" aria-live="polite">
            {formatOffset(current.t - events[0]!.t)} · {describeEvent(current)}
          </p>
        </div>
      </div>
      <div className="wrap pt-6">
        <Workspace state={state} layout={layout} excerpts={excerpts} assumptions={assumptions} title={title} mode="replay" truth={truth}
          downloads={{ receipt: `/recordings/${slug}/events.jsonl`, signature: signatureKey ? `/recordings/${slug}/signature.json` : null, signatureKey }} />
      </div>
    </>
  );
}
