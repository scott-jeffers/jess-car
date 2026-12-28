// Read trouble codes from the car through a Bluetooth LE OBD2 reader (ELM327 commands), using Web Bluetooth.
// Works in Chrome / Edge on Android, Windows, Mac, ChromeOS and Linux, and in the Bluefy browser on iPhone.
// Safari has no Web Bluetooth. Classic-Bluetooth (SPP) readers can't be reached from a web page at all.
//
// Only the generic OBD2 services are used, so this reaches the engine computer (P codes, sometimes U codes):
//   01 current data (light, readiness, distances)  02 freeze frame  03 stored codes  04 clear
//   07 pending codes  0A permanent codes  09 vehicle info (VIN)

// Serial-over-BLE services used by ELM327-type readers. 0xFFF0 (FFF1 notify, FFF2 write) is the most common
// (Veepeak OBDCheck BLE, OBDLink CX); 0xFFE0 (FFE1 both ways) on many clones; 0x18F0 on Vgate/vLinker;
// the long ones are Vgate iCar Pro BLE and Nordic UART.
export const SERVICES = [
  0xfff0, 0xffe0, 0x18f0, 0xffb0, 0xbeef,
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "6e400001-b5a3-f393-e0a9-e50e24dcca9e",
];
// Serial services of common Bluetooth chips, for readers that don't publish theirs (e.g. FIXD). A web page can only
// see services it asked for by ID, so a reader using something else connects but looks empty.
const EXTRA_SERVICES = [
  0xff00, 0xfee0, 0xfee7, 0xae30,
  "49535343-fe7d-4ae5-8fa9-9fafd205e455", // Microchip / ISSC transparent UART
  "00035b03-58e6-07dd-021a-08123a000300", // Microchip MLDP
  "4880c12c-fdcb-4077-8920-a450d7f9b907", // Silicon Labs SPP
  "2456e1b9-26e2-8f83-e744-f34f01e9d701", // u-blox serial port
];
const DEVICE_INFO = 0x180a;
const VISIBLE = [...SERVICES, ...EXTRA_SERVICES, DEVICE_INFO];
const NAME_PREFIXES = ["FIXD", "Fixd", "fixd", "OBD", "Obd", "obd", "OBDII", "OBDLink", "OBDCheck", "Vgate", "VGATE", "vLinker", "V-LINK", "IOS-Vlink",
  "Android-Vlink", "VEEPEAK", "Veepeak", "KONNWEI", "Konnwei", "ELM", "Elm", "iCar", "Viecar", "VIECAR", "BLE", "Carista", "THINKCAR"];

export const supported = () => typeof navigator !== "undefined" && !!navigator.bluetooth?.requestDevice;
export const isIOS = () => typeof navigator !== "undefined" &&
  (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

export class ObdError extends Error {
  constructor(kind, msg) { super(msg || kind); this.kind = kind; }
}

// ---------- Bluetooth link ----------
// Any form of a Bluetooth ID (number, "FFF0", full string in either case) as a full lowercase string.
const uuid = (k) => {
  const s = (typeof k === "number" ? k.toString(16).padStart(4, "0") : String(k)).toLowerCase();
  return s.length <= 8 ? `${s.padStart(8, "0")}-0000-1000-8000-00805f9b34fb` : s;
};
const errText = (e) => (typeof e === "string" ? e : [e?.name, e?.message].filter(Boolean).join(": ")) || "refused without a reason";
const within = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error("no answer in time")), ms); })]).finally(() => clearTimeout(t)); };

