import type { Metadata } from "next";
import { DocPage, H2, List, Note } from "@/components/docs/Doc";

export const metadata: Metadata = { title: "Security and limitations" };

const REPO = "https://github.com/Femtech-web/surety/blob/main/SECURITY.md";

export default function Security() {
  return (
    <DocPage eyebrow="Under the hood" title="Security and limitations">
      <Note>These are the results of internal reviews by the project&apos;s authors, not an external security audit. The full findings are in <a className="link" href={REPO}>SECURITY.md</a>.</Note>
      <H2>Model</H2>
      <List>
        <li>Documents and model outputs are untrusted data. Model output is parsed into a strict schema; nothing in it is executed, fetched or rendered as HTML.</li>
        <li>A finding counts only if every quote exists where cited (checked by code) and a judge finds the quotes establish it. Counter-evidence counts only if its passage exists.</li>
        <li>No accounts. Capability links: 128-bit investigation ids for reading, control tokens for cancelling and resuming, upload keys for investigating an uploaded record. Uploads are never listed.</li>
        <li>Spend is capped per run and per day, from the journals on disk, counting estimated costs of failed attempts; small and large records have separate live slots.</li>
        <li>Rate limits, request-size limits and a stream cap; uploads and journals are deleted after 7 days.</li>
        <li>Your own SubQ key and control tokens are never written to disk, journals, receipts or exports. The API&apos;s request logs contain investigation ids.</li>
        <li>Receipts are hash-chained (integrity) and signed with the deployment&apos;s Ed25519 key (authenticity).</li>
      </List>
      <H2>Limitations</H2>
      <List>
        <li><strong>Not a coverage guarantee.</strong> Estimates assume independent detection; readings by one model are not independent, and a blind spot they share is invisible to every estimate.</li>
        <li><strong>Semantic judging is a model&apos;s.</strong> It does not separate change-impact findings well.</li>
        <li><strong>Prompt injection</strong> that steers a model&apos;s judgement, rather than fabricating evidence, is mitigated but not prevented. Planted instructions were ignored in every test so far; that is not a proof.</li>
        <li><strong>Links are capabilities.</strong> Anyone holding an investigation id can read its findings and quoted passages until it expires.</li>
        <li><strong>Signatures attest the deployment, not the model.</strong></li>
        <li><strong>Not for confidential documents.</strong> The hosted service is a demonstration with no access control beyond links; documents are processed by Subquadratic&apos;s API.</li>
        <li><strong>A search agent can match it.</strong> On Nightshift an isolated Codex agent found 29 and 23 of 30, matching Surety&apos;s 29; on the Medicare case it found more.</li>
      </List>
    </DocPage>
  );
}
