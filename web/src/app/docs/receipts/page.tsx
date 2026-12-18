import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { C, Code, DocPage, H2, List, Note } from "@/components/docs/Doc";

export const metadata: Metadata = { title: "Receipts and signatures" };

export default async function Receipts() {
  const key = JSON.parse(await readFile(path.join(process.cwd(), "..", "docs", "release", "receipt-signing-key.json"), "utf8"));
  return (
    <DocPage eyebrow="API" title="Receipts and signatures"
      lead="The receipt is the investigation's journal. Everything Surety reported can be recomputed from it, without a model or a key.">
      <H2>Integrity: re-derive everything</H2>
      <p>Every event is hashed with the previous one. Verification recomputes, with no model:</p>
      <List>
        <li>the hash chain and the record&apos;s fingerprint;</li>
        <li>every quote check against the record;</li>
        <li>how findings were merged into items;</li>
        <li>every assessment and every policy decision, under the policy version the receipt records.</li>
      </List>
      <Code label="shell">{`uv run surety verify events.jsonl <record folder>
curl -s -X POST "$API/api/verify?corpus=sample-port-rules" --data-binary @events.jsonl`}</Code>
      <p>The model&apos;s outputs are inputs to this check; everything computed from them is recomputed.</p>
      <H2>Authenticity: check the signature</H2>
      <p>
        Anyone can build a self-consistent hash chain. The deployment therefore signs the head hash and length of every concluded receipt
        with its Ed25519 key. Check it against the published key, not against the key embedded in the signature file:
      </p>
      <Code label="shell">{`curl -s "$API/api/investigations/$ID/signature" -o signature.json
uv run surety download <record>                                                # the record's documents, if you do not have them
uv run surety verify events.jsonl <record folder> --signature signature.json   # trusts the published key below, built into the CLI`}</Code>
      <Code label="docs/release/receipt-signing-key.json">{JSON.stringify(key, null, 2)}</Code>
      <Note>
        <C>POST /api/verify</C> checks integrity only. A server cannot vouch for its own signature, so authenticity is checked offline with
        the CLI, or in the browser from a report&apos;s <strong>Verify signature</strong> button, which uses the key built into the web app.
      </Note>
      <H2>What a valid signature does not prove</H2>
      <p>
        It proves the holder of this deployment&apos;s key produced and holds this exact journal. It cannot prove the model really returned the
        outputs recorded in it: the deployment could have signed a journal it fabricated. Recorded replays are signed with the same key.
      </p>
    </DocPage>
  );
}
