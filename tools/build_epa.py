#!/usr/bin/env python3
"""Build data/epa/<year>.json from EPA "Test Car List" files (public domain, US EPA).

These list every vehicle configuration a manufacturer certified, keyed by the
emissions test group that NHTSA's VIN decoder reports, and include the
manufacturer's engine code (e.g. VW CXBB, Hyundai G4KJ, BMW B48).

Usage:
  python3 tools/build_epa.py /path/to/folder/with/testcar/files
Source: https://www.epa.gov/compliance-and-fuel-economy-data/data-cars-used-testing-fuel-economy
"""
import csv, glob, json, os, sys
from collections import defaultdict

import openpyxl

src = sys.argv[1] if len(sys.argv) > 1 else "/tmp/epa"
out = os.path.join(os.path.dirname(__file__), "..", "data", "epa")
os.makedirs(out, exist_ok=True)

def rows():
    files = sorted(glob.glob(os.path.join(src, "*tstcar*")) + glob.glob(os.path.join(src, "*testcar*")))
    for f in files:
        if f.endswith(".csv"):
            with open(f, encoding="latin-1") as fh:
                yield from csv.DictReader(fh)
        else:
            ws = openpyxl.load_workbook(f, read_only=True).active
            it = ws.iter_rows(values_only=True)
            hdr = [str(h).strip() if h else "" for h in next(it)]
            for r in it:
                yield dict(zip(hdr, r))

def s(v):
    return "" if v is None else str(v).strip()

def num(v, nd=1):
    try:
        return round(float(v), nd)
    except (TypeError, ValueError):
        return None

years = defaultdict(set)
for r in rows():
    try:
        y = int(float(s(r.get("Model Year"))))
    except ValueError:
        continue
    tg = s(r.get("Actual Tested Testgroup")).upper()
    if not tg:
        continue
    hp = num(r.get("Rated Horsepower"), 0)
    rec = (
        tg,
        s(r.get("Represented Test Veh Make")).upper(),
        s(r.get("Represented Test Veh Model")),
        num(r.get("Test Veh Displacement (L)"), 1),
        int(hp) if hp else None,
        s(r.get("# of Cylinders and Rotors")),
        s(r.get("Engine Code")),
        s(r.get("Tested Transmission Type")),
        s(r.get("# of Gears")),
        s(r.get("Drive System Description")),
    )
    years[y].add(rec)

for y, recs in years.items():
    with open(os.path.join(out, f"{y}.json"), "w", encoding="utf-8") as fh:
        json.dump(sorted(recs, key=lambda x: (x[0], x[1], x[2])), fh, separators=(",", ":"))
print({y: len(v) for y, v in sorted(years.items())})
