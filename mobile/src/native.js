// Loaded before the site's own scripts, in the iPhone app only (build.mjs adds the tag).
import { BleClient } from "@capacitor-community/bluetooth-le";
import { createBluetooth } from "./web-bluetooth.js";
import { readerPicker } from "./picker.js";

document.documentElement.classList.add("native-app");
Object.defineProperty(navigator, "bluetooth", { configurable: true, value: createBluetooth(BleClient, readerPicker) });
Object.defineProperty(navigator, "standalone", { configurable: true, value: true }); // full screen, no Safari toolbar