// Bluefy on iPhone refuses the whole request, with no message and no device list, when a service is given as a number,
// so every ID is sent as a full 128-bit string. Chrome accepts both.
export async function pickReader(showAll = false) {
  const optionalServices = VISIBLE.map(uuid);
  const any = { acceptAllDevices: true, optionalServices };
  const known = { filters: [...VISIBLE.filter((s) => s !== DEVICE_INFO).map((s) => ({ services: [uuid(s)] })), ...NAME_PREFIXES.map((namePrefix) => ({ namePrefix }))], optionalServices };
  const tries = [...(showAll ? [] : [["known readers", known]]), ["all devices", any], ["all devices, no service list", { acceptAllDevices: true }]];
  const log = [];
  for (const [label, opts] of tries) {
    const t = Date.now();
    try { return await navigator.bluetooth.requestDevice(opts); }
    catch (e) {
      // Some iPhone browsers reject with a plain string or nothing at all instead of an Error.
      if (e?.name === "NotFoundError" || /cancel/i.test(errText(e))) throw new ObdError("cancelled");
      if (e?.name === "SecurityError" && !log.length) throw new ObdError("blocked", "This page isn't allowed to use Bluetooth here.");
      log.push(`Ask for ${label}: ${errText(e)}`);
      if (Date.now() - t > 1000) break; // a device list was probably on screen: don't open another
    }
  }
  const on = await within(Promise.resolve(navigator.bluetooth.getAvailability?.()), 2000).catch(() => undefined);
  const err = new ObdError("picker");
  err.report = ["The device list didn't open", ...log, `Bluetooth available: ${on ?? "unknown"}`, `Browser: ${navigator.userAgent}`].join("\n");
  throw err;
}

export class BleLink {
  constructor(device) { this.device = device; this.onData = null; this.onClose = null; this.log = []; }
  get name() { return this.device.name || "OBD2 reader"; }
  async open() {
    const d = this.device;
    d.addEventListener?.("gattserverdisconnected", () => this.onClose?.());
    let server;
    try { server = await within(d.gatt.connect(), 20000); }
    catch (e) { this.note(`Connect: ${errText(e)}`); throw new ObdError("connect", errText(e)); }
    let services = [];
    try { services = [...await within(server.getPrimaryServices(), 10000)]; } catch {}
    if (!services.length) {
      for (const s of VISIBLE) { try { services.push(await within(server.getPrimaryService(uuid(s)), 3000)); } catch {} }
    }
    // Prefer known serial services, then any service that has both a notify and a write characteristic.
    const rank = (s) => { const i = VISIBLE.findIndex((k) => uuid(k) === uuid(s.uuid)); return i < 0 ? 99 : i; };
    services.sort((a, b) => rank(a) - rank(b));
    const pairs = [];
    if (!services.length) this.note("No services this page is allowed to see");
    for (const svc of services) {
      this.note(`Service ${short(svc.uuid)}`);
      let chars = [];
      try { chars = await svc.getCharacteristics(); } catch (e) { this.note(`  can't list: ${errText(e)}`); continue; }
      for (const c of chars) this.note(`  ${short(c.uuid)} ${PROPS.filter((p) => c.properties[p]).join(", ")}`);
      if (uuid(svc.uuid) === uuid(DEVICE_INFO)) { await this.readInfo(chars); continue; }
      const rx = chars.filter((c) => c.properties.notify || c.properties.indicate);
      const tx = chars.filter((c) => c.properties.writeWithoutResponse || c.properties.write);
      for (const r of rx) for (const t of tx) pairs.push([r, t]);
    }
    if (!pairs.length) { try { d.gatt.disconnect(); } catch {} throw new ObdError("noserial"); }
    // With one possible channel just use it. With several, keep the first that answers a harmless "who are you".
    let err = null, ok = null;
    for (const pair of pairs) {
      try {
        await this.listen(...pair);
        ok ||= pair;
        if (pairs.length === 1 || await this.answers()) { this.onData = null; return; }
      } catch (e) { err = e; this.note(`  ${short(pair[0].uuid)} / ${short(pair[1].uuid)}: ${errText(e)}`); }
    }
    this.onData = null;
    if (!ok) throw new ObdError("connect", errText(err));
    await this.listen(...ok);
  }
  // Receive on one characteristic, send on another.
  async listen(rx, tx) {
    if (this.rx !== rx) {
      if (this.rx) { this.rx.removeEventListener("characteristicvaluechanged", this.onValue); await this.rx.stopNotifications().catch(() => {}); }
      const dec = new TextDecoder();
      this.rx = rx;
      this.onValue = (e) => { this.note(`< ${show(e.target.value)}`); this.onData?.(dec.decode(e.target.value)); };
      rx.addEventListener("characteristicvaluechanged", this.onValue);
      try { await rx.startNotifications(); }
      catch (e) { rx.removeEventListener("characteristicvaluechanged", this.onValue); this.rx = null; throw e; }
    }
    this.tx = tx;
    this.note(`Using ${short(rx.uuid)} to receive, ${short(tx.uuid)} to send`);
  }
  // True when the current channel replies to ATI with an ELM327 prompt.
  answers(timeout = 2000) {
    return new Promise((ok, no) => {
      let got = "";
      const t = setTimeout(() => ok(false), timeout);
      this.onData = (s) => { got += s; if (got.includes(">")) { clearTimeout(t); ok(true); } };
      this.write("ATI\r").catch((e) => { clearTimeout(t); no(e); });
    });
  }
  async readInfo(chars) {
    for (const [id, label] of [[0x2a29, "Maker"], [0x2a24, "Model"], [0x2a26, "Firmware"]]) {
      const c = chars.find((x) => uuid(x.uuid) === uuid(id) && x.properties.read);
      if (c) try { this.note(`  ${label}: ${new TextDecoder().decode(await c.readValue()).replace(/\0/g, "")}`); } catch {}
    }
  }
  // What the reader offered and said while connecting. Stops before the car is read, so it never holds the VIN.
  note(line) { if (this.log && this.log.length < 150) this.log.push(line); }
  get report() { return [`Reader: ${this.name}`, ...(this.log || [])].join("\n"); }
  async write(text) {
    this.note(`> ${text.trim()}`);
    const bytes = new TextEncoder().encode(text);
    const noResp = this.tx.properties.writeWithoutResponse && !this.tx.properties.write;
    for (let i = 0; i < bytes.length; i += 20) {
      const chunk = bytes.slice(i, i + 20);
      if (noResp && this.tx.writeValueWithoutResponse) await this.tx.writeValueWithoutResponse(chunk);
      else if (this.tx.writeValueWithResponse) await this.tx.writeValueWithResponse(chunk);
      else await this.tx.writeValue(chunk);
    }
  }
  close() { try { this.device.gatt.disconnect(); } catch {} }
}
const short = (u) => uuid(u).replace(/^0000([0-9a-f]{4})-0000-1000-8000-00805f9b34fb$/, "$1");
const PROPS = ["read", "write", "writeWithoutResponse", "notify", "indicate"];
// Text as text, anything else as hex, so a reader with its own binary protocol shows up as such.
function show(v) {
  const b = [...new Uint8Array(v.buffer, v.byteOffset, v.byteLength)];
  return b.every((x) => x === 0 || x === 10 || x === 13 || (x > 31 && x < 127)) ? JSON.stringify(String.fromCharCode(...b))
    : "hex " + b.map((x) => x.toString(16).padStart(2, "0")).join(" ");
}

