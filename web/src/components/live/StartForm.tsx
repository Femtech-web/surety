"use client";

import { useEffect, useState } from "react";
import { api, type CorpusOption, type Health } from "@/lib/api";
import { formatInt, formatTokens, formatUsd } from "@/lib/format";
import { TASK } from "@/lib/vocabulary";
import { RecordPicker, isSendable, type PickedRecord } from "./RecordPicker";

type Loaded = { corpora: CorpusOption[]; health: Health };
type Source = "registered" | "own";

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Starts an investigation of a registered corpus, or uploads the visitor's own record first and then starts one. */
export function StartForm({ base, onStarted }: { base: string; onStarted: (id: string) => void }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [source, setSource] = useState<Source>("registered");
  const [corpus, setCorpus] = useState("");
  const [task, setTask] = useState<"contradictions" | "change_impact">("contradictions");
  const [question, setQuestion] = useState("");
  const [change, setChange] = useState("");
  const [record, setRecord] = useState<PickedRecord | null>(null);
  const [recordName, setRecordName] = useState("");
  const [recordDescription, setRecordDescription] = useState("");
  const [budget, setBudget] = useState("1.00");
  const [key, setKey] = useState("");
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([api.corpora(base), api.health(base)]).then(
      ([corpora, health]) => {
        if (!live) return;
        setLoaded({ corpora, health });
        setBudget((b) => (Number(b) > health.max_budget_usd ? health.max_budget_usd.toFixed(2) : b));
        const first = corpora.find((c) => !c.uploaded) ?? corpora[0];
        if (first) {
          setCorpus(first.name);
          if (first.task) setTask(first.task);
          setQuestion(first.question ?? "");
          setChange(first.change ?? "");
        }
      },
      (e: unknown) => live && setLoadError(message(e)),
    );
    return () => {
      live = false;
    };
  }, [base]);

  function choose(c: CorpusOption) {
    setCorpus(c.name);
    setTask(c.task ?? "contradictions");
    setQuestion(c.question ?? "");
    setChange(c.change ?? "");
  }

  function pickRecord(r: PickedRecord | null) {
    setRecord(r);
    if (r && !recordName.trim()) setRecordName(r.suggestedName);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const amount = Number(budget);
    if (!Number.isFinite(amount) || amount <= 0) return setError("The budget must be a positive amount in US dollars.");
    const subqKey = key.trim() || null;
    const q = question.trim() || null;

    if (source === "registered") {
      if (!corpus) return setError("Choose a record.");
      if (task === "change_impact" && !change.trim()) return setError("A change-impact investigation needs a description of the change.");
      setProgress("Starting the investigation.");
      try {
        const { id } = await api.start(base, {
          corpus, task, question: task === "contradictions" ? q : null, change: task === "change_impact" ? change.trim() : null, budget_usd: amount,
        }, subqKey);
        onStarted(id);
      } catch (err) {
        setError(message(err));
        setProgress(null);
      }
      return;
    }

    if (!isSendable(record)) return setError("Choose the .txt or .md files that make up your record.");
    if (!recordName.trim()) return setError("Give the record a name.");
    setProgress(`Uploading ${formatInt(record.files.length)} documents.`);
    let uploaded;
    try {
      uploaded = await api.upload(base, { name: recordName.trim(), description: recordDescription.trim(), files: record.files });
    } catch (err) {
      setError(message(err));
      setProgress(null);
      return;
    }
    setProgress("Uploaded. Starting the investigation.");
    try {
      const { id } = await api.start(base, { corpus: uploaded.corpus, task: "contradictions", question: q, change: null, budget_usd: amount }, subqKey);
      onStarted(id);
    } catch (err) {
      const option: CorpusOption = {
        name: uploaded.corpus, description: `Uploaded record: ${recordName.trim()}`, task: "contradictions", question: null, change: null,
        documents: uploaded.documents, tokens: uploaded.estimated_tokens, uploaded: true,
      };
      setLoaded((l) => (l ? { ...l, corpora: [...l.corpora.filter((c) => c.name !== option.name), option] } : l));
      choose(option);
      setSource("registered");
      setError(`Your record was uploaded as ${uploaded.corpus}, but the investigation did not start: ${message(err)}`);
      setProgress(null);
    }
  }

  if (loadError) {
    return (
      <div className="wrap">
        <div className="max-w-3xl border-t border-ink pt-6">
          <h2 className="font-serif text-[1.75rem]">The API did not answer.</h2>
          <p className="mt-3 text-ink-2">{loadError}</p>
          <p className="mt-3 text-sm text-ink-3">Configured API: <code className="font-mono">{base}</code></p>
        </div>
      </div>
    );
  }
  if (!loaded) return <p className="wrap text-ink-3">Loading the records this API can investigate.</p>;

  const registered = loaded.corpora.filter((c) => !c.uploaded);
  const uploaded = loaded.corpora.filter((c) => c.uploaded);
  const { health } = loaded;
  const busy = progress !== null;

  return (
    <form onSubmit={submit} className="wrap grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" noValidate>
      <div className="space-y-8 border-t border-ink pt-6">
        <fieldset>
          <legend className="text-sm font-medium">What to investigate</legend>
          <div className="mt-3 flex flex-wrap gap-1">
            {(
              [
                ["registered", "A registered record"],
                ["own", "Your own record"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className={`cursor-pointer border px-3 py-1.5 text-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink ${
                  source === value ? "border-ink bg-ink text-paper" : "border-rule-2 text-ink-2 hover:text-ink"
                }`}
              >
                <input type="radio" name="source" value={value} checked={source === value} onChange={() => setSource(value)} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        {source === "registered" ? (
          <>
            <fieldset>
              <legend className="text-sm font-medium">Record</legend>
              {loaded.corpora.length === 0 ? (
                <p className="mt-2 text-ink-2">This API has no records yet. Upload your own instead.</p>
              ) : (
                <>
                  <CorpusList corpora={registered} selected={corpus} onChoose={choose} />
                  {uploaded.length > 0 ? (
                    <>
                      <p className="mt-5 text-xs text-ink-3">Uploaded earlier</p>
                      <CorpusList corpora={uploaded} selected={corpus} onChoose={choose} />
                    </>
                  ) : null}
                </>
              )}
            </fieldset>
            <fieldset>
              <legend className="text-sm font-medium">Task</legend>
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                {(["contradictions", "change_impact"] as const).map((t) => (
                  <label key={t} className="flex cursor-pointer items-center gap-2">
                    <input type="radio" name="task" value={t} checked={task === t} onChange={() => setTask(t)} className="accent-[var(--ink)]" />
                    {TASK[t].label}
                  </label>
                ))}
              </div>
            </fieldset>
            {task === "change_impact" ? (
              <label className="block">
                <span className="text-sm font-medium">The change</span>
                <textarea className="field mt-2 min-h-32" value={change} onChange={(e) => setChange(e.target.value)} required />
              </label>
            ) : null}
          </>
        ) : (
          <>
            <div>
              <p className="text-sm font-medium">Your record</p>
              <p className="mt-1 text-sm text-ink-2">
                Every file becomes one document. Surety looks for passages in different documents that contradict each other.
              </p>
              <div className="mt-4">
                <RecordPicker value={record} onChange={pickRecord} />
              </div>
            </div>
            <label className="block">
              <span className="text-sm font-medium">Name</span>
              <input className="field mt-2" value={recordName} maxLength={120} onChange={(e) => setRecordName(e.target.value)} />
            </label>
            <label className="block">
              <span className="text-sm font-medium">Description <span className="font-normal text-ink-3">(optional)</span></span>
              <input className="field mt-2" value={recordDescription} maxLength={500} onChange={(e) => setRecordDescription(e.target.value)} />
            </label>
          </>
        )}

        {source === "own" || task === "contradictions" ? (
          <label className="block">
            <span className="text-sm font-medium">Question <span className="font-normal text-ink-3">(optional)</span></span>
            <textarea
              className="field mt-2 min-h-24"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Leave empty to look for every pair of passages, in two different documents, that cannot both be true."
            />
          </label>
        ) : null}
      </div>

      <div className="space-y-7 border-t border-ink pt-6">
        <dl className="divide-y divide-rule border-y border-rule text-sm">
          <div className="flex items-baseline justify-between gap-4 py-2">
            <dt className="text-ink-2">Most one run may spend</dt>
            <dd className="num font-mono text-ink">{formatUsd(health.max_budget_usd)}</dd>
          </div>
          {health.shared_budget_left_usd !== null ? (
            <div className="flex items-baseline justify-between gap-4 py-2">
              <dt className="text-ink-2">Shared budget left today</dt>
              <dd className="num font-mono text-ink">{formatUsd(health.shared_budget_left_usd)}</dd>
            </div>
          ) : null}
          {health.model ? (
            <div className="flex items-baseline justify-between gap-4 py-2">
              <dt className="text-ink-2">Model</dt>
              <dd className="font-mono text-ink">{health.model}</dd>
            </div>
          ) : null}
          {health.build ? (
            <div className="flex items-baseline justify-between gap-4 py-2">
              <dt className="text-ink-2">API build</dt>
              <dd className="font-mono text-xs text-ink-3">{health.build}</dd>
            </div>
          ) : null}
        </dl>
        <label className="block">
          <span className="text-sm font-medium">Budget for this run, US dollars</span>
          <input className="field num mt-2" type="number" inputMode="decimal" min="0.01" step="0.01" max={health.max_budget_usd} value={budget} onChange={(e) => setBudget(e.target.value)} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">SubQ API key <span className="font-normal text-ink-3">(optional)</span></span>
          <input className="field mt-2 font-mono" type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} />
          <span className="mt-1.5 block text-xs leading-relaxed text-ink-3">
            Runs without a key draw on the shared budget. With your own key, the run is billed to you. It is sent once, with the start
            request, as the X-SubQ-Key header, and never stored by this page.
          </span>
        </label>
        {error ? <p role="alert" className="border-l-2 border-refused pl-3 text-sm text-ink">{error}</p> : null}
        <button type="submit" className="btn btn-primary w-full justify-center" disabled={busy || (source === "registered" ? !corpus : !isSendable(record))}>
          {source === "own" ? "Upload and start" : "Start investigation"}
        </button>
        <p role="status" className="text-sm text-ink-2">{progress ?? ""}</p>
        <p className="text-xs leading-relaxed text-ink-3">
          The workspace fills in only as the API writes events. A run over a long record can take several minutes.
        </p>
      </div>
    </form>
  );
}

function CorpusList({ corpora, selected, onChoose }: { corpora: CorpusOption[]; selected: string; onChoose: (c: CorpusOption) => void }) {
  return (
    <div className="mt-3 divide-y divide-rule border-y border-rule">
      {corpora.map((c) => (
        <label key={c.name} className="flex cursor-pointer gap-3 py-3">
          <input type="radio" name="corpus" value={c.name} checked={selected === c.name} onChange={() => onChoose(c)} className="mt-1 accent-[var(--ink)]" />
          <span className="min-w-0">
            <span className="block break-words font-medium text-ink">{c.uploaded ? c.description ?? c.name : c.name}</span>
            {!c.uploaded && c.description ? <span className="mt-0.5 block text-sm text-ink-2">{c.description}</span> : null}
            <span className="num mt-0.5 block font-mono text-xs text-ink-3">
              {[c.uploaded ? c.name : null, c.documents !== null ? `${formatInt(c.documents)} documents` : null, c.tokens !== null ? `${formatTokens(c.tokens)} tokens` : null]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
        </label>
      ))}
    </div>
  );
}
