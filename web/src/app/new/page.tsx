import type { Metadata } from "next";
import { Suspense } from "react";
import { NewInvestigation } from "@/components/new/NewInvestigation";

export const metadata: Metadata = { title: "New investigation", description: "Start a live Surety investigation with SubQ Savant." };

export default function NewPage() {
  return (
    <div className="wrap max-w-3xl pb-10 pt-10">
      <p className="eyebrow">New investigation</p>
      <h1 className="title mt-3 text-[32px] sm:text-[40px]">Investigate a record</h1>
      <p className="mt-3 text-fg-2">
        Savant reads the documents whole. Every finding is checked against the source, and Surety decides when the evidence is enough to stop.
      </p>
      <div className="mt-8">
        <Suspense fallback={<p className="text-fg-3">Loading.</p>}>
          <NewInvestigation />
        </Suspense>
      </div>
    </div>
  );
}
