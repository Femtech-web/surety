"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useReducer, useState, useSyncExternalStore } from "react";
import { API_BASE, ApiError, api, controlToken, followEvents, type StreamStatus } from "@/lib/api";
import type { Excerpts } from "@/lib/contract";
import { layoutFromManifest } from "@/lib/corpus";
import { formatOffset } from "@/lib/format";
import { applyEvent } from "@/lib/investigation";
import { TASK } from "@/lib/vocabulary";
import { PhaseChip } from "@/components/ui/Status";
import { Workspace } from "@/components/workspace/Workspace";

const STREAM: Record<StreamStatus, string> = {
  connecting: "Connecting",
  streaming: "Live",
  reconnecting: "Reconnecting from the last event",
  ended: "Journal closed",
};

export function LiveRun() {
  const id = useSearchParams().get("id");
  if (!API_BASE) return <NoApi />;
  if (!id) {
    return (
      <div className="wrap pt-12">
        <p className="text-fg-2">No investigation selected. <Link className="link" href="/new/">Start one</Link> or open <Link className="link" href="/investigations/">your investigations</Link>.</p>
      </div>
    );
  }
  return <LiveWorkspace key={id} base={API_BASE} id={id} />;
}

const noChanges = () => () => {};

/** Live journals arrive over the network: an event before "created" (its parse already reported) is skipped, not fatal. */
function liveReducer(s: ReturnType<typeof applyEvent> | null, ev: Parameters<typeof applyEvent>[1]) {
  return s === null && ev.type !== "created" ? s : applyEvent(s, ev);
}

function LiveWorkspace({ base, id }: { base: string; id: string }) {
  const [state, dispatch] = useReducer(liveReducer, null);
  const [status, setStatus] = useState<StreamStatus>("connecting");
  const [problem, setProblem] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [assumptions, setAssumptions] = useState<string[] | null>(null);
  const [excerpts, setExcerpts] = useState<Excerpts | null>(null);
  const [signatureKey, setSignatureKey] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [generation, setGeneration] = useState(0);
  const canCancel = useSyncExternalStore(noChanges, () => controlToken(id) !== null, () => false);
  const layout = useMemo(() => (state ? layoutFromManifest(state.manifest) : null), [state]);
  const checked = state ? Object.keys(state.checks).length : 0;
  const concluded = state?.conclusion !== null && state !== null;

  useEffect(
    () => (gone ? undefined : followEvents(base, id, { onEvent: dispatch, onStatus: setStatus, onError: setProblem })),
    [base, id, gone, generation],
  );

  useEffect(() => {
    let live = true;
    api.assumptions(base, id).then(
      (a) => live && setAssumptions(a),
      (e: unknown) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 404) {
          setGone(true);
          setStatus("ended");
        } else setProblem(e instanceof Error ? e.message : String(e));
      },
    );
    return () => {
      live = false;
    };
  }, [base, id]);

  useEffect(() => {
    if (!checked) return;
    let live = true;
    api.excerpts(base, id).then((x) => live && setExcerpts(x), () => undefined);
    return () => {
      live = false;
    };
  }, [base, id, checked]);

  useEffect(() => {
    if (!concluded) return;
    let live = true;
    api.signature(base, id).then((s) => live && setSignatureKey(s.key_id), () => undefined);
    return () => {
      live = false;
    };
  }, [base, id, concluded]);

  async function resume() {
    setProblem(null);
    try {
      await api.resume(base, id);
      setStatus("connecting");
      setGeneration((g) => g + 1);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  }

  async function cancel() {
    setCancelling(true);
    try {
      await api.cancel(base, id);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
      setCancelling(false);
    }
  }

  if (gone) {
    return (
      <div className="wrap max-w-2xl pt-12">
        <h1 className="title text-[28px]">This investigation is no longer held by the server.</h1>
        <p className="mt-3 text-fg-2">
          Live investigations and uploaded records are deleted after the retention period. A receipt you downloaded still verifies offline
          with <code className="font-mono text-[13px]">surety verify</code>. Recorded investigations never expire.
        </p>
        <div className="mt-6 flex gap-2"><Link className="btn btn-primary" href="/new/">New investigation</Link><Link className="btn" href="/investigations/">Investigations</Link></div>
      </div>
    );
  }

  const title = state ? `${TASK[state.spec.kind].label} in ${state.manifest.name}` : "Live investigation";
  const last = state?.lastEvent;
  return (
    <article>
      <div className="sticky top-14 z-30 border-b border-line bg-bg/90 backdrop-blur print:hidden">
        <div className="wrap flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
          <p className="flex min-w-0 items-center gap-2 text-[13px]" role="status">
            <span aria-hidden="true" className={`h-2 w-2 rounded-full ${status === "streaming" ? "animate-pulse bg-ok" : status === "ended" ? "bg-fg-3" : "bg-warn"}`} />
            <span>{STREAM[status]}</span>
            {state && last ? <span className="truncate font-mono text-[11px] text-fg-3">· {formatOffset(last.t - state.t0)} · {state.events} events</span> : null}
          </p>
          <div className="flex gap-2">
            {!concluded && canCancel ? <button type="button" className="btn btn-sm" onClick={cancel} disabled={cancelling}>{cancelling ? "Cancelling" : "Cancel investigation"}</button> : null}
            {state?.phase === "failed" && canCancel ? <button type="button" className="btn btn-sm btn-primary" onClick={resume}>Resume</button> : null}
          </div>
        </div>
      </div>
      <header className="wrap pb-6 pt-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip">Live · SubQ Savant</span>
          {state ? <PhaseChip phase={state.phase} /> : null}
        </div>
        <h1 className="title mt-4 text-[28px] sm:text-[36px]">{title}</h1>
        {state ? (
          <p className="mt-2 font-mono text-[12px] text-fg-3">
            {id} · {state.manifest.documents} documents · {state.spec.kind === "contradictions" ? state.spec.question ?? "every conflicting pair" : "change impact"}
          </p>
        ) : null}
        {state ? <p className="mt-3 text-[14px] text-fg-2" aria-live="polite">{latest(state)}</p> : null}
        {problem ? <p className="mt-3 rounded-lg border border-bad/40 bg-bad-wash px-3 py-2 text-[13px]">{problem}</p> : null}
      </header>
      <div className="wrap">
        {state && layout ? (
          <Workspace state={state} layout={layout} excerpts={excerpts} assumptions={assumptions} title={title} mode="live"
            downloads={{ receipt: concluded ? api.receiptUrl(base, id) : null, signature: signatureKey ? api.signatureUrl(base, id) : null, signatureKey }} />
        ) : (
          <p className="card p-6 text-fg-2">Waiting for the first event from the API.</p>
        )}
      </div>
    </article>
  );
}

function latest(state: NonNullable<ReturnType<typeof applyEvent>>): string {
  const run = state.runs.at(-1);
  if (state.conclusion) return "The investigation has concluded. Its receipt is ready below, in Report.";
  if (run?.status === "running") return run.readSeconds ? `Savant read the whole input in ${Math.round(run.readSeconds)} s and is writing its findings.` : "Savant is reading the whole record. Large records take minutes before the first word.";
  return "Checking quotes and judging the evidence.";
}

function NoApi() {
  return (
    <div className="wrap max-w-2xl pt-12">
      <h1 className="title text-[28px]">Live investigations are not connected on this site.</h1>
      <p className="mt-3 text-fg-2">This build has no API configured, so nothing can be started here, and nothing will be simulated. The recorded investigations still work.</p>
      <Link className="btn btn-primary mt-6" href="/investigations/">Recorded investigations</Link>
    </div>
  );
}
