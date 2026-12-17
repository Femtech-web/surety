import type { Metadata } from "next";
import Link from "next/link";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadIndex } from "@/lib/recordings";
import { VerifyStudio, type Challenge } from "@/components/verify/VerifyStudio";

export const metadata: Metadata = {
  title: "Verify",
  description: "Check a Surety investigation's receipt, then try to break it: every check runs live, with no AI model involved.",
};

const PROVES = [
  ["The receipt was not edited after the fact", "Every event is hashed with the one before it."],
  ["It was checked against the same documents", "The record's fingerprint is recomputed."],
  ["Every quote is really in the documents", "Each quote is re-checked against the cited lines."],
  ["Every estimate and decision follows from the evidence", "Both are recomputed under the policy version the receipt records."],
  ["This deployment produced it", "Its Ed25519 signature is checked against the published key."],
];

const DOES_NOT = [
  ["That the findings are true", "Whether passages establish a claim is a model's judgement, recorded as given. That is what review is for."],
  ["That nothing was missed", "Estimates of what remains rest on assumptions, and readings by one model can share a blind spot."],
  ["That the model really returned these outputs", "The signature attests the deployment, not the model."],
];

export default async function VerifyPage() {
  const [index, challenges] = await Promise.all([
    loadIndex(),
    readFile(path.join(process.cwd(), "public", "challenges", "sample-port-rules", "index.json"), "utf8").then((t) => JSON.parse(t) as { record: string; signature: string; challenges: Challenge[] }),
  ]);
  return (
    <div className="wrap max-w-4xl pb-10 pt-10">
      <p className="eyebrow">Verify</p>
      <h1 className="title mt-3 text-[32px] sm:text-[40px]">Don&apos;t take our word for it.</h1>
      <p className="mt-3 max-w-3xl text-[16px] leading-relaxed text-fg-2">
        SubQ Savant does the reading and the judging. Everything else Surety reports is computed by code that anyone can re-run from the receipt,
        with no AI model and no key. Check a real investigation, then try to break one.
      </p>

      <div className="mt-8 grid gap-3 md:grid-cols-2">
        <div className="card p-5">
          <h2 className="text-[15px] font-medium text-ok">What a passing check proves</h2>
          <ul className="mt-3 space-y-2.5 text-[13px]">{PROVES.map(([a, b]) => <li key={a}><span className="text-fg">{a}.</span> <span className="text-fg-3">{b}</span></li>)}</ul>
        </div>
        <div className="card p-5">
          <h2 className="text-[15px] font-medium text-bad">What it cannot prove</h2>
          <ul className="mt-3 space-y-2.5 text-[13px]">{DOES_NOT.map(([a, b]) => <li key={a}><span className="text-fg">{a}.</span> <span className="text-fg-3">{b}</span></li>)}</ul>
        </div>
      </div>

      <div className="mt-8">
        <VerifyStudio replays={index.map((c) => ({ slug: c.slug, title: c.title, corpus: c.slug }))} challenges={challenges.challenges}
          signatureUrl={challenges.signature} record={challenges.record} />
      </div>
      <p className="mt-6 text-[13px] text-fg-3">
        The same checks run offline: <code className="font-mono">uv run surety verify events.jsonl &lt;record&gt; --signature signature.json</code>.{" "}
        <Link className="link" href="/docs/receipts/">How receipts work</Link>
      </p>
    </div>
  );
}
