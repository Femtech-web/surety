import type { Metadata } from "next";
import { DocPage, H2, List } from "@/components/docs/Doc";

export const metadata: Metadata = { title: "Review and reports" };

export default function Review() {
  return (
    <DocPage eyebrow="Using Surety" title="Review and reports">
      <H2>Reviewing findings</H2>
      <List>
        <li>Open <strong>Findings</strong>. Each finding shows its passages side by side, in context, with the cited lines highlighted and each quote&apos;s check.</li>
        <li>Read the judge&apos;s reasoning, then <strong>Accept</strong>, <strong>Reject</strong> or mark <strong>Follow up</strong>, with an optional note.</li>
        <li>Your decisions are saved in this browser only. They are not sent to the server and not shared with anyone else who opens the link.</li>
        <li>Your decisions are your own judgement. They never change the investigation&apos;s receipt, counts or estimates.</li>
      </List>
      <H2>The evidence map</H2>
      <p>
        The record drawn as one line, one segment per document. Two-passage findings are arcs, higher the farther apart their passages are;
        the 128K-window overlay shows which pairs no bounded window could hold. Filter by status, and select an arc to open its finding.
      </p>
      <H2>Exporting the report</H2>
      <List>
        <li><strong>Markdown</strong>: outcome, scope, counts, unmet conditions, every finding with its quotes, the judge&apos;s reasoning and your decisions, what the report does not establish, method, cost and provenance.</li>
        <li><strong>Print or PDF</strong>: the same report, formatted for paper.</li>
        <li><strong>Receipt</strong> (<code>.jsonl</code>) and <strong>signature</strong> (<code>.json</code>): re-check everything offline.</li>
      </List>
      <p>A report contains the investigation id. Anyone you give it to can open the investigation while the server keeps it.</p>
    </DocPage>
  );
}