// ---------- ELM327 command channel ----------
const ERRORS = /^(NO DATA|UNABLE TO CONNECT|CAN ERROR|BUS ERROR|BUS BUSY|DATA ERROR|FB ERROR|STOPPED|BUFFER FULL|ERROR|\?|ACT ALERT|LV RESET|LP ALERT)/;

export class Elm {
  constructor(link) {
    this.link = link;
    this.buf = "";
    this.wait = null;
    this.q = Promise.resolve();
    link.onData = (t) => {
      this.buf += t;
      if (this.wait && this.buf.includes(">")) {
        const text = this.buf.slice(0, this.buf.indexOf(">"));
        this.buf = this.buf.slice(this.buf.indexOf(">") + 1);
        const w = this.wait; this.wait = null; w.ok(text);
      }
    };
    link.onClose = () => { this.closed = true; if (this.wait) { const w = this.wait; this.wait = null; w.no(new ObdError("lost")); } this.onClose?.(); };
  }
  // Send one command and resolve with its response lines (echo and status chatter removed).
  cmd(c, timeout = 4000) {
    const run = () => new Promise((ok, no) => {
      if (this.closed) return no(new ObdError("lost"));
      this.buf = "";
      const t = setTimeout(() => { this.wait = null; no(new ObdError("timeout", `No answer to ${c}`)); }, timeout);
      this.wait = { ok: (x) => { clearTimeout(t); ok(lines(x, c)); }, no: (e) => { clearTimeout(t); no(e); } };
      this.link.write(c + "\r").catch((e) => { clearTimeout(t); this.wait = null; no(new ObdError("lost", errText(e))); });
    });
    const p = this.q.then(run, run);
    this.q = p.catch(() => {});
    return p;
  }
}
export function lines(text, sent = "") {
  return String(text).replace(/\0/g, "").split(/[\r\n]+/).map((l) => l.trim())
    .filter((l) => l && l.replace(/\s/g, "") !== sent.replace(/\s/g, "") && !/^SEARCHING/.test(l) && !/^BUS INIT/.test(l));
}

