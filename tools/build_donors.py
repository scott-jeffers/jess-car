#!/usr/bin/env python3
"""Build donor-vehicle indexes from data/epa/<year>.json (EPA Test Car List).

data/donors/codes.json   OEM engine code -> {"MAKE|Model": [firstYear, lastYear, minHp, maxHp]}
                         (makes whose EPA "engine code" is the real OEM code: VW/Audi,
                         Hyundai/Kia, BMW/Mini, Mercedes)
data/donors/engines.json "GROUP|liters|cyl" -> {"MAKE|Model": [firstYear, lastYear, minHp, maxHp]}
                         (same maker group + same displacement + cylinder count: a
                         likely-same-engine match for any make)
Usage: python3 tools/build_donors.py
"""
import glob, json, os, re
from collections import defaultdict

root = os.path.join(os.path.dirname(__file__), "..")
out = os.path.join(root, "data", "donors")
os.makedirs(out, exist_ok=True)

def norm(s):
    return re.sub(r"[^A-Z0-9]", "", str(s).upper())

def group(make):
    m = norm(make)
    if re.fullmatch(r"CHEVROLET|CHEVY|GMC|BUICK|CADILLAC|PONTIAC|OLDSMOBILE|SATURN|HUMMER", m): return "GM"
    if re.fullmatch(r"FORD|LINCOLN|MERCURY", m): return "FORD"
    if re.fullmatch(r"CHRYSLER|DODGE|JEEP|RAM|PLYMOUTH|FIAT|ALFAROMEO", m): return "CHRYSLER"
    if re.fullmatch(r"TOYOTA|LEXUS|SCION", m): return "TOYOTA"
    if re.fullmatch(r"HONDA|ACURA", m): return "HONDA"
    if re.fullmatch(r"NISSAN|INFINITI", m): return "NISSAN"
    if re.fullmatch(r"VOLKSWAGEN|AUDI|PORSCHE|BENTLEY|LAMBORGHINI", m): return "VWAG"
    if re.fullmatch(r"BMW|MINI|ROLLSROYCE", m): return "BMW"
    if m.startswith("MERCEDES") or m == "SMART": return "MERCEDES"
    if re.fullmatch(r"KIA|HYUNDAI|GENESIS", m): return "KIA"
    return m

def oem_code(make, raw):
    m, s = norm(make), str(raw or "").upper().strip()
    if re.fullmatch(r"VOLKSWAGEN|AUDI|PORSCHE|BENTLEY|LAMBORGHINI", m):
        x = re.match(r"^([A-Z]{4})(?:-|$)", s); return x.group(1) if x else None
    if re.fullmatch(r"HYUNDAI|KIA|GENESIS", m):
        x = re.match(r"^(G\d[A-Z]{2})", s); return x.group(1) if x else None
    if re.fullmatch(r"BMW|MINI|ROLLSROYCE", m):
        for t in re.split(r"[-\s]", s):
            x = re.match(r"^([NBS]\d{2}[A-Z]?)", t)
            if x: return x.group(1)
        return None
    if m.startswith("MERCEDES"):
        x = re.match(r"^(M\d{3})", s); return x.group(1) if x else None
    return None

DRIVE = re.compile(r"\b(2WD|4WD|AWD|FWD|RWD|4X4|4X2|4MOTION|QUATTRO|XDRIVE|SH-AWD|4MATIC|ALL4|[CK](10|15|1500|25|2500|35|3500)|PICKUP|CAB CHASSIS|CHASSIS CAB|FFV|PHEV|HEV|HYBRID)\b", re.I)
EXTRA = re.compile(r"\b(CREW CAB|EXT(ENDED)? CAB|REG(ULAR)? CAB|DOUBLE CAB|ACCESS CAB|KING CAB|SUPER ?CREW|SUPER ?CAB|CARGO( VAN)?|PASS(ENGER)?( VAN)?|MUD TERRAIN TIRES|OFF[- ]ROAD|LONG RANGE|SPORTBACK|CONVERTIBLE|COUPE|SEDAN|WAGON|HATCHBACK|LWB|SWB|\d+ ?DOOR)\b", re.I)
def clean_model(m):
    m = re.sub(r"\(.*?\)", " ", str(m))
    m = re.sub(r"\b\d\.\dL?\b|\b\d[Dd]r\b|\bTC\b", " ", m, flags=re.I)
    m = DRIVE.sub(" ", m)
    m = EXTRA.sub(" ", m)
    m = re.sub(r"\s+", " ", m).strip(" -/")
    if re.fullmatch(r"[A-Z]{2}\d{4,}", m): return ""   # internal EPA config codes, not model names
    return m.title() if m.isupper() and len(m) > 4 else m

# values: [firstYear, lastYear, minHp, maxHp]
codes = defaultdict(dict)
engines = defaultdict(dict)
def add(d, key, model_key, year, hp=None):
    r = d[key].get(model_key)
    hp = int(hp) if hp else 0
    if not r:
        d[key][model_key] = [year, year, hp, hp]
    else:
        r[0], r[1] = min(r[0], year), max(r[1], year)
        if hp: r[2], r[3] = (min(r[2], hp) if r[2] else hp), max(r[3], hp)

for f in sorted(glob.glob(os.path.join(root, "data", "epa", "*.json"))):
    year = int(os.path.basename(f)[:4])
    for tg, make, model, disp, hp, cyl, code, *_ in json.load(open(f)):
        mk, md = make.upper(), clean_model(model)
        if not md: continue
        mkey = f"{mk}|{md}"
        c = oem_code(make, code)
        if c: add(codes, c, mkey, year, hp)
        if disp and cyl and str(cyl).isdigit():
            add(engines, f"{group(make)}|{float(disp):.1f}|{int(cyl)}", mkey, year, hp)

json.dump(codes, open(os.path.join(out, "codes.json"), "w"), separators=(",", ":"), sort_keys=True)
json.dump(engines, open(os.path.join(out, "engines.json"), "w"), separators=(",", ":"), sort_keys=True)
print(len(codes), "engine codes;", len(engines), "engine size groups")
print("CXBB:", codes.get("CXBB"))
