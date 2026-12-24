// Runs the site's real code reader (js/obd.js) over the app's Bluetooth layer, with a fake reader on the far end.
import test from "node:test";
import assert from "node:assert/strict";
import { createBluetooth, matches, fullUuid } from "../src/web-bluetooth.js";
import * as OBD from "../../js/obd.js";

const FFF0 = fullUuid(0xfff0), FFF1 = fullUuid(0xfff1), FFF2 = fullUuid(0xfff2);
const adv = (deviceId, name, uuids = []) => ({ device: { deviceId, name }, localName: name, uuids, rssi: -50 });

function fakeBle({ ads = [adv("1", "Kitchen TV"), adv("2", "VEEPEAK")], enabled = true, init = async () => {}, writable = { write: true } } = {}) {
  const demo = new OBD.DemoLink();
  let notify, drop, line = "";
  const got = { chunks: [], stopped: 0, noResp: 0 };
  demo.onData = (t) => { const b = new TextEncoder().encode(t); for (let i = 0; i < b.length; i += 20) { const s = b.slice(i, i + 20); notify(new DataView(s.buffer)); } };
  const rx = async (_i, s, c, v) => {
    assert.equal(s, FFF0); assert.equal(c, FFF2); assert.ok(v.byteLength <= 20);
    line += new TextDecoder().decode(v); got.chunks.push(v.byteLength);
    if (line.endsWith("\r")) { const l = line; line = ""; await demo.write(l); }
  };
  return {
    got, drop: () => drop(), initialize: init, isEnabled: async () => enabled,
    requestLEScan: async (_o, cb) => { ads.forEach(cb); }, stopLEScan: async () => { got.stopped++; },
    connect: async (_id, cb) => { drop = cb; }, disconnect: async () => drop(),
    getServices: async () => [
      { uuid: fullUuid(0x180a), characteristics: [{ uuid: fullUuid(0x2a29), properties: { read: true } }] },
      { uuid: FFF0, characteristics: [{ uuid: FFF1, properties: { notify: true } }, { uuid: FFF2, properties: writable }] }],
    startNotifications: async (_i, s, c, cb) => { assert.equal(c, FFF1); notify = cb; },
    write: rx, writeWithoutResponse: async (...a) => { got.noResp++; return rx(...a); },
  };
}
const pick = (want) => () => {
  let done; const list = [], result = new Promise((r) => { done = r; });
  pick.list = list;
  return { result, close() {}, add(r) { list.push(r.name); if (r.name === want) done(r); if (want === null) done(null); } };
};
const use = (ble, chooser) => Object.defineProperty(navigator, "bluetooth", { configurable: true, value: createBluetooth(ble, chooser) });

test("full scan: find reader, connect, read codes and VIN, clear", async () => {
  const ble = fakeBle(); use(ble, pick("VEEPEAK"));
  assert.ok(OBD.supported());
  const dev = await OBD.pickReader();
  assert.deepEqual(pick.list, ["VEEPEAK"], "only OBD2 readers are listed");
  assert.equal(ble.got.stopped, 1, "scanning stops after a choice");
  const elm = await OBD.connect(new OBD.BleLink(dev));
  const r = await OBD.readAll(elm);
  assert.deepEqual([r.reader, r.stored, r.pending, r.permanent], ["VEEPEAK", ["P0171", "P0420"], ["P0301"], ["P0420"]]);
  assert.equal(r.vin, "19XFB2F58CE304918"); assert.equal(r.mil, true); assert.ok(r.freeze.rows.length > 5);
  assert.equal(await OBD.clearCodes(elm), true);
  assert.deepEqual((await OBD.readAll(elm)).stored, []);
});
test("readers that only take writes without a response", async () => {
  const ble = fakeBle({ writable: { writeWithoutResponse: true } }); use(ble, pick("VEEPEAK"));
  await OBD.connect(new OBD.BleLink(await OBD.pickReader()));
  assert.ok(ble.got.noResp > 5);
});
test("reader dropping out is reported", async () => {
  const ble = fakeBle(); use(ble, pick("VEEPEAK"));
  const elm = await OBD.connect(new OBD.BleLink(await OBD.pickReader()));
  let closed = false; elm.onClose = () => { closed = true; };
  ble.drop();
  assert.ok(closed);
  await assert.rejects(elm.cmd("03"), { kind: "lost" });
});
test("cancel, show-all, Bluetooth off and permission denied", async () => {
  use(fakeBle(), pick(null)); await assert.rejects(OBD.pickReader(), { kind: "cancelled" });
  use(fakeBle(), pick("Kitchen TV")); assert.equal((await OBD.pickReader(true)).name, "Kitchen TV");
  use(fakeBle({ enabled: false }), pick("x")); await assert.rejects(OBD.pickReader(), /Bluetooth is off/);
  use(fakeBle({ init: async () => { throw new Error("BLE permission denied"); } }), pick("x")); await assert.rejects(OBD.pickReader(), /Settings/);
});
test("a nameless reader is found by its service", () => {
  assert.ok(matches(adv("3", undefined, [FFF0]), [{ services: [0xfff0] }, { namePrefix: "OBD" }]));
  assert.ok(!matches(adv("4", undefined, []), [{ services: [0xfff0] }, { namePrefix: "OBD" }]));
});