// ---------- response parsing (pure, unit-tested in tools/test_obd.mjs) ----------
const hexBytes = (s) => { const out = []; for (let i = 0; i + 1 < s.length; i += 2) out.push(parseInt(s.slice(i, i + 2), 16)); return out; };

// Turn ELM327 response lines into one byte array per ECU message, joining ISO 15765 multi-frame answers.
export function messages(ls, can) {
  const out = [];
  let cur = null;
  for (const raw of ls) {
    const l = raw.replace(/\s+/g, "").toUpperCase();
    if (ERRORS.test(raw) || !/^[0-9A-F:]+$/.test(l)) { cur = null; continue; }
    if (can && /^[0-9A-F]{3}$/.test(l)) { cur = { len: parseInt(l, 16), bytes: [] }; out.push(cur); continue; }
    const m = l.match(/^([0-9A-F]):([0-9A-F]*)$/);
    if (m) { if (!cur) { cur = { len: 0, bytes: [] }; out.push(cur); } cur.bytes.push(...hexBytes(m[2])); continue; }
    cur = null;
    out.push({ len: 0, bytes: hexBytes(l) });
  }
  return out.map((o) => (o.len ? o.bytes.slice(0, o.len) : o.bytes));
}

export function dtcName(a, b) {
  return "PCBU"[a >> 6] + ((a >> 4) & 3) + (a & 15).toString(16).toUpperCase() + b.toString(16).padStart(2, "0").toUpperCase();
}

// Mode 03 / 07 / 0A answers. On CAN the byte after the service ID is a count; older protocols pad with 00 00.
export function parseDtcs(msgs, sid, can) {
  const codes = [];
  for (const b of msgs) {
    if (b[0] !== sid) continue;
    let i = 1, n = Infinity;
    if (can) { n = b[1] ?? 0; i = 2; }
    for (; i + 1 < b.length && n > 0; i += 2) {
      if (can) n--;
      if (!b[i] && !b[i + 1]) continue;
      const c = dtcName(b[i], b[i + 1]);
      if (!codes.includes(c)) codes.push(c);
    }
  }
  return codes;
}

// Data bytes of a mode 01 (or mode 02, with frame byte) answer for one PID; picks the ECU with the longest answer.
export function pidData(msgs, pid, mode = 1) {
  const sid = 0x40 + mode, skip = mode === 2 ? 3 : 2;
  const hits = msgs.filter((b) => b[0] === sid && b[1] === pid && b.length > skip).map((b) => b.slice(skip));
  return hits.sort((x, y) => y.length - x.length)[0] || null;
}

const SPARK = ["Catalyst", "Heated catalyst", "EVAP", "Secondary air", "A/C refrigerant", "O2 sensor", "O2 heater", "EGR"];
const DIESEL = ["NMHC catalyst", "NOx / SCR", null, "Boost pressure", null, "Exhaust gas sensor", "Particulate filter", "EGR / VVT"];
// Mode 01 PID 01: light, code count and readiness monitors. done: true / false, or null when the car doesn't have it.
export function parseStatus(d) {
  if (!d || d.length < 4) return null;
  const [A, B, C, D] = d;
  const mon = [];
  [["Misfire", 0], ["Fuel system", 1], ["Components", 2]].forEach(([n, bit]) =>
    mon.push({ name: n, done: B & (1 << bit) ? !(B & (1 << (bit + 4))) : null }));
  const names = B & 8 ? DIESEL : SPARK;
  names.forEach((n, bit) => { if (n && !(n === "A/C refrigerant" && !(C & (1 << bit)))) mon.push({ name: n, done: C & (1 << bit) ? !(D & (1 << bit)) : null }); });
  return { mil: !!(A & 0x80), count: A & 0x7f, diesel: !!(B & 8), monitors: mon };
}

// Mode 09 PID 02. Each ECU that knows the VIN answers; take the first clean 17 characters.
export function parseVin(msgs) {
  const clean = (bytes) => String.fromCharCode(...bytes).replace(/[^A-HJ-NPR-Z0-9]/g, "");
  const parts = msgs.filter((b) => b[0] === 0x49 && b[1] === 0x02);
  for (const b of parts) { const v = clean(b.slice(3)); if (v.length === 17) return v; }
  const all = clean(parts.flatMap((b) => b.slice(3)));
  return all.length >= 17 ? all.slice(-17) : null;
}

