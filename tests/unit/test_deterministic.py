import random

from surety.assurance.estimators import chao2, chapman, jackknife1, jaccard
from surety.corpus.corpus import Corpus, Document
from surety.domain.models import Location, Quote, QuoteStatus
from surety.findings.items import ItemRegistry
from surety.tasks.tasks import contradictions, extract_json
from surety.verify.quotes import QuoteVerifier, normalize


def test_chao2_is_unbiased_with_equal_detectability():
    rng, total, covered = random.Random(3), 0.0, 0
    for _ in range(200):
        samples = [{i for i in range(40) if rng.random() < 0.3} for _ in range(8)]
        e = chao2(samples)
        total += e.estimate
        covered += e.ci95[0] <= 40 <= e.ci95[1]
    assert abs(total / 200 - 40) < 1.5
    assert covered / 200 >= 0.8


def test_shared_blind_spot_is_invisible_to_estimators():
    rng = random.Random(4)
    samples = [{i for i in range(30) if rng.random() < 0.6} for _ in range(8)]  # items 30-39 are never detectable
    assert chao2(samples).ci95[1] < 40


def test_chapman_jackknife_jaccard():
    e = chapman(set(range(7)), set(range(4, 14)))
    assert e.detail["overlap"] == 3 and e.estimate == 21.0
    assert jackknife1([{1, 2}, {2, 3}]).estimate == 4.0
    assert jaccard({1, 2}, {2, 3}) == 1 / 3


def test_page_addressing_and_manifest(tmp_path):
    (tmp_path / "rule.txt").write_text("[[Page 10]]\nfirst\nsecond\n[[Page 11]]\nthird\n")
    c = Corpus.load(str(tmp_path))
    d = c.documents[0]
    assert d.page_at(3) == 10 and d.page_at(5) == 11
    assert len(c.sha256) == 64 and c.manifest()["documents"] == 1


def test_windows_cover_every_line_once(tmp_path):
    for n in range(3):
        (tmp_path / f"d{n}.txt").write_text("\n".join(f"line {i} of {n}" for i in range(500)) + "\n")
    c = Corpus.load(str(tmp_path))
    ws = c.windows(4000)
    assert len(ws) > 3
    joined = "\n".join(ws)
    for n in range(3):
        assert joined.count(f"| line 250 of {n}") == 1


def test_quote_verification_states(tmp_path):
    (tmp_path / "a.txt").write_text("Alpha line of the act.\nThe fee is ``ten'' euros per\napplication.\n" + "\n".join(["pad"] * 30) + "\nGamma moved here.\n")
    v = QuoteVerifier(Corpus.load(str(tmp_path)))
    loc = lambda n: Location(doc="a.txt", line_start=n, line_end=n)
    assert v.check(Quote(location=loc(2), text='The fee is "ten" euros per application')).status == QuoteStatus.normalized
    assert v.check(Quote(location=loc(1), text="Alpha line of the act.")).status == QuoteStatus.exact
    assert v.check(Quote(location=loc(1), text="Gamma moved here.")).status == QuoteStatus.elsewhere
    assert v.check(Quote(location=loc(1), text="A sentence that is not in the text.")).status == QuoteStatus.missing
    assert normalize("12| Some  “quoted” text") == 'some "quoted" text'


def test_parse_rejects_bad_findings(tmp_path):
    (tmp_path / "a.txt").write_text("\n".join(f"a{i}" for i in range(20)) + "\n")
    (tmp_path / "b.txt").write_text("\n".join(f"b{i}" for i in range(20)) + "\n")
    c = Corpus.load(str(tmp_path))
    text = '```json\n{"findings": [' \
           '{"claim": "x", "evidence": [{"location": "a.txt:3", "quote": "a2"}, {"location": "b.txt:4", "quote": "b3"}]},' \
           '{"claim": "same doc", "evidence": [{"location": "a.txt:3", "quote": "a2"}, {"location": "a.txt:5", "quote": "a4"}]},' \
           '{"claim": "bad line", "evidence": [{"location": "a.txt:99", "quote": "?"}, {"location": "b.txt:4", "quote": "b3"}]}]}\n```'
    rep = contradictions().parse(c, text, "R01")
    assert len(rep.findings) == 1 and len(rep.rejected) == 2
    assert extract_json("noise {not json} more") is None


def test_dedup_by_anchor_proximity_and_page():
    reg = ItemRegistry(tolerance=3)
    from surety.domain.models import Finding
    mk = lambda a, b: Finding(id=str(a) + str(b), task="t", claim="c", run_id="r",
                              anchors=(Location(doc="a", line_start=a, line_end=a), Location(doc="b", line_start=b, line_end=b)), evidence=())
    k1 = reg.assign(mk(10, 50))
    assert reg.assign(mk(12, 52)) == k1
    assert reg.assign(mk(20, 50)) != k1
    pages = ItemRegistry(tolerance=0)
    p = lambda line: Finding(id=str(line), task="t", claim="c", run_id="r", evidence=(),
                             anchors=(Location(doc="rule", line_start=line, line_end=line, page=7),))
    assert pages.assign(p(100)) == pages.assign(p(180))
