import type { Metadata } from "next";
import { C, DocPage, H2, List, Note, Table } from "@/components/docs/Doc";

export const metadata: Metadata = { title: "Limits, budgets and privacy" };

export default function Limits() {
  return (
    <DocPage eyebrow="API" title="Limits, budgets and privacy">
      <H2>Budgets</H2>
      <List>
        <li>Each investigation has a budget, capped per run on the hosted service ($1.00; see <C>max_budget_usd</C> in <C>/api/health</C>).</li>
        <li>Before every reading, the policy projects its cost as an upper bound, including the judging that follows and a cold prompt cache when the cache may have expired. It never starts a reading the remaining budget cannot cover; it refuses and says so.</li>
        <li>Spend is what SubQ reports for each call. Attempts that reached the model and then failed are charged as an estimate (marked <C>estimated_usd</C>); rejected requests cost nothing.</li>
        <li>Runs on the shared key also count against a daily shared budget ($5), recomputed from the journals on disk. Your own key (<C>X-SubQ-Key</C>) bypasses the daily budget only.</li>
      </List>
      <H2>Rate limits and capacity</H2>
      <Table head={["Limit", "Value"]} rows={[
        ["Investigations started", "20 per hour per client"], ["Uploads", "20 per hour per client"], ["Receipt verifications", "60 per hour per client"],
        ["Live investigations of large records", "1 at a time"], ["Live investigations of small records (such as the sample)", "3 at a time, separately"],
        ["Open event streams", "200; each closes after 10 minutes"], ["Request body", "40 MB"], ["Record size", "about 13M characters (3.5M tokens)"],
      ]} />
      <p>Rate limits are kept on disk, so a restart does not reset them. Clients are identified by the address Fly&apos;s proxy reports.</p>
      <H2>Retention and privacy</H2>
      <List>
        <li>Uploaded records, investigations and cached model responses are deleted 7 days after they were last written.</li>
        <li>Your documents are sent to Subquadratic&apos;s API (SubQ Savant) for processing, under its terms.</li>
        <li>Anyone with an investigation id can read its findings, quoted passages and receipt; anyone with an upload key can investigate that record. Share them deliberately.</li>
        <li>Review decisions and the list of investigations you started stay in your browser.</li>
        <li>The web app has no analytics and sets no cookies. The API logs request lines, which include investigation ids, visible to the operator only.</li>
      </List>
      <Note tone="warn">
        The hosted service is a demonstration. Do not upload confidential, personal or regulated documents: it has no accounts, no access
        control beyond capability links, and no confidentiality agreement. Run Surety yourself for sensitive material.
      </Note>
    </DocPage>
  );
}
