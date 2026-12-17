"use client";

import { useEffect, useMemo, useState } from "react";
import type { CorpusMap, Excerpts, JournalEvent } from "@/lib/contract";
import { layoutFromMap } from "@/lib/corpus";
import { dwellMs } from "@/lib/event-text";
import { foldEvents } from "@/lib/investigation";
import { PlaybackBar, type Speed } from "./PlaybackBar";
import { Workspace } from "./Workspace";

type Props = {
  slug: string;
  events: JournalEvent[];
  corpusMap: CorpusMap;
  excerpts: Excerpts;
  assumptions: string[];
};

/** Replays a recorded journal: the workspace shows the state folded from the first `cursor + 1` events. */
export function ReplayWorkspace({ slug, events, corpusMap, excerpts, assumptions }: Props) {
  const last = events.length - 1;
  const [cursor, setCursor] = useState(last);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(2);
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

  function playPause() {
    if (playing) return setPlaying(false);
    if (cursor >= last) setCursor(0);
    setPlaying(true);
  }

  function seek(index: number) {
    setCursor(Math.max(0, Math.min(last, index)));
    if (index >= last) setPlaying(false);
  }

  if (!state) return null;
  return (
    <>
      <PlaybackBar events={events} cursor={cursor} playing={playing} speed={speed} onPlayPause={playPause} onSeek={seek} onSpeed={setSpeed} />
      <div className="wrap pt-10">
        <Workspace
          state={state}
          layout={layout}
          excerpts={excerpts}
          assumptions={assumptions}
          totalEvents={events.length}
          download={{ href: `/recordings/${slug}/events.jsonl`, filename: "events.jsonl" }}
        />
      </div>
    </>
  );
}
