import type { Metadata } from "next";
import { Suspense } from "react";
import { loadIndex } from "@/lib/recordings";
import { LiveConsole } from "@/components/live/LiveConsole";

export const metadata: Metadata = {
  title: "Live",
  description: "Start a real Surety investigation of a registered record or your own files, and follow its journal as it is written.",
};

export default async function LivePage() {
  const replays = await loadIndex();
  return (
    <div className="pb-10">
      <header className="wrap pb-10 pt-12 sm:pt-16">
        <p className="label">Live</p>
        <h1 className="display mt-4 max-w-4xl text-[clamp(2.5rem,5.5vw,4.25rem)]">Start an investigation and watch its journal grow.</h1>
        <p className="mt-5 max-w-2xl text-[1.0625rem] leading-relaxed text-ink-2">
          Investigate a registered record or your own text files. A live run uses the same workspace as a replay: every panel is
          rebuilt from the events the API streams, as they are written, so the page shows what the journal holds and nothing more.
        </p>
      </header>
      <Suspense fallback={<p className="wrap text-ink-3">Loading.</p>}>
        <LiveConsole replays={replays} />
      </Suspense>
    </div>
  );
}
