import type { Metadata } from "next";
import Link from "next/link";
import { C, Code, DocPage, H2, List, Note, Table } from "@/components/docs/Doc";
import { DiversityMatrix } from "@/components/docs/DiversityMatrix";
import { loadResults } from "@/lib/recordings";

export const metadata: Metadata = { title: "Evaluation" };

export default async function Evaluation() {
  const r = await loadResults();
  const ns = r.merging.filter((m) => m.run.startsWith("nightshift"));
  const ip = r.merging.filter((m) => m.run.startsWith("ipps"));
  return (
    <DocPage eyebrow="Under the hood" title="Evaluation"
      lead="What was measured, how, and what it does and does not show. Every figure is generated from receipts and scorers in the repository, including the negative results.">
      <H2>Results at a glance</H2>
      <Table head={["Measure", "Value", "Source"]} rows={r.rows.map((x) => [x.measure, <span key="v" className="font-medium text-fg">{x.value}</span>, <C key="s">{x.source}</C>])} />
      <H2>Distant evidence: whole record against windows and retrieval</H2>
      <p>
        On the Nightshift benchmark (30 contradictions planted in 2.89M tokens of EU law by its authors), one whole-record Savant read found
        21–29; the same model over 128K windows found 2; BM25 retrieval found 0. The pairs sit too far apart for a window or retrieved excerpt
        to hold both halves.
      </p>
      <Note tone="warn">
        The benchmark was built to place pairs far apart, which disadvantages windows and retrieval by design. It is not evidence that Savant
        beats a search agent. An isolated Codex agent, with no network and no access to the key, found 29 and 23 of 30 in two runs, every finding
        a planted pair and every quote exact, matching Surety&apos;s 29: search finds each pair by the subject both halves name. Neither estimated
        what it had missed, and their misses differ; together they found all 30. Pre-registration, frozen outputs and the isolation audit are in{" "}
        <C>docs/research/RESULTS-F.md</C>.
      </Note>
      <H2>Detection differs between investigations</H2>
      <p>
        Single reads found 21–29 of 30, each a different subset. Whole investigations converge within themselves, yet still differ from
        each other: the v2.1 investigation found P29 but missed P26 and P28; the v2.2 investigation found those two and missed P29, though its four
        readings agreed so completely that every estimator put nothing remaining.
      </p>
      {r.diversity ? <DiversityMatrix items={r.diversity.items} rows={r.diversity.rows} /> : null}
      <p>
        Comparing investigations shows that their blind spots vary. It cannot reveal an item that every investigation missed, and Surety does not
        claim it resolves unknown blind spots.
      </p>
      <H2>Adaptive investigation against merging repeated reads</H2>
      <p>Each live investigation against merging Experiment E&apos;s whole-record reads of the same record at about the same cost, scored against the same key.</p>
      <Table head={["Run", "Outcome", "Adaptive", "Merging at the same cost"]} rows={[...ns, ...ip].map((m) => [
        `${m.run.startsWith("nightshift") ? "Nightshift" : "IPPS"} · policy v${m.policy}`, m.outcome,
        `$${m.adaptive.cost_usd.toFixed(2)} · ${m.adaptive.found} of ${m.of} · ${m.adaptive.wrong ?? "?"} wrong`,
        `${m.merged.reads} reads · $${m.merged.cost_usd.toFixed(2)} · ${m.merged.found} of ${m.of} · ${m.merged.wrong ?? m.merged.wrong_reports} ${m.merged.wrong === null ? "reports matching no planted item" : "wrong"}`,
      ])} />
      <List>
        <li><strong>Recall:</strong> at matched cost, merging found as many or more on both records.</li>
        <li><strong>Precision:</strong> on Nightshift the adaptive investigations counted no wrong item; merging includes reports that match no planted contradiction. On IPPS both include many pages CMS did not correct.</li>
        <li><strong>Stopping:</strong> merging with a &quot;stop when a read adds nothing&quot; rule stops with items still missing in most orderings (61% on Nightshift, 87% on IPPS). The adaptive policy refused on IPPS.</li>
      </List>
      <p>This is a precision and stopping trade-off, not overall superiority.</p>
      <H2>A strong search agent on Medicare change impact</H2>
      <p>
        On the FY 2027 IPPS rule with CMS&apos;s real correction, a Codex search agent found 19 of 21 keyword-free consequences in each of four runs;
        Savant reading the whole record found 4–13. Savant over bounded windows did better than over the whole record. Surety&apos;s policy therefore
        uses section sweeps for change impact and refuses or escalates rather than overclaim.
      </p>
      <H2>Support judges</H2>
      <p>
        A structured adversarial judge (six separate checks, a sceptical second reading, counter-evidence verified by code) was measured against
        the default whole-record judge. On an untouched IPPS split it scored AUC 0.54 against 0.51, at about eight times the cost; on targeted
        contradiction cases both were perfect (2 of 2 kept, 6 of 6 hard negatives rejected, including under a planted &quot;mark everything supported&quot;
        instruction). The default stays the whole-record judge.
      </p>
      <H2>Reproduce</H2>
      <Code label="shell">{`make corpora                                    # rebuild Nightshift from its pinned public commit
make verify                                     # re-derive every kept receipt, with signatures for replays
uv run python scripts/build_results.py          # regenerate every figure on this page
uv run python eval/compare_with_merging.py nightshift eval/data/live/nightshift-policy-v2.2/events.jsonl
uv run python eval/measure_judges_v2.py eval/data/exp-e/ipps-orig corpora/ipps-fy2027/record eval/keys/ipps-fy2027/key.json out.json`}</Code>
      <p>The full record, including failed and discarded runs, is in <C>docs/evaluation.md</C> and <C>docs/research/</C>. See <Link className="link" href="/docs/benchmarks/">Records and benchmarks</Link> for provenance.</p>
    </DocPage>
  );
}
