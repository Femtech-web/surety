"use client";

import { useEffect, useMemo, useReducer, useState, useSyncExternalStore } from "react";
import { api, ApiError, controlToken, followEvents, type StreamStatus } from "@/lib/api";
import { layoutFromManifest } from "@/lib/corpus";
import { applyEvent } from "@/lib/investigation";
import { PHASE } from "@/lib/vocabulary";
import { Workspace } from "@/components/workspace/Workspace";

const STATUS_TEXT: Record<StreamStatus, string> = {
  connecting: "Connecting to the journal",
  streaming: "Receiving events as they are written",
  reconnecting: "Connection lost; reconnecting from the last event received",
  ended: "The journal is closed",
};

const noChanges = () => () => {};

/** A live investigation: the same reducer and workspace as a replay, fed by the API's event stream. */
export function LiveInvestigation({ base, id, onNew }: { base: string; id: string; onNew: () => void }) {
  const [state, dispatch] = useReducer(applyEvent, null);
  const [status, setStatus] = useState<StreamStatus>("connecting");
  const [problem, setProblem] = useState<string | null>(null);
  const [assumptions, setAssumptions] = useState<string[] | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [gone, setGone] = useState(false);
  const layout = useMemo(() => (state ? layoutFromManifest(state.manifest) : null), [state]);

  useEffect(
    () => (gone ? undefined : followEvents(base, id, { onEvent: dispatch, onStatus: setStatus, onError: setProblem })),
    [base, id, gone],
  );
  const canCancel = useSyncExternalStore(noChanges, () => controlToken(id) !== null, () => false);

  useEffect(() => {
    let live = true;
    api.assumptions(base, id).then(
      (a) => live && setAssumptions(a),
      (e: unknown) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 404) {
          setGone(true);
          setStatus("ended");
        }
        else setProblem(e instanceof Error ? e.message : String(e));
      },
    );
    return () => {
      live = false;
    };
  }, [base, id]);

  async function cancel() {
    setCancelling(true);
    try {
      await api.cancel(base, id);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
      setCancelling(false);
    }
  }

  const finished = status === "ended" || (state !== null && state.conclusion !== null);

  return (
    <div>
      <div className="sticky top-0 z-30 border-y border-rule bg-paper">
        <div className="wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-2.5">
          <p className="flex min-w-0 items-center gap-2 text-sm" role="status">
            <span
              aria-hidden="true"
              className={`inline-block h-2 w-2 ${status === "streaming" ? "bg-supported" : status === "ended" ? "bg-ink-3" : "bg-estimated"}`}
            />
            <span className="text-ink">{STATUS_TEXT[status]}</span>
            {state ? <span className="num font-mono text-xs text-ink-3">· {state.events} events · {PHASE[state.phase].label}</span> : null}
          </p>
          <div className="flex flex-wrap gap-2">
            {!finished && canCancel ? (
              <button type="button" className="btn" onClick={cancel} disabled={cancelling}>
                {cancelling ? "Cancelling" : "Cancel investigation"}
              </button>
            ) : null}
            <button type="button" className="btn" onClick={onNew}>Start another</button>
          </div>
        </div>
      </div>

      <div className="wrap pt-8">
        <p className="label">
          Live investigation <span className="ml-2 font-mono normal-case tracking-normal text-ink-2">{id}</span>
        </p>
        {problem ? <p className="mt-3 border-l-2 border-refused pl-3 text-sm text-ink">{problem}</p> : null}
        {gone ? (
          <div className="mt-8 max-w-2xl border-t border-ink pt-6">
            <h2 className="font-serif text-[1.75rem]">The server no longer holds this investigation.</h2>
            <p className="mt-3 text-ink-2">
              The demonstration API keeps live investigations only while it is running, and it restarts after a period without
              visitors. Start a new investigation, or open a replay: replays are recorded journals and never expire. A receipt you
              downloaded still verifies offline with <code className="font-mono">surety verify</code>.
            </p>
          </div>
        ) : state && layout ? (
          <div className="mt-8">
            <Workspace
              state={state}
              layout={layout}
              excerpts={null}
              assumptions={assumptions}
              totalEvents={null}
              download={finished ? { href: api.receiptUrl(base, id), filename: "events.jsonl" } : null}
            />
          </div>
        ) : (
          <p className="mt-8 text-ink-2">
            No events yet. The workspace appears when the API writes the investigation&apos;s first event; nothing is shown before it
            happens.
          </p>
        )}
      </div>
    </div>
  );
}
