"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { API_BASE, api, type CorpusOption, type Health } from "@/lib/api";
import { formatInt, formatTokens, formatUsd } from "@/lib/format";
import { remember } from "@/lib/local";
import { TASK } from "@/lib/vocabulary";
import { Disclosure } from "@/components/ui/Status";
import { FilePicker, type Picked } from "./FilePicker";

type Task = "contradictions" | "change_impact";
type Source = { kind: "registered"; name: string } | { kind: "upload" };

const DEFAULT_QUESTION = "Find every pair of passages, in two different documents, that make incompatible statements about the same specific subject.";

export function NewInvestigation() {
  const router = useRouter();
  const params = useSearchParams();
  const [corpora, setCorpora] = useState<CorpusOption[] | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [task, setTask] = useState<Task>("contradictions");
  const [source, setSource] = useState<Source | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [recordName, setRecordName] = useState("");
  const [question, setQuestion] = useState("");
  const [change, setChange] = useState("");
  const [budget, setBudget] = useState("0.50");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!API_BASE) return;
    let live = true;
    Promise.all([api.corpora(API_BASE), api.health(API_BASE)]).then(
      ([c, h]) => {
        if (!live) return;
        setCorpora(c);
        setHealth(h);
        setBudget((b) => (Number(b) > h.max_budget_usd ? h.max_budget_usd.toFixed(2) : b));
        const sample = c.find((x) => x.kind === "sample");
        if (params.get("sample") && sample) setSource({ kind: "registered", name: sample.name });
      },
      (e: unknown) => live && setLoadError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      live = false;
    };
  }, [params]);

  if (!API_BASE) {
    return <p className="text-fg-2">Live investigations are not connected on this site. <Link className="link" href="/investigations/">Open a recorded investigation</Link>.</p>;
  }
  if (loadError) return <p className="card p-6 text-fg-2">The API did not answer: {loadError}</p>;
  if (!corpora || !health) return <p className="text-fg-3">Loading the records you can investigate.</p>;

  const options = corpora.filter((c) => (c.task ?? "contradictions") === task);
  const chosen = source?.kind === "registered" ? corpora.find((c) => c.name === source.name) ?? null : null;
  const uploadOk = source?.kind === "upload" && picked && picked.chars <= 13_000_000 && recordName.trim();
  const needChange = task === "change_impact" && !(change.trim() || chosen?.change);
  const ready = (chosen || uploadOk) && !needChange && Number(budget) > 0;

  function chooseTask(t: Task) {
    setTask(t);
    setSource(null);
    setError(null);
  }

  async function start() {
    if (!API_BASE || !ready) return;
    setError(null);
    try {
      let corpus = chosen?.name ?? "";
      let record = chosen?.name ?? recordName.trim();
      if (source?.kind === "upload" && picked) {
        setBusy(`Uploading ${formatInt(picked.files.length)} documents`);
        const up = await api.upload(API_BASE, { name: recordName.trim(), description: "", files: picked.files });
        corpus = up.corpus;
        record = recordName.trim();
      }
      setBusy("Starting");
      const objective = task === "change_impact" ? (change.trim() || chosen?.change || "") : (question.trim() || "");
      const { id } = await api.start(API_BASE, {
        corpus, task, budget_usd: Number(budget),
        question: task === "contradictions" ? objective || null : null,
        change: task === "change_impact" ? objective : null,
      }, key.trim() || null);
      remember({ id, record, task, objective: objective || DEFAULT_QUESTION, at: new Date().toISOString() });
      router.push(`/run/?id=${encodeURIComponent(id)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <Step n={1} title="What should the investigation establish?">
        <div className="grid gap-3 sm:grid-cols-2">
          <Choice active={task === "contradictions"} onClick={() => chooseTask("contradictions")} title={TASK.contradictions.label}
            text="Find statements in different documents that cannot both be true, however far apart they are." />
          <Choice active={task === "change_impact"} onClick={() => chooseTask("change_impact")} title={TASK.change_impact.label}
            text="Given a correction or change, find every place in the record whose content must change." />
        </div>
      </Step>

      <Step n={2} title="Which documents?">
        <div className="grid gap-3">
          {options.map((c) => (
            <Choice key={c.name} active={source?.kind === "registered" && source.name === c.name} onClick={() => setSource({ kind: "registered", name: c.name })}
              title={c.kind === "sample" ? "Sample: port authority rules" : c.name}
              badge={c.kind === "sample" ? "about 2 minutes" : c.minutes ? `about ${c.minutes} minutes` : null}
              text={c.description ?? ""}
              meta={`${formatInt(c.documents ?? 0)} documents · ${formatTokens(c.tokens ?? 0)} tokens`} />
          ))}
          <Choice active={source?.kind === "upload"} onClick={() => setSource({ kind: "upload" })} title="Your own documents"
            text="Upload text or Markdown files." />
        </div>
        {source?.kind === "upload" ? (
          <div className="mt-4 space-y-4 rounded-xl border border-line bg-surface-2 p-4">
            <FilePicker value={picked} onChange={setPicked} />
            <label className="block">
              <span className="text-[13px] font-medium">Name this record</span>
              <input className="field mt-1" value={recordName} onChange={(e) => setRecordName(e.target.value)} placeholder="e.g. Supplier contracts 2025" maxLength={120} />
            </label>
            <p className="text-[12px] leading-relaxed text-fg-3">
              Your files are sent to Subquadratic&apos;s API for processing and stored on the Surety server for {health.retention_days ?? 7} days, then
              deleted. Anyone with the investigation link can read its findings and quoted passages. Do not upload confidential material.
            </p>
          </div>
        ) : null}
      </Step>

      <Step n={3} title="Objective">
        {task === "contradictions" ? (
          <label className="block">
            <span className="text-[13px] text-fg-2">Leave empty to look for every conflict, or narrow it.</span>
            <textarea className="field mt-1 min-h-20" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={DEFAULT_QUESTION} maxLength={4000} />
          </label>
        ) : (
          <label className="block">
            <span className="text-[13px] text-fg-2">Describe the change. {chosen?.change ? "The record's own correction is filled in." : ""}</span>
            <textarea className="field mt-1 min-h-28" value={change || chosen?.change || ""} onChange={(e) => setChange(e.target.value)} maxLength={8000} />
          </label>
        )}
      </Step>

      <Step n={4} title="Budget">
        <div className="flex flex-wrap items-end gap-4">
          <label className="block">
            <span className="text-[13px] text-fg-2">Most this investigation may spend, in US dollars</span>
            <input className="field num mt-1 w-40" type="number" inputMode="decimal" min="0.01" step="0.01" max={health.max_budget_usd} value={budget} onChange={(e) => setBudget(e.target.value)} />
          </label>
          <p className="pb-2 text-[12px] text-fg-3">Up to {formatUsd(health.max_budget_usd)} per run · {formatUsd(health.shared_budget_left_usd ?? 0)} of today&apos;s shared budget left</p>
        </div>
        <p className="mt-2 text-[12px] text-fg-3">
          {chosen?.kind === "sample" ? "The sample costs well under one cent." : "Surety stops early and says why if the budget cannot cover the next step."}
        </p>
        <Disclosure summary="Use your own SubQ key" className="mt-3">
          <input className="field max-w-md font-mono" type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} placeholder="Sent once with the start request; never stored" />
        </Disclosure>
      </Step>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary h-11 px-6" disabled={!ready || busy !== null} onClick={start}>
          {busy ?? "Start investigation"}
        </button>
        <span className="text-[12px] text-fg-3">Runs on SubQ Savant · model {health.model ?? "subq-savant-1.4"} · API build <span className="font-mono">{health.build}</span></span>
      </div>
      {error ? <p className="rounded-lg border border-bad/40 bg-bad-wash px-3 py-2 text-[13px]">{error}</p> : null}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-6" aria-labelledby={`step-${n}`}>
      <h2 id={`step-${n}`} className="flex items-center gap-3 text-[15px] font-medium">
        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-line-strong font-mono text-[11px] text-fg-2">{n}</span>
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Choice({ active, onClick, title, text, badge, meta }: { active: boolean; onClick: () => void; title: string; text: string; badge?: string | null; meta?: string }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={`rounded-xl border p-4 text-left transition-colors ${active ? "border-fg bg-surface-2" : "border-line hover:border-line-strong"}`}>
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-[14px] font-medium">{title}</span>
        {badge ? <span className="chip">{badge}</span> : null}
      </span>
      <span className="mt-1 block text-[13px] leading-relaxed text-fg-2">{text}</span>
      {meta ? <span className="mt-2 block font-mono text-[11px] text-fg-3">{meta}</span> : null}
    </button>
  );
}
