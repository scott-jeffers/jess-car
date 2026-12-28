// Car-specific code matching tests: node tools/test_causes.mjs
import assert from "node:assert/strict";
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
console.log("causes: all tests passed");
