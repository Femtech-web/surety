import type { Metadata } from "next";
import { C, DocPage, H2, List, Table } from "@/components/docs/Doc";

export const metadata: Metadata = { title: "Investigations and documents" };

export default function Investigations() {
  return (
    <DocPage eyebrow="Using Surety" title="Investigations and documents">
      <H2>Review types</H2>
      <Table head={["Type", "Finds", "A finding cites"]} rows={[
        ["Conflicting statements (contradictions)", "Pairs of passages in different documents that cannot both be true, however far apart", "Two passages, one in each document"],
        ["Impact of a change (change_impact)", "Every location whose published content must change because of a stated change", "The affected location and the passages that link it to the change"],
      ]} />
      <p>For conflicts you may narrow the question; for change impact you describe the change.</p>
      <H2>Documents</H2>
      <List>
        <li>Plain text (<C>.txt</C>) or Markdown (<C>.md</C>), uploaded as files or a folder. Paths are kept, so documents can be cited by path and line.</li>
        <li>Up to about 13 million characters, roughly 3.5M tokens, in total: Savant&apos;s practical single-request window.</li>
        <li>Page markers written as <C>[[Page 49801]]</C> are recognised, so findings in long rules are cited by page as well as line.</li>
        <li>Convert PDFs or Word files to text first. Surety does not parse binary formats.</li>
      </List>
      <H2>How an investigation reads the record</H2>
      <Table head={["Reading", "What Savant sees", "Good for"]} rows={[
        ["Whole-record reading", "Every document in one request", "Relationships between distant passages"],
        ["Focused whole-record readings", "The whole record, attention on unexplored areas, either half, or exhaustive coverage", "Finding what earlier readings skipped"],
        ["Follow-up reading", "The whole record plus what is already established", "Connected findings"],
        ["Section-by-section sweep", "Consecutive bounded windows", "Questions answerable locally; blind to far-apart pairs"],
      ]} />
      <p>
        The policy chooses the next reading from the evidence so far: two whole-record readings first, then readings unlike those already
        tried, repeating a method only while it still adds supported findings. See <C>Architecture and policy</C>.
      </p>
    </DocPage>
  );
}
