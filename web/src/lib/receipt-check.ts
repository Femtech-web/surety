"use client";

/* Checks a receipt's signature in the browser against the key built into this app (docs/release/receipt-signing-key.json),
 * byte for byte as surety/engine/signing.py signs it. Independent of the API that issued the signature. */

export type SignatureResult = { ok: boolean; detail: string };

const TRUSTED = process.env.NEXT_PUBLIC_RECEIPT_KEY ?? "";
const TRUSTED_ID = process.env.NEXT_PUBLIC_RECEIPT_KEY_ID ?? "";

function bytes(b64: string): Uint8Array<ArrayBuffer> {
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function verifySignature(receiptUrl: string, signatureUrl: string): Promise<SignatureResult> {
  if (!TRUSTED) return { ok: false, detail: "This build has no trusted key." };
  if (!globalThis.crypto?.subtle) return { ok: false, detail: "This browser has no WebCrypto; use surety verify --signature." };
  const [receipt, sig] = await Promise.all([fetch(receiptUrl).then((r) => r.text()), fetch(signatureUrl).then((r) => r.json())]);
  const lines = receipt.split("\n").filter((l) => l.trim());
  const head = JSON.parse(lines.at(-1) ?? "{}").hash as string;
  if (sig.public_key !== TRUSTED) return { ok: false, detail: `Signed by key ${sig.key_id ?? "?"}, not the published key ${TRUSTED_ID}.` };
  if (sig.head !== head || sig.events !== lines.length) return { ok: false, detail: "The signature covers a different receipt." };
  const statement = JSON.stringify({ algorithm: "ed25519", events: lines.length, head, investigation: sig.investigation });
  try {
    const key = await crypto.subtle.importKey("raw", bytes(TRUSTED), { name: "Ed25519" }, false, ["verify"]);
    const ok = await crypto.subtle.verify({ name: "Ed25519" }, key, bytes(sig.signature), new TextEncoder().encode(statement));
    return ok
      ? { ok: true, detail: `Signed by the published key ${TRUSTED_ID} on ${sig.signed_at}, covering all ${lines.length} events.` }
      : { ok: false, detail: "The signature does not match." };
  } catch {
    return { ok: false, detail: "This browser cannot check Ed25519 signatures; use surety verify --signature." };
  }
}
