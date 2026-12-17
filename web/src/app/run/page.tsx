import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveRun } from "@/components/live/LiveRun";

export const metadata: Metadata = { title: "Live investigation" };

export default function RunPage() {
  return (
    <Suspense fallback={<p className="wrap pt-12 text-fg-3">Loading.</p>}>
      <LiveRun />
    </Suspense>
  );
}
