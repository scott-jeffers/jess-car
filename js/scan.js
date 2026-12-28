// Camera scanner for the VIN: the barcode on the driver's door jamb sticker, or the printed VIN plate
// seen through the windshield.
//
// Barcodes (Code 39 on most cars, sometimes Code 128, Data Matrix or QR): Android Chrome has a built-in
// BarcodeDetector, which is fast; everything else (iPhone Safari, Bluefy, Firefox, desktop) uses ZXing-C++
// compiled to WebAssembly, self-hosted in vendor/zxing.
// Printed VINs: Tesseract OCR (WebAssembly, self-hosted in vendor/tesseract, about 7 MB on the first scan,
// then cached by the service worker), limited to VIN characters and run on the aiming box only.
//
// Both run on the part of the picture inside the aiming box, at the camera's full resolution, so a small
// barcode or plate still has enough pixels. A barcode read counts when its VIN check digit validates
// (or after two matching reads for VINs without one). A printed read needs a valid check digit and two
// matching reads, because OCR can confuse look-alike characters.
// "Take a photo" hands over to the phone's camera app, which focuses far better on small print.
import { vinFromBarcode, vinFromText } from "./vin.js";

const ZX_FORMATS = ["Code39", "Code128", "DataMatrix", "QRCode"];
const NATIVE_FORMATS = ["code_39", "code_128", "data_matrix", "qr_code"];
const ZX_BASE = new URL("../vendor/zxing/", import.meta.url);
const TS_BASE = new URL("../vendor/tesseract/", import.meta.url);
const VIN_WHITELIST = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789IOQ";

export const scanSupported = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

const loadScript = (src) => new Promise((resolve, reject) => {
  const s = document.createElement("script");
  s.src = src;
  s.onload = resolve;
  s.onerror = () => reject(new Error("load failed: " + src));
  document.head.appendChild(s);
});

// ---------- barcode decoders ----------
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
    zxP = (globalThis.ZXingWASM ? Promise.resolve() : loadScript(new URL("zxing-reader.js", ZX_BASE).href))
      .then(async () => {
        const ZX = globalThis.ZXingWASM;
        ZX.prepareZXingModule({
          overrides: { locateFile: (p, prefix) => (p.endsWith(".wasm") ? new URL("zxing_reader.wasm", ZX_BASE).href : prefix + p) },
        });
        await ZX.readBarcodes(new ImageData(8, 8), { formats: ZX_FORMATS }); // warm up
        return ZX;
      });
    zxP.catch(() => { zxP = null; });
  }
  return zxP;
}
// Barcode texts in a canvas: built-in detector first, ZXing otherwise.
async function readBarcodeTexts(canvas, ctx) {
  const native = await nativeDetector();
  if (native) return (await native.detect(canvas)).map((b) => b.rawValue);
  const zx = await zxing();
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const res = await zx.readBarcodes(img, { formats: ZX_FORMATS, tryHarder: true, tryRotate: true, tryInvert: true, maxNumberOfSymbols: 4 });
  return res.filter((r) => r.isValid).map((r) => r.text);
}

