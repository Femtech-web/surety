import type { Metadata } from "next";
import { C, Code, DocPage, H2, List } from "@/components/docs/Doc";

export const metadata: Metadata = { title: "Streaming, cancel and resume" };

export default function Streaming() {
  return (
    <DocPage eyebrow="API" title="Streaming, cancel and resume">
      <H2>The event stream</H2>
      <p>
        <C>GET /api/investigations/{"{id}"}/events</C> is a Server-Sent Events stream of the investigation&apos;s journal. Each message has the
        event&apos;s sequence number as its <C>id</C>, its type as <C>event</C>, and the full event as <C>data</C>. After the investigation
        concludes, the stream sends <C>event: end</C> and closes.
      </p>
      <Code label="text">{`id: 4
event: run_progress
data: {"seq": 4, "type": "run_progress", "payload": {"run_id": "R01-whole", "first_token_seconds": 29.0, ...}, "hash": "..."}`}</Code>
      <H2>Event types</H2>
      <List>
        <li><C>created</C>: the spec, the record&apos;s manifest and fingerprint, the policy version and thresholds, the model and the judge.</li>
        <li><C>assessed</C>, <C>decided</C>: the estimates and unmet conditions, then the rule applied and the projected costs.</li>
        <li><C>run_started</C>, <C>run_progress</C> (the model has read its whole input and is writing), <C>run_completed</C> (findings and per-call usage), <C>run_failed</C>.</li>
        <li><C>evidence_checked</C>, <C>support_judged</C>, <C>support_failed</C>.</li>
        <li><C>concluded</C>, <C>cancelled</C>, <C>failed</C>, <C>resumed</C>.</li>
      </List>
      <H2>Reconnecting</H2>
      <p>
        Streams close after 10 minutes, and networks drop. Reconnect with <C>?after=&lt;last seq received&gt;</C>: you receive every later event
        exactly once. Browsers&apos; <C>EventSource</C> reconnects automatically; pass the cursor in the URL as the web app does.
      </p>
      <Code label="shell">{`curl -sN "$API/api/investigations/$ID/events?after=12"`}</Code>
      <H2>Cancelling</H2>
      <p>Cancelling aborts the model call in flight at once, including one still waiting for its first token, and ends the investigation as cancelled.</p>
      <Code label="shell">{`curl -s -X POST "$API/api/investigations/$ID/cancel" -H "X-Control-Token: $TOKEN"`}</Code>
      <H2>Resuming</H2>
      <p>
        After repeated model failures an investigation is <strong>interrupted</strong>. Resume it with its control token: responses already
        received are replayed from the journal&apos;s cache, so nothing paid for is paid again. If the server restarts mid-run, interrupted
        shared-budget investigations resume automatically. Runs on your own key cannot resume, because the key is never stored.
      </p>
      <Code label="shell">{`curl -s -X POST "$API/api/investigations/$ID/resume" -H "X-Control-Token: $TOKEN"`}</Code>
    </DocPage>
  );
}
