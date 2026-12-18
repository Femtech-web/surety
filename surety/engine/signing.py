"""Receipt authenticity, as distinct from integrity.

The hash chain shows that a journal was not edited after the fact; anyone can build a self-consistent chain, so it cannot
show who produced it. A signature over the chain's head, made with the deployment's Ed25519 key, shows that the holder of
that key produced and holds this exact journal. The public key is published, so anyone can check it offline.
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
import time

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey
from cryptography.hazmat.primitives.serialization import Encoding, PrivateFormat, PublicFormat, NoEncryption

ALGORITHM = "ed25519"
# The hosted deployment's key, as published in docs/release/receipt-signing-key.json, so the CLI can check offline anywhere.
PUBLISHED_PUBLIC_KEY = "l83M4N8gJhDtaFyr++Z8SEkXUvfFvcCU2a4IbdpEaqU="


def new_private_key() -> str:
    raw = Ed25519PrivateKey.generate().private_bytes(Encoding.Raw, PrivateFormat.Raw, NoEncryption())
    return base64.b64encode(raw).decode()


def load_private(b64: str) -> Ed25519PrivateKey:
    return Ed25519PrivateKey.from_private_bytes(base64.b64decode(b64))


def public_of(key: Ed25519PrivateKey) -> str:
    return base64.b64encode(key.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)).decode()


def trusted_key(value: str | None) -> str:
    """The key to trust: the published key by default, or one given as base64 or as a file holding it (plain or JSON)."""
    if not value:
        return PUBLISHED_PUBLIC_KEY
    if os.path.isfile(value):
        with open(value) as f:
            text = f.read().strip()
        value = json.loads(text).get("public_key", "") if text.startswith("{") else text
    try:
        if len(base64.b64decode(value, validate=True)) == 32:
            return value
    except ValueError:
        pass
    raise ValueError("expected an Ed25519 public key in base64, or a file holding one")


def key_id(public_b64: str) -> str:
    return hashlib.sha256(base64.b64decode(public_b64)).hexdigest()[:16]


def statement(investigation: str, head: str, events: int) -> bytes:
    return json.dumps({"algorithm": ALGORITHM, "investigation": investigation, "head": head, "events": events},
                      sort_keys=True, separators=(",", ":")).encode()


def sign(key: Ed25519PrivateKey, investigation: str, head: str, events: int) -> dict:
    public = public_of(key)
    return {"algorithm": ALGORITHM, "investigation": investigation, "head": head, "events": events, "key_id": key_id(public),
            "public_key": public, "signed_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "signature": base64.b64encode(key.sign(statement(investigation, head, events))).decode()}


def verify(sig: dict, trusted_public_b64: str, head: str, events: int) -> tuple[bool, str]:
    """True only if the signature is by the trusted key and covers exactly this journal's head and length."""
    if sig.get("public_key") != trusted_public_b64:
        return False, f"signed by key {sig.get('key_id', '?')}, not the trusted key {key_id(trusted_public_b64)}"
    if sig.get("head") != head or sig.get("events") != events:
        return False, "the signature covers a different journal head"
    try:
        Ed25519PublicKey.from_public_bytes(base64.b64decode(trusted_public_b64)).verify(
            base64.b64decode(sig["signature"]), statement(sig["investigation"], head, events))
    except (InvalidSignature, KeyError, ValueError):
        return False, "the signature does not match"
    return True, f"signed by key {key_id(trusted_public_b64)} on {sig.get('signed_at', '?')}"
