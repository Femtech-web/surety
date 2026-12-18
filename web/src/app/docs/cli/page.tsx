import type { Metadata } from "next";
import { Code, DocPage, H2, List } from "@/components/docs/Doc";

export const metadata: Metadata = { title: "CLI and Python" };

export default function Cli() {
  return (
    <DocPage eyebrow="API" title="CLI and Python" lead="Surety is a Python package. The hosted API is one way to run it; the CLI and the library run the same engine on your own key.">
      <H2>Install</H2>
      <p>Without cloning, with <a className="link" href="https://docs.astral.sh/uv/">uv</a>: enough to re-check any published investigation, or to investigate your own files on your own key.</p>
      <Code label="shell">{`R=https://surety-seven.vercel.app/recordings/nightshift-eu
curl -sO $R/events.jsonl -sO $R/signature.json
uvx --from git+https://github.com/Femtech-web/surety surety download nightshift-eu    # the record, checked against its fingerprint
uvx --from git+https://github.com/Femtech-web/surety surety verify events.jsonl nightshift-eu --signature signature.json
uvx --from git+https://github.com/Femtech-web/surety surety investigate <folder> --task contradictions --budget 0.5`}</Code>
      <p>From a clone, with the test suite and the published records:</p>
      <Code label="shell">{`git clone https://github.com/Femtech-web/surety && cd surety
make setup          # uv sync; Python 3.12
make test           # the full test suite, no key needed`}</Code>
      <p>The package named <code>surety</code> on PyPI is an unrelated project; install from the repository as above.</p>
      <H2>Command line</H2>
      <Code label="shell">{`export SUBQ_API_KEY=...
uv run surety investigate <folder> --task contradictions --budget 0.5
uv run surety investigate <folder> --task change_impact --change-file change.md --budget 1.5
uv run surety resume var/investigations/<id> <folder>          # continue an interrupted investigation
uv run surety report var/investigations/<id> <folder>          # the report as JSON
uv run surety verify events.jsonl <folder> [--signature signature.json] [--public-key <base64 or key file>]
uv run surety download <record> [folder]                       # a hosted record's documents: sample-port-rules, nightshift-eu, ipps-fy2027`}</Code>
      <p>Investigations are written to <code>var/investigations/&lt;id&gt;/events.jsonl</code>. The journal is the state: stopping and resuming lose nothing.</p>
      <p><code>verify --signature</code> trusts the hosted deployment&apos;s published key, which is built into the CLI, so it works offline from any folder. To check receipts from your own deployment, pass its key with <code>--public-key</code>.</p>
      <H2>From Python</H2>
      <Code label="python">{`from surety import app
from surety.engine.investigation import Spec
from surety.engine.report import build_report

inv = app.start("corpora/sample-port-rules", Spec(kind="contradictions", budget_usd=0.1), var="var")
phase = inv.run()                        # blocks until a decision; inv.cancel() from another thread stops it
report = build_report(inv)
for finding in report["findings"].get("supported", []):
    print(finding["claim"])`}</Code>
      <H2>In your own agent</H2>
      <List>
        <li>Models are injected through <code>surety/models/ports.py</code>: any client with the same <code>complete()</code> signature can stand in, which is how the tests run without a key.</li>
        <li>The policy (<code>surety/assurance/policy.py</code>) and verifier are pure functions over the journal, so an outer agent can read <code>assessed</code> and <code>decided</code> events and act on them.</li>
        <li>Set <code>SURETY_JUDGE=structured</code> to use the structured adversarial judge instead of the default. It was measured no better at higher cost; see Evaluation.</li>
      </List>
    </DocPage>
  );
}
