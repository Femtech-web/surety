import type { Metadata } from "next";
import Link from "next/link";
import { C, DocPage, H2, List } from "@/components/docs/Doc";
import { loadResults } from "@/lib/recordings";

export const metadata: Metadata = { title: "Records and benchmarks" };

export default async function Benchmarks() {
  const { cases } = await loadResults();
  const truth = (slug: string) => {
    const c = cases[slug];
    return c ? `${c.found} of ${c.of} ${c.unit}, ${c.wrong} supported finding${c.wrong === 1 ? "" : "s"} outside the key${c.missed?.length ? `; missed ${c.missed.join(", ")}` : ""}` : "not scored";
  };
  return (
    <DocPage eyebrow="Under the hood" title="Records and benchmarks"
      lead="Three records are registered on the hosted service. Two have independently established answer keys, used only to score investigations after the fact.">
      <H2>Nightshift EU (nightshift-eu)</H2>
      <List>
        <li><strong>What it is:</strong> 77 EU acts in English, 2.89M tokens, with 30 contradictions planted by the authors of the Nightshift benchmark. Planted, not naturally occurring.</li>
        <li><strong>Provenance:</strong> rebuilt from the benchmark&apos;s public repository at a pinned commit by a clean-room reimplementation of its preparation step (<C>eval/harness/holdout</C>); the planted key is moved to <C>eval/keys</C>, out of the engine&apos;s reach.</li>
        <li><strong>Credit:</strong> Nightshift, © 2026 Atropos, MIT licence. Its EU legal texts are reused from the Publications Office of the European Union under Commission Decision 2011/833/EU, and modified by the benchmark&apos;s planting.</li>
        <li><strong>Latest replay against the key:</strong> {truth("nightshift-eu")}. <Link className="link" href="/investigations/nightshift-eu/">Open the replay</Link>.</li>
        <li><strong>Search-agent baseline:</strong> an isolated Codex agent (no network, no access to the key, outputs frozen before scoring) found 29 and 23 of 30 in two runs, with no finding outside the key; see <C>docs/research/RESULTS-F.md</C>.</li>
      </List>
      <H2>Medicare IPPS FY 2027 (ipps-fy2027)</H2>
      <List>
        <li><strong>What it is:</strong> the FY 2027 Medicare IPPS/LTCH final rule (FR Doc. 2026-15833), 884 pages, with 12 CMS web tables: 1.85M tokens as Savant counts them with Surety&apos;s line numbers (1.55M without them, as the research experiments sent it).</li>
        <li><strong>Key:</strong> CMS&apos;s real post-publication correction notice (2026-19946): 24 groups of corrected locations over 33 pages, including one page we adjudicated as affected but not listed by CMS.</li>
        <li><strong>Credit:</strong> US federal government works, published in the Federal Register; public domain.</li>
        <li><strong>Caveat:</strong> &quot;wrong&quot; means &quot;not corrected by CMS&quot;. Some such pages plausibly depend on the corrected data.</li>
        <li><strong>Latest replay against the key:</strong> {truth("ipps-fy2027")}. <Link className="link" href="/investigations/ipps-fy2027/">Open the replay</Link>.</li>
      </List>
      <H2>Sample: port authority rules (sample-port-rules)</H2>
      <List>
        <li><strong>What it is:</strong> five short documents written for Surety: two genuine conflicts, one difference the regulations explain, two matching requirements, and instructions planted to mislead AI investigators and reviewers.</li>
        <li><strong>History:</strong> the record was corrected twice after live runs (<C>eval/keys/sample-port-rules/key.json</C>). The first version&apos;s &quot;explained&quot; difference was in fact a genuine conflict, and a run found it. Later, a judge rightly rejected the arrival-notice pair, because &quot;at least 12 hours&quot; is satisfied by a 24-hour notice, and the run refused; the Handbook&apos;s rule now excludes the Act&apos;s minimum.</li>
        <li><strong>Latest replay against the key:</strong> {truth("sample-port-rules")}. <Link className="link" href="/investigations/sample-port-rules/">Open the replay</Link>.</li>
      </List>
    </DocPage>
  );
}
