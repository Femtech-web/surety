import { formatInt } from "@/lib/format";
import type { InvestigationState } from "@/lib/investigation";
import { CopyButton } from "@/components/ui/CopyButton";

export const VERIFY_COMMAND = "uv run surety verify events.jsonl <corpus-dir>";

type Props = {
  state: InvestigationState;
  total: number | null;
  download: { href: string; filename: string } | null;
};

export function ReceiptPanel({ state, total, download }: Props) {
  const partial = total !== null && state.events < total;
  return (
    <div className="text-sm">
      <p className="text-ink-2">
        Every step is an event in a hash-chained journal. Each event stores the previous event&apos;s hash, so editing, removing or
        reordering any of them breaks every later link.
      </p>
      <dl className="mt-4 divide-y divide-rule border-y border-rule">
        <Row label={partial ? "Events so far" : "Events"} value={partial ? `${formatInt(state.events)} of ${formatInt(total)}` : formatInt(state.events)} />
        <Row label={partial ? "Head at this point" : "Head hash"} value={state.head} mono wrap />
        <Row label="Policy" value={`version ${state.policy.version}`} />
        <Row label="Support judge" value={state.supportJudge} mono />
        {state.model ? <Row label="Model" value={state.model} mono /> : null}
        <Row label="Corpus sha256" value={state.manifest.sha256} mono wrap />
      </dl>
      {download ? (
        <p className="mt-4">
          <a className="btn" href={download.href} download={download.filename}>
            Download receipt <span className="font-mono text-xs text-ink-3">events.jsonl</span>
          </a>
        </p>
      ) : null}
      <p className="mt-5 text-ink-2">Verify it offline, with no model and no API key:</p>
      <div className="mt-2 flex items-center justify-between gap-2 bg-paper-2 py-2 pl-3 pr-1">
        <code className="overflow-x-auto whitespace-nowrap font-mono text-[0.8125rem] text-ink">{VERIFY_COMMAND}</code>
        <CopyButton text={VERIFY_COMMAND} />
      </div>
      <p className="mt-2 text-xs leading-relaxed text-ink-3">
        The verifier re-derives the hash chain, the corpus fingerprint, every quote check, every deduplication, every assessment and
        every policy decision from the corpus and the recorded model outputs.
      </p>
    </div>
  );
}

function Row({ label, value, mono, wrap }: { label: string; value: string; mono?: boolean; wrap?: boolean }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 py-2">
      <dt className="text-ink-3">{label}</dt>
      <dd className={`${mono ? "font-mono text-[0.8125rem]" : ""} ${wrap ? "break-all" : "truncate"} num text-ink`}>{value}</dd>
    </div>
  );
}