// ---------- OCR ----------
let ocrP = null;
function ocrWorker() {
  if (!ocrP) {
    ocrP = (globalThis.Tesseract ? Promise.resolve() : loadScript(new URL("tesseract.min.js", TS_BASE).href))
      .then(async () => {
        const w = await globalThis.Tesseract.createWorker("eng", 1, {
          workerPath: new URL("worker.min.js", TS_BASE).href,
          corePath: new URL("core", TS_BASE).href,
          langPath: new URL("lang", TS_BASE).href,
          workerBlobURL: false,
          gzip: true,
        });
        await w.setParameters({ tessedit_char_whitelist: VIN_WHITELIST, tessedit_pageseg_mode: "7" });
        return w;
      });
    ocrP.catch(() => { ocrP = null; });
  }
  return ocrP;
}
// Grey, contrast-stretched copy of a canvas, optionally inverted (light letters on a dark plate),
// scaled so the text is big enough for Tesseract.
function ocrPrep(src, invert, maxW = 1800) {
  const k = Math.min(3, maxW / src.width);
  const c = document.createElement("canvas");
  c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
  const x = c.getContext("2d", { willReadFrequently: true });
  x.imageSmoothingQuality = "high";
  x.drawImage(src, 0, 0, c.width, c.height);
  const img = x.getImageData(0, 0, c.width, c.height), d = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) { const g = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; d[i] = g; hist[g]++; }
  const n = d.length / 4;
  let lo = 0, hi = 255, acc = 0;
  for (; lo < 255 && (acc += hist[lo]) < n * 0.02; lo++);
  acc = 0;
  for (; hi > 0 && (acc += hist[hi]) < n * 0.02; hi--);
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) {
    let g = Math.max(0, Math.min(255, ((d[i] - lo) * 255) / span));
    if (invert) g = 255 - g;
    d[i] = d[i + 1] = d[i + 2] = g;
  }
  x.putImageData(img, 0, 0);
  return c;
}
async function readText(canvas, invert, psm = "7", maxW = 1800) {
  const w = await ocrWorker();
  const { data } = await w.recognize(ocrPrep(canvas, invert, maxW), { tessedit_pageseg_mode: psm });
  return data.text || "";
}

// Start fetching the readers early (when the scan button is pressed, while the camera prompt shows).
export function preloadScanner() {
  nativeDetector().then((d) => { if (!d) zxing().catch(() => {}); });
}

