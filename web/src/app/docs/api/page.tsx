import type { Metadata } from "next";
import ref from "@/content/api-reference.json";
import { C, Code, DocPage, H2, H3, List, Table } from "@/components/docs/Doc";

export const metadata: Metadata = { title: "API reference" };

type Endpoint = (typeof ref.endpoints)[number] & { body?: unknown; bodyNotes?: string; responseNotes?: string };

function curl(e: Endpoint): string {
  const path = e.path.replace("{inv_id}", "$ID");
  const headers = e.params.filter((p) => p.in === "header").map((p) => ` -H '${p.name}: ...'`).join("");
  const query = e.params.filter((p) => p.in === "query").map((p) => `${p.name}=${p.name === "corpus" ? "sample-port-rules" : "-1"}`).join("&");
  const url = `"$API${path}${query ? `?${query}` : ""}"`;
  if (e.method === "GET") return `curl -s${e.id === "events" ? "N" : ""} ${url}${headers}`;
  if (e.id === "verify") return `curl -s -X POST ${url} --data-binary @events.jsonl`;
  return `curl -s -X POST ${url}${headers}${e.body ? ` -H 'Content-Type: application/json' -d '${JSON.stringify(e.body)}'` : ""}`;
}

export default function ApiReference() {
  const endpoints = ref.endpoints as Endpoint[];
  const groups = [...new Set(endpoints.map((e) => e.group))];
  return (
    <DocPage eyebrow="API" title="API reference"
      lead={<>Base URL <C>{ref.base}</C>. JSON in and out, except the event stream and receipts. This page is generated from the same data a CI test checks against the implemented routes and parameters.</>}>
      <H2>Access model</H2>
      <List>
        <li>No accounts. Access works by capability: an investigation id (128 random bits) lets anyone holding it read that investigation; an upload key lets its holder investigate that record.</li>
        <li>The <C>control_token</C> returned at start is the only way to cancel or resume. Only its hash is stored. Send it as <C>X-Control-Token</C>.</li>
        <li>Investigations run on a shared, capped budget. Send <C>X-SubQ-Key</C> to run on your own SubQ key instead; it is used for that run only and never stored or logged.</li>
      </List>
      <H2>Errors</H2>
      <p>Errors are JSON: <C>{`{"detail": "..."}`}</C>, or for validation errors a list of <C>{`{"msg": ...}`}</C>.</p>
      <Table head={["Status", "Meaning"]} rows={[
        ["400", "The request is understood but not allowed (budget over the cap, a missing change, a path outside the record, an unreadable receipt)"],
        ["403", "Missing or wrong control token"], ["404", "Unknown or expired investigation, record or key"],
        ["409", "Not possible in the current state (resume when not interrupted, signature while still running)"],
        ["413", "Request body or record too large"], ["422", "A field fails validation"],
        ["429", "Rate limit, today's shared budget used up, no free live slot, or too many open streams"], ["507", "The upload store is full"],
      ]} />
      {groups.map((g) => (
        <section key={g} className="space-y-5">
          <H2>{g}</H2>
          {endpoints.filter((e) => e.group === g).map((e) => (
            <div key={e.id} id={e.id} className="scroll-mt-24 space-y-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
              <p className="flex flex-wrap items-center gap-2 font-mono text-[13px]">
                <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${e.method === "GET" ? "bg-accent-wash text-accent" : "bg-ok-wash text-ok"}`}>{e.method}</span>
                <span className="text-fg">{e.path}</span>
                <a href={`#${e.id}`} className="text-fg-3 hover:text-fg" aria-label={`Link to ${e.path}`}>#</a>
              </p>
              <p className="text-[14px]">{e.summary}</p>
              <p className="text-[13px] text-fg-3">{e.access}</p>
              {e.params.length ? (
                <Table head={["Parameter", "In", "Required", "Description"]} rows={e.params.map((p) => [<C key="n">{p.name}</C>, p.in, p.required ? "yes" : "no", p.description])} />
              ) : null}
              {e.body ? (
                <>
                  <H3 id={`${e.id}-body`}>Request body</H3>
                  <Code label="application/json">{JSON.stringify(e.body, null, 2)}</Code>
                  {e.bodyNotes ? <p className="text-[13px]">{e.bodyNotes}</p> : null}
                </>
              ) : null}
              <H3 id={`${e.id}-response`}>Response</H3>
              <Code label={typeof e.response === "string" ? "text" : "application/json"}>{typeof e.response === "string" ? e.response : JSON.stringify(e.response, null, 2)}</Code>
              {e.responseNotes ? <p className="text-[13px]">{e.responseNotes}</p> : null}
              {e.errors.length ? <p className="text-[13px] text-fg-3">Errors: {e.errors.map(([c, m]) => `${c} ${m}`).join(" · ")}</p> : null}
              <Code label="curl">{curl(e)}</Code>
            </div>
          ))}
        </section>
      ))}
    </DocPage>
  );
}
