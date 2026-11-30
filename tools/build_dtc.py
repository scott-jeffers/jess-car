#!/usr/bin/env python3
"""Build compact English DTC JSON files for the app from the OBDex dataset (CC0).

Usage:
  git clone --depth 1 https://github.com/foerbsnavi/OBDex /tmp/obdex
  python3 tools/build_dtc.py /tmp/obdex
"""
import glob, json, os, sys
from collections import defaultdict

import yaml

src = sys.argv[1] if len(sys.argv) > 1 else "/tmp/obdex"
out = os.path.join(os.path.dirname(__file__), "..", "data", "dtc")
os.makedirs(out, exist_ok=True)

def en(v):
    return (v or {}).get("en") if isinstance(v, dict) else v

buckets = defaultdict(dict)
index = []
for f in sorted(glob.glob(os.path.join(src, "data", "generic", "*.yaml"))):
    for e in yaml.safe_load(open(f, encoding="utf-8")) or []:
        code = e["code"].upper()
        r = e.get("repair") or {}
        fl = e.get("flags") or {}
        rec = {
            "t": en(e.get("title")),
            "d": en(e.get("description")),
            "c": [[x.get("likelihood", "")[:1], en(x.get("label"))] for x in e.get("common_causes") or []],
            "s": [en(x) for x in e.get("symptoms") or []],
            "df": r.get("difficulty"),
            "h": r.get("estimated_hours"),
            "rel": e.get("related_codes") or [],
            "f": [k for k, v in fl.items() if v is True],
        }
        buckets[code[:3]][code] = rec
        index.append([code, rec["t"]])

with open(os.path.join(out, "files.json"), "w") as fh:
    json.dump(sorted(buckets), fh)
for k, v in buckets.items():
    with open(os.path.join(out, f"{k}.json"), "w", encoding="utf-8") as fh:
        json.dump(v, fh, ensure_ascii=False, separators=(",", ":"))
index.sort()
with open(os.path.join(out, "index.json"), "w", encoding="utf-8") as fh:
    json.dump(index, fh, ensure_ascii=False, separators=(",", ":"))
print(f"{len(index)} codes in {len(buckets)} files")
