"""An immutable, content-addressed corpus of line-addressed documents.

Every quote is checked against these lines; every investigation is pinned to the manifest hash, so a changed corpus
makes earlier evidence stale instead of silently re-interpreting it.
"""
from __future__ import annotations

import bisect
import hashlib
import os
import re
from dataclasses import dataclass, field
from functools import cached_property

PAGE_MARKER = re.compile(r"\[\[Page (\d+)\]\]")
TEXT_SUFFIXES = (".txt", ".md")


@dataclass(frozen=True)
class Document:
    path: str
    lines: tuple[str, ...]
    sha256: str
    _page_lines: tuple[int, ...] = field(default=(), repr=False)
    _page_numbers: tuple[int, ...] = field(default=(), repr=False)

    @classmethod
    def from_text(cls, path: str, text: str) -> "Document":
        body = text[:-1] if text.endswith("\n") else text
        lines = tuple(body.split("\n"))
        marks = [(i + 1, int(m.group(1))) for i, line in enumerate(lines) for m in [PAGE_MARKER.search(line)] if m]
        return cls(path, lines, hashlib.sha256(text.encode("utf-8")).hexdigest(),
                   tuple(n for n, _ in marks), tuple(p for _, p in marks))

    @property
    def page_range(self) -> tuple[int, int] | None:
        return (self._page_numbers[0], self._page_numbers[-1]) if self._page_numbers else None

    def page_at(self, line: int) -> int | None:
        i = bisect.bisect_right(self._page_lines, line) - 1
        return self._page_numbers[i] if i >= 0 else None

    def render(self, start: int = 1, end: int | None = None) -> str:
        end = end or len(self.lines)
        body = "\n".join(f"{n}| {self.lines[n - 1]}" for n in range(start, end + 1))
        return f"=== {self.path} ===\n{body}\n"


@dataclass(frozen=True)
class Corpus:
    name: str
    documents: tuple[Document, ...]

    @classmethod
    def load(cls, root: str, name: str | None = None) -> "Corpus":
        docs = []
        for d, _, files in os.walk(root):
            for f in files:
                if f.startswith(".") or not f.endswith(TEXT_SUFFIXES):
                    continue
                p = os.path.join(d, f)
                with open(p, encoding="utf-8", errors="replace") as fh:
                    docs.append(Document.from_text(os.path.relpath(p, root).replace(os.sep, "/"), fh.read()))
        if not docs:
            raise ValueError(f"no text documents under {root}")
        return cls(name or os.path.basename(os.path.normpath(root)), tuple(sorted(docs, key=lambda x: x.path)))

    @cached_property
    def sha256(self) -> str:
        h = hashlib.sha256()
        for d in self.documents:
            h.update(f"{d.path}\0{d.sha256}\n".encode())
        return h.hexdigest()

    @cached_property
    def by_path(self) -> dict[str, Document]:
        return {d.path: d for d in self.documents}

    def doc(self, name: str) -> Document | None:
        if name in self.by_path:
            return self.by_path[name]
        base = name.rsplit("/", 1)[-1]
        hits = [d for d in self.documents if d.path.rsplit("/", 1)[-1] == base]
        return hits[0] if len(hits) == 1 else None

    def render(self) -> str:
        """The whole corpus as one deterministic prompt prefix, so repeated whole-record calls hit the prompt cache."""
        return "\n".join(d.render() for d in self.documents)

    def windows(self, max_chars: int) -> list[str]:
        """Consecutive excerpts of at most ~max_chars, split at line boundaries, each keeping its document header."""
        out, buf, size = [], [], 0
        for d in self.documents:
            start = 1
            for n, line in enumerate(d.lines, 1):
                cost = len(line) + 8
                if size + cost > max_chars and (buf or n > start):
                    if n > start:
                        buf.append(d.render(start, n - 1))
                    out.append("\n".join(buf)); buf, size, start = [], 0, n
                size += cost
            buf.append(d.render(start))
        if buf:
            out.append("\n".join(buf))
        return out

    @property
    def chars(self) -> int:
        return sum(len(line) + 1 for d in self.documents for line in d.lines)

    def manifest(self) -> dict:
        return {"name": self.name, "sha256": self.sha256, "documents": len(self.documents), "chars": self.chars,
                "files": [{"path": d.path, "sha256": d.sha256, "lines": len(d.lines)} for d in self.documents]}
