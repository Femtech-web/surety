"""`surety verify` must work as an installed command, outside a clone of the repository."""
import json
import os

import pytest

from surety.cli import main
from surety.engine.signing import PUBLISHED_PUBLIC_KEY

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
KEY_FILE = os.path.join(ROOT, "docs", "release", "receipt-signing-key.json")
REPLAY = os.path.join(ROOT, "web", "public", "recordings", "sample-port-rules")
RECORD = os.path.join(ROOT, "corpora", "sample-port-rules")


def verify(*extra):
    return main(["verify", os.path.join(REPLAY, "events.jsonl"), RECORD, "--signature", os.path.join(REPLAY, "signature.json"), *extra])


def test_the_built_in_key_is_the_published_key():
    with open(KEY_FILE) as f:
        assert json.load(f)["public_key"] == PUBLISHED_PUBLIC_KEY


@pytest.mark.parametrize("given", [None, PUBLISHED_PUBLIC_KEY, KEY_FILE])
def test_verify_checks_the_signature_from_any_directory(given, tmp_path, monkeypatch, capsys):
    monkeypatch.chdir(tmp_path)
    assert verify(*(["--public-key", given] if given else [])) == 0
    assert "PASS  signature: signed by key 006fcc587e362b59" in capsys.readouterr().out


def test_a_plain_key_file_is_accepted(tmp_path, monkeypatch, capsys):
    monkeypatch.chdir(tmp_path)
    (tmp_path / "key.txt").write_text(PUBLISHED_PUBLIC_KEY + "\n")
    assert verify("--public-key", "key.txt") == 0


@pytest.mark.parametrize("given", ["not-a-key", "docs/release/missing.json"])
def test_a_bad_key_is_a_usage_error_not_a_traceback(given, tmp_path, monkeypatch, capsys):
    monkeypatch.chdir(tmp_path)
    with pytest.raises(SystemExit) as stop:
        verify("--public-key", given)
    assert stop.value.code == 2
    assert "--public-key: expected an Ed25519 public key" in capsys.readouterr().err


def test_a_different_trusted_key_fails_the_signature_check(tmp_path, monkeypatch, capsys):
    from surety.engine.signing import new_private_key, load_private, public_of
    monkeypatch.chdir(tmp_path)
    assert verify("--public-key", public_of(load_private(new_private_key()))) == 1
    assert "FAIL  signature: signed by key 006fcc587e362b59, not the trusted key" in capsys.readouterr().out
