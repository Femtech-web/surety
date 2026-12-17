import type { Metadata } from "next";
import Link from "next/link";
import { formatInt, formatRecordedAt, formatUsd } from "@/lib/format";
import { loadIndex, loadRecording } from "@/lib/recordings";
import { PHASE, TASK } from "@/lib/vocabulary";
import { ReplayWorkspace } from "@/components/workspace/ReplayWorkspace";

export const dynamicParams = false;

export async function generateStaticParams() {
  return (await loadIndex()).map((c) => ({ slug: c.slug }));
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const { report } = await loadRecording(slug);
  return { title: `${report.title}: ${PHASE[report.phase].label}`, description: report.summary };
}

export default async function InvestigationPage({ params }: Params) {
  const { slug } = await params;
  const rec = await loadRecording(slug);
  const { report } = rec;
  const created = rec.events[0]!;
  const spec = created.type === "created" ? created.payload.spec : null;

  return (
    <article>
      <header className="wrap pb-8 pt-10 sm:pt-14">
        <p className="label">
          {report.recorded ? "Replay of a recorded investigation" : "Report of an investigation"}
          <span className="mx-2 text-rule-2" aria-hidden="true">/</span>
          <time dateTime={new Date(rec.recordedAt * 1000).toISOString()} className="normal-case tracking-normal">
            Recorded {formatRecordedAt(rec.recordedAt)}
          </time>
        </p>
        <h1 className="display mt-4 text-[clamp(2.25rem,5vw,3.75rem)]">{report.title}</h1>
        <p className="mt-4 max-w-3xl text-[1.0625rem] leading-relaxed text-ink-2">{report.summary}</p>

        <dl className="mt-7 grid gap-x-8 gap-y-3 border-t border-rule pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Task" value={TASK[report.task].label} />
          <Meta label="Record" value={`${report.corpus.name} · ${formatInt(report.corpus.documents)} documents · ${formatInt(rec.corpusMap.tokens)} tokens per whole-record read, line numbers included`} />
          <Meta label="Budget" value={spec ? formatUsd(spec.budget_usd) : "—"} />
          <Meta label="Investigation" value={report.id} mono />
        </dl>
        {report.question || report.change ? (
          <details className="mt-4 text-sm">
            <summary className="text-ink-2 hover:text-ink">{report.change ? "The change investigated" : "The question investigated"}</summary>
            <p className="mt-2 max-w-3xl whitespace-pre-wrap text-ink-2">{report.change ?? report.question}</p>
          </details>
        ) : null}
        <p className="mt-5 text-sm text-ink-3">
          Playback is compressed. Times shown beside events are the recorded times since the investigation began.{" "}
          <Link href="/method/" className="link text-ink-2">How the decisions are made</Link>
        </p>
      </header>

      <ReplayWorkspace
        slug={rec.entry.slug}
        events={rec.events}
        corpusMap={rec.corpusMap}
        excerpts={rec.excerpts}
        assumptions={report.assumptions}
      />
    </article>
  );
}

function Meta({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className={`mt-0.5 break-words text-ink ${mono ? "font-mono text-[0.8125rem]" : ""}`}>{value}</dd>
    </div>
  );
}
