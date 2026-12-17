"""Append-only, hash-chained event journal. The journal is the investigation's receipt.

Each event stores its payload hash and the previous event's hash, so editing, removing or reordering any event breaks
every later link. State is never stored separately: it is rebuilt by folding the events.
"""
from __future__ import annotations

import hashlib
import json
import os
import threading
import time
from dataclasses import dataclass

GENESIS = "0" * 64


def canonical(obj) -> bytes:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False, default=str).encode()


def digest(obj) -> str:
    return hashlib.sha256(obj if isinstance(obj, bytes) else canonical(obj)).hexdigest()


@dataclass(frozen=True)
class Event:
    seq: int
    type: str
    t: float
    payload: dict
    prev: str
    hash: str

    def as_dict(self) -> dict:
        return {"seq": self.seq, "type": self.type, "t": self.t, "payload": self.payload, "prev": self.prev, "hash": self.hash}


def seal(seq: int, type_: str, t: float, payload: dict, prev: str) -> str:
    return digest({"seq": seq, "type": type_, "t": t, "payload_sha256": digest(payload), "prev": prev})


class Journal:
    def __init__(self, path: str):
        self.path = path
        self.lock = threading.Lock()
        self.events: list[Event] = []
        self.listeners: list = []
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                self.events = [Event(**json.loads(line)) for line in f if line.strip()]

    @property
    def head(self) -> str:
        return self.events[-1].hash if self.events else GENESIS

    def append(self, type_: str, payload: dict) -> Event:
        with self.lock:
            seq, t = len(self.events), round(time.time(), 3)
            payload = json.loads(canonical(payload))
            ev = Event(seq, type_, t, payload, self.head, seal(seq, type_, t, payload, self.head))
            os.makedirs(os.path.dirname(self.path), exist_ok=True)
            with open(self.path, "a", encoding="utf-8") as f:
                f.write(json.dumps(ev.as_dict(), ensure_ascii=False) + "\n")
                f.flush()
                os.fsync(f.fileno())
            self.events.append(ev)
            listeners = list(self.listeners)
        for fn in listeners:
            fn(ev)
        return ev

    def of(self, type_: str) -> list[Event]:
        return [e for e in self.events if e.type == type_]


def verify_chain(events: list[dict]) -> tuple[bool, str]:
    prev = GENESIS
    for i, e in enumerate(events):
        if e["seq"] != i:
            return False, f"event {i}: out of sequence"
        if e["prev"] != prev:
            return False, f"event {i}: broken link"
        if seal(e["seq"], e["type"], e["t"], e["payload"], e["prev"]) != e["hash"]:
            return False, f"event {i}: content does not match its hash"
        prev = e["hash"]
    return True, f"{len(events)} events, head {prev[:16]}"
