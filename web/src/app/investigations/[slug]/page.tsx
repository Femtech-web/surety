import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { formatInt, formatRecordedAt, formatTokens } from "@/lib/format";
import { loadIndex, loadRecording } from "@/lib/recordings";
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
      <header className="wrap pb-6 pt-8 sm:pt-10">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip">Replay · recorded {formatRecordedAt(rec.recordedAt)}</span>
          <PhaseChip phase={report.phase} />
        </div>
        <h1 className="title mt-4 text-[30px] sm:text-[40px]">{report.title}</h1>
        <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-fg-2">{report.summary}</p>
        <p className="mt-3 font-mono text-[12px] text-fg-3">
          {TASK[report.task].label} · {report.corpus.name} · {formatInt(report.corpus.documents)} documents · {formatTokens(rec.corpusMap.tokens)} tokens per whole-record read
        </p>
      </header>
      <ReplayWorkspace slug={slug} title={report.title} events={rec.events} corpusMap={rec.corpusMap} excerpts={rec.excerpts}
        assumptions={report.assumptions} signatureKey={await signatureKey(slug)} />
    </article>
  );
}
