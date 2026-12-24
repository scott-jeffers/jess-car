// Gives the iPhone app the small part of the Web Bluetooth API that js/obd.js uses, backed by the iPhone's own
// Bluetooth (through @capacitor-community/bluetooth-le). The website's code then runs unchanged in the app.
//
// `ble` is the plugin's BleClient; `choose(list)` shows the reader picker. Both are passed in so tests can fake them.

export const fullUuid = (u) => {
  const s = typeof u === "number" ? u.toString(16) : String(u).toLowerCase();
  return s.length <= 8 ? `${s.padStart(8, "0")}-0000-1000-8000-00805f9b34fb` : s;
};
const named = (name, msg) => Object.assign(new Error(msg), { name });

// Same meaning as Web Bluetooth's filters: a device passes if ANY filter matches, and every part of that filter must.
export function matches(result, filters) {
  const name = result.localName || result.device.name || "";
  const uuids = (result.uuids || []).map(fullUuid);
  return filters.some((f) =>
    (!f.services || f.services.every((s) => uuids.includes(fullUuid(s)))) &&
    (!f.name || f.name === name) &&
    (!f.namePrefix || name.startsWith(f.namePrefix)));
}

class Characteristic extends EventTarget {
  constructor(ble, id, service, c) {
    super();
    Object.assign(this, { ble, id, service, uuid: c.uuid, properties: c.properties, value: null });
  }
  async startNotifications() {
    await this.ble.startNotifications(this.id, this.service, this.uuid, (value) => {
      this.value = value;
      this.dispatchEvent(new Event("characteristicvaluechanged"));
    });
    return this;
  }
  writeValueWithResponse(b) { return this.ble.write(this.id, this.service, this.uuid, view(b)); }
  writeValueWithoutResponse(b) { return this.ble.writeWithoutResponse(this.id, this.service, this.uuid, view(b)); }
}
const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);

class Device extends EventTarget {
  constructor(ble, id, name) {
    super();
    this.id = id;
    this.name = name;
    const service = (s) => ({
      uuid: s.uuid,
      getCharacteristics: async () => s.characteristics.map((c) => new Characteristic(ble, id, s.uuid, c)),
    });
    const server = {
      connected: false,
      connect: async () => {
        await ble.connect(id, () => { server.connected = false; this.dispatchEvent(new Event("gattserverdisconnected")); });
        server.connected = true;
        return server;
      },
      disconnect: () => { ble.disconnect(id).catch(() => {}); },
      getPrimaryServices: async () => (await ble.getServices(id)).map(service),
      getPrimaryService: async (u) => {
        const s = (await ble.getServices(id)).find((x) => fullUuid(x.uuid) === fullUuid(u));
        if (!s) throw named("NotFoundError", "Service not found");
        return service(s);
      },
    };
    this.gatt = server;
  }
}

export function createBluetooth(ble, choose) {
  let ready = null;
  const init = () => (ready ||= ble.initialize().catch((e) => { ready = null; throw e; }));
  return {
    async getAvailability() { return true; }, // don't trigger the permission prompt before the user taps Connect
    async requestDevice({ filters = [], acceptAllDevices = false } = {}) {
      try { await init(); }
      catch (e) {
        throw new Error(/denied/i.test(e.message)
          ? "Jess Car needs Bluetooth to talk to the reader. Turn it on in iPhone Settings → Apps → Jess Car, then try again."
          : "This device can't use Bluetooth LE.");
      }
      if (!(await ble.isEnabled())) throw new Error("Bluetooth is off. Turn it on in Control Center or Settings, then try again.");
      const picker = choose();
      try {
        await ble.requestLEScan({ allowDuplicates: false }, (r) => {
          const name = r.localName || r.device.name;
          if (acceptAllDevices ? name : matches(r, filters)) picker.add({ id: r.device.deviceId, name: name || "OBD2 reader", rssi: r.rssi });
        });
        const hit = await picker.result;
        if (!hit) throw named("NotFoundError", "cancelled");
        return new Device(ble, hit.id, hit.name);
      } finally {
        picker.close();
        await ble.stopLEScan().catch(() => {});
      }
    },
  };
}
