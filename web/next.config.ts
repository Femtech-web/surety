import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import type { NextConfig } from "next";

/* A fingerprint of the web source, shown in the footer, so the deployed build can be matched to the one that was tested. */
function fingerprint(): string {
  const h = createHash("sha256");
  const walk = (dir: string): string[] =>
    readdirSync(dir).sort().flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
  for (const file of [...walk("src"), ...walk("public"), "package.json", "pnpm-lock.yaml", "next.config.ts"]) {
    h.update(relative(".", file) + "\0").update(readFileSync(file));
  }
  return h.digest("hex").slice(0, 16);
}

/* The deployment's published receipt-signing key, built into the app so signatures are checked independently of the API. */
const receiptKey = JSON.parse(readFileSync(join("..", "docs", "release", "receipt-signing-key.json"), "utf8")) as { public_key: string; key_id: string };

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_WEB_BUILD: fingerprint(), NEXT_PUBLIC_RECEIPT_KEY: receiptKey.public_key, NEXT_PUBLIC_RECEIPT_KEY_ID: receiptKey.key_id },
};

export default nextConfig;
