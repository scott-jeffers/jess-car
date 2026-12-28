// VIN helpers shared by the lookup form and the barcode scanner.

const VIN_MAP = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
const VIN_W = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
// Position 10 is the model year, which is never U, Z or 0.
const VIN_CHARS = /^[A-HJ-NPR-Z0-9]{9}[A-HJ-NPR-TV-Y1-9][A-HJ-NPR-Z0-9]{7}$/;

// North American VINs (and most others sold in the US) carry a check digit in position 9.
export function vinCheckDigitOk(vin) {
  if (!vin || vin.length !== 17) return false;
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const c = vin[i];
    const v = /\d/.test(c) ? +c : VIN_MAP[c];
    if (v === undefined) return false;
    sum += v * VIN_W[i];
  }
  const r = sum % 11;
  return vin[8] === (r === 10 ? "X" : String(r));
}

// Pull a VIN out of what a barcode says. Door-jamb and windshield barcodes are usually just the VIN,
// sometimes with a leading "I" (an old Code 39 import marker); QR and Data Matrix labels can hold
// the VIN among other fields. Returns { vin, checkOk } or null.
export function vinFromBarcode(text) {
  const all = String(text || "").toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  const tokens = all.filter((t) => t.length >= 17);
  const exact = [];
  const windows = [];
  for (const t of tokens) {
    if (t.length === 17) exact.push(t);
    else if (t.length === 18 && t[0] === "I") exact.push(t.slice(1));
    for (let i = 0; i + 17 <= t.length; i++) windows.push(t.slice(i, i + 17));
  }
  const good = [...exact, ...windows].find((c) => VIN_CHARS.test(c) && vinCheckDigitOk(c));
  if (good) return { vin: good, checkOk: true };
  // No valid check digit: normal for many European and Asian VINs. Only trust a barcode that is
  // exactly one VIN-shaped value; the scanner also waits for two matching reads before using it.
  const plain = exact.filter((c) => VIN_CHARS.test(c) && /[A-Z]/.test(c));
  if (all.length === 1 && plain.length === 1) return { vin: plain[0], checkOk: false };
  return null;
}

// Pull a VIN out of OCR text (the printed plate under the windshield, or a door sticker's printed line).
// Spaces OCR puts inside the VIN are dropped, and I/O/Q (never used in a VIN) become 1/0/0. A read counts
// only when the check digit validates as read. Guessing at look-alike swaps (S/5, B/8) was tried and let
// wrong VINs through, since two misread characters can still validate.
// Returns { vin, checkOk: true } or, for a VIN-shaped read that won't validate, { draft }; else null.
export function vinFromText(text) {
  let draft = null;
  for (const line of String(text || "").toUpperCase().split(/\n+/)) {
    const s = line.replace(/[^A-Z0-9]/g, "").replace(/[IOQ]/g, (c) => ({ I: "1", O: "0", Q: "0" }[c]));
    for (let i = 0; i + 17 <= s.length; i++) {
      const c = s.slice(i, i + 17);
      if (!VIN_CHARS.test(c)) continue;
      if (vinCheckDigitOk(c)) return { vin: c, checkOk: true };
      if (!draft && s.length <= 19) draft = c;
    }
  }
  return draft ? { draft } : null;
}
