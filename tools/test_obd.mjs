// Unit tests for js/obd.js response parsing and the simulated scan. Run: node tools/test_obd.mjs
import assert from "node:assert/strict";
import { lines, messages, parseDtcs, parseStatus, parseVin, pidData, dtcName, connect, readAll, clearCodes, DemoLink } from "../js/obd.js";

const M = (text, can, sent = "") => messages(lines(text, sent), can);

// DTC naming
assert.equal(dtcName(0x01, 0x71), "P0171");
assert.equal(dtcName(0xc1, 0x00), "U0100");
assert.equal(dtcName(0x41, 0x23), "C0123");
assert.equal(dtcName(0x9a, 0x0b), "B1A0B");

// CAN, single frame, spaces off, echo still on
assert.deepEqual(parseDtcs(M("03\r4302017104 20\r", true, "03"), 0x43, true), ["P0171", "P0420"]);
// CAN, no codes
assert.deepEqual(parseDtcs(M("4300", true), 0x43, true), []);
// CAN, multi-frame (4 codes) plus a second ECU with one code
assert.deepEqual(parseDtcs(M("00A\r0:43040171042003\r1:0101330000\r4701", true), 0x43, true), ["P0171", "P0420", "P0301", "P0133"]);
assert.deepEqual(parseDtcs(M("43 01 01 33\r43 01 C1 00", true), 0x43, true), ["P0133", "U0100"]);
// Legacy (J1850 / ISO 9141): no count byte, 3 codes a line, 00 00 padding
assert.deepEqual(parseDtcs(M("SEARCHING...\r43 01 71 04 20 00 00\r43 03 01 00 00 00 00", false), 0x43, false), ["P0171", "P0420", "P0301"]);
// NO DATA
assert.deepEqual(parseDtcs(M("NO DATA", true), 0x47, true), []);

// Mode 01 PID 01 status
const st = parseStatus(pidData(M("41 01 82 07 65 04", true), 0x01));
assert.equal(st.mil, true); assert.equal(st.count, 2); assert.equal(st.diesel, false);
const byName = Object.fromEntries(st.monitors.map((m) => [m.name, m.done]));
assert.equal(byName.Misfire, true); assert.equal(byName.EVAP, false); assert.equal(byName.Catalyst, true);
assert.equal(byName.EGR, null); assert.equal(byName["Heated catalyst"], null);
assert.ok(!("A/C refrigerant" in byName));

// VIN, CAN multi-frame
assert.equal(parseVin(M("014\r0: 49 02 01 31 39 58\r1: 46 42 32 46 35 38 43\r2: 45 33 30 34 39 31 38", true)), "19XFB2F58CE304918");
// VIN, legacy 5-line answer
assert.equal(parseVin(M("49 02 01 00 00 00 31\r49 02 02 47 31 4A 43\r49 02 03 35 34 34 34\r49 02 04 52 37 32 35\r49 02 05 32 33 36 37", false)), "1G1JC5444R7252367");

// Freeze frame data includes frame byte
assert.deepEqual(pidData(M("42 0C 00 21 98", true), 0x0c, 2), [0x21, 0x98]);

// End to end with the simulated reader
const elm = await connect(new DemoLink());
assert.equal(elm.can, true);
const r = await readAll(elm);
assert.deepEqual(r.stored, ["P0171", "P0420"]);
assert.deepEqual(r.pending, ["P0301"]);
assert.deepEqual(r.permanent, ["P0420"]);
assert.equal(r.vin, "19XFB2F58CE304918");
assert.equal(r.milMiles, 312); assert.equal(r.clearedMiles, 1284); assert.equal(r.warmups, 41);
assert.equal(r.freeze.code, "P0171");
assert.equal(r.freeze.rows.find((x) => x.pid === 0x07).v, "+18.0");
assert.equal(r.freeze.rows.find((x) => x.pid === 0x0d).v, 42);
assert.equal((await clearCodes(elm, 1)).cleared, true);
const r2 = await readAll(elm);
assert.deepEqual(r2.stored, []); assert.equal(r2.mil, false); assert.equal(r2.freeze, null);
console.log("obd tests passed");

// ---------- module scan ----------
const { parseUds, parseKwp, scanModules } = await import("../js/obd.js");
const u = parseUds(M("00B\r0:5902FF404031\r1:09C1000008", true));
assert.deepEqual(u.map((x) => [x.code, x.ftb, x.active, x.confirmed]), [["C0040", 0x31, true, true], ["U0100", 0, false, true]]);
assert.deepEqual(parseUds(M("59 02 FF 01 71 00 50", true)), []); // test not completed only: skipped
assert.equal(parseUds(M("7F 19 11", true)), null);
assert.deepEqual(parseKwp(M("58 02 01 71 60 C1 00 20", true)).map((x) => x.code), ["P0171", "U0100"]);
const elm2 = await connect(new DemoLink());
const sc = await scanModules(elm2, "", () => {});
const byAddr = Object.fromEntries(sc.modules.map((m) => [m.addr, m]));
assert.equal(byAddr["760"].codes.length, 2);
assert.equal(byAddr["737"].codes[0].code, "B0012");
assert.equal(byAddr["7B0"].answered, true); assert.equal(byAddr["7B0"].noReport, true);
assert.equal(byAddr["7D1"].answered, false);
assert.equal(byAddr["7E1"].answered, true);
console.log("module scan tests passed");