const FUEL_SYS = { 1: "Open loop (warming up)", 2: "Closed loop", 4: "Open loop (load / decel)", 8: "Open loop (fault)", 16: "Closed loop (sensor fault)" };
const signed = (a) => Math.round(((a - 128) * 100 / 128) * 10) / 10;
const toF = (c) => Math.round(c * 9 / 5 + 32);
// Freeze frame PIDs: [pid, label, bytes -> {v, unit, flag}]
export const FREEZE = [
  [0x0c, "Engine speed", (d) => ({ v: Math.round((d[0] * 256 + d[1]) / 4).toLocaleString("en-US"), unit: "rpm" })],
  [0x0d, "Vehicle speed", (d) => ({ v: Math.round(d[0] * 0.621371), unit: "mph" })],
  [0x04, "Engine load", (d) => ({ v: Math.round(d[0] * 100 / 255), unit: "%" })],
  [0x05, "Coolant temp", (d) => ({ v: toF(d[0] - 40), unit: "°F" })],
  [0x03, "Fuel system", (d) => ({ v: FUEL_SYS[d[0]] || "—", unit: "" })],
  [0x06, "Short-term fuel trim B1", (d) => trim(d[0])],
  [0x07, "Long-term fuel trim B1", (d) => trim(d[0])],
  [0x08, "Short-term fuel trim B2", (d) => trim(d[0])],
  [0x09, "Long-term fuel trim B2", (d) => trim(d[0])],
  [0x0b, "Intake manifold pressure", (d) => ({ v: Math.round(d[0] * 0.145038 * 10) / 10, unit: "psi" })],
  [0x10, "Mass air flow", (d) => ({ v: Math.round((d[0] * 256 + d[1]) / 10) / 10, unit: "g/s" })],
  [0x0f, "Intake air temp", (d) => ({ v: toF(d[0] - 40), unit: "°F" })],
  [0x11, "Throttle position", (d) => ({ v: Math.round(d[0] * 100 / 255), unit: "%" })],
];
function trim(a) { const v = signed(a); return { v: (v > 0 ? "+" : "") + v.toFixed(1), unit: "%", flag: Math.abs(v) >= 10, n: v }; }

// ---------- the scan ----------
export async function connect(link, onStep = () => {}) {
  await link.open();
  const elm = new Elm(link);
  onStep("paired", link.name);
  const z = await elm.cmd("ATZ", 6000).catch(() => elm.cmd("ATZ", 6000));
  for (const c of ["ATE0", "ATL0", "ATS0", "ATH0", "ATAT1", "ATSP0"]) await elm.cmd(c).catch(() => {});
  const ver = (z.find((l) => /ELM|STN|v\d/i.test(l)) || (await elm.cmd("ATI").catch(() => []))[0] || "ELM327").trim();
  const volts = ((await elm.cmd("ATRV").catch(() => []))[0] || "").replace(/[^\d.]/g, "");
  onStep("ready", `${ver}${volts ? ` · ${volts} V at the port` : ""}`);
  const first = await elm.cmd("0100", 20000);
  if (!messages(first, true).some((b) => b[0] === 0x41 && b[1] === 0x00)) throw new ObdError("nocar");
  const dpn = ((await elm.cmd("ATDPN").catch(() => []))[0] || "").replace(/^A/, "");
  const dp = ((await elm.cmd("ATDP").catch(() => []))[0] || "").replace(/^AUTO,\s*/, "");
  elm.can = /^[6-9ABC]$/.test(dpn);
  elm.can11 = /^[68]$/.test(dpn);
  elm.info = { reader: link.name, version: ver, volts: volts ? +volts : null, protocol: dp };
  link.log = null; // connected: stop recording before the car's data is read
  onStep("car", dp || "Connected");
  return elm;
}

async function q(elm, c, t) { try { return messages(await elm.cmd(c, t), elm.can); } catch (e) { if (e.kind === "lost") throw e; return []; } }

