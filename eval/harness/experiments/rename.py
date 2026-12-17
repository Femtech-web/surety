"""Anti-memorisation renaming of a record: programme, term and table names are replaced consistently; page markers,
numbers, CCNs and geography are untouched so locations and values stay comparable.

Usage: python3 -I rename.py <src record dir> <dst record dir> [text file ...]
Extra text files (e.g. task.md) are renamed to <file>.renamed.
"""
import json, os, re, sys

PHRASES = [  # longest and most specific first; lowercase-initial phrases also get Capitalised, Title and UPPER variants
    ("centers for medicare & medicaid services", "department of care finance"),
    ("centers for medicare and medicaid services", "department of care finance"),
    ("medicare geographic classification review board", "locality appeals board"),
    ("medicare payment advisory commission", "payment advisory board"),
    ("medicare administrative contractor", "payment administrator"),
    ("rural emergency hospital", "standby clinic"),
    ("inpatient prospective payment systems", "acute rate schedules"),
    ("inpatient prospective payment system", "acute rate schedule"),
    ("long-term care hospitals", "extended-stay facilities"),
    ("long-term care hospital", "extended-stay facility"),
    ("skilled nursing facility", "nursing care facility"),
    ("inpatient rehabilitation facility", "rehabilitation care facility"),
    ("inpatient psychiatric facility", "behavioral health facility"),
    ("core-based statistical area", "labor market area"),
    ("geographic adjustment factor", "locality capital factor"),
    ("cost-to-charge ratio", "cost ratio"),
    ("new technology add-on", "innovation supplement"),
    ("disproportionate share", "high-need"),
    ("uncompensated care", "unreimbursed service"),
    ("occupational mix", "staffing mix"),
    ("standardized amount", "base unit rate"),
    ("budget neutralization", "aggregate offsetting"),
    ("budget neutralized", "offset-neutralized"),
    ("budget neutralizing", "offset-neutralizing"),
    ("budget neutralize", "offset-neutralize"),
    ("budget neutrality", "aggregate offset"),
    ("budget-neutral", "offset-neutral"),
    ("budget neutral", "offset-neutral"),
    ("relative weight", "group weight"),
    ("wage indexes", "labor cost factors"),
    ("wage indices", "labor cost factors"),
    ("wage index", "labor cost factor"),
    ("rural floor", "locality minimum"),
    ("imputed floor", "derived minimum"),
    ("site-neutral", "general-rate"),
    ("site neutral", "general-rate"),
    ("fixed-loss", "deductible-loss"),
    ("outliers", "excess-cost cases"),
    ("outlier", "excess-cost"),
    ("social security act", "care finance act"),
    ("hospitals", "facilities"),
    ("hospital", "facility"),
    ("medicare", "halden"),
    ("medicaid", "varnet"),
    ("lugar", "lindell"),
]
ACRONYMS = [  # exact case; plural "s" handled by the boundary rule
    ("MS-LTC-DRG", "EX-CRG"), ("MS-DRG", "CRG"), ("DRG", "CRG"), ("IPPS", "ARS"), ("LTCH", "EXF"), ("CMS", "DCF"),
    ("MGCRB", "LAB"), ("REH", "SBC"), ("DSH", "HNA"), ("GAF", "LCF"), ("CCR", "CRT"), ("HCO", "ECT"), ("NTAP", "ISP"),
    ("MedPAR", "ClaimsFile"), ("MEDPAR", "CLAIMSFILE"), ("CBSA", "LMA"), ("MAC", "PA"), ("MedPAC", "PAB"),
    ("SNF", "NCF"), ("IRF", "RCF"), ("IPF", "BHF"), ("Factor 1", "Component 1"), ("Factor 2", "Component 2"),
    ("Factor 3", "Component 3"),
]
NUMERIC = [(r"(?<![\d.])1886\(", "2186("), (r"(?<![\d.])412\.(?=\d)", "712."), (r"(?<![\d.])413\.(?=\d)", "713."),
           (r"\b([Pp]arts?) 412\b", r"\1 712"), (r"\b([Pp]arts?) 413\b", r"\1 713")]
RECLASS = [("nonreclassified", "nonreassigned"), ("reclassifications", "reassignments"), ("reclassification", "reassignment"), ("reclassified", "reassigned"),
           ("reclassifying", "reassigning"), ("reclassifies", "reassigns"), ("reclassify", "reassign")]


def variants(src, dst):
    out = [(src, dst), (src[0].upper() + src[1:], dst[0].upper() + dst[1:]), (src.title(), dst.title()), (src.upper(), dst.upper())]
    seen, res = set(), []
    for s, d in out:
        if s not in seen: seen.add(s); res.append((s, d))
    return res


RULES = []
for s, d in PHRASES + RECLASS:
    for vs, vd in variants(s, d):
        body = r"\s+".join(re.escape(w) for w in vs.split(" "))
        RULES.append((re.compile(r"(?<![A-Za-z])" + body + r"(?=s?(?![a-z]))"), vd))
for s, d in ACRONYMS:
    RULES.append((re.compile(r"(?<![A-Za-z0-9])" + re.escape(s) + r"(?=[sS]\b|[^A-Za-z0-9]|$)"), d))
for p, d in NUMERIC:
    RULES.append((re.compile(p), d))


URL_SUBS = [("cms.gov", "dcf.example"), ("medicare", "halden"), ("ipps", "ars"), ("ltch", "exf"), ("ms-drg", "crg"), ("medpac", "pab")]


def _url(m):
    u = m.group(0)
    for s, d in URL_SUBS:
        u = re.sub(re.escape(s), d, u, flags=re.I)
    return u


def rename(text):
    text = re.sub(r"(?:https?://|www\.)\S+", _url, text)
    for rx, d in RULES:
        text = rx.sub(lambda m, d=d: d if "\\" not in d else m.expand(d), text)
    return text


RESIDUAL = ["Medicare", "IPPS", "LTCH", "MS-DRG", "wage index", "rural floor", "reclassif", "MGCRB", "standardized amount",
            "budget neutral", "outlier", "fixed-loss", "CBSA", "occupational mix", "DSH", "uncompensated care", "hospital", "CMS", "REH"]

if __name__ == "__main__":
    src, dst = sys.argv[1], sys.argv[2]
    residual = {}
    for d, _, fs in os.walk(src):
        for f in fs:
            p = os.path.join(d, f); q = os.path.join(dst, rename(os.path.relpath(p, src)))
            os.makedirs(os.path.dirname(q), exist_ok=True)
            t = rename(open(p, encoding="utf-8", errors="replace").read())
            open(q, "w", encoding="utf-8").write(t)
            for r in RESIDUAL:
                residual[r] = residual.get(r, 0) + len(re.findall(re.escape(r), t, re.I))
    for p in sys.argv[3:]:
        open(p + ".renamed", "w").write(rename(open(p).read()))
    json.dump({"phrases": PHRASES, "acronyms": ACRONYMS, "numeric": NUMERIC, "reclass": RECLASS},
              open(os.path.join(os.path.dirname(dst.rstrip("/")), "rename-map.json"), "w"), indent=1)
    print("residual original-term occurrences (case-insensitive):", {k: v for k, v in residual.items() if v})
