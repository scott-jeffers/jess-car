// Camera scanner for the VIN barcode on the driver's door jamb (or the windshield plate, where printed).
// VIN barcodes are Code 39 on most cars, sometimes Code 128, Data Matrix or QR.
//
// Android Chrome has a built-in BarcodeDetector, which is fast; everything else (iPhone Safari, Firefox,
// desktop) uses ZXing-C++ compiled to WebAssembly, self-hosted in vendor/zxing and loaded on the first scan.
// A read only counts when it holds a VIN whose check digit validates. A VIN without a valid check digit
// (many non-North-American cars) needs two matching reads in a row.
import { vinFromBarcode } from "./vin.js";

const ZX_FORMATS = ["Code39", "Code128", "DataMatrix", "QRCode"];
const NATIVE_FORMATS = ["code_39", "code_128", "data_matrix", "qr_code"];
const base = new URL("../vendor/zxing/", import.meta.url);

export const scanSupported = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

// ---------- decoders ----------
let nativeP = null;
function nativeDetector() {
  if (!nativeP) {
    nativeP = (async () => {
      if (typeof globalThis.BarcodeDetector !== "function") return null;
      try {
        const have = await BarcodeDetector.getSupportedFormats();
        const formats = NATIVE_FORMATS.filter((f) => have.includes(f));
        // Code 39 is the one that matters; without it fall back to ZXing.
        return formats.includes("code_39") ? new BarcodeDetector({ formats }) : null;
      } catch { return null; }
    })();
  }
  return nativeP;
}

let zxP = null;
function zxing() {
  if (!zxP) {
    zxP = new Promise((resolve, reject) => {
      if (globalThis.ZXingWASM) return resolve(globalThis.ZXingWASM);
      const s = document.createElement("script");
      s.src = new URL("zxing-reader.js", base).href;
      s.onload = () => resolve(globalThis.ZXingWASM);
      s.onerror = () => reject(new Error("Couldn't load the barcode reader."));
      document.head.appendChild(s);
    }).then(async (ZX) => {
      ZX.prepareZXingModule({
        overrides: { locateFile: (p, prefix) => (p.endsWith(".wasm") ? new URL("zxing_reader.wasm", base).href : prefix + p) },
      });
      // Warm the module up so the first frame isn't slow.
      await ZX.readBarcodes(new ImageData(8, 8), { formats: ZX_FORMATS });
      return ZX;
    });
    zxP.catch(() => { zxP = null; });
  }
  return zxP;
}
// Start fetching the decoder early (e.g. when the scan button is pressed, while the camera prompt shows).
export function preloadScanner() {
  nativeDetector().then((d) => { if (!d) zxing().catch(() => {}); });
}

// ---------- UI ----------
let dlg = null;
function sheet() {
  if (dlg) return dlg;
  dlg = document.createElement("dialog");
  dlg.id = "vin-scan";
  dlg.setAttribute("aria-label", "Scan VIN barcode");
  dlg.innerHTML = `
    <div class="scan-view">
      <video playsinline muted autoplay></video>
      <div class="scan-frame" aria-hidden="true"><i></i></div>
      <div class="scan-top">
        <button type="button" class="scan-close" aria-label="Close scanner"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        <button type="button" class="scan-torch" aria-pressed="false" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2h8l-1 6H9zM9 8h6l-1 7h-4zM12 15v7"/></svg><span>Light</span></button>
      </div>
      <div class="scan-bottom">
        <p class="scan-msg" aria-live="polite"></p>
        <button type="button" class="scan-type">Type the VIN instead</button>
      </div>
    </div>`;
  document.body.appendChild(dlg);
  return dlg;
}

const MSG = {
  start: "Starting the camera…",
  aim: "Point at the VIN barcode on the driver's door jamb sticker. Hold it flat in the box, a hand's width away.",
  notVin: "That barcode isn't the VIN. Look for the one next to “VIN” on the sticker.",
  confirm: "Got it, hold still…",
  denied: "Camera access is off for this site. Allow the camera in your browser settings, or type the VIN.",
  nocam: "No camera found. Type the VIN instead.",
  fail: "The camera couldn't start. Type the VIN instead.",
  loadFail: "The barcode reader didn't load. Check the connection, or type the VIN.",
};

