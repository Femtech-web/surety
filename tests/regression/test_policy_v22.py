"""Policy v2.2 regressions, each reproducing a weakness found in a live v2.1 run. v2.1 behaviour stays re-derivable."""
from surety.assurance.policy import LEGACY, RunStats, State, Thresholds, assess, decide, thresholds_for
from surety.domain.models import Family, Strategy

V21 = Thresholds(**LEGACY["2.1"])


def run(family, items, lens=None, new=0, verified=None):
    n = len(items) if verified is None else verified
    return RunStats(Strategy(family=family, lens=lens), frozenset(items), new, 10, 10, n, len(items), 0.04)


def nightshift_like():
    """The live Nightshift v2.1 run: 28 supported items over three runs (one found once, eight twice), and a lens whose 24
    items had all been found by the two whole-record reads. 30 contradictions were planted."""
    whole_a = set(range(1, 28))
    whole_b = set(range(1, 20)) | {25, 26, 27, 28}
    lens = set(range(1, 25))
    return State(runs=[run(Family.whole, whole_a, new=27), run(Family.whole, whole_b, new=1), run(Family.lens, lens, "wide")], budget_usd=1.5)


def test_v21_certified_a_lens_that_added_nothing():
    assert assess(nightshift_like(), V21).certifiable


def test_v22_requires_methods_that_each_find_something_new():
    a = assess(nightshift_like(), Thresholds())
    assert not a.certifiable
    assert any("rest on a single run" in r for r in a.reasons)
    chapman = next(e for e in a.estimates if e.method.startswith("chapman"))
    assert chapman.detail["dependent"] is True and chapman.remaining_upper == 0


def test_methods_that_agree_on_everything_can_still_stop():
    """Every run found the same items, so none rests on one run: the stopping rule may hold (it is still no guarantee)."""
    same = {1, 2}
    state = State(runs=[run(Family.whole, same, new=2), run(Family.whole, same), run(Family.lens, same, "wide")])
    assert assess(state, Thresholds()).certifiable


def test_chao2_interval_missed_the_truth_and_v22_adds_a_jackknife_that_covers_it():
    by = {e.method: e for e in assess(nightshift_like(), Thresholds()).estimates}
    assert by["chao2"].ci95 == (28.0, 29.52) and by["chao2"].ci95[1] < 30      # the live run's interval did not cover 30
    assert by["jackknife1"].ci95[1] >= 30                                      # the more cautious estimator does
    assert "jackknife1" not in {e.method for e in assess(nightshift_like(), V21).estimates}


def ipps_like():
    """The live IPPS v2.1 run at its refusal: the window sweep was the most productive method and never repeated."""
    runs = [run(Family.whole, set(range(1, 10)), new=9), run(Family.whole, set(range(3, 17)), new=7),
            run(Family.window, set(range(10, 40)), new=23), run(Family.expand, set(range(30, 45)), new=5),
            run(Family.lens, set(range(30, 45)), "gaps"), run(Family.lens, set(range(30, 46)), "wide", new=1),
            run(Family.whole, set(range(1, 20)), new=3)]
    state = State(runs=runs, spent_usd=0.92, budget_usd=1.5)
    for th in (V21, Thresholds()):
        state.assessments.append(assess(state, th))
    return state


COSTS = {"whole": 0.06, "window": 0.31, "expand": 0.06, "lens/gaps": 0.06, "lens/wide": 0.06}


def test_v21_refused_without_repeating_the_window_sweep():
    assert decide(ipps_like(), "change_impact", COSTS, V21).rule == "P6-refuse"


def test_v22_repeats_the_window_sweep_while_it_adds_items():
    d = decide(ipps_like(), "change_impact", COSTS, Thresholds())
    assert d.rule == "P4-resample" and d.strategy.family == Family.window


def test_receipts_rederive_under_the_version_they_record():
    recorded = {k: v for k, v in Thresholds().__dict__.items() if k not in LEGACY["2.1"]}
    assert thresholds_for("2.1", recorded) == V21
    assert thresholds_for("2.2", Thresholds().__dict__) == Thresholds()