// ---------- Bluetooth channel choice, with a fake GATT device ----------
const { BleLink, ObdError } = await import("../js/obd.js");
const id16 = (n) => `0000${n}-0000-1000-8000-00805f9b34fb`;
class FakeChar extends EventTarget {
  constructor(uuid, properties) { super(); this.uuid = uuid; this.properties = properties; }
  async startNotifications() { this.on = true; }
  async stopNotifications() { this.on = false; }
  send(bytes) { if (!this.on) return; this.value = new DataView(Uint8Array.from(bytes).buffer); this.dispatchEvent(new Event("characteristicvaluechanged")); }
  async writeValueWithResponse(b) { this.got?.(b); }
  async writeValueWithoutResponse(b) { this.got?.(b); }
}
const fakeDevice = (name, services) => {
  const d = new EventTarget();
  d.name = name;
  d.gatt = { connect: async () => ({ getPrimaryServices: async () => services.map(([uuid, chars]) => ({ uuid, getCharacteristics: async () => chars })),
    getPrimaryService: async () => { throw new Error("none"); } }), disconnect() {} };
  return d;
};
// An ELM327 behind the second write characteristic; the first one swallows everything.
const nrx = new FakeChar(id16("ff01"), { notify: true }), dead = new FakeChar(id16("ff02"), { write: true }), live = new FakeChar(id16("ff03"), { writeWithoutResponse: true });
const brain = new DemoLink();
live.got = (b) => { const c = new TextDecoder().decode(b).trim(); setTimeout(() => nrx.send(new TextEncoder().encode(brain.answer(c) + "\r\r>")), 1); };
const link = new BleLink(fakeDevice("FIXD", [[id16("ff00"), [nrx, dead, live]]]));
const elm3 = await connect(link);
assert.equal(link.tx, live);
assert.equal(link.log, null); // recording stopped before the car is read
assert.deepEqual((await readAll(elm3)).stored, ["P0171", "P0420"]);
// A reader whose service the page can't see: clear error, and the report says so.
const hidden = new BleLink(fakeDevice("FIXD", []));
await assert.rejects(hidden.open(), (e) => e instanceof ObdError && e.kind === "noserial");
assert.match(hidden.report, /Reader: FIXD\nNo services/);
// A binary protocol shows as hex in the report.
const brx = new FakeChar(id16("fff1"), { notify: true }), btx = new FakeChar(id16("fff2"), { write: true });
const bin = new BleLink(fakeDevice("FIXD", [[id16("fff0"), [brx, btx]]]));
await bin.open();
brx.send([0xaa, 0x01, 0xff]);
assert.match(bin.report, /< hex aa 01 ff/);
console.log("bluetooth channel tests passed");

// ---------- device list request ----------
const { pickReader } = await import("../js/obd.js");
const FULL = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
let asked = [];
const browser = (requestDevice) => Object.defineProperty(globalThis, "navigator", { configurable: true, value: { userAgent: "test", bluetooth: { getAvailability: async () => true, requestDevice: async (o) => { asked.push(o); return requestDevice(o); } } } });
// Bluefy: any service that isn't a full string is refused at once, with nothing to say why.
const allIds = (o) => [...(o.optionalServices || []), ...(o.filters || []).flatMap((f) => f.services || [])];
browser((o) => { if (allIds(o).some((s) => typeof s !== "string" || !FULL.test(s))) throw undefined; return "picked"; });
assert.equal(await pickReader(), "picked"); assert.equal(asked.length, 1);
assert.equal(await pickReader(true), "picked"); assert.equal(asked.length, 2);
// Filters refused: falls back to all devices.
asked = []; browser((o) => { if (o.filters) throw ""; return "picked"; });
assert.equal(await pickReader(), "picked"); assert.equal(asked.length, 2);
// Everything refused: a report, never a blank error. Closing the list isn't an error and doesn't reopen it.
browser(() => { throw undefined; });
await assert.rejects(pickReader(), (e) => e.kind === "picker" && /known readers: refused without a reason/.test(e.report) && /Bluetooth available: true/.test(e.report));
for (const c of ["User cancelled", Object.assign(new Error("x"), { name: "NotFoundError" })]) {
  asked = []; browser(() => { throw c; });
  await assert.rejects(pickReader(), (e) => e.kind === "cancelled"); assert.equal(asked.length, 1);
}
// IDs reported in short or upper-case form still match.
const urx = new FakeChar("FFF1", { notify: true }), utx = new FakeChar("FFF2", { write: true });
const up = new BleLink(fakeDevice("FIXD", [["180A", []], ["FFF0", [urx, utx]]]));
await up.open(); assert.equal(up.rx, urx); assert.match(up.report, /Service fff0/);
console.log("device list tests passed");

// ---------- clearing: judged by what the car reports afterwards ----------
const clearWith = async (reply, erases, after) => {
  const l = new DemoLink(), e = await connect(l), real = l.answer.bind(l);
  let sent = false;
  l.answer = (c) => { if (c === "04") { sent = true; l.cleared = erases; return reply; } return (sent && after?.(c)) || real(c); };
  return clearCodes(e, 1);
};
assert.equal((await clearWith("NO DATA", true)).cleared, true); // erased, but its "done" came too late
assert.equal((await clearWith("7F 04 78", true)).cleared, true); // "working on it"
const no = await clearWith("7F 04 22", false);
assert.equal(no.cleared, false); assert.equal(no.refused, 0x22); assert.deepEqual(no.state.stored, ["P0171", "P0420"]);
assert.equal((await clearWith("NO DATA", true, (c) => (/^0/.test(c) ? "NO DATA" : null))).cleared, null); // silence is not "no codes"
console.log("clear tests passed");
