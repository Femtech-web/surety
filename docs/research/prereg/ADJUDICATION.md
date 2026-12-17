# Adjudicating findings the correction notice does not list

Fixed on 2026-12-17 at 04:30 WAT, before any arm's output was compared with the key.

A page that an arm flags but CMS's correction notice (2026-19946) does not list is **not** automatically a false positive. Each such page goes through two stages.

## 1. Deterministic test

If the page restates a value that the notice corrected elsewhere (the same old number appears on the page, with at least 4 significant digits), the page is **valid-unlisted (restatement)**: CMS missed a restatement.

## 2. Independent review

Every remaining unlisted page goes to a reviewer that is not one of the arms. The reviewer is a fresh Claude Opus session that receives, for each page:
- the change;
- the full correction notice;
- the page text;
- the arm's claimed artifact and reasoning.

The reviewer is blind to which arm made the claim; claims are anonymised and shuffled. It answers with one of three verdicts:
- **valid-unlisted:**
  - the page publishes a value or statement that is derived from a quantity the notice corrected;
  - the record shows that derivation (quote it);
  - and the derivation implies a different published value at the displayed precision.
- **plausible:** the page is derived from changed data, but a change at the displayed precision cannot be shown from the record and the notice.
- **invalid:** no dependency on a corrected quantity. This covers discussion of methodology or policy with no affected published value, a mention of the topic only, and an unrelated value.

## Reporting

Precision is reported two ways:
- **strict:** pages listed in the notice;
- **adjudicated:** listed pages plus valid-unlisted pages.

Plausible pages are shown separately and never counted as correct. Every verdict is published with its reason.
