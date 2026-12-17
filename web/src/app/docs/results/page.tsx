import type { Metadata } from "next";
import { DocPage, H2, List, Note, Table } from "@/components/docs/Doc";

export const metadata: Metadata = { title: "Understanding results" };

export default function Results() {
  return (
    <DocPage eyebrow="Using Surety" title="Understanding results"
      lead="Surety reports several different kinds of assurance. They answer different questions, are established by different means, and are never interchangeable.">
      <H2>Seven different claims</H2>
      <Table head={["Claim", "Established by", "What it does not establish"]} rows={[
        ["The quote exists where cited", "Deterministic code, exactly (after normalising spacing and quote marks)", "That the passage means what the finding says"],
        ["The passages establish the claim", "A model: Savant re-reads the whole record and judges", "Certainty. Judges err; see Evaluation for measured accuracy"],
        ["You accept the finding", "Your review in the workspace, saved in your browser", "Anything about other findings"],
        ["Readings have converged", "Recorded runs: how much each new reading added", "That nothing is left: readings by one model can share a blind spot"],
        ["Few findings likely remain", "Capture–recapture estimators over supported findings, under stated assumptions", "Completeness. Estimates are not guarantees"],
        ["The findings are correct", "Independent ground truth, only for benchmark records, scored after the fact", "Anything about records without a key"],
        ["The receipt is intact and authentic", "Hash chain (integrity) and Ed25519 signature (authenticity)", "That the model outputs inside were genuine"],
      ]} />
      <H2>Finding statuses</H2>
      <Table head={["Status", "Meaning", "Counts towards estimates"]} rows={[
        ["Supported", "The quotes exist, and the judge found they establish the claim", "Yes"],
        ["Needs review", "The quotes exist; the judge could not settle it", "No"],
        ["Rejected", "The quotes exist but do not establish the claim", "No"],
        ["Quote not found", "A quoted passage is not in the record where cited", "No"],
      ]} />
      <H2>Estimates of what remains</H2>
      <p>
        After two readings, Surety estimates how many findings exist from how often each was found again: Chao2 and a jackknife across all
        readings, and a Chapman estimate between each pair of methods. Intervals are shown exactly as recorded. The largest upper bound on what
        remains is compared with a 10% allowance.
      </p>
      <Note tone="warn">
        <strong>Zero does not mean complete.</strong> &quot;Up to 0 may remain&quot; means no further findings are estimated under the estimators&apos;
        assumptions. When every reading finds the same set, the estimate falls to zero even if all of them missed the same item. In the
        recorded Nightshift investigation, four readings agreed on 29 contradictions and every estimator said nothing remained; the 30th was
        found by none of them.
      </Note>
      <p>
        The estimators assume the readings detect findings independently. Readings by the same model are not independent; Surety flags
        between-method estimates where one method found nothing the other missed, and treats such methods as one.
      </p>
      <H2>Stopping and refusing</H2>
      <List>
        <li><strong>Enough evidence to stop.</strong> Every condition held: independent contributions, quotes holding up, most findings supported, few unresolved, and every estimate within its allowance. A decision to stop, not a guarantee of coverage.</li>
        <li><strong>Not enough evidence.</strong> Nothing affordable could close the gap. The explanation names the blocker (a step the budget cannot cover, or every method tried or retired) and every unmet condition. The supported findings remain verified and usable.</li>
        <li><strong>Handed on.</strong> As a refusal, but handed to another kind of search where one is configured.</li>
        <li><strong>Cancelled</strong> or <strong>Interrupted.</strong> Stopped by you, or by repeated model failures; an interrupted investigation can resume from its journal.</li>
      </List>
    </DocPage>
  );
}