export async function readAll(elm, onStep = () => {}) {
  onStep("reading");
  const st = parseStatus(pidData(await q(elm, "0101"), 0x01));
  const stored = parseDtcs(await q(elm, "03", 6000), 0x43, elm.can);
  const pending = parseDtcs(await q(elm, "07", 6000), 0x47, elm.can);
  const perm = await q(elm, "0A", 6000);
  const permanent = parseDtcs(perm, 0x4a, elm.can);
  const dist = {};
  for (const pid of [0x21, 0x30, 0x31]) dist[pid] = pidData(await q(elm, "01" + pid.toString(16).toUpperCase()), pid);
  const mi = (d) => (d && d.length >= 2 ? Math.round((d[0] * 256 + d[1]) * 0.621371) : null);
  // Freeze frame: PID 02 says which code stored it.
  let freeze = null;
  const ffd = pidData(await q(elm, "020200"), 0x02, 2);
  if (ffd && ffd.length >= 2 && (ffd[0] || ffd[1])) {
    freeze = { code: dtcName(ffd[0], ffd[1]), rows: [] };
    for (const [pid, label, fmt] of FREEZE) {
      const d = pidData(await q(elm, "02" + pid.toString(16).padStart(2, "0").toUpperCase() + "00"), pid, 2);
      if (d && d.length) { try { freeze.rows.push({ pid, label, ...fmt(d) }); } catch {} }
    }
  }
  const vin = parseVin(await q(elm, "0902", 6000));
  return {
    t: Date.now(), ...elm.info, vin,
    mil: st ? st.mil : stored.length > 0, count: st ? st.count : stored.length, diesel: st?.diesel || false,
    monitors: st?.monitors || [], stored, pending, permanent, permanentSupported: perm.some((b) => b[0] === 0x4a),
    milMiles: mi(dist[0x21]), clearedMiles: mi(dist[0x31]), warmups: dist[0x30] ? dist[0x30][0] : null, freeze,
  };
}

export async function engineRpm(elm) {
  const d = pidData(await q(elm, "010C"), 0x0c);
  return d && d.length >= 2 ? (d[0] * 256 + d[1]) / 4 : null;
}

// Stored and pending codes and the light, or null when the car didn't really answer (so silence never looks like "no codes").
export async function codeState(elm) {
  const st = parseStatus(pidData(await q(elm, "0101"), 0x01));
  const m = await q(elm, "03", 6000);
  if (!st || !m.some((b) => b[0] === 0x43)) return null;
  return { mil: st.mil, stored: parseDtcs(m, 0x43, elm.can), pending: parseDtcs(await q(elm, "07", 6000), 0x47, elm.can) };
}

// Clear, then ask the car what is left. An engine computer can take a second or more to erase, longer than the reader
// normally listens, so a missing "done" (44) isn't a refusal: what the car reports afterwards decides.
// cleared: true / false, or null when the car couldn't be checked. refused: the car's reason code, if it gave one.
export async function clearCodes(elm, wait = 1500) {
  const set = async (...cs) => { for (const c of cs) await elm.cmd(c).catch((e) => { if (e.kind === "lost") throw e; }); };
  let r;
  try { await set("ATAT0", "ATSTFF"); r = await q(elm, "04", 10000); }
  finally { await set("ATST32", "ATAT1").catch(() => {}); }
  const accepted = r.some((b) => b[0] === 0x44);
  const refused = accepted ? null : r.find((b) => b[0] === 0x7f && b[1] === 0x04 && b[2] !== 0x78)?.[2] ?? null;
  let state = null;
  for (let i = 0; i < 3; i++) {
    await new Promise((ok) => setTimeout(ok, wait));
    state = await codeState(elm) || state;
    if (state && (accepted || !state.stored.length && !state.pending.length && !state.mil)) break;
  }
  const empty = state && !state.stored.length && !state.pending.length && !state.mil;
  return { cleared: accepted || empty ? true : state ? false : null, refused, state };
}

