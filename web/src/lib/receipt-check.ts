"use client";

/* Receipt checks, from the browser. Integrity is re-derived by the API's verifier (no model involved); authenticity is
 * checked here, against the key built into this app (docs/release/receipt-signing-key.json), byte for byte as
 * surety/engine/signing.py signs, and independently of the API that issued the signature. */

export type CheckResult = { name: string; verdict: "PASS" | "FAIL" | "SKIP"; detail: string };
export type SignatureResult = { ok: boolean; detail: string };

const TRUSTED = process.env.NEXT_PUBLIC_RECEIPT_KEY ?? "";
const TRUSTED_ID = process.env.NEXT_PUBLIC_RECEIPT_KEY_ID ?? "";

/** What each check establishes, in plain words. */
export const CHECK_MEANING: Record<string, string> = {
  "hash chain": "Nothing was edited, removed or reordered after the fact",
  "corpus fingerprint": "Checked against the same documents",
  "quote checks": "Every quote is really in the documents",
  deduplication: "Findings were merged the same way",
  assessments: "Every estimate recomputes from the evidence",
  "policy decisions": "Every decision follows from the recorded evidence",
  signature: "Produced by this deployment (signed with its published key)",
};

function bytes(b64: string): Uint8Array<ArrayBuffer> {
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function checkSignature(receipt: string, sig: { public_key?: string; key_id?: string; head?: string; events?: number; investigation?: string; signature?: string; signed_at?: string }): Promise<SignatureResult> {
  if (!TRUSTED) return { ok: false, detail: "This build has no trusted key." };
  if (!globalThis.crypto?.subtle) return { ok: false, detail: "This browser has no WebCrypto; use surety verify --signature." };
  const lines = receipt.split("\n").filter((l) => l.trim());
  let head = "";
  try {
    head = JSON.parse(lines.at(-1) ?? "{}").hash ?? "";
  } catch {
    return { ok: false, detail: "The receipt is not readable." };
  }
  if (sig.public_key !== TRUSTED) return { ok: false, detail: `Signed by key ${sig.key_id ?? "?"}, not the published key ${TRUSTED_ID}.` };
  if (sig.head !== head || sig.events !== lines.length) return { ok: false, detail: "The signature covers a different receipt: its head or length has changed." };
  const statement = JSON.stringify({ algorithm: "ed25519", events: lines.length, head, investigation: sig.investigation });
  try {
    const key = await crypto.subtle.importKey("raw", bytes(TRUSTED), { name: "Ed25519" }, false, ["verify"]);
    const ok = await crypto.subtle.verify({ name: "Ed25519" }, key, bytes(sig.signature ?? ""), new TextEncoder().encode(statement));
    return ok ? { ok: true, detail: `Signed by the published key ${TRUSTED_ID} on ${sig.signed_at}, covering all ${lines.length} events.` } : { ok: false, detail: "The signature does not match." };
  } catch {
    return { ok: false, detail: "This browser cannot check Ed25519 signatures; use surety verify --signature." };
  }
}

export async function verifySignature(receiptUrl: string, signatureUrl: string): Promise<SignatureResult> {
  const [receipt, sig] = await Promise.all([fetch(receiptUrl).then((r) => r.text()), fetch(signatureUrl).then((r) => r.json())]);
  return checkSignature(receipt, sig);
}

export async function checkIntegrity(base: string, receipt: string, corpus: string): Promise<{ ok: boolean; checks: CheckResult[] } | { error: string }> {
  try {
    const r = await fetch(`${base}/api/verify?corpus=${encodeURIComponent(corpus)}`, { method: "POST", body: receipt });
    if (!r.ok) {
      const body = await r.json().catch(() => null);
      return { error: (body && typeof body.detail === "string" ? body.detail : null) ?? `The API answered ${r.status}.` };
    }
    return await r.json();
  } catch {
    return { error: "The API could not be reached." };
  }
}
