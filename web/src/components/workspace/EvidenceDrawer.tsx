"use client";

import { useEffect, useRef } from "react";
import type { Excerpt, Excerpts, Location, QuoteCheck } from "@/lib/contract";
import { excerptFor, locationLabel } from "@/lib/corpus";
import type { Item } from "@/lib/investigation";
import { QUOTE_CHECK, STATUS, describeStrategy } from "@/lib/vocabulary";
import { StatusLabel } from "@/components/ui/StatusSwatch";

type Props = {
  item: Item | null;
  /** The key the drawer was opened for; it stays open while that finding is not yet discovered at the replay position. */
  openKey: string | null;
  excerpts: Excerpts | null;
  onClose: () => void;
};

export function EvidenceDrawer({ item, openKey, excerpts, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = openKey !== null;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="evidence-title"
      className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-[42rem] overflow-y-auto border-l border-rule-2 bg-paper p-0 text-ink backdrop:bg-[rgb(20_18_14/0.42)]"
    >
      <div className="min-h-full">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-rule bg-paper px-5 py-3 sm:px-7">
          <p className="label">Evidence{item?.item ? <span className="ml-2 font-mono normal-case tracking-normal">{item.item}</span> : null}</p>
          <button type="button" onClick={onClose} className="px-2 py-1 text-sm text-ink-2 hover:text-ink">
            Close <span aria-hidden="true">×</span>
          </button>
        </div>
        {item ? <Body item={item} excerpts={excerpts} /> : open ? <NotYet /> : null}
      </div>
    </dialog>
  );
}

function NotYet() {
  return (
    <div className="px-5 py-8 sm:px-7">
      <h2 id="evidence-title" className="font-serif text-2xl">Not discovered yet</h2>
      <p className="mt-2 text-ink-2">At this point in the replay, this finding has not been reported. Move the playback forward to see it.</p>
    </div>
  );
}

function Body({ item, excerpts }: { item: Item; excerpts: Excerpts | null }) {
  return (
    <div className="px-5 pb-12 pt-6 sm:px-7">
      <StatusLabel status={item.status} className="text-sm text-ink-2" />
      <h2 id="evidence-title" className="mt-3 font-serif text-[1.625rem] leading-snug">{item.claim}</h2>
      <p className="mt-3 text-sm text-ink-2">{STATUS[item.status].meaning}</p>
      {item.foundBy.length > 0 ? (
        <div className="mt-4 text-sm">
          <p className="text-ink-3">Found by {item.foundBy.length === 1 ? "one method" : `${item.foundBy.length} methods`}</p>
          <ul className="mt-1 space-y-0.5">
            {item.foundBy.map((m) => (
              <li key={m}>
                <span className="font-mono text-[0.8125rem]">{m}</span>
                <span className="text-ink-3"> · {describeStrategy(m)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <section className="mt-8" aria-labelledby="q-exists">
        <h3 id="q-exists" className="border-b border-ink pb-2 text-sm font-medium">1. Do the quoted passages exist where cited?</h3>
        <p className="mt-2 text-sm text-ink-3">Checked by deterministic code against the source text. No model is involved.</p>
        {item.evidence.length === 0 ? (
          <p className="mt-4 text-ink-2">The quotes have not been checked yet.</p>
        ) : (
          <div className="mt-2 divide-y divide-rule">
            {item.evidence.map((ev, i) => (
              <Passage key={i} quote={ev.quote} location={ev.location} check={ev.check} excerpt={excerptFor(excerpts, ev.location)} live={excerpts === null} />
            ))}
          </div>
        )}
      </section>

      <section className="mt-8" aria-labelledby="q-supports">
        <h3 id="q-supports" className="border-b border-ink pb-2 text-sm font-medium">2. Do they establish the claim?</h3>
        <p className="mt-2 text-sm text-ink-3">A separate question: a passage can be quoted exactly and still not prove anything.</p>
        {item.verdict ? (
          <div className="mt-4">
            <p className="text-ink">
              <span className="font-medium">{item.verdict.verdict === "supported" ? "Yes" : item.verdict.verdict === "unsupported" ? "No" : "Undecided"}.</span>{" "}
              {item.verdict.reason || "No reason was recorded."}
            </p>
            <p className="mt-2 font-mono text-xs text-ink-3">judged by {item.verdict.method}</p>
          </div>
        ) : item.status === "evidence_failed" ? (
          <p className="mt-4 text-ink-2">Not judged. A quoted passage failed verification, so the finding never reached the support judge and is not counted.</p>
        ) : (
          <p className="mt-4 text-ink-2">Not judged yet.</p>
        )}
      </section>
    </div>
  );
}

function Passage({ quote, location, check, excerpt, live }: { quote: string; location: Location; check: QuoteCheck; excerpt: Excerpt | null; live: boolean }) {
  const q = QUOTE_CHECK[check.status];
  return (
    <article className="py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-mono text-[0.8125rem] text-ink">{locationLabel(location)}</p>
        <p className="text-sm">
          <span aria-hidden="true" className={`mr-1.5 font-mono ${q.ok ? "text-supported" : "text-refused"}`}>{q.ok ? "✓" : "✕"}</span>
          <span className="text-ink-3">Quote check:</span> <span className="font-medium">{q.label}</span>
        </p>
      </div>
      <p className="mt-1 text-sm text-ink-3">
        {q.meaning}
        {check.status === "elsewhere" && check.found ? ` Found at ${locationLabel(check.found)}.` : ""}
      </p>
      <blockquote className="mt-3 border-l-2 border-rule-2 pl-4 font-serif text-[1.0625rem] italic leading-relaxed text-ink">
        “{quote}”
      </blockquote>
      {excerpt ? (
        <SourceContext excerpt={excerpt} from={location.line_start} to={location.line_end} ok={q.ok} />
      ) : (
        <p className="mt-3 text-sm text-ink-3">
          {live
            ? "The live API does not serve source lines; they are included in recordings and in the verifier's re-check."
            : "No source context was exported for this location."}
        </p>
      )}
    </article>
  );
}

function SourceContext({ excerpt, from, to, ok }: { excerpt: Excerpt; from: number; to: number; ok: boolean }) {
  const end = excerpt.start + excerpt.lines.length - 1;
  return (
    <figure className="mt-4">
      <figcaption className="mb-1.5 flex flex-wrap justify-between gap-x-4 text-xs text-ink-3">
        <span>Source, {excerpt.doc}, lines {excerpt.start}–{end}{excerpt.page ? `, page ${excerpt.page}` : ""}</span>
        <span>{ok ? "cited lines marked" : "cited lines marked; the quote is not there"}</span>
      </figcaption>
      <ol className="overflow-x-auto bg-paper-2 py-2 font-mono text-[0.75rem] leading-[1.65]">
        {excerpt.lines.map((text, i) => {
          const n = excerpt.start + i;
          const cited = n >= from && n <= to;
          return (
            <li
              key={n}
              className={`grid grid-cols-[3.25rem_minmax(0,1fr)] border-l-2 pr-3 ${cited ? "bg-mark" : "border-transparent"}`}
              style={cited ? { borderColor: ok ? "var(--supported)" : "var(--refused)" } : undefined}
            >
              <span className="select-none pr-3 text-right text-ink-3">{n}</span>
              {cited ? (
                <mark className="whitespace-pre-wrap break-words bg-transparent text-ink">
                  <span className="sr-only">Cited line: </span>
                  {text}
                </mark>
              ) : (
                <span className="whitespace-pre-wrap break-words text-ink-2">{text}</span>
              )}
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
