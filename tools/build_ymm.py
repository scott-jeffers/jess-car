#!/usr/bin/env python3
"""Build data/ymm/<year>.json: every make and its models for each model year.

The "No VIN?" picker reads these files so the Make and Model lists fill in
instantly instead of waiting on NHTSA's APIs (1-5 s each on a phone). The lists
match what the picker used to ask for live: NHTSA's recall/complaint product
list for makes, and NHTSA complaints + recalls + the vPIC decoder for models,
merged case-insensitively, preferring NHTSA's spelling.

Output: {"TOYOTA": ["4RUNNER", "86", ...], ...}
Usage:  python3 tools/build_ymm.py [first_year] [last_year]
Source: https://api.nhtsa.gov/products/vehicle and https://vpic.nhtsa.dot.gov/api (US DOT, public)
"""
import json, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date

NHTSA = "https://api.nhtsa.gov/products/vehicle"
VPIC = "https://vpic.nhtsa.dot.gov/api/vehicles"
first = int(sys.argv[1]) if len(sys.argv) > 1 else 1981
last = int(sys.argv[2]) if len(sys.argv) > 2 else date.today().year + 1
out = os.path.join(os.path.dirname(__file__), "..", "data", "ymm")
os.makedirs(out, exist_ok=True)
norm = lambda s: re.sub(r"[^A-Z0-9]", "", str(s or "").upper())


def get(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 400:
                return {}
            err = e
        except Exception as e:  # noqa: BLE001
            err = e
        time.sleep(2 * (i + 1))
    print("  failed:", url, err, file=sys.stderr)
    return None


def models(year, make):
    q = urllib.parse.quote(make)
    lists = [
        get(f"{NHTSA}/models?modelYear={year}&make={q}&issueType=c"),
        get(f"{NHTSA}/models?modelYear={year}&make={q}&issueType=r"),
        get(f"{VPIC}/GetModelsForMakeYear/make/{q}/modelyear/{year}?format=json"),
    ]
    by = {}
    for l in lists:
        for x in ((l or {}).get("results") or (l or {}).get("Results") or []):
            n = x.get("model") or x.get("Model_Name")
            if n and norm(n) not in by:
                by[norm(n)] = str(n).upper().strip()
    return sorted(by.values())


with ThreadPoolExecutor(12) as pool:
    for year in range(first, last + 1):
        d = get(f"{NHTSA}/makes?modelYear={year}&issueType=c")
        if d is None:
            sys.exit(f"{year}: makes list failed")
        makes = sorted({x["make"] for x in d.get("results", []) if norm(x.get("make"))})
        lists = list(pool.map(lambda m: models(year, m), makes))
        data = {m: l for m, l in zip(makes, lists)}
        with open(os.path.join(out, f"{year}.json"), "w") as f:
            json.dump(data, f, separators=(",", ":"), sort_keys=True)
        print(year, len(makes), "makes", sum(map(len, lists)), "models", flush=True)
