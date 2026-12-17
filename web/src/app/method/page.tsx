"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** The methodology page became the documentation portal. */
export default function MethodRedirect() {
  const router = useRouter();
  useEffect(() => router.replace("/docs/architecture/"), [router]);
  return <p className="wrap pt-12 text-fg-3">The method is now in the <a className="link" href="/docs/architecture/">documentation</a>.</p>;
}