// ---------- other modules (ABS, airbag, body, transmission): read-only ----------
// Physical request / response CAN IDs (11-bit) by make group. Addresses vary by maker and year, so this is a
// best-effort list from public diagnostic references; a module that isn't there simply doesn't answer.
// Only UDS 0x19 (ReadDTCInformation) and KWP 0x18 (ReadDTCByStatus) are sent. Nothing is written or cleared.
const TRANS = [0x7e1, 0x7e9, "Transmission"], HYB = [0x7e2, 0x7ea, "Hybrid / 2nd powertrain"];
export const MODULES = {
  TOYOTA: [TRANS, HYB, [0x7b0, 0x7b8, "ABS / stability"], [0x780, 0x788, "Airbag"], [0x7a1, 0x7a9, "Power steering"], [0x7c0, 0x7c8, "Instrument cluster"], [0x7c4, 0x7cc, "Climate control"]],
  FORD: [TRANS, [0x760, 0x768, "ABS / stability"], [0x737, 0x73f, "Airbag"], [0x726, 0x72e, "Body control"], [0x720, 0x728, "Instrument cluster"], [0x730, 0x738, "Power steering"], [0x716, 0x71e, "Gateway"], [0x733, 0x73b, "Climate control"], [0x736, 0x73e, "Parking aid"], [0x7d0, 0x7d8, "SYNC / radio"]],
  MAZDA: [TRANS, [0x760, 0x768, "ABS / stability"], [0x737, 0x73f, "Airbag"], [0x726, 0x72e, "Body control"], [0x720, 0x728, "Instrument cluster"], [0x730, 0x738, "Power steering"]],
  KIA: [TRANS, [0x7d1, 0x7d9, "ABS / stability"], [0x7d2, 0x7da, "Airbag"], [0x7a0, 0x7a8, "Body control"], [0x7c6, 0x7ce, "Instrument cluster"], [0x7d4, 0x7dc, "Power steering"], [0x7b3, 0x7bb, "Climate control"]],
  NISSAN: [TRANS, [0x740, 0x760, "ABS / stability"], [0x752, 0x772, "Airbag"], [0x745, 0x765, "Body control"], [0x743, 0x763, "Instrument cluster"], [0x742, 0x762, "Power steering"]],
  VW: [TRANS, [0x713, 0x77d, "ABS / stability"], [0x715, 0x77f, "Airbag"], [0x714, 0x77e, "Instrument cluster"], [0x70e, 0x778, "Central electrics"], [0x710, 0x77a, "Gateway"], [0x712, 0x77c, "Power steering"], [0x746, 0x7b0, "Climate control"]],
  CHRYSLER: [TRANS, [0x747, 0x4c7, "ABS / stability"], [0x744, 0x4c4, "Airbag"], [0x740, 0x4c0, "Body control"], [0x742, 0x4c2, "Instrument cluster"]],
  GM: [[0x7e2, 0x7ea, "Transmission"], [0x241, 0x641, "Body control"], [0x243, 0x643, "ABS / brakes"], [0x247, 0x647, "Airbag"], [0x24c, 0x64c, "Instrument cluster"], [0x242, 0x642, "Power steering"], [0x251, 0x651, "Climate control"], [0x244, 0x644, "Radio"]],
  SUBARU: [TRANS, [0x7b0, 0x7b8, "ABS / stability"], [0x780, 0x788, "Airbag"]],
  _: [TRANS, HYB, [0x760, 0x768, "ABS / brakes"], [0x7b0, 0x7b8, "ABS / brakes"], [0x7d1, 0x7d9, "ABS / brakes"],
    [0x737, 0x73f, "Airbag"], [0x780, 0x788, "Airbag"], [0x7d2, 0x7da, "Airbag"],
    [0x726, 0x72e, "Body control"], [0x720, 0x728, "Instrument cluster"], [0x730, 0x738, "Power steering"]],
};
MODULES.AUDI = MODULES.VW;
export const moduleList = (group) => MODULES[group] || MODULES._;

// UDS 59 02 <availability mask> then 4-byte records: DTC high, DTC low, failure type, status.
export function parseUds(msgs) {
  const b = [...msgs].reverse().find((x) => x[0] === 0x59 && x[1] === 0x02);
  if (!b) return null;
  const out = [];
  for (let i = 3; i + 3 < b.length; i += 4) {
    const st = b[i + 3];
    if (!(b[i] || b[i + 1]) || !(st & 0x0d)) continue; // keep failed now, pending or confirmed
    const code = dtcName(b[i], b[i + 1]);
    if (!out.some((x) => x.code === code && x.ftb === b[i + 2]))
      out.push({ code, ftb: b[i + 2], active: !!(st & 1), pending: !!(st & 4), confirmed: !!(st & 8) });
  }
  return out;
}
// KWP2000 58 <count> then 3-byte records: DTC high, DTC low, status.
export function parseKwp(msgs) {
  const b = [...msgs].reverse().find((x) => x[0] === 0x58);
  if (!b) return null;
  const out = [];
  for (let i = 2; i + 2 < b.length; i += 3) {
    if (!(b[i] || b[i + 1])) continue;
    const code = dtcName(b[i], b[i + 1]);
    if (!out.some((x) => x.code === code)) out.push({ code, ftb: null, active: !!(b[i + 2] & 0x40), pending: false, confirmed: true });
  }
  return out;
}
const h3 = (n) => n.toString(16).toUpperCase().padStart(3, "0");

