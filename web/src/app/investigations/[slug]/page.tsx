import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { formatInt, formatRecordedAt, formatTokens } from "@/lib/format";
import { loadIndex, loadRecording, loadResults } from "@/lib/recordings";
import { PHASE, TASK } from "@/lib/vocabulary";
import { PhaseChip } from "@/components/ui/Status";
import { ReplayWorkspace } from "@/components/workspace/ReplayWorkspace";

export const dynamicParams = false;

export async function generateStaticParams() {
  return (await loadIndex()).map((c) => ({ slug: c.slug }));
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const { report } = await loadRecording(slug);
  return { title: `${report.title} · ${PHASE[report.phase].label}`, description: report.summary };
}

async function signatureKey(slug: string): Promise<string | null> {
  try {
    return JSON.parse(await readFile(path.join(process.cwd(), "public", "recordings", slug, "signature.json"), "utf8")).key_id ?? null;
  } catch {
    return null;
  }
}

export default async function ReplayPage({ params }: Params) {
  const { slug } = await params;
  const rec = await loadRecording(slug);
  const { report } = rec;
  return (
    <article>
      <header className="wrap pb-4 pt-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="title text-[24px] sm:text-[28px]">{report.title}</h1>
          <PhaseChip phase={report.phase} />
        </div>
        <p className="mt-1.5 font-mono text-[12px] text-fg-3">
          Replay, recorded {formatRecordedAt(rec.recordedAt)} · {TASK[report.task].label} · {formatInt(report.corpus.documents)} documents · {formatTokens(rec.corpusMap.tokens)} tokens per reading
        </p>
        <p className="mt-2 line-clamp-2 max-w-4xl text-[14px] leading-relaxed text-fg-2" title={report.summary}>{report.summary}</p>
      </header>
      <ReplayWorkspace slug={slug} title={report.title} events={rec.events} corpusMap={rec.corpusMap} excerpts={rec.excerpts}
        assumptions={report.assumptions} signatureKey={await signatureKey(slug)} truth={(await loadResults()).cases[slug] ?? null} />
    </article>
  );
}
