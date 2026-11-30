#!/usr/bin/env python3
"""Build manufacturer-specific DTC files from Wal33D/dtc-database (MIT).

Usage:
  git clone --depth 1 https://github.com/Wal33D/dtc-database /tmp/dtcdb
  python3 tools/build_oem.py /tmp/dtcdb

Output: data/oem/<3-char prefix>.json  ->  {code: {GROUP: description}}
Brands that share engineering/code sets are merged into one group (GM, FORD, ...).
"""
import json, os, re, shutil, sqlite3, sys
from collections import defaultdict

src = sys.argv[1] if len(sys.argv) > 1 else "/tmp/dtcdb"
out = os.path.join(os.path.dirname(__file__), "..", "data", "oem")
os.makedirs(out, exist_ok=True)

# group -> source manufacturers, in priority order. The source's "CHRYSLER" list
# duplicates GM definitions, so Chrysler-group meanings come from Dodge/Jeep/Plymouth.
GROUPS = {
    "GM": ["GM", "CHEVY", "GMC", "BUICK", "CADILLAC", "PONTIAC", "OLDSMOBILE", "SATURN", "GEO"],
    "FORD": ["FORD", "LINCOLN", "MERCURY"],
    "CHRYSLER": ["DODGE", "JEEP", "PLYMOUTH"],
    "TOYOTA": ["TOYOTA", "LEXUS"],
    "HONDA": ["HONDA", "ACURA"],
    "NISSAN": ["NISSAN", "INFINITI"],
    "VW": ["VOLKSWAGEN"],
    "AUDI": ["AUDI"],
    "BMW": ["BMW"],
    "MERCEDES": ["MERCEDES"],
    "MAZDA": ["MAZDA"],
    "SUBARU": ["SUBARU"],
    "MITSUBISHI": ["MITSUBISHI"],
    "KIA": ["KIA"],
    "JAGUAR": ["JAGUAR"],
    "SUZUKI": ["SUZUKI"],
}

db = sqlite3.connect(os.path.join(src, "data", "dtc_codes.db"))
rows = db.execute("select code, manufacturer, description from dtc_definitions where locale='en'").fetchall()
by_mfr = defaultdict(dict)
for code, mfr, desc in rows:
    by_mfr[mfr][code.upper()] = re.sub(r"\s+", " ", desc).strip()

buckets = defaultdict(lambda: defaultdict(dict))
n = 0
for group, mfrs in GROUPS.items():
    merged = {}
    for m in mfrs:
        for code, desc in by_mfr.get(m, {}).items():
            merged.setdefault(code, desc)
    for code, desc in merged.items():
        buckets[code[:3]][code][group] = desc
        n += 1

with open(os.path.join(out, "files.json"), "w") as fh:
    json.dump(sorted(buckets), fh)
for k, v in buckets.items():
    with open(os.path.join(out, f"{k}.json"), "w", encoding="utf-8") as fh:
        json.dump(v, fh, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
shutil.copy(os.path.join(src, "LICENSE"), os.path.join(out, "LICENSE"))
print(f"{n} make-specific definitions, {sum(len(v) for v in buckets.values())} codes, {len(buckets)} files")
