# Jess Car

A free, mobile-first web app for mechanics. Enter a VIN (or year/make/model) and get:

- **Decoded specs**: engine, transmission, drive, trim, GVWR, plant and more (NHTSA vPIC)
- **Manufacturer engine**: engine family and generation (e.g. EA888 Gen 3, 5.3L Gen V L84, 3.6L Pentastar) and the OEM engine code. Codes decoded from the VIN (GM RPO, Toyota, Chrysler sales code, emissions test group) are marked **From VIN**. Codes from curated rules in `js/engines.js` are marked **Likely**. You can save the confirmed code from the engine label
- **Recalls**: with "park it" / "park outside" / over-the-air flags (NHTSA)
- **Owner complaints**: grouped by system, with crash/fire counts and a **same-configuration VIN** filter (matches VIN positions 1–8 and 10–11)
- **Trouble codes**: about 9,500 generic OBD-II codes, each with its likely causes, symptoms, difficulty and labor hours, plus manufacturer-specific meanings (P1xxx etc.) for 16 make groups. The make is set automatically from the looked-up vehicle. Look up several codes at once or search by keyword
- **Garage and notes**: save vehicles and log fixes. Everything stays on the device (localStorage)

It runs well in Safari on iPhone: no zoom when you tap a field, layout that respects the notch and home bar, light and dark mode, offline caching, and Add to Home Screen.

Live: https://scott-jeffers.github.io/jess-car/

## Run locally

It's a static site with no build step:

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Data

| Source | Used for | License / terms |
|---|---|---|
| [NHTSA vPIC](https://vpic.nhtsa.dot.gov/api/) | VIN decoding, model lists | US government, public |
| [NHTSA recalls & complaints](https://www.nhtsa.gov/nhtsa-datasets-and-apis) | Recalls, owner complaints | US government, public |
| [OBDex](https://github.com/foerbsnavi/OBDex) | Generic trouble-code definitions (`data/dtc/`) | CC0 |
| [Wal33D/dtc-database](https://github.com/Wal33D/dtc-database) | Manufacturer-specific code meanings (`data/oem/`) | MIT (see `data/oem/LICENSE`) |

NHTSA lists recalls by year, make and model, not by individual VIN. To confirm an open recall for a specific vehicle, check nhtsa.gov/recalls or ask the manufacturer.

To rebuild the trouble-code files:

```sh
git clone --depth 1 https://github.com/foerbsnavi/OBDex /tmp/obdex
pip install pyyaml
python3 tools/build_dtc.py /tmp/obdex

git clone --depth 1 https://github.com/Wal33D/dtc-database /tmp/dtcdb
python3 tools/build_oem.py /tmp/dtcdb
```

## Layout

```
index.html            app shell
css/app.css           styles (mobile-first, safe-area aware, dark mode)
js/app.js             all app logic (vanilla JS module, no dependencies)
js/engines.js         engine family / OEM engine-code rules
sw.js                 service worker (offline shell, cached code lookups)
data/oem/             make-specific code meanings, split by prefix
data/dtc/             trouble-code JSON, split by prefix (P04.json, ...) + index.json
tools/build_dtc.py    builds data/dtc from OBDex
```

Not affiliated with NHTSA. Always verify against OEM service information.
