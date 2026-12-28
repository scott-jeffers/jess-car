# Jess Car

A free, mobile-first web app for mechanics. Enter a VIN, scan the VIN (door jamb barcode or windshield plate) with the phone camera, or pick year/make/model, and get:

- **Decoded specs**: engine, transmission, drive, trim, GVWR, plant and more (NHTSA vPIC)
- **Manufacturer engine**: engine family and generation (e.g. EA888 Gen 3, 5.3L Gen V L84, 3.6L Pentastar) and the OEM engine code. Codes decoded from the VIN (GM RPO, Toyota, Chrysler sales code) are marked **From VIN**. Codes from EPA certification records for the VIN's emissions test group (VW/Audi, Hyundai/Kia, BMW/Mini, Mercedes) are marked **EPA cert · VIN**. Codes from curated rules in `js/engines.js` are marked **Likely**. You can save the confirmed code from the engine label
- **Recalls**: with "park it" / "park outside" / over-the-air flags (NHTSA)
- **Service bulletins (TSBs)**: every manufacturer communication filed with NHTSA. Search them and filter by system, and tap one to open the bulletin PDF
- **Defect investigations**: open and closed NHTSA investigations (PE/EA/RQ/DP) with summaries
- **Crash ratings**: NHTSA 5-star ratings for each body style
- **Fuel economy and drivetrain**: EPA city/highway/combined MPG, transmission, drive, fuel grade, turbo / direct injection / stop-start / cylinder deactivation (fueleconomy.gov, matched by emissions test group)
- **Maintenance & prevention**: the manufacturer's oil-change interval next to the independent-expert consensus, with the reasons when they differ (turbo, direct injection, cylinder deactivation, known engine issues). Also preventive upgrades and services, each with a priority, why and when. These come from known issues for the engine family, the drivetrain (CVT/DSG/automatic) and this vehicle's own complaint data (`js/maintenance.js`, curated, so always confirm against the owner's manual)
- **Parts & donors**: pick a part (suggestions come from the car's known issues and complaints) to see:
  - **Donor vehicles:** same OEM engine code (EPA certification data), same maker + engine size + power, same model within its generation, and sister vehicles
  - **Yard price:** a self-service yard price reference with core charge
  - **Price links:** eBay used/new, RockAuto and the OEM part number
  - **Yard links:** Car-Part.com, Row52, LKQ Pick Your Part and Pull-A-Part
  - **Fit check:** a tip for each kind of part
  
  - **Yards near you:** enter a ZIP (or use your location) to list the nearest Pull-A-Part, U-Pull-&-Pay and Pick-n-Pull yards by distance, with one-tap links to each yard's own inventory search and "new this week" list. Jess Car doesn't read or crawl yard inventory (`data/yards.json`, `data/geo/zip3.json`, `tools/build_yards.py`)

  Live eBay prices are planned once API access is approved (`js/parts.js`, `data/donors/`, `tools/build_donors.py`)
- **Most-mentioned problems**: parts and symptoms counted from the owner complaint text (e.g. head gasket, sunroof, transmission). Tap one to read those complaints
- **Owner complaints**: grouped by system, with crash/fire counts and a **same-configuration VIN** filter (matches VIN positions 1–8 and 10–11)
- **Trouble codes**: about 9,500 generic OBD-II codes, each with its likely causes, symptoms, difficulty and labor hours, plus manufacturer-specific meanings (P1xxx etc.) for 16 make groups. The make is set automatically from the looked-up vehicle. Look up several codes at once or search by keyword
- **This code on this car**: with a vehicle looked up (or read from the car), each code card lists the car's own NHTSA bulletins and owner complaints that name the code, the parts those complaints mention, and a forum search link. For some Volkswagens and Mazdas (most of all the CX-70 and CX-90) it also has step-by-step fix notes, summarized from the maker's bulletins and linked to them (`js/fixnotes.js`). Forum pages are only linked, never fetched or copied (`js/causes.js`, tests: `node tools/test_causes.mjs`)
- **Read codes from the car**: connect a Bluetooth LE OBD2 reader (ELM327 commands, e.g. Veepeak OBDCheck BLE, OBDLink CX, Vgate iCar Pro BLE) from the Codes tab. Reads the check engine light, stored / pending / permanent codes, readiness monitors, freeze frame and the VIN, and can clear engine codes after a warning. "Other modules" scans ABS, airbag, body, steering and transmission computers read-only (UDS 0x19, KWP 0x18 fallback) at make-specific CAN addresses in `js/obd.js`; modules that don't answer are listed as such. Uses Web Bluetooth, so it works in Chrome / Edge (Android, Windows, Mac) and the Bluefy browser on iPhone, not Safari. If a reader connects but can't be used, the error card has a copyable reader report (its Bluetooth services and first replies). Try it without a reader at `?obd=demo`. Parser tests: `node tools/test_obd.mjs`
- **VIN scanner**: "Scan VIN" under the VIN field opens the rear camera and reads the barcode on the driver's door jamb sticker (Code 39, Code 128, Data Matrix or QR) or the printed VIN plate through the windshield. Both are read from the aiming box at the camera's full resolution. Barcodes use Android Chrome's built-in BarcodeDetector, or ZXing-C++ as WebAssembly elsewhere (`vendor/zxing/`, MIT / Apache-2.0). Printed VINs use Tesseract OCR as WebAssembly (`vendor/tesseract/`, Apache-2.0, about 7 MB on the first scan, then cached), limited to VIN characters. A barcode counts when its check digit validates; a printed read needs a valid check digit and two matching reads. A read that never validates goes into the VIN field with a note to check it, instead of being guessed. "Take a photo" hands over to the phone's camera app, which focuses better on small print. Typing stays the fallback. Tests: `node tools/test_vin.mjs`
- **Terms of use**: the first screen, shown until the person taps "I agree". Nothing is looked up before that. The wording is in `index.html` (`#terms`); change `data-terms` on `<html>` when it changes and everyone is asked again. Read them later from Garage, About (`js/terms.js`). Connecting a Bluetooth reader asks for one more "I agree", once per device (`#obd-terms`)
- **Garage and notes**: save vehicles and log fixes. Everything stays on the device (localStorage)

It runs well in Safari on iPhone: no zoom when you tap a field, layout that respects the notch and home bar, light and dark mode, offline caching, and Add to Home Screen.

Live: https://scott-jeffers.github.io/jess-car/

## Design

The look is called "Shop tag": galvanized grey, white tickets and graphite text, with safety yellow only on the VIN plate and the main action, and red only for safety issues (recalls, open investigations). Type is Barlow Condensed for titles and counts, Barlow for text and JetBrains Mono for VINs and codes. The fonts are self-hosted in `fonts/` under the SIL Open Font License (`fonts/OFL-*.txt`).

In a Safari tab the Vehicle / Codes / Garage tabs sit in the header. Added to the Home Screen, the app uses a bottom tab bar instead (`display-mode: standalone`). On desktop, the section list is on the left and the open section on the right.

## Run locally

It's a static site with no build step:

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Data

| Source | Used for | License / terms |
|---|---|---|
| [NHTSA vPIC](https://vpic.nhtsa.dot.gov/api/) | VIN decoding, model lists (`data/ymm/`) | US government, public |
| [NHTSA recalls & complaints](https://www.nhtsa.gov/nhtsa-datasets-and-apis) | Recalls, owner complaints | US government, public |
| [OBDex](https://github.com/foerbsnavi/OBDex) | Generic trouble-code definitions (`data/dtc/`) | CC0 |
| [NHTSA vehicle API](https://www.nhtsa.gov/nhtsa-datasets-and-apis) | TSBs / manufacturer communications, investigations, crash ratings | US government, public |
| [EPA Test Car List](https://www.epa.gov/compliance-and-fuel-economy-data/data-cars-used-testing-fuel-economy) | OEM engine code by emissions test group (`data/epa/`) | US government, public |
| [fueleconomy.gov API](https://www.fueleconomy.gov/feg/ws/) | MPG, drivetrain, engine features | US government, public |
| [Carolina Pick-N-Pull price list](https://carolinapicknpull.com/price-list) | Self-service yard price reference (`js/parts.js`, Dec 2026) | Published prices, attributed |
| [US Census Gazetteer](https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html) | ZIP / city coordinates for yard distances | US government, public |
| [Wal33D/dtc-database](https://github.com/Wal33D/dtc-database) | Manufacturer-specific code meanings (`data/oem/`) | MIT (see `data/oem/LICENSE`) |

NHTSA lists recalls by year, make and model, not by individual VIN. To confirm an open recall for a specific vehicle, check nhtsa.gov/recalls or ask the manufacturer.

To rebuild the trouble-code files:

```sh
git clone --depth 1 https://github.com/foerbsnavi/OBDex /tmp/obdex
pip install pyyaml
python3 tools/build_dtc.py /tmp/obdex

git clone --depth 1 https://github.com/Wal33D/dtc-database /tmp/dtcdb
python3 tools/build_oem.py /tmp/dtcdb

# EPA test car lists (download the yearly files from the EPA page above into /tmp/epa)
pip install openpyxl
python3 tools/build_epa.py /tmp/epa
```

## Layout

```
index.html            app shell
css/app.css           styles (mobile-first, safe-area aware, dark mode)
js/app.js             all app logic (vanilla JS module, no dependencies)
js/engines.js         engine family / OEM engine-code rules
js/causes.js          bulletins / complaints that name a trouble code
js/fixnotes.js        step-by-step notes per car and code, from maker bulletins
js/maintenance.js     oil schedules (OEM vs expert) and preventive upgrade rules
js/terms.js           terms of use screen and agreement
sw.js                 service worker (offline shell, cached code lookups)
data/oem/             make-specific code meanings, split by prefix
data/donors/          donor-vehicle indexes (engine code / engine size -> models, years, hp)
data/ymm/             makes and models by model year for the no-VIN picker
data/epa/             EPA certified configurations by model year (test group -> engine code)
data/dtc/             trouble-code JSON, split by prefix (P04.json, ...) + index.json
tools/build_dtc.py    builds data/dtc from OBDex
tools/build_ymm.py    builds data/ymm from NHTSA (rerun yearly)
```

## License

Copyright (C) 2026 Scott Jeffers. Jess Car's own code is licensed under the GNU Affero General Public License, version 3 only (AGPL-3.0-only): see [`LICENSE`](LICENSE). Anyone who shares a changed version, or runs one as a website, has to offer its source code under the same license.

Third-party files keep their own licenses: `vendor/` (MIT, Apache-2.0), `fonts/` (SIL Open Font License), `data/oem/` (MIT) and `data/dtc/` (CC0). Government and other source data is listed under Data above.

Not affiliated with NHTSA. Always verify against OEM service information.
