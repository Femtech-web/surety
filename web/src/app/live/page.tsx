"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

/** Old links: /live/?id=… now lives at /run/?id=…, and starting one at /new/. */
function Redirect() {
  const router = useRouter();
  const id = useSearchParams().get("id");
  useEffect(() => {
    router.replace(id ? `/run/?id=${encodeURIComponent(id)}` : "/new/");
  }, [router, id]);
  return <p className="wrap pt-12 text-fg-3">Redirecting.</p>;
}

export default function LivePage() {
  return (
    <Suspense fallback={null}>
      <Redirect />
    </Suspense>
  );
}
