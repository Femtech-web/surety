"""The published API reference (web/src/content/api-reference.json) must match the implemented API exactly."""
import json
import os

from surety.api import server

DOCS = os.path.join(os.path.dirname(__file__), "..", "..", "web", "src", "content", "api-reference.json")


def test_api_reference_matches_the_implementation(tmp_path, monkeypatch):
    monkeypatch.setattr(server, "VAR", str(tmp_path))
    spec = server.create_app(server.Manager()).openapi()
    implemented = {(m.upper(), path): op for path, ops in spec["paths"].items() for m, op in ops.items()}
    with open(DOCS) as fh:
        documented = {(e["method"], e["path"]): e for e in json.load(fh)["endpoints"]}
    assert set(documented) == set(implemented), {"undocumented": set(implemented) - set(documented), "not implemented": set(documented) - set(implemented)}
    for key, op in implemented.items():
        actual = {(p["name"].lower(), p["in"]): bool(p.get("required")) for p in op.get("parameters", [])}
        claimed = {(p["name"].lower(), p["in"]): p["required"] for p in documented[key]["params"]}
        assert set(claimed) == set(actual), (key, claimed, actual)
        for param, required in actual.items():
            # a parameter the schema leaves optional may be documented as required only where the server enforces it
            # at runtime and the documented errors say so (the control token: 403 without it)
            assert claimed[param] == required or (claimed[param] and any(code == "403" for code, _ in documented[key]["errors"])), (key, param)
        assert ("body" in documented[key]) == ("requestBody" in op and key[1] != "/api/verify"), key