// ---------- UI ----------
let dlg = null;
function sheet() {
  if (dlg) return dlg;
  dlg = document.createElement("dialog");
  dlg.id = "vin-scan";
  dlg.setAttribute("aria-label", "Scan VIN");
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
        <div class="scan-actions">
          <button type="button" class="scan-photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>Take a photo</button>
          <button type="button" class="scan-type">Type the VIN</button>
        </div>
        <input type="file" accept="image/*" capture="environment" class="scan-file" hidden>
      </div>
    </div>`;
  document.body.appendChild(dlg);
  return dlg;
}

const MSG = {
  start: "Starting the camera…",
  aim: "Fit the VIN inside the box: the barcode on the driver's door jamb sticker, or the printed VIN through the windshield. Hold the phone 6 to 10 inches away so it can focus.",
  slow: "Not reading? Get closer so the VIN fills the box, avoid glare, or tap Take a photo: the camera app focuses better.",
  notVin: "That barcode isn't the VIN. Look for the one next to “VIN” on the sticker.",
  confirm: "Reading… hold still",
  photo: "Reading the photo…",
  photoFail: "Couldn't find a VIN in that photo. Get close enough that the VIN fills most of the picture, keep it sharp, and try again.",
  denied: "Camera access is off for this site. Allow the camera in your browser settings, or take a photo or type the VIN.",
  nocam: "No camera found. Take a photo or type the VIN.",
  fail: "The camera couldn't start. Take a photo or type the VIN.",
};

// The part of the video frame under the aiming box. The video fills the screen with object-fit: cover,
// so map the box's screen rectangle back into camera pixels.
function boxInVideo(video, frame) {
  const vw = video.videoWidth, vh = video.videoHeight;
  const vr = video.getBoundingClientRect(), fr = frame.getBoundingClientRect();
  const k = Math.max(vr.width / vw, vr.height / vh);
  const ox = (vr.width - vw * k) / 2, oy = (vr.height - vh * k) / 2;
  let x = (fr.left - vr.left - ox) / k, y = (fr.top - vr.top - oy) / k;
  let w = fr.width / k, h = fr.height / k;
  // a little margin, clamped to the frame
  x -= w * 0.04; w *= 1.08; y -= h * 0.15; h *= 1.3;
  x = Math.max(0, x); y = Math.max(0, y);
  w = Math.min(vw - x, w); h = Math.min(vh - y, h);
  return w > 8 && h > 8 ? { x, y, w, h } : { x: 0, y: 0, w: vw, h: vh };
}

// Opens the scanner. Resolves to { vin, checkOk } when a VIN is read, { typed: true, draft? } when the
// person chose to type it (draft: a VIN-shaped read that didn't validate, to fix by hand; unsure: true
// when the scanner gave up on such a read itself), or null.
export function scanVin() {
  const d = sheet();
  const video = d.querySelector("video");
  const frameEl = d.querySelector(".scan-frame");
  const msg = d.querySelector(".scan-msg");
  const torch = d.querySelector(".scan-torch");
  const file = d.querySelector(".scan-file");
  const say = (k, raw) => { msg.textContent = raw || MSG[k]; d.dataset.state = k; };

  return new Promise((resolve) => {
    let stream = null, liveSince = 0, done = false, timer = 0, slowTimer = 0, frameNo = 0, live = false;
    let lastBar = null, ocrSeen = new Map(), ocrBusy = false, ocrInvert = false, draft = null, draftSeen = 0;
    const box = document.createElement("canvas");
    const boxCtx = box.getContext("2d", { willReadFrequently: true });
    const full = document.createElement("canvas");
    const fullCtx = full.getContext("2d", { willReadFrequently: true });

    const stopCamera = () => {
      live = false;
      clearTimeout(timer); clearTimeout(slowTimer);
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      video.srcObject = null;
    };
    const finish = (result) => {
      if (done) return;
      done = true;
      stopCamera();
      document.removeEventListener("visibilitychange", onHide);
      d.removeEventListener("cancel", onCancel);
      file.value = "";
      if (d.open) d.close();
      resolve(result);
    };
    const onHide = () => { if (document.hidden && live) finish(null); };
    const onCancel = (e) => { e.preventDefault(); finish(null); };
    d.querySelector(".scan-close").onclick = () => finish(null);
    d.querySelector(".scan-type").onclick = () => finish({ typed: true, draft });
    d.querySelector(".scan-photo").onclick = () => {
      // Free the camera for the camera app; the live view restarts if the photo is cancelled.
      stopCamera();
      file.value = "";
      file.click();
    };
    file.onchange = () => { const f = file.files?.[0]; if (f) readPhoto(f); else startCamera(); };
    file.oncancel = () => startCamera();
    d.addEventListener("cancel", onCancel);
    document.addEventListener("visibilitychange", onHide);
    torch.hidden = true;
    torch.setAttribute("aria-pressed", "false");
    d.classList.remove("slow");
    say("start");
    d.showModal();
    startCamera();
    // Load the OCR in the background so it's ready when a plate comes into view.
    setTimeout(() => { if (!done) ocrWorker().catch(() => {}); }, 300);

    async function startCamera(keepMsg = false) {
      if (done || stream) return;
      if (!keepMsg) say("start");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } },
        });
      } catch (e) {
        stream = null;
        say(e?.name === "NotAllowedError" || e?.name === "SecurityError" ? "denied" : e?.name === "NotFoundError" || e?.name === "OverconstrainedError" ? "nocam" : "fail");
        return;
      }
      if (done) { stopCamera(); return; }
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
      if (done) return;
      live = true;
      liveSince = Date.now();
      if (!keepMsg) say("aim");
      clearTimeout(slowTimer);
      slowTimer = setTimeout(() => { if (live) { d.classList.add("slow"); if (d.dataset.state === "aim") say("slow"); } }, 9000);
      tick();
    }

    // One frame at a time: barcode reading on every frame (the aiming box at full resolution, and every
    // third frame the whole picture in case the barcode is outside the box), OCR whenever it's free.
    async function tick() {
      if (!live) return;
      const vw = video.videoWidth, vh = video.videoHeight;
      if (vw && vh) {
        const r = boxInVideo(video, frameEl);
        const k = Math.min(1, 2000 / r.w);
        box.width = Math.round(r.w * k); box.height = Math.round(r.h * k);
        boxCtx.drawImage(video, r.x, r.y, r.w, r.h, 0, 0, box.width, box.height);
        let texts = [];
        try {
          if (frameNo++ % 3 === 2) {
            const kf = Math.min(1, 1280 / Math.max(vw, vh));
            full.width = Math.round(vw * kf); full.height = Math.round(vh * kf);
            fullCtx.drawImage(video, 0, 0, full.width, full.height);
            texts = await readBarcodeTexts(full, fullCtx);
          } else {
            texts = await readBarcodeTexts(box, boxCtx);
          }
        } catch {}
        if (!live) return;
        if (texts.length && onBarcodes(texts)) return;
        if (!ocrBusy && ocrP) runOcr();
      }
      timer = setTimeout(tick, 40);
    }

    function onBarcodes(texts) {
      const hits = texts.map(vinFromBarcode).filter(Boolean);
      const good = hits.find((x) => x.checkOk);
      if (good) { found(good); return true; }
      if (hits.length) {
        if (lastBar === hits[0].vin) { found(hits[0]); return true; }
        lastBar = hits[0].vin;
        say("confirm");
      } else {
        lastBar = null;
        say("notVin");
      }
      return false;
    }

    async function runOcr() {
      ocrBusy = true;
      try {
        // OCR works on its own copy of the box, so barcode reading can carry on meanwhile.
        const snap = document.createElement("canvas");
        snap.width = box.width; snap.height = box.height;
        snap.getContext("2d").drawImage(box, 0, 0);
        ocrInvert = !ocrInvert;
        const text = await readText(snap, ocrInvert);
        if (!live) return;
        const r = vinFromText(text);
        if (r?.vin) {
          // Two matching reads before it counts.
          const n = (ocrSeen.get(r.vin) || 0) + 1;
          ocrSeen.set(r.vin, n);
          if (n >= 2) return found({ ...r, ocr: true });
          say("confirm");
        } else if (r?.draft) {
          draftSeen = r.draft === draft ? draftSeen + 1 : 1;
          draft = r.draft;
          // The same read again and again for a while that still won't validate: either a character is misread every time
          // or the car's VIN has no check digit. Hand it to the VIN field to check against the car.
          if (draftSeen >= 4 && Date.now() - liveSince > 8000) return finish({ typed: true, draft, unsure: true });
        }
      } catch {} finally { ocrBusy = false; }
    }

    async function readPhoto(f) {
      say("photo");
      try {
        const bmp = await createImageBitmap(f);
        const c = document.createElement("canvas");
        const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
        c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        const x = c.getContext("2d", { willReadFrequently: true });
        x.drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close?.();
        if (done) return;
        const bars = (await readBarcodeTexts(c, x).catch(() => [])).map(vinFromBarcode).filter(Boolean);
        const bar = bars.find((b) => b.checkOk) || bars[0];
        if (bar) return found(bar);
        // Printed VIN: the whole photo with automatic layout, then the middle of it as a block of text,
        // then light-on-dark lettering.
        const mid = document.createElement("canvas");
        mid.width = Math.round(c.width * 0.7); mid.height = Math.round(c.height * 0.5);
        mid.getContext("2d").drawImage(c, c.width * 0.15, c.height * 0.25, mid.width, mid.height, 0, 0, mid.width, mid.height);
        for (const [img, inv, psm] of [[c, false, "3"], [mid, false, "6"], [c, true, "3"], [mid, true, "6"]]) {
          const r = vinFromText(await readText(img, inv, psm, 2400));
          if (done) return;
          if (r?.vin) return found({ ...r, ocr: true });
          if (r?.draft) draft = r.draft;
        }
        if (draft) return finish({ typed: true, draft, unsure: true });
        say("photoFail");
      } catch {
        if (!done) say("photoFail");
      }
      startCamera(true);
    }

    function found(r) {
      if (done) return;
      live = false;
      clearTimeout(timer);
      try { navigator.vibrate?.(60); } catch {}
      d.dataset.state = "found";
      msg.textContent = r.vin;
      setTimeout(() => finish(r), 300);
    }
  });
}
