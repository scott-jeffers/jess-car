// Car-specific evidence for a trouble code: which of this car's NHTSA bulletins and owner
// complaints name the code, plus a forum search link. Pure functions, tested by tools/test_causes.mjs.
// Forum pages are never fetched or copied: their terms don't allow it, so the app only links to a search.

// Finds one code in free text: "P00AF", "p00af00" / "B2A60-49" (failure-type suffix), "P-0300",
// "P 0300", and ranges such as "P0300 through P0304".
export function codeMatcher(code) {
  code = String(code).toUpperCase();
  const single = new RegExp(`(?:^|[^A-Z0-9])${code[0]}[- ]?${code.slice(1)}(?:[0-9A-F]{2})?(?![A-Z0-9])`, "i");
  const n = parseInt(code.slice(1), 16);
  return (text) => {
    const s = String(text || "");
    if (single.test(s)) return true;
    for (const m of s.matchAll(/\b([PBCU])([0-3][0-9A-F]{3})\s*(?:-|–|to|thru|through)\s*([PBCU])([0-3][0-9A-F]{3})\b/gi)) {
      const a = parseInt(m[2], 16), b = parseInt(m[4], 16);
      if (m[1].toUpperCase() === code[0] && m[3].toUpperCase() === code[0] && b > a && b - a <= 32 && n >= a && n <= b) return true;
    }
    return false;
  };
}

const newest = (key) => (a, b) => (Date.parse(b[key]) || 0) - (Date.parse(a[key]) || 0);

// Makers refile the same bulletin many times; keep the newest copy of each text and number.
export function matchBulletins(list, code) {
  const has = codeMatcher(code), seen = new Set();
  return (list || []).filter((m) => has(`${m.subject || ""} ${m.summary || ""}`)).sort(newest("communicationDate")).filter((m) => {
    const keys = [m.summary || m.subject, m.manufacturerCommunicationNumber].map((k) => String(k || "").toUpperCase().replace(/[^A-Z0-9]/g, "")).filter(Boolean);
    const dup = keys.some((k) => seen.has(k));
    keys.forEach((k) => seen.add(k));
    return !dup;
  });
}

export function matchComplaints(list, code) {
  const has = codeMatcher(code);
  return (list || []).filter((c) => has(c.summary)).sort(newest("dateComplaintFiled"));
}

// Year, make, model and engine only: never the VIN.
export function forumSearchUrl(car, code) {
  const litres = +car?.litres ? (+car.litres).toFixed(1) + "L" : "";
  const q = [car?.year, car?.make, car?.model, litres, code, "forum cause fix"].filter(Boolean).join(" ");
  return "https://www.google.com/search?q=" + encodeURIComponent(q);
}
