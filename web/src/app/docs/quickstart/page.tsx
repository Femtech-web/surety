import type { Metadata } from "next";
import Link from "next/link";
import { C, Code, DocPage, H2, Note } from "@/components/docs/Doc";
import { repoFile } from "@/lib/repo-file";

export const metadata: Metadata = { title: "Quickstart" };

export default async function Quickstart() {
  const [sh, py] = await Promise.all([repoFile("docs/examples/quickstart.sh"), repoFile("docs/examples/quickstart.py")]);
  return (
    <DocPage eyebrow="Get started" title="Quickstart"
      lead="Every path below runs a real investigation on SubQ Savant. The demo record takes about two minutes and costs under a cent of the shared budget, so no key is needed.">
      <H2>In the app</H2>
      <p>
        Open <Link className="link" href="/new/?sample=1">New investigation</Link>, keep the preselected sample, and start. The workspace fills in as
        Savant reads; when it concludes, open <strong>Report</strong> to export it with its receipt.
      </p>
      <H2>With cURL</H2>
      <p>Starts an investigation, streams its events until it concludes, prints the supported findings, and saves the receipt and its signature.</p>
      <Code label="docs/examples/quickstart.sh">{sh}</Code>
      <H2>With Python</H2>
      <p>Standard library only. It reconnects to the stream from the last event received, as a long-running client should.</p>
      <Code label="docs/examples/quickstart.py">{py}</Code>
      <Note>On macOS with a python.org build of Python, run its <C>Install Certificates.command</C> first, or run the script with <C>uv run</C>.</Note>
      <H2>Verify what you received</H2>
      <Code label="shell">{`git clone https://github.com/Femtech-web/surety && cd surety && make setup
uv run surety verify events.jsonl corpora/sample-port-rules --signature signature.json`}</Code>
      <p>
        This re-derives every quote check and decision from the receipt with no model, then checks the signature against the published key. See{" "}
        <Link className="link" href="/docs/receipts/">Receipts and signatures</Link>.
      </p>
      <H2>With the CLI, on your own key</H2>
      <Code label="shell">{`export SUBQ_API_KEY=...
uv run surety investigate corpora/sample-port-rules --task contradictions --budget 0.1`}</Code>
    </DocPage>
  );
}