// Opens the scanner. Resolves to { vin, checkOk } when a VIN is read, or null if closed / typed instead
// ({ typed: true } when the person chose to type it).
export function scanVin() {
  const d = sheet();
  const video = d.querySelector("video");
  const msg = d.querySelector(".scan-msg");
  const torch = d.querySelector(".scan-torch");
  const say = (k, raw) => { msg.textContent = raw || MSG[k]; d.dataset.state = k; };

  return new Promise((resolve) => {
    let stream = null, done = false, timer = 0, last = null, frame = 0;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      document.removeEventListener("visibilitychange", onHide);
      d.removeEventListener("cancel", onCancel);
      if (d.open) d.close();
      resolve(result);
    };
    const onHide = () => { if (document.hidden) finish(null); };
    const onCancel = (e) => { e.preventDefault(); finish(null); };
    d.querySelector(".scan-close").onclick = () => finish(null);
    d.querySelector(".scan-type").onclick = () => finish({ typed: true });
    d.addEventListener("cancel", onCancel);
    document.addEventListener("visibilitychange", onHide);
    torch.hidden = true;
    torch.setAttribute("aria-pressed", "false");
    say("start");
    d.showModal();

    const decoderP = nativeDetector().then((n) => n ? { native: n } : zxing().then((zx) => ({ zx })));
    decoderP.catch(() => {});

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
      } catch (e) {
        say(e?.name === "NotAllowedError" || e?.name === "SecurityError" ? "denied" : e?.name === "NotFoundError" || e?.name === "OverconstrainedError" ? "nocam" : "fail");
        return;
      }
      if (done) { stream.getTracks().forEach((t) => t.stop()); return; }
      const track = stream.getVideoTracks()[0];
      try { await track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }); } catch {}
      const caps = track.getCapabilities?.() || {};
      if (caps.torch) {
        torch.hidden = false;
        torch.onclick = async () => {
          const on = torch.getAttribute("aria-pressed") !== "true";
          try { await track.applyConstraints({ advanced: [{ torch: on }] }); torch.setAttribute("aria-pressed", String(on)); } catch {}
        };
      }
      video.srcObject = stream;
      try { await video.play(); } catch {}
      let dec;
      try { dec = await decoderP; } catch { say("loadFail"); return; }
      if (done) return;
      say("aim");
      tick(dec);
    })();

    // One frame at a time. ZXing gets alternating views: the whole frame (scaled so it stays quick) and
    // the middle of the frame at full resolution, which keeps thin Code 39 bars readable from further away.
    async function tick(dec) {
      if (done) return;
      const w = video.videoWidth, h = video.videoHeight;
      let texts = [];
      if (w && h) {
        try {
          if (dec.native) {
            texts = (await dec.native.detect(video)).map((b) => b.rawValue);
          } else {
            const full = frame++ % 2 === 0;
            const sx = full ? 0 : Math.round(w * 0.1), sy = full ? 0 : Math.round(h * 0.25);
            const sw = w - 2 * sx, sh = h - 2 * sy;
            const k = full ? Math.min(1, 1280 / Math.max(sw, sh)) : 1;
            canvas.width = Math.round(sw * k); canvas.height = Math.round(sh * k);
            ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const res = await dec.zx.readBarcodes(img, { formats: ZX_FORMATS, tryHarder: true, tryRotate: true, tryInvert: true, maxNumberOfSymbols: 4 });
            texts = res.filter((r) => r.isValid).map((r) => r.text);
          }
        } catch {}
      }
      if (done) return;
      if (texts.length) {
        const hits = texts.map(vinFromBarcode).filter(Boolean);
        const good = hits.find((x) => x.checkOk);
        if (good) return found(good);
        if (hits.length) {
          if (last === hits[0].vin) return found(hits[0]);
          last = hits[0].vin;
          say("confirm");
        } else {
          last = null;
          say("notVin");
        }
      }
      timer = setTimeout(() => tick(dec), dec.native ? 80 : 30);
    }
    function found(r) {
      try { navigator.vibrate?.(60); } catch {}
      d.dataset.state = "found";
      msg.textContent = r.vin;
      setTimeout(() => finish(r), 250);
    }
  });
}
