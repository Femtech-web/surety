import type { Metadata } from "next";
import Link from "next/link";
import { DocPage, H2, List } from "@/components/docs/Doc";

export const metadata: Metadata = { title: "Documentation" };

export default function DocsHome() {
  return (
    <DocPage eyebrow="Documentation" title="Surety"
      lead="Surety investigates a large document collection with SubQ Savant, checks every finding against the source, and decides by named rules whether the evidence is enough to stop, or exactly why it is not.">
      <H2>What it answers</H2>
      <List>
        <li><strong>What was found?</strong> Conflicting statements across documents, or every location a change affects.</li>
        <li><strong>What supports each finding?</strong> The exact passages, checked by code, and a model&apos;s judgement of whether they establish the claim.</li>
        <li><strong>What might have been missed?</strong> Estimates from repeated and different readings, with their assumptions stated.</li>
        <li><strong>Is there enough to stop?</strong> A stopping decision, or a refusal that names what is missing. Never a guarantee of completeness.</li>
      </List>
      <H2>Why SubQ Savant</H2>
      <p>
        Savant reads millions of tokens in one request, so two passages that contradict each other from opposite ends of a 2.9M-token record are
        in view together. Windows and retrieval split such pairs apart. Surety uses that to read whole records repeatedly and in different ways,
        and uses deterministic code for everything that can be checked exactly.
      </p>
      <H2>Where to go next</H2>
      <List>
        <li><Link className="link" href="/docs/quickstart/">Quickstart</Link>: run a live investigation from the app, cURL, Python or the CLI.</li>
        <li><Link className="link" href="/docs/results/">Understanding results</Link>: what each number means and what it does not.</li>
        <li><Link className="link" href="/docs/api/">API reference</Link>: every endpoint, checked against the implementation in CI.</li>
        <li><Link className="link" href="/docs/evaluation/">Evaluation</Link>: what was measured, including where Surety falls short.</li>
      </List>
    </DocPage>
  );
}
