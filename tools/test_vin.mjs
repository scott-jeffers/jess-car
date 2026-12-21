// VIN barcode parsing tests: node tools/test_vin.mjs
import assert from "node:assert/strict";
import { vinCheckDigitOk, vinFromBarcode } from "../js/vin.js";

assert.equal(vinCheckDigitOk("1HGCM82633A004352"), true);
assert.equal(vinCheckDigitOk("1HGCM82634A004352"), false);
assert.deepEqual(vinFromBarcode("1HGCM82633A004352"), { vin: "1HGCM82633A004352", checkOk: true });
// Code 39 import marker
assert.deepEqual(vinFromBarcode("I1HGCM82633A004352"), { vin: "1HGCM82633A004352", checkOk: true });
// lower case, spaces
assert.deepEqual(vinFromBarcode(" 1hgcm82633a004352 "), { vin: "1HGCM82633A004352", checkOk: true });
// VIN inside a QR / Data Matrix with other fields
assert.deepEqual(vinFromBarcode("MDL:CIVIC;VIN:1HGCM82633A004352;DATE:0303"), { vin: "1HGCM82633A004352", checkOk: true });
assert.deepEqual(vinFromBarcode("XX1HGCM82633A004352YY"), { vin: "1HGCM82633A004352", checkOk: true });
// European VIN without a check digit: accepted only as a bare 17-character barcode
assert.deepEqual(vinFromBarcode("WVWZZZ1KZAW000001"), { vin: "WVWZZZ1KZAW000001", checkOk: false });
assert.equal(vinFromBarcode("PART 12345678901234567 LOT 9"), null);
// not VINs
assert.equal(vinFromBarcode("0123456789"), null);
assert.equal(vinFromBarcode("1HGCM82633A00435O"), null); // O isn't allowed in a VIN
assert.equal(vinFromBarcode(""), null);
console.log("vin tests passed");
