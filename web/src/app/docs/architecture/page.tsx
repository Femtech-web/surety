import type { Metadata } from "next";
import { C, DocPage, H2, List, Table } from "@/components/docs/Doc";
import { describeRule } from "@/lib/vocabulary";

export const metadata: Metadata = { title: "Architecture and policy" };

export default function Architecture() {
  return (
    <DocPage eyebrow="Under the hood" title="Architecture and policy">
      <H2>Components</H2>
      <Table head={["Part", "Role"]} rows={[
        [<C key="e">surety/</C>, "The engine: an event-sourced investigation whose state is a fold over its hash-chained journal; typed models; pure policy and estimators."],
        [<C key="a">surety/api</C>, "HTTP API with Server-Sent Events (FastAPI), on Fly.io with a persistent volume."],
        [<C key="w">web/</C>, "This app (Next.js, static export, on Vercel). Replays and live runs use the same workspace."],
        [<C key="v">eval/</C>, "Answer keys, scorers and experiments. Never imported by the engine."],
      ]} />
      <H2>The right tool for each operation</H2>
      <Table head={["Operation", "Done by", "Why"]} rows={[
        ["Reading the record and relating distant passages", "SubQ Savant (whole record, lenses, follow-up)", "Holds a whole multi-million-token record in one request"],
        ["Locally decidable sweeps", "Savant over bounded windows", "Better than whole-record reading on the Medicare change-impact case"],
        ["Does the evidence establish the claim?", "Savant, re-reading the whole record (default judge)", "Measured; a structured adversarial judge was no better at 5–8× the cost"],
        ["Quote existence, merging into items, estimates, policy, receipts", "Deterministic code", "Exact and re-derivable by anyone"],
        ["Exhaustive local search", "An external search agent, on escalation", "A search agent beat whole-record reading on that case"],
        ["SubQ Snap", "Not used", "Measured: no signal as a page screener; AUC 0.37 as a support judge"],
      ]} />
      <H2>Lifecycle</H2>
      <p>
        Each step appends an event: <C>assessed → decided → run_started → run_progress → run_completed → evidence_checked → support_judged</C>,
        repeated until <C>concluded</C>. Resuming replays the journal; model responses are cached by investigation, run and call, so a resumed
        run never pays twice and a new run always samples afresh.
      </p>
      <H2>Policy v2.2</H2>
      <Table head={["Rule", "What it does"]} rows={["P1-certify", "P2-replicate", "P3-complement", "P4-resample", "P5-escalate", "P6-refuse"].map((r) => [<C key={r}>{r}</C>, describeRule(r)])} />
      <p>To stop, every condition must hold:</p>
      <List>
        <li>at least two methods contributed, and either each found something the other missed or every item was found at least twice;</li>
        <li>every estimator&apos;s upper bound on what remains is within max(1, 10% of its estimate);</li>
        <li>at least 90% of cited quotes exist, at least 60% of verified findings are supported, and few remain unresolved.</li>
      </List>
      <p>
        A method retires when it shows diminishing returns, when its repeated runs disagree while the estimate rises, when its findings are
        mostly unsupported, when its quotes mostly fail, or at its cap. Each lens retires on its own.
      </p>
      <H2>What changed in v2.2, and why</H2>
      <Table head={["Change", "Observed in"]} rows={[
        ["Methods that only confirm each other count as one unless every item was found twice", "Nightshift v2.1 stopped with a lens that added nothing and an item found once; 2 of 30 were missing"],
        ["Between-method estimates are flagged as dependent when one method found nothing the other missed", "That run's lens-against-whole estimate was 28.00–28.00"],
        ["A jackknife joins Chao2", "Chao2's interval there (28.00–29.52) missed the truth of 30"],
        ["Section sweeps may repeat while they add items", "IPPS v2.1 refused with $0.58 left, its most productive method never repeated; under v2.2 the repeat sweep raised supported items from 39 to 47"],
        ["The stop explanation says it is not a coverage guarantee", "Readings by one model can share a blind spot"],
      ]} />
      <p>Receipts record their policy version and thresholds; v2.1 receipts still re-derive exactly under v2.1 rules.</p>
    </DocPage>
  );
}
