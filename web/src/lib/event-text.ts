import type { JournalEvent } from "./contract";
import { strategyName } from "./investigation";
import { PHASE } from "./vocabulary";

/** One plain line per journal event, for the playback readout and screen-reader announcements. */
export function describeEvent(ev: JournalEvent): string {
  switch (ev.type) {
    case "created":
      return "Investigation created";
    case "assessed":
      return ev.payload.certifiable
        ? `Assessed: ${ev.payload.supported_items} supported, every condition holds`
        : `Assessed: ${ev.payload.supported_items} supported, ${ev.payload.reasons.length} condition${ev.payload.reasons.length === 1 ? "" : "s"} open`;
    case "decided":
      return ev.payload.action === "run"
        ? `Decided ${ev.payload.rule}: run ${strategyName(ev.payload.strategy)}`
        : `Decided ${ev.payload.rule}: ${ev.payload.action}`;
    case "run_started":
      return `Run ${ev.payload.run_id} started`;
    case "run_progress":
      return `Run ${ev.payload.run_id}: input read in ${Math.round(ev.payload.first_token_seconds)} s, now writing`;
    case "run_completed":
      return `Run ${ev.payload.run_id} reported ${ev.payload.findings.length} finding${ev.payload.findings.length === 1 ? "" : "s"}`;
    case "run_failed":
      return `Run ${ev.payload.run_id} failed`;
    case "evidence_checked": {
      const n = Object.keys(ev.payload.checks).length;
      const ok = Object.keys(ev.payload.items).length;
      return `Quotes checked: ${ok} of ${n} findings have evidence that exists`;
    }
    case "support_judged": {
      const v = Object.values(ev.payload.verdicts);
      return `Support judged: ${v.filter((x) => x.verdict === "supported").length} of ${v.length} supported`;
    }
    case "support_failed":
      return "The support judge failed";
    case "concluded":
      return `Concluded: ${PHASE[ev.payload.phase].label}`;
    case "cancelled":
      return "Cancelled";
    case "failed":
      return "Failed";
    case "resumed":
      return "Resumed";
  }
}

/** Milliseconds an event stays on screen at 1× playback: longer where something is decided or found. */
export function dwellMs(type: JournalEvent["type"]): number {
  switch (type) {
    case "decided":
    case "run_completed":
      return 1500;
    case "support_judged":
      return 1300;
    case "evidence_checked":
      return 1100;
    case "concluded":
      return 2000;
    case "assessed":
    case "run_started":
      return 900;
    default:
      return 800;
  }
}
