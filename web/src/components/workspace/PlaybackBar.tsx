"use client";

import type { JournalEvent } from "@/lib/contract";
import { describeEvent } from "@/lib/event-text";
import { formatOffset } from "@/lib/format";

export const SPEEDS = [1, 2, 4, 8] as const;
export type Speed = (typeof SPEEDS)[number];

type Props = {
  events: readonly JournalEvent[];
  cursor: number;
  playing: boolean;
  speed: Speed;
  onPlayPause: () => void;
  onSeek: (index: number) => void;
  onSpeed: (s: Speed) => void;
};

export function PlaybackBar({ events, cursor, playing, speed, onPlayPause, onSeek, onSpeed }: Props) {
  const last = events.length - 1;
  const current = events[cursor]!;
  const t0 = events[0]!.t;
  const atEnd = cursor >= last;
  const marks = events.flatMap((e, i) => (e.type === "decided" || e.type === "concluded" ? [{ i, final: e.type === "concluded" }] : []));
  const announced = events.slice(0, cursor + 1).findLast((e) => e.type === "decided" || e.type === "concluded" || e.type === "run_completed");

  return (
    <div className="sticky top-0 z-30 border-y border-rule bg-paper">
      <div className="wrap grid grid-cols-[auto_auto] items-center justify-between gap-x-3 gap-y-1.5 py-2 md:flex md:flex-wrap md:justify-start md:gap-x-5 md:py-2.5">
        <div className="flex items-center gap-1">
          <button type="button" onClick={onPlayPause} className="btn btn-primary min-w-[5.75rem] justify-center px-3 md:min-w-[6.5rem]">
            <PlayIcon playing={playing} />
            {playing ? "Pause" : atEnd ? "Replay" : "Play"}
          </button>
          <button type="button" onClick={() => onSeek(last)} disabled={atEnd} className="btn px-3" aria-label="Jump to end">
            <span className="md:hidden">End</span>
            <span className="hidden md:inline">Jump to end</span>
          </button>
        </div>

        <div role="group" aria-label="Playback speed" className="flex items-center">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={s === speed}
              onClick={() => onSpeed(s)}
              className={`num h-8 min-w-9 border-y border-l px-2 font-mono text-xs last:border-r ${
                s === speed ? "border-ink bg-ink text-paper" : "border-rule-2 text-ink-2 hover:text-ink"
              }`}
            >
              {s}×
            </button>
          ))}
        </div>

        <div className="col-span-2 flex min-w-0 items-center gap-4 md:flex-1">
          <div className="relative min-w-0 flex-1">
            <input
              type="range"
              min={0}
              max={last}
              step={1}
              value={cursor}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Position in the event timeline"
              aria-valuetext={`Event ${cursor + 1} of ${events.length}: ${describeEvent(current)}`}
              className="block h-6 w-full cursor-pointer accent-[var(--ink)]"
            />
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-[7px] -bottom-1 h-1.5">
              {marks.map((m) => (
                <span
                  key={m.i}
                  className={`absolute top-0 h-1.5 w-px ${m.final ? "bg-ink" : "bg-ink-3"}`}
                  style={{ left: `${(m.i / Math.max(1, last)) * 100}%` }}
                />
              ))}
            </div>
          </div>
        </div>

        <p className="num col-span-2 flex min-w-0 items-baseline whitespace-nowrap text-xs text-ink-2 md:w-[19rem]">
          <span className="font-mono text-ink">
            {cursor + 1}/{events.length}
          </span>
          <span className="mx-1.5 text-ink-3">·</span>
          <span className="font-mono text-ink-3" title="Recorded time since the investigation was created">{formatOffset(current.t - t0)}</span>
          <span className="mx-1.5 text-ink-3">·</span>
          <span className="min-w-0 truncate" title={describeEvent(current)}>{describeEvent(current)}</span>
        </p>
        <p className="sr-only" aria-live="polite">
          {announced ? describeEvent(announced) : ""}
        </p>
      </div>
    </div>
  );
}

function PlayIcon({ playing }: { playing: boolean }) {
  return (
    <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true">
      {playing ? <path d="M2.5 1.5h2.5v9H2.5zM7 1.5h2.5v9H7z" fill="currentColor" /> : <path d="M2.5 1.2 10.5 6l-8 4.8z" fill="currentColor" />}
    </svg>
  );
}
