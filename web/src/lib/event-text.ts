import type { JournalEvent } from "./contract";
import { strategyName } from "./investigation";
import { PHASE, describeStrategy } from "./vocabulary";

/** One plain line per journal event, for the activity readout and screen-reader announcements. */
export function describeEvent(ev: JournalEvent): string {
  switch (ev.type) {
    case "created":
      return "Investigation started";
    case "assessed":
      return ev.payload.certifiable
        ? "Every stopping condition holds"
        : `${ev.payload.supported_items} supported so far; ${ev.payload.reasons.length} condition${ev.payload.reasons.length === 1 ? "" : "s"} still open`;
    case "decided":
      return ev.payload.action === "run" ? `Next: ${describeStrategy(strategyName(ev.payload.strategy))}` : `Decided: ${ev.payload.action}`;
    case "run_started":
      return `${describeStrategy(strategyName(ev.payload.strategy))} in progress`;
    case "run_progress":
      return `Savant read the input in ${Math.round(ev.payload.first_token_seconds)} s and is writing its findings`;
    case "run_completed":
      return `${ev.payload.findings.length} finding${ev.payload.findings.length === 1 ? "" : "s"} reported`;
    case "run_failed":
      return "A reading failed; the policy decides what to do next";
    case "evidence_checked": {
      const n = Object.keys(ev.payload.checks).length;
      const ok = Object.keys(ev.payload.items).length;
      return `Quotes checked: ${ok} of ${n} findings cite passages that exist`;
    }
    case "support_judged": {
      const v = Object.values(ev.payload.verdicts);
      return `Judged: ${v.filter((x) => x.verdict === "supported").length} of ${v.length} supported`;
    }
    case "support_failed":
      return "The support judge failed";
    case "concluded":
      return `Concluded: ${PHASE[ev.payload.phase].label}`;
    case "cancelled":
      return "Cancelled";
    case "failed":
      return "Interrupted";
    case "resumed":
      return "Resumed from the journal";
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