export async function scanModules(elm, group, onProgress = () => {}) {
  if (!elm.can11) return { supported: false, modules: [] };
  const list = moduleList(group);
  const modules = [];
  try {
    await elm.cmd("ATST32").catch(() => {});
    for (let i = 0; i < list.length; i++) {
      const [req, resp, name] = list[i];
      onProgress(i, list.length, name);
      for (const c of [`ATSH${h3(req)}`, `ATCRA${h3(resp)}`, `ATFCSH${h3(req)}`, "ATFCSD300000", "ATFCSM1"]) await elm.cmd(c).catch(() => {});
      let m = await q(elm, "1902FF", 3000);
      let codes = parseUds(m);
      let answered = codes !== null || m.some((b) => b[0] === 0x7f);
      if (codes === null && m.some((b) => b[0] === 0x7f && b[1] === 0x19)) { // no UDS here: try KWP2000
        m = await q(elm, "1800FF00", 3000);
        codes = parseKwp(m);
      }
      modules.push({ name, addr: h3(req), answered, noReport: answered && codes === null, codes: codes || [] });
    }
  } finally {
    for (const c of ["ATCRA", "ATFCSM0", "ATSH7DF"]) await elm.cmd(c).catch(() => {});
  }
  return { supported: true, group: MODULES[group] ? group : "", modules };
}

// ---------- simulated reader (?obd=demo) for trying the flow without hardware ----------
export class DemoLink {
  constructor() { this.cleared = false; this.name = "Demo reader"; }
  async open() { await new Promise((r) => setTimeout(r, 500)); }
  async write(text) {
    const c = text.trim().toUpperCase();
    const ans = this.answer(c);
    setTimeout(() => this.onData?.(ans + "\r\r>"), c === "0100" ? 900 : 60);
  }
  answer(c) {
    const x = this.cleared;
    if (c.startsWith("ATSH")) { this.hdr = c.slice(4); return "OK"; }
    if (c === "1902FF") {
      const M = { "7E1": "59 02 FF", "760": "00B\r0: 59 02 FF 40 40 31\r1: 09 C1 00 00 08", "737": "59 02 FF 80 12 00 08", "7B0": "7F 19 11",
        "726": "59 02 FF", "720": "59 02 FF" };
      return M[this.hdr] || "NO DATA";
    }
    if (c === "1800FF00") return this.hdr === "7B0" ? "NO DATA" : "NO DATA";
    const R = {
      ATZ: "\r\rELM327 v2.2", ATI: "ELM327 v2.2", ATRV: "12.6V", ATDPN: "A6", ATDP: "AUTO, ISO 15765-4 (CAN 11/500)",
      "0100": "SEARCHING...\r41 00 BE 3F A8 13",
      "0101": x ? "41 01 00 07 65 65" : "41 01 82 07 65 04",
      "03": x ? "43 00" : "43 02 01 71 04 20", "07": x ? "47 00" : "47 01 03 01", "0A": "4A 01 04 20",
      "0121": x ? "41 21 00 00" : "41 21 01 F6", "0130": x ? "41 30 00" : "41 30 29", "0131": x ? "41 31 00 00" : "41 31 08 12",
      "010C": "41 0C 00 00",
      "020200": x ? "42 02 00 00 00" : "42 02 00 01 71", "020C00": "42 0C 00 21 98", "020D00": "42 0D 00 44", "020400": "42 04 00 61",
      "020500": "42 05 00 83", "020300": "42 03 00 02 00", "020600": "42 06 00 90", "020700": "42 07 00 97", "021000": "42 10 00 01 9A",
      "020F00": "42 0F 00 42", "021100": "42 11 00 26",
      "0902": "014\r0: 49 02 01 31 39 58\r1: 46 42 32 46 35 38 43\r2: 45 33 30 34 39 31 38",
      "04": "44",
    };
    if (c === "04") this.cleared = true;
    if (c in R) return R[c];
    return c.startsWith("AT") ? "OK" : "NO DATA";
  }
  close() { setTimeout(() => this.onClose?.(), 0); }
}
