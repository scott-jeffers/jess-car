#!/usr/bin/env python3
"""Build the yard directory (data/yards.json) and ZIP centroids (data/geo/zip3.json).

Inputs (public data, collected once; no inventory is crawled):
  - Census 2024 Gazetteer files (ZCTA + Places) in CENSUS_DIR
  - Pull-A-Part / U-Pull-&-Pay location IDs + coordinates (from their public site JS and
    location pages) in /tmp/yards/pap_ids.json and /tmp/yards/pap_*.html
  - Pick-n-Pull location IDs/slugs from their public sitemap (/tmp/yards/pnp_locs.txt)
Usage: python3 tools/build_yards.py [CENSUS_DIR]
"""
import csv, glob, html, json, os, re, sys
from collections import defaultdict

census = sys.argv[1] if len(sys.argv) > 1 else "/tmp/census"
root = os.path.join(os.path.dirname(__file__), "..")

# ZIP3 centroids (average of ZCTA internal points)
acc = defaultdict(lambda: [0.0, 0.0, 0])
with open(glob.glob(os.path.join(census, "*zcta*.txt"))[0]) as f:
    r = csv.reader(f, delimiter="\t"); next(r)
    for row in r:
        z, lat, lon = row[0].strip(), float(row[5]), float(row[6])
        a = acc[z[:3]]; a[0] += lat; a[1] += lon; a[2] += 1
zip5 = {}
with open(glob.glob(os.path.join(census, "*zcta*.txt"))[0]) as f:
    r = csv.reader(f, delimiter="\t"); next(r)
    for row in r: zip5[row[0].strip()] = [round(float(row[5]), 4), round(float(row[6]), 4)]
# Towns that aren't Census "places": geocode by their ZIP instead
TOWN_ZIP = {("Carson City", "NV"): "89701", ("Cumberland", "RI"): "02864", ("Johnston", "RI"): "02919"}
zip3 = {k: [round(v[0] / v[2], 3), round(v[1] / v[2], 3)] for k, v in acc.items()}
json.dump(zip3, open(os.path.join(root, "data", "geo", "zip3.json"), "w"), separators=(",", ":"), sort_keys=True)

# City geocoder from Census places
places = {}
with open(glob.glob(os.path.join(census, "*place*.txt"))[0], encoding="latin-1") as f:
    r = csv.reader(f, delimiter="\t"); next(r)
    for row in r:
        name = re.sub(r"\s+(city|town|village|CDP|municipality|borough|city and borough|consolidated government.*|metropolitan government.*|unified government.*|urban county)$", "", row[3].strip(), flags=re.I)
        key = (re.sub(r"[^a-z]", "", name.lower()), row[0].strip())
        places.setdefault(key, [round(float(row[10]), 4), round(float(row[11]), 4)])
def geo(city, st):
    if (city, st) in TOWN_ZIP: return zip5[TOWN_ZIP[(city, st)]]
    k = (re.sub(r"[^a-z]", "", city.lower().replace("saint", "st").replace("st.", "st")), st)
    return places.get(k) or places.get((re.sub(r"[^a-z]", "", city.lower()), st))

STATES = {"alabama": "AL", "arizona": "AZ", "florida": "FL", "georgia": "GA", "indiana": "IN", "kentucky": "KY", "louisiana": "LA", "mississippi": "MS",
          "new-mexico": "NM", "north-carolina": "NC", "ohio": "OH", "pennsylvania": "PA", "s-carolina": "SC", "tennessee": "TN", "texas": "TX"}
yards = []

# Pull-A-Part + U-Pull-&-Pay
UPP = {"Albuquerque", "Aurora", "Colorado Springs", "Denver", "El Paso", "Phoenix", "Tucson"}
EXTRA_STATE = {"Aurora": "CO", "Colorado Springs": "CO", "Denver": "CO", "Mobile": "AL", "Houston": "TX"}
pages = {}
for f in glob.glob("/tmp/yards/pap_*.html"):
    st_slug, city_slug = os.path.basename(f)[4:-5].strip("_").split("_")[:2]
    s = html.unescape(open(f, encoding="utf-8", errors="ignore").read())
    lat = re.search(r'"latitude"\s*:\s*"?(-?\d+\.\d+)', s); lon = re.search(r'"longitude"\s*:\s*"?(-?\d+\.\d+)', s)
    pages[city_slug] = (STATES.get(st_slug), [round(float(lat.group(1)), 4), round(float(lon.group(1)), 4)] if lat and lon else None)
for lid, name in json.load(open("/tmp/yards/pap_ids.json")):
    slug = re.sub(r"[^a-z]+", "-", name.lower()).strip("-")
    st, ll = pages.get(slug, (None, None))
    st = st or EXTRA_STATE.get(name)
    city = re.sub(r"\s+(East|West|North|South)$", "", name)
    ll = ll or geo(city, st)
    upp = name in UPP
    dom = "https://www.upullandpay.com" if upp else "https://www.pullapart.com"
    yards.append({"chain": "U-Pull-&-Pay" if upp else "Pull-A-Part", "name": name, "state": st, "ll": ll,
                  "search": f"{dom}/used-auto-parts/search-car-inventory/",
                  "new": f"{dom}/used-auto-parts/new-on-yard/?Locations={lid}&DaysOnYard=7",
                  "page": f"{dom}/locations/"})

# Pick-n-Pull
for line in open("/tmp/yards/pnp_locs.txt"):
    lid, slug = line.split()
    if slug == "st": slug = "st.-louis-mo"
    m = re.match(r"(.+)-([a-z]{2})$", slug)
    city, st = m.group(1).replace("-", " ").title().replace("St. ", "St. "), m.group(2).upper()
    yards.append({"chain": "Pick-n-Pull", "name": city, "state": st, "ll": geo(city, st),
                  "search": "https://www.picknpull.com/check-inventory/",
                  "page": f"https://www.picknpull.com/locations/{lid}/{slug}"})

missing = [y["name"] for y in yards if not y["ll"]]
json.dump(sorted(yards, key=lambda y: (y["chain"], y["state"] or "", y["name"])), open(os.path.join(root, "data", "yards.json"), "w"), separators=(",", ":"))
print(len(zip3), "zip3;", len(yards), "yards; missing coords:", missing)
