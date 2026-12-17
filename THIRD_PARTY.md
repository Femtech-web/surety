# Third-party material

## Nightshift benchmark

- **Source:** https://github.com/atroposhu/atropos-nightshift, pinned at commit `ee8c52e5d6fc0954b60d1a407ccec73a60d7b845`.
- **Licence:** MIT, Copyright (c) 2026 Atropos.
- **How Surety uses it:**
  - `scripts/prepare_corpora.sh` clones the repository and rebuilds the `nightshift-eu` record with a clean-room reimplementation of its preparation step (`eval/harness/holdout/h_bench.py`). Nightshift's code is read as text and never executed.
  - The rebuilt corpus is not committed.
  - `eval/data/exp-e/nightshift/A-nightshift-01.md` is a run output committed in that repository, reproduced here for comparison.
- **EU legal texts:** the benchmark's EU legal texts are not covered by its MIT licence. Per its NOTICE, they are reused from the Publications Office of the European Union under Commission Decision 2011/833/EU. The benchmark modifies them by planting contradictions, and Surety's derived corpus is a modified version too.

## Medicare IPPS FY 2027 rule and correction

- **Contents:** the FY 2027 Medicare IPPS/LTCH final rule (FR Doc. 2026-15833), its CMS web tables, and correction notice 2026-19946, in `corpora/ipps-fy2027` and `eval/keys/ipps-fy2027`.
- **Licence:** these are works of the US federal government, published in the Federal Register, and in the public domain.

## Fonts

Geist and Geist Mono, by Vercel, under the SIL Open Font License 1.1. They are bundled by `next/font`.

## Software dependencies

Python and JavaScript dependencies are listed with their versions in `uv.lock` and `web/pnpm-lock.yaml`, and are used under their own licences: MIT, BSD, Apache-2.0 and similar permissive licences.
