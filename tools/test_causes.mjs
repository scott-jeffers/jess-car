// Car-specific code matching tests: node tools/test_causes.mjs
import assert from "node:assert/strict";
import { FIX_NOTES, fixNotesFor } from "../js/fixnotes.js";
import { codeMatcher, matchBulletins, matchComplaints, forumSearchUrl } from "../js/causes.js";

const hit = (code, text) => codeMatcher(code)(text);
// spellings seen in NHTSA text
assert.ok(hit("P00AF", "Turbocharger wastegate stuck, DTCs P2563 and or P00AF stored in engine control module."));
assert.ok(hit("P00AF", 'OBD code is "P00AF00 - Turbocharger Boost Control"'));
assert.ok(hit("B2A60", "come on with a DTC  B2A60-49 (camera unit)"));
assert.ok(hit("P0300", "code p-0300 and P 0301"));
assert.ok(hit("P0300", "P0300"));
// ranges
for (const c of ["P0300", "P0302", "P0304"]) assert.ok(hit(c, "misfire, and/or DTCs P0300 through P0304 stored"), c);
assert.ok(hit("P0302", "P0301-P0304"));
assert.ok(!hit("P0305", "P0300 through P0304"));
assert.ok(!hit("C0302", "P0300 through P0304"));
assert.ok(!hit("P0500", "P0100 to P0700"), "too wide to mean anything");
// not the code
assert.ok(!hit("P0300", "part 5P0300 or P03001 or P0300123 or XP0300"));
assert.ok(!hit("P0171", "P0172, P0174"));
assert.ok(!hit("P0171", null));

const b = matchBulletins([
  { summary: "Stuck wastegate, P00AF.", communicationDate: "2024-01-01T04:00:00Z", nhtsaIdNumber: 1 },
  { summary: "STUCK WASTEGATE  P00AF", communicationDate: "2025-03-20T04:00:00Z", nhtsaIdNumber: 2 },
  { summary: null, subject: "P00AF update", communicationDate: "2023-01-01T04:00:00Z", nhtsaIdNumber: 3 },
  { summary: "P00AF, reworded", manufacturerCommunicationNumber: "A-1", communicationDate: "2022-02-01T04:00:00Z", nhtsaIdNumber: 5 },
  { summary: "P00AF, first wording", manufacturerCommunicationNumber: "A-1", communicationDate: "2022-01-01T04:00:00Z", nhtsaIdNumber: 6 },
  { summary: "Oil leak", communicationDate: "2025-01-01T04:00:00Z", nhtsaIdNumber: 4 },
], "P00AF");
assert.deepEqual(b.map((x) => x.nhtsaIdNumber), [2, 3, 5]);
assert.deepEqual(matchComplaints([{ summary: "P00AF", dateComplaintFiled: "09/25/2023" }, { summary: "p00af", dateComplaintFiled: "03/25/2024" }, { summary: "x" }], "P00AF").map((c) => c.dateComplaintFiled), ["03/25/2024", "09/25/2023"]);
assert.deepEqual(matchBulletins(undefined, "P0300"), []);

const url = forumSearchUrl({ year: "2017", make: "Volkswagen", model: "Golf Alltrack", litres: "1.798", vin: "3VWSECRET" }, "P00AF");
assert.equal(new URL(url).searchParams.get("q"), "2017 Volkswagen Golf Alltrack 1.8L P00AF forum cause fix");
assert.ok(!url.includes("SECRET"));
assert.equal(new URL(forumSearchUrl(null, "P0300")).searchParams.get("q"), "P0300 forum cause fix");
// step-by-step notes: only on the cars their bulletin covers
const vw = (year, model, litres = "", extra = {}) => ({ year, make: "VOLKSWAGEN", model, litres, ...extra });
const t = (car, code) => fixNotesFor(car, code).map((n) => n.title).join();
const WG = "Stuck turbo wastegate";
for (const c of [vw("2017", "Golf Alltrack", "1.8"), vw("2017", "Golf Alltrack"), vw("2015", "Golf SportWagen", "1.8"), vw("2018", "Golf", "1.8"), vw("2016", "GTI", "2.0"), vw("2016", "Golf GTI", "2.0"),
  vw("2019", "Golf R", "2.0"), vw("2020", "Jetta", "2.0", { trim: "GLI" }), vw("2020", "Atlas Cross Sport", "2.0")]) assert.equal(t(c, "P00AF"), WG, c.model);
for (const c of [vw("2015", "Golf", "2.0"), vw("2019", "Golf", "1.4"), vw("2014", "Golf", "1.8"), vw("2020", "Jetta", "1.4"), vw("2019", "Atlas", "3.6"), vw("2017", "Passat", "1.8"),
  vw("2019", "Atlas Cross Sport", "2.0"), { ...vw("2017", "Golf", "1.8"), make: "FORD" }, null]) assert.equal(t(c, "P00AF"), "", c?.model);
assert.match(t(vw("2017", "Golf Alltrack", "1.8"), "P0302"), /^Misfire/);
assert.equal(t(vw("2012", "Jetta", "2.0", { fuel: "Diesel" }), "P0302"), "");
assert.equal(t(vw("2012", "Routan", "3.6"), "P0302"), "");
assert.match(t(vw("2017", "Golf", "1.8"), "P0171"), /bad gas/);
assert.match(t(vw("2017", "Golf Alltrack"), "C101C"), /A-pillar/);
assert.equal(t(vw("2017", "Golf R"), "C101C"), "");
assert.match(t(vw("2017", "Tiguan"), "B10F4"), /antenna/);
assert.match(t(vw("2017", "Beetle"), "B2032"), /radar/);
assert.match(t(vw("2017", "Golf"), "C101F"), /ABS/);
const mz = (year, model, litres = "", extra = {}) => ({ year, make: "MAZDA", model, litres, ...extra });
const cx70 = mz("2025", "CX-70", "3.3", { trim: "3.3 Turbo S Premium Plus" });
for (const [code, re] of [["P0011", /cam timing/], ["P0DAB", /software first/], ["P0D2D", /cable/], ["U0401", /cable/], ["P0462", /fuel level/], ["P2507", /F1 fuse/], ["P1260", /Key fob/], ["U0198", /reset/],
  ["B10A3", /headlight/], ["B1456", /liftgate/i], ["P2610", /software update/], ["U0415", /Won't clear.*OBD port/], ["B1182", /gadgets/]]) assert.match(t(cx70, code), re, code);
assert.match(t(mz("2025", "CX-70"), "P0DAB"), /48V/);
for (const c of [mz("2025", "CX-70 PHEV"), mz("2025", "CX-90", "2.5"), mz("2025", "CX-50", "2.5"), mz("2025", "CX-7"), { ...cx70, make: "FORD" }]) assert.equal(t(c, "P0DAB"), "", c.model);
assert.equal(t(mz("2026", "CX-70", "3.3"), "P0011"), "", "built after the fix");
assert.equal(t(mz("2010", "TRIBUTE"), "C0023"), "");
assert.match(t(mz("2010", "MAZDA3"), "C0023"), /gadgets/);
assert.equal(t(mz("2018", "CX-5"), "P1260"), "");
assert.equal(t(cx70, "P0302"), "");
for (const n of FIX_NOTES) { assert.ok(n.steps.length && n.applies && n.src.length); for (const [, u] of n.src) assert.match(u, /^https:\/\/static\.nhtsa\.gov\/.+\.pdf$/); for (const c of n.codes) assert.match(c, /^[PBCU][0-3][0-9A-F]{3}$/); }

console.log("causes: all tests passed");
