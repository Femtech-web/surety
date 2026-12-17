import json

import pytest
from fastapi.testclient import TestClient

from surety import app as composition
from surety.api import server
from surety.corpus.corpus import Corpus
from surety.engine.investigation import Investigation
from surety.models.fakes import ScriptedModel
from surety.verify.support import WholeRecordJudge
from tests.conftest import responder

ALL = ["P1", "P2", "P3", "P4", "P5", "P6"]


@pytest.fixture
def model():
    return ScriptedModel(responder({"whole": [ALL, ALL], "lens": [ALL]}))


@pytest.fixture
def make_client(tmp_path, corpus_dir, monkeypatch, model):
    registry = tmp_path / "corpora.json"
    registry.write_text(json.dumps({"acts": {"path": corpus_dir, "description": "synthetic acts", "task": "contradictions"}}))
    monkeypatch.setattr(server, "CORPORA_FILE", str(registry))
    monkeypatch.setattr(server, "VAR", str(tmp_path / "var"))

    def start(corpus_dir_, spec, var, api_key=None, name=None):
        return Investigation.create(f"{var}/investigations", spec, Corpus.load(corpus_dir_, name), model, WholeRecordJudge(model))

    def reopen(inv_dir, corpus_dir_, var, api_key=None):
        return Investigation(inv_dir, Corpus.load(corpus_dir_), model, WholeRecordJudge(model))

    monkeypatch.setattr(composition, "start", start)
    monkeypatch.setattr(composition, "reopen", reopen)
    monkeypatch.setattr(composition, "models", lambda api_key=None: (model, WholeRecordJudge(model)))
    return lambda manager=None, limiter=None: TestClient(server.create_app(manager or server.Manager(), limiter))


@pytest.fixture
def client(make_client):
    return make_client()
