// Jess Car — free vehicle lookup for mechanics.
import { engineInfo } from "./engines.js";
import { maintenancePlan, PRIORITY } from "./maintenance.js";
import * as OBD from "./obd.js";
import { vinCheckDigitOk } from "./vin.js";
import { fixNotesFor } from "./fixnotes.js";
import { matchBulletins, matchComplaints, forumSearchUrl } from "./causes.js";
import { whenAgreed, openTerms } from "./terms.js";
import { scanVin, scanSupported, preloadScanner } from "./scan.js";
import { PARTS as PART_CATALOG, PRICE_SOURCE, donorGroups, partLinks, suggestedParts, fitTip } from "./parts.js";

// Data: NHTSA vPIC (VIN decode), NHTSA recalls + complaints APIs, OBDex DTC dataset (CC0).

const VPIC = "https://vpic.nhtsa.dot.gov/api/vehicles";
const NHTSA = "https://api.nhtsa.gov";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const title = (s) => String(s || "").toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
const MAKE_CAPS = new Set(["BMW", "GMC", "MG", "SRT", "AMC", "BYD", "VPG", "AM GENERAL"]);
const makeName = (m) => (MAKE_CAPS.has(String(m || "").toUpperCase()) ? String(m).toUpperCase() : title(m));

// ---------- storage (localStorage can throw in some Safari modes) ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem("jc:" + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("jc:" + k, JSON.stringify(v)); } catch {} },
};

// ---------- fetch with small in-memory cache ----------
const memo = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function fetchJSON(url, tries = 2) {
  for (let i = 0; ; i++) {
    let r;
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctl && setTimeout(() => ctl.abort(), 20000);
    try { r = await fetch(url, { signal: ctl?.signal, ...(/fueleconomy\.gov/.test(url) ? { headers: { Accept: "application/json" } } : {}) }); }
    catch (e) { clearTimeout(timer); if (i + 1 >= tries) throw ctl?.signal.aborted ? Object.assign(new Error("no response"), { status: 0 }) : e; await sleep(700); continue; }
    clearTimeout(timer);
    if (r.ok) return r.json();
    const err = Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
    if (i + 1 >= tries || r.status < 500) throw err;
    await sleep(700); // retry transient 5xx only
  }
}
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error("slow"), { status: 0 })), ms))]);
function getJSON(url) {
  if (memo.has(url)) return memo.get(url);
  const p = fetchJSON(url);
  memo.set(url, p);
  p.catch(() => memo.delete(url));
  return p;
}
// NHTSA's recall/complaint endpoints answer 400 when they don't know the model name.
const nhtsaList = (url) => getJSON(url).then((d) => d.results || []).catch((e) => { if (e.status === 400) return []; throw e; });
const safetyQ = (v, model) => `make=${encodeURIComponent(v.make)}&model=${encodeURIComponent(model)}&modelYear=${v.year}`;


// ---------- tabs ----------
function showTab(name) {
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.id === "tab-" + name));
  document.querySelectorAll(".tabbar button").forEach((b) => {
    const on = b.dataset.tab === name;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", on);
  });
  document.body.dataset.tab = name;
  if (name === "garage") renderGarage();
  window.scrollTo(0, 0);
}
document.querySelectorAll(".tabbar button").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));

// ---------- VIN helpers ----------
const cleanVin = (s) => norm(s).replace(/[IOQ]/g, (c) => ({ I: "1", O: "0", Q: "0" }[c]));

// ---------- vehicle lookup ----------
const vinInput = $("#vin");
const out = $("#vehicle-out");

$("#new-lookup").addEventListener("click", () => {
  if (document.body.dataset.tab !== "vehicle") showTab("vehicle");
  document.body.classList.add("vin-open");
  window.scrollTo(0, 0);
  const vin = $("#vin");
  vin.focus();
  vin.select();
});
$("#vin-form").addEventListener("submit", (e) => {
  e.preventDefault();
  vinInput.blur();
  const vin = cleanVin(vinInput.value);
  vinInput.value = vin;
  if (vin.length !== 17) {
    out.innerHTML = `<div class="card error">A VIN has 17 characters — this one has ${vin.length}.</div>`;
    return;
  }
  lookupVin(vin);
});

// Camera scan of the VIN: door-jamb barcode or the printed windshield plate. Typing stays the fallback.
const scanBtn = $("#vin-scan-btn");
if (scanSupported()) {
  scanBtn.hidden = false;
  scanBtn.addEventListener("click", async () => {
    preloadScanner();
    vinInput.blur();
    const r = await scanVin();
    if (r?.vin) {
      vinInput.value = r.vin;
      lookupVin(r.vin, { ocr: r.ocr });
    } else if (r?.typed) {
      if (r.draft) vinInput.value = r.draft;
      if (r.unsure) out.innerHTML = `<div class="card error">The scan read <b class="vin-mono" style="display:inline">${esc(r.draft)}</b>, but its check digit doesn't match, so a character is probably misread (S and 5, B and 8, Z and 2 look alike). Check it against the car, fix it above, then tap Look up VIN.</div>`;
      vinInput.focus();
    }
  });
}

let navVin = null; // VIN of the lookup in flight, so its own hash change isn't treated as navigation
async function lookupVin(vin, { ocr = false } = {}) {
  navVin = vin;
  location.hash = "vin=" + vin;
  renderSeq++; // drop late responses for the previous vehicle
  out.innerHTML = `<div class="loading">Decoding ${esc(vin)}…</div>`;
  try {
    const data = await getJSON(`${VPIC}/DecodeVinValues/${vin}?format=json`);
    const r = data.Results?.[0] || {};
    if (!r.Make || !r.ModelYear) {
      out.innerHTML = `<div class="card error">NHTSA couldn't decode this VIN. ${esc(r.ErrorText || "")}${ocr ? `<p style="margin:8px 0 0"><b>The camera read this VIN from printed text, so a character may be misread.</b> Check it against the car, fix it above, then tap Look up VIN.</p>` : ""}</div>`;
      return;
    }
    const v = {
      vin,
      year: r.ModelYear,
      make: r.Make,
      model: r.Model,
      series: r.Series,
      trim: r.Trim,
      raw: r,
      checkOk: vinCheckDigitOk(vin),
    };
    addRecent(v);
    renderVehicle(v);
  } catch (err) {
    out.innerHTML = `<div class="card error">Couldn't reach NHTSA (${esc(err.message)}). Check your connection and try again.</div>`;
  }
}

function lookupYmm(year, make, model) {
  navVin = null;
  const v = { vin: null, year, make, model, series: "", trim: "", raw: null, checkOk: true, ymm: true };
  location.hash = `ymm=${encodeURIComponent([year, make, model].join("|"))}`;
  addRecent(v);
  renderVehicle(v);
}

const vKey = (v) => v.vin || `${v.year}|${v.make}|${v.model}`;
const vName = (v) => `${v.year} ${makeName(v.make)} ${v.model || ""}`.trim();

function specRows(r, v) {
  if (!r) return "";
  const eng = [
    r.DisplacementL && `${(+r.DisplacementL).toFixed(1)}L`,
    r.EngineCylinders && `${/^V/i.test(r.EngineConfiguration) ? "V" : /In-Line/i.test(r.EngineConfiguration) ? "I" : /Horizontal|Flat/i.test(r.EngineConfiguration) ? "H" : "Cyl "}${r.EngineCylinders}`,
    r.FuelTypePrimary,
    r.Turbo === "Yes" && "Turbo",
    r.EngineHP && `${Math.round(r.EngineHP)} hp`,
  ].filter(Boolean).join(" · ");
  const trans = [r.TransmissionSpeeds && `${r.TransmissionSpeeds}-speed`, r.TransmissionStyle].filter(Boolean).join(" ");
  const plant = [r.PlantCity && title(r.PlantCity), r.PlantState && title(r.PlantState), r.PlantCountry && title(r.PlantCountry.replace(/\s*\(.*\)/, ""))].filter(Boolean).join(", ");
  const rows = [
    ["Engine", eng],
    ["Engine (as listed)", r.EngineModel],
    ["Transmission", trans],
    ["Drive", r.DriveType],
    ["Body", [r.BodyClass, r.Doors && `${r.Doors} door`].filter(Boolean).join(", ")],
    ["Trim / series", [r.Trim, r.Series, r.Trim2, r.Series2].filter(Boolean).join(" · ")],
    ["Brakes", [r.BrakeSystemType, r.ABS === "Standard" && "ABS"].filter(Boolean).join(", ")],
    ["TPMS", r.TPMS],
    ["GVWR", r.GVWR],
    ["Wheels", r.WheelSizeFront && `${r.WheelSizeFront}" front${r.WheelSizeRear && r.WheelSizeRear !== r.WheelSizeFront ? `, ${r.WheelSizeRear}" rear` : ""}`],
    ["Electrification", r.ElectrificationLevel],
    ["Battery", [r.BatteryKWh && `${r.BatteryKWh} kWh`, r.BatteryType].filter(Boolean).join(" ")],
    ["Built", plant],
    ["Manufacturer", r.Manufacturer],
  ].filter(([, val]) => val && val !== "Not Applicable");
  return `<dl class="specs">${rows.map(([k, val]) => `<dt>${esc(k)}</dt><dd>${esc(val)}</dd>`).join("")}</dl>`;
}

// Manufacturer engine detail: family/generation + OEM engine code(s)
function engineBlock(v) {
  const e = v.raw ? engineInfo(v.raw, makeGroup(v.make)) : null;
  const confirmed = store.get("engcode:" + vKey(v), "");
  if (!e && !confirmed && !v.epa) return "";
  const vinCodes = e?.codes.filter((c) => c.src === "vin") || [];
  const likely = e?.codes.filter((c) => c.src === "likely") || [];
  const epa = v.epa;
  const epaCodes = epa?.codes || [];
  const codeHtml = confirmed
    ? `<b>${esc(confirmed)}</b> <span class="tag good">Confirmed by you</span>`
    : epaCodes.length
      ? `<b>${esc(epaCodes[0])}</b>${epaCodes.length > 1 ? ` <span class="small muted">or ${epaCodes.slice(1).map(esc).join(" / ")}</span>` : ""} <span class="tag ${epa.src === "tg" ? "good" : "warn"}">${epa.src === "tg" ? "EPA cert · VIN" : "EPA cert · likely"}</span>`
    : vinCodes.length
      ? vinCodes.map((c) => `<b>${esc(c.code)}</b>${c.kind ? ` <span class="small muted">(${esc(c.kind)})</span>` : ""}`).join(", ") + ` <span class="tag good">From VIN</span>`
      : likely.length
        ? `<b>${esc(likely[0].code)}</b>${likely.length > 1 ? ` <span class="small muted">or ${likely.slice(1).map((c) => esc(c.code)).join(" / ")}</span>` : ""} <span class="tag warn">Likely</span>`
        : `<span class="muted">Not decoded</span>`;
  const rows = [
    ["Family", e?.family && esc(e.family)],
    ["OEM engine code", codeHtml],
    ["Sales code", e?.salesCode && esc(e.salesCode)],
    ["Emissions test group", e?.testGroup && `<span class="vin-mono" style="color:inherit">${esc(e.testGroup)}</span>`],
    ["Fuel system", e?.fuelSystem && esc(e.fuelSystem)],
    ["Certified as", epa?.configs?.length ? epa.configs.slice(0, 4).map((x) => esc([x[4] && `${x[4]} hp`, x[8] && `${x[8]}-spd`, String(x[7] || "").replace(/\s*\(.*\)/, ""), x[9]].filter(Boolean).join(", "))).join("<br>") : ""],
  ].filter(([, x]) => x);
  return `<div class="eng-block">
    <div class="lbl">Manufacturer engine</div>
    <dl class="specs" style="margin-top:6px">${rows.map(([k, x]) => `<dt>${esc(k)}</dt><dd>${x}</dd>`).join("")}</dl>
    ${e?.note ? `<p class="small muted" style="margin:6px 0 0">${esc(e.note)}</p>` : ""}
    ${epaCodes.length && !confirmed ? `<p class="small muted" style="margin:6px 0 0">${epa.src === "tg" ? "From EPA certification records for this VIN's emissions test group" : "From EPA certification records for this year/model/engine"}${epaCodes.length > 1 ? " — more than one code was certified, so check the label" : ""}.</p>` : ""}
    ${!confirmed && !epaCodes.length && !vinCodes.length && likely.length ? `<p class="small muted" style="margin:6px 0 0">"Likely" codes come from year/model/engine rules, not the VIN itself. Confirm on the engine label or vehicle data sticker (VW/Audi: spare-wheel well).</p>` : ""}
    <form class="row eng-form" style="margin-top:8px">
      <input class="eng-input" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="${confirmed ? "Change engine code" : "Enter code from the label"}" value="">
      <button class="primary" type="submit">${confirmed ? "Update" : "Save"}</button>
    </form>
    ${confirmed ? `<button class="link eng-clear small" type="button">Clear confirmed code</button>` : ""}
  </div>`;
}
function engineSummary(v) {
  const e = v.raw ? engineInfo(v.raw, makeGroup(v.make)) : null;
  const confirmed = store.get("engcode:" + vKey(v), "");
  const code = confirmed || v.epa?.codes?.[0] || e?.codes[0]?.code || "";
  const disp = v.raw?.DisplacementL ? `${(+v.raw.DisplacementL).toFixed(1)}L` : "";
  const em = String(v.raw?.EngineModel || "").trim();
  const first = em && !/^L[A-Z0-9]{2}\b/.test(em) && norm(em) !== norm(code) ? em : disp;
  const fam = (e?.family || "").replace(/\s*\(([^)]*)\)/, (m, g) => (first && g.includes(first) ? "" : m));
  return [fam && first && fam.startsWith(first) ? "" : first, fam, code].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(" · ");
}

function bindEngine(v) {
  out.querySelector(".eng-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const code = out.querySelector(".eng-input").value.toUpperCase().replace(/[^A-Z0-9 -]/g, "").trim();
    if (!code) return;
    store.set("engcode:" + vKey(v), code);
    renderEngine(v);
  });
  out.querySelector(".eng-clear")?.addEventListener("click", () => { store.set("engcode:" + vKey(v), ""); renderEngine(v); });
}
function renderEngine(v) {
  const w = $("#eng-wrap"), sEl = $("#eng-sum");
  if (w) w.innerHTML = engineBlock(v);
  if (sEl) sEl.textContent = engineSummary(v);
  bindEngine(v);
  updateGlance();
  renderParts(v);
}

// ---------- icons (one consistent line style; no emoji) ----------
const ICON = {
  alert: '<path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  oil: '<path d="M12 3s-6 6.6-6 11a6 6 0 0 0 12 0c0-4.4-6-11-6-11z"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>',
  code: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9l2.1 2.1m10 10 2.1 2.1M4.9 19.1 7 17m10-10 2.1-2.1"/>',
  doc: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  fuel: '<path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M3 21h13M15 10h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3M7 8h5"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
  note: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
};
const icon = (name, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[name] || ""}</svg>`;

// Human dates: "May 22, 2026" (accepts ISO, "MM/DD/YYYY", or NHTSA "dd/mm/yyyy" via fmtDate)
function niceDate(s) {
  if (!s || s === "None") return "";
  const d = new Date(/^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) + "T12:00:00" : s);
  return isNaN(d) ? String(s) : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ---------- section navigation, collapsible cards, at-a-glance ----------
const SECTIONS = [["overview", "Overview"], ["recalls", "Recalls"], ["investigations", "Investigations"], ["maint", "Maintenance"], ["complaints", "Complaints"],
  ["tsbs", "Bulletins"], ["parts", "Parts"], ["fuel", "Fuel & drivetrain"], ["ratings", "Crash ratings"], ["notes", "Notes"]];
// Desktop shows the section list on the left and one open section on the right.
const wide = matchMedia("(min-width: 960px)");
// One-line summary under each section name (what "At a glance" used to say).
let secSum = {};
// Every vehicle starts with all sections collapsed: a scannable list; tap a chip or heading to open one.
const secClosed = () => " collapsed";
let glanceData = {};
let curVehicle = null;

function setCount(id, n, flag) {
  const chip = out.querySelector(`.secnav [data-sec="${id}"]`);
  if (chip) { chip.querySelector(".n").textContent = n === "" || n == null ? "" : Number.isFinite(n) ? n.toLocaleString() : String(n); chip.classList.toggle("flag", !!flag); }
  const card = $("#" + id);
  if (card) { if (typeof n === "number") card.dataset.count = n; else delete card.dataset.count; card.classList.toggle("flag", !!flag); syncHeading(card); }
}
// Color only appears when a section is a safety issue: red for recalls and open investigations.
function secStatus(card) {
  const n = card.dataset.count === undefined ? null : +card.dataset.count;
  switch (card.id) {
    case "recalls": return n == null ? "" : n > 0 ? "bad" : "good";
    case "investigations": return card.classList.contains("flag") ? "bad" : "";
    case "ratings": return card.dataset.rst || "";
    default: return "";
  }
}
function syncHeading(card) {
  const h = card.querySelector(":scope > h2");
  if (!h) return;
  h.setAttribute("role", "button");
  h.tabIndex = 0;
  h.setAttribute("aria-expanded", String(!card.classList.contains("collapsed")));
  // Wrap the heading text so a summary line can sit under it.
  if (!h.querySelector(".ttl")) {
    const t = document.createElement("span"); t.className = "ttl";
    [...h.childNodes].filter((x) => x.nodeType === 3 || (x.nodeType === 1 && !x.classList.contains("cnt"))).forEach((x) => t.appendChild(x));
    h.prepend(t);
  }
  let sm = h.querySelector(".sum");
  if (!sm) { sm = document.createElement("span"); sm.className = "sum"; h.querySelector(".ttl").after(sm); }
  const sumText = secSum[card.id] || "";
  if (sm.textContent !== sumText) sm.textContent = sumText;
  const st = secStatus(card);
  if ((card.dataset.st || "") !== st) { if (st) card.dataset.st = st; else delete card.dataset.st; }
  let c = h.querySelector(".cnt");
  if (!c) { c = document.createElement("span"); c.className = "cnt"; h.appendChild(c); }
  const want = card.dataset.count === undefined ? "" : (+card.dataset.count).toLocaleString();
  if (c.textContent !== want) c.textContent = want;
}
function toggleSection(card, open) {
  const want = open ?? card.classList.contains("collapsed");
  // Desktop: exactly one section is open, shown beside the list.
  if (wide.matches) {
    if (!want) return;
    out.querySelectorAll(".card.sec:not(.collapsed)").forEach((c) => { if (c !== card) { c.classList.add("collapsed"); syncHeading(c); } });
    out.querySelectorAll(".secnav a").forEach((a) => a.classList.toggle("on", a.dataset.sec === card.id));
  }
  card.classList.toggle("collapsed", !want);
  syncHeading(card);
}
function openSection(id) {
  const smooth = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  if (id === "overview") { window.scrollTo({ top: 0, behavior: smooth }); return; }
  const el = $("#" + id);
  if (!el) return;
  if (el.classList.contains("collapsed")) toggleSection(el, true);
  if (wide.matches) { if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: smooth, block: "start" }); return; }
  el.scrollIntoView({ behavior: smooth, block: "start" });
}
// Moving between phone and desktop widths: desktop needs exactly one open section.
wide.addEventListener?.("change", () => {
  if (!wide.matches || !$("#recalls")) return;
  const open = out.querySelector(".card.sec:not(.collapsed)");
  toggleSection(open || $("#recalls"), true);
});
let secObserver, chipLock = 0;
function setupSections() {
  out.querySelectorAll(".card.sec").forEach(syncHeading);
  // Render functions replace card contents; re-apply heading semantics when they do.
  if (!setupSections.mo) {
    setupSections.mo = new MutationObserver((muts) => muts.forEach((m) => m.target.classList?.contains("sec") && syncHeading(m.target)));
    setupSections.mo.observe(out, { childList: true, subtree: true });
  }
  out.querySelectorAll(".secnav a").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    chipLock = Date.now() + 1200;
    a.parentElement.querySelectorAll("a").forEach((x) => x.classList.toggle("on", x === a));
    openSection(a.dataset.sec);
  }));
  // Highlight the section currently on screen and keep its chip visible in the strip.
  secObserver?.disconnect();
  const nav = out.querySelector(".secnav");
  const visible = new Set();
  secObserver = new IntersectionObserver((entries) => {
    entries.forEach((x) => (x.isIntersecting ? visible.add(x.target) : visible.delete(x.target)));
    const vis = [...visible].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
    if (!vis || Date.now() < chipLock || wide.matches) return;
    nav.querySelectorAll("a").forEach((a) => a.classList.toggle("on", a.dataset.sec === vis.id));
    const on = nav.querySelector("a.on");
    if (on) nav.scrollTo({ left: on.offsetLeft - nav.clientWidth / 2 + on.clientWidth / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, { rootMargin: "-120px 0px -60% 0px" });
  SECTIONS.forEach(([id]) => { const el = $("#" + id); if (el) secObserver.observe(el); });
  // Edge fades show the chip strip scrolls sideways.
  const wrap = nav.parentElement;
  const fade = () => {
    wrap.classList.toggle("fl", nav.scrollLeft > 4);
    wrap.classList.toggle("fr", nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4);
  };
  nav.addEventListener("scroll", fade, { passive: true });
  fade();
  if (!setupSections.rz) { setupSections.rz = true; addEventListener("resize", () => { const w = out.querySelector(".secwrap"); w && w.firstElementChild.dispatchEvent(new Event("scroll")); }); }
  // Once the vehicle name scrolls under the header, show it in the header.
  pinObserver?.disconnect();
  const title = out.querySelector(".vh-title");
  if (title) {
    pinObserver = new IntersectionObserver(([x]) => document.body.classList.toggle("car-pinned", !x.isIntersecting && x.boundingClientRect.top < 100),
      { rootMargin: `-${Math.round($(".top").getBoundingClientRect().height)}px 0px 0px 0px` });
    pinObserver.observe(title);
  }
}
let pinObserver;
// One delegated handler for all collapsible headings (click + keyboard)
out.addEventListener("click", (e) => {
  const h = e.target.closest(".card.sec > h2");
  if (h) toggleSection(h.parentElement);
});
out.addEventListener("keydown", (e) => {
  const h = e.target.closest?.(".card.sec > h2");
  if (h && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggleSection(h.parentElement); }
});

function updateGlance() {
  const el = $("#glance");
  if (!el || !curVehicle) return;
  const v = curVehicle, g = glanceData, sum = {};
  const rc = g.recalls;
  if (rc) {
    const urgent = rc.filter((r) => r.parkIt || r.parkOutSide);
    if (urgent.length) sum.recalls = `${urgent[0].parkIt ? "Park-it" : "Park-outside"} recall: ${title(String(urgent[0].Component || "").split(":").pop())}${urgent.length > 1 ? ` (+${urgent.length - 1} more)` : ""}`;
    else if (rc.length) sum.recalls = v.vin ? `Confirm ${rc.length > 1 ? "they're" : "it's"} done for this VIN` : "Check them against the car's VIN";
    else sum.recalls = "None on file for this year and model";
  }
  if (g.maint) {
    const topUp = g.maint.upgrades?.find((u) => u.p === "high" && u.src === "Known issue");
    sum.maint = `Oil every ${g.maint.expert.toLocaleString()} mi${topUp ? `. Known issue: ${topUp.t}` : g.maint.differs ? ` (maker allows ${g.maint.oem.miles.toLocaleString()})` : ""}`;
  }
  if (g.mined?.length) sum.complaints = `Most reported: ${g.mined[0][0].toLowerCase()}, ${g.mined[0][2].toLocaleString()}`;
  const openInv = (g.inv || []).filter((i) => !i.dateClosed || i.dateClosed === "None");
  if (openInv.length) sum.investigations = `Open: ${openInv[0].subject}`;
  else if (g.inv?.length) sum.investigations = "All closed";
  secSum = sum;
  out.querySelectorAll(".card.sec").forEach(syncHeading);
  out.querySelectorAll(".secnav a[data-sec]").forEach((a) => {
    let s2 = a.querySelector(".sum");
    if (!s2) { s2 = document.createElement("span"); s2.className = "sum"; a.querySelector(".lb").after(s2); }
    s2.textContent = sum[a.dataset.sec] || "";
  });
  el.hidden = !g.down;
  el.innerHTML = g.down ? `<p>NHTSA isn't responding right now, so recalls and other safety data may be missing.</p><button class="btn-sec retry" type="button">Try again</button>` : "";
}

function retrySafety() {
  const v = curVehicle;
  if (!v) return;
  for (const k of [...memo.keys()]) if (k.includes("api.nhtsa.gov")) memo.delete(k);
  glanceData.down = false; updateGlance();
  fetchSafety(v, v._model || v.model);
}
out.addEventListener("click", (e) => { if (e.target.closest(".retry")) { e.preventDefault(); retrySafety(); } });
// The VIN split into its parts, like the plate on the dash.
function vinPlate(v) {
  const x = v.vin;
  if (!x || x.length !== 17) return `<div class="vin-mono">${esc(x || "")}</div>`;
  const parts = [[x.slice(0, 3), makeName(v.make) || "Maker"], [x.slice(3, 8), "Model"], [x[8], "Check"], [x[9], String(v.year || "Year")], [x[10], "Plant"], [x.slice(11), "Serial"]];
  return `<div class="vin-plate" role="group" aria-label="VIN ${esc(x)}">${parts.map(([c, l], i) => `<span class="vp${i === 2 && !v.checkOk ? " bad" : ""}"><b>${esc(c)}</b><small>${esc(l)}</small></span>`).join("")}</div>`;
}
function renderVehicle(v) {
  v._seq = ++renderSeq;
  v._req = 0;
  curVehicle = v;
  glanceData = {};
  secSum = {};
  const saved = isSaved(v);
  const r = v.raw;
  $("#vin-form").classList.add("compact");
  document.body.classList.add("has-car");
  document.body.classList.remove("vin-open", "car-pinned");
  $("#top-car b").textContent = vName(v);
  $("#top-car span").textContent = v.trim || "";
  out.innerHTML = `<div class="vlayout"><div class="vrail">
    <div class="card o-head" id="overview">
      <div class="vh-head">
        <div>
          <h2 class="vh-title">${esc(vName(v))}</h2>
          ${[v.trim, v.series].filter(Boolean).length ? `<div class="sub">${esc([...new Set([v.trim, v.series].filter(Boolean))].join(", "))}</div>` : ""}
        </div>
        <div class="vh-actions">
          <button id="save-btn" class="icon-btn${saved ? " on" : ""}" type="button" aria-pressed="${saved}" aria-label="Save to garage" title="Save to garage">${icon("star")}<span>${saved ? "Saved" : "Save"}</span></button>
          <button id="codes-btn" class="icon-btn" type="button" aria-label="Trouble codes" title="Trouble codes">${icon("code")}</button>
        </div>
      </div>
      ${v.vin ? vinPlate(v) : ""}
      ${v.vin && !v.checkOk ? `<p class="hint"><span class="tag warn">Check digit</span>The 9th character doesn't validate. Normal for non-North-American VINs; otherwise re-check for a typo.</p>` : ""}
      ${r?.ErrorCode && !/^0/.test(r.ErrorCode) && v.checkOk ? `<p class="hint">${esc(r.ErrorText)}</p>` : ""}
      <div class="eng-sum" id="eng-sum">${r ? esc(engineSummary(v)) : ""}</div>
      ${r ? `<details class="item"${store.get("specsOpen", false) ? " open" : ""} id="specs-d"><summary><b>Specs & engine details</b></summary><div class="body"><div id="eng-wrap">${engineBlock(v)}</div>${specRows(r, v)}</div></details>` : ""}
    </div>
    <div class="notice" id="glance" role="status" hidden></div>
    <div class="secwrap"><nav class="secnav" aria-label="Sections">${SECTIONS.filter(([id]) => id !== "fuel" || r).map(([id, label]) => `<a href="#" data-sec="${id}"><span class="lb">${label}</span><span class="n"></span></a>`).join("")}</nav></div>
    </div><div class="vmain">
    <div id="model-pick" class="o-pick"></div>
    <div class="seclist">
    <div class="card sec collapsed" id="recalls"><h2>Recalls</h2><div class="loading" role="status">Loading…</div></div>
    <div class="card sec collapsed" id="investigations"><h2>Defect investigations</h2><div class="loading" role="status">Loading…</div></div>
    <div class="card sec collapsed" id="maint"></div>
    <div class="card sec collapsed" id="complaints"><h2>Owner complaints</h2><div class="loading" role="status">Loading…</div></div>
    <div class="card sec collapsed" id="tsbs"><h2>Service bulletins</h2><div class="loading" role="status">Loading…</div></div>
    <div class="card sec collapsed" id="parts"></div>
    ${r ? `<div class="card sec collapsed" id="fuel"><h2>Fuel economy & drivetrain</h2><div class="loading" role="status">Loading…</div></div>` : ""}
    <div class="card sec collapsed" id="ratings"><h2>Crash test ratings</h2><div class="loading" role="status">Loading…</div></div>
    <div class="card sec collapsed" id="notes"></div>
    </div>
    <p class="footer-note">Recalls, bulletins, complaints, investigations and ratings from NHTSA; fuel economy and engine certification data from the EPA. Listed by year/make/model — not proof a recall applies to this exact VIN. Confirm open recalls at <a href="https://www.nhtsa.gov/recalls" target="_blank" rel="noopener">nhtsa.gov/recalls</a> or with the manufacturer.</p>
    </div></div>`;
  $("#save-btn").addEventListener("click", () => { toggleSave(v); syncSaveBtn(v); });
  setCodeVehicle(v);
  $("#specs-d")?.addEventListener("toggle", (e) => store.set("specsOpen", e.target.open));
  bindEngine(v);
  $("#codes-btn").addEventListener("click", () => { setCodeVehicle(v); showTab("codes"); dtcInput.focus(); });
  setupSections();
  if (wide.matches) toggleSection($("#recalls"), true);
  renderNotes(v);
  renderMaint(v);
  updateGlance();
  loadSafetyData(v);
  if (r) {
    loadFuel(v);
    if (!v.epa) epaLookup(v).then((e) => { if (e && !stale(v)) { v.epa = e; renderEngine(v); updateGlance(); } }).catch(() => {});
  }
}

// NHTSA's recall/complaint data often names models differently from the VIN decoder
// (vPIC "Silverado" + series "1500" -> "SILVERADO 1500"), so probe a few spellings
// and keep the ones that return data.
function candidateNames(v) {
  const m = String(v.model || "").trim();
  const extras = [v.series, v.trim, v.raw?.Series2].filter(Boolean).map(String);
  const out = [m];
  for (const x of extras) {
    const num = x.match(/\d{3,4}(HD)?/i)?.[0];
    if (num) out.push(`${m} ${num}`);
    out.push(`${m} ${x}`);
  }
  out.push(m.replace(/\s+(HD|LD)$/i, ""));
  return [...new Set(out.map((x) => x.trim()).filter(Boolean))].slice(0, 6);
}

// Single-word fallbacks, most specific (last) word first: "Golf Alltrack" -> "Alltrack", "Golf".
// Only used when no full-name spelling returns data.
const fallbackNames = (v) => String(v.model || "").split(/[\s-]+/).filter((w) => w.length > 3 && norm(w) !== norm(v.model)).reverse();

async function modelOptions(v) {
  const primary = await modelOptionsFor(v, candidateNames(v));
  if (primary) return primary;
  const fb = fallbackNames(v);
  return (fb.length && (await modelOptionsFor(v, fb))) || [candidateNames(v)[0]];
}
async function modelOptionsFor(v, cands) {
  const recallSets = await Promise.all(cands.map((c) => nhtsaList(`${NHTSA}/recalls/recallsByVehicle?${safetyQ(v, c)}`).catch(() => [])));
  const hits = cands.map((c, i) => [c, recallSets[i].length]).filter(([, n]) => n > 0);
  if (!hits.length) {
    // No recalls under any spelling: use the first spelling that has complaints.
    for (const c of cands) {
      const comp = await nhtsaList(`${NHTSA}/complaints/complaintsByVehicle?${safetyQ(v, c)}`).catch(() => []);
      if (comp.length) return [c];
    }
    return null;
  }
  hits.sort((a, b) => b[1] - a[1] || cands.indexOf(a[0]) - cands.indexOf(b[0]));
  // Drop spellings that return the same recall set as a better one
  const seen = new Set();
  return hits.map(([c]) => c).filter((c) => {
    const sig = recallSets[cands.indexOf(c)].map((r) => r.NHTSACampaignNumber).sort().join();
    if (seen.has(sig)) return false;
    seen.add(sig);
    return true;
  });
}

let renderSeq = 0; // bumps on every vehicle render so late responses for a previous vehicle are ignored
const stale = (v) => v._seq !== renderSeq;

async function loadSafetyData(v) {
  const key = vKey(v);
  const remembered = store.get("model:" + key, null);
  // Revisit: start loading with the remembered NHTSA model name right away.
  if (remembered) fetchSafety(v, remembered);
  let opts;
  try { opts = await modelOptions(v); } catch { opts = [v.model]; }
  if (stale(v)) return;
  let chosen = remembered && opts.includes(remembered) ? remembered : opts[0];
  store.set("model:" + key, chosen);

  const pick = $("#model-pick");
  if (!pick) return;
  if (opts.length > 1) {
    pick.innerHTML = `<div class="card"><div class="small muted">NHTSA files this vehicle under more than one name — tap to switch:</div>
      <div class="chips">${opts.map((o) => `<button class="chip${o === chosen ? " on" : ""}" data-m="${esc(o)}">${esc(o.toUpperCase())}</button>`).join("")}</div></div>`;
    pick.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => {
      store.set("model:" + key, b.dataset.m);
      pick.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === b));
      fetchSafety(v, b.dataset.m);
    }));
  }
  if (chosen !== remembered) fetchSafety(v, chosen);
}

const nhtsaDown = (what, e) => `<p class="error">${e?.status === 0 || e?.status >= 500 ? `NHTSA isn't responding right now, so ${what} couldn't load.` : `Couldn't load ${what} (${esc(e?.message || "error")}).`}</p><button class="btn-sec retry" type="button">Try again</button>`;
async function fetchSafety(v, model) {
  v._model = model;
  glanceData.down = false;
  $("#recalls").innerHTML = `<h2>Recalls</h2><div class="loading" role="status">Loading…</div>`;
  $("#complaints").innerHTML = `<h2>Owner complaints</h2><div class="loading" role="status">Loading…</div>`;
  setCount("recalls", "…"); setCount("complaints", "…");

  // NHTSA can file recalls and complaints for one vehicle under different names
  // (2017 VW: recalls under "GOLF ALLTRACK", complaints under "ALLTRACK"), so each
  // list falls back through the other spellings when the chosen one is empty.
  const names = [...new Set([model, ...candidateNames(v), ...fallbackNames(v)])];
  const firstHit = async (path) => {
    for (const n of names) { const l = await nhtsaList(`${NHTSA}/${path}?${safetyQ(v, n)}`); if (l.length) return l; }
    return [];
  };
  const req = (v._req = (v._req || 0) + 1); // a newer fetchSafety (chip switch) supersedes this one
  const live = () => !stale(v) && v._req === req;
  firstHit("recalls/recallsByVehicle")
    .then((l) => live() && renderRecalls(l))
    .catch((e) => { if (!live()) return; $("#recalls").innerHTML = `<h2>Recalls</h2>${nhtsaDown("recalls", e)}`; setCount("recalls", "–"); glanceData.down = true; updateGlance(); });

  setCount("tsbs", "…");
  nhtsaVehicle(v, model).then((nv) => {
    if (!live()) return;
    renderRatings(nv); renderInvestigations(nv); loadTsbs(v, nv);
  }).catch(() => { if (!live()) return; renderRatings(null); renderInvestigations(null); loadTsbs(v, null); });

  firstHit("complaints/complaintsByVehicle")
    .then((list) => live() && renderComplaints(v, list))
    .catch((e) => { if (!live()) return; $("#complaints").innerHTML = `<h2>Owner complaints</h2>${nhtsaDown("complaints", e)}`; setCount("complaints", "–"); });
}

const fmtDate = (s) => {
  if (!s) return "";
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); // NHTSA recall dates are dd/mm/yyyy
  return m ? `${m[3]}-${m[2]}-${m[1]}` : s;
};

function renderRecalls(list) {
  const el = $("#recalls");
  setCount("recalls", list.length, list.length > 0);
  glanceData.recalls = list; updateGlance();
  if (!list.length) { el.innerHTML = `<h2>Recalls</h2><p class="muted">No recalls listed for this year/make/model.</p>`; return; }
  list.sort((a, b) => fmtDate(b.ReportReceivedDate).localeCompare(fmtDate(a.ReportReceivedDate)));
  el.innerHTML = `<h2>Recalls</h2><ul class="list">${list.map((r) => `
    <li><details class="item"><summary>
      ${r.parkIt ? `<span class="tag bad">Park it</span>` : ""}${r.parkOutSide ? `<span class="tag bad">Park outside</span>` : ""}${r.overTheAirUpdate ? `<span class="tag good">OTA fix</span>` : ""}
      <b>${esc(title(String(r.Component || "").split(":").pop()))}</b>
      <div class="small muted">${esc(title(String(r.Component || "").split(":").slice(0, -1).join(" › ")))}</div>
      <div class="small muted"><span class="mono">${esc(r.NHTSACampaignNumber)}</span> · ${esc(niceDate(fmtDate(r.ReportReceivedDate)))}</div>
    </summary><div class="body">
      <p>${esc(r.Summary)}</p>
      ${r.Consequence ? `<p><b>Risk:</b> ${esc(r.Consequence)}</p>` : ""}
      ${r.Remedy ? `<p><b>Remedy:</b> ${esc(r.Remedy)}</p>` : ""}
      ${r.Notes ? `<p class="small muted">${esc(r.Notes)}</p>` : ""}
    </div></details></li>`).join("")}</ul>`;
}

function renderComplaints(v, list) {
  const el = $("#complaints");
  setCount("complaints", list.length);
  if (!list.length) { el.innerHTML = `<h2>Owner complaints</h2><p class="muted">No complaints filed for this year/make/model.</p>`; return; }

  // Complaints carry a partial VIN (first 11 chars). Match positions 1–8 and 10–11
  // (skipping the check digit) to find same-configuration vehicles.
  const pat = v.vin ? (v.vin.slice(0, 8) + v.vin.slice(9, 11)).toUpperCase() : null;
  const sameConfig = (c) => {
    const cv = String(c.vin || "").toUpperCase();
    return pat && cv.length >= 11 && cv.slice(0, 8) + cv.slice(9, 11) === pat;
  };

  const counts = {};
  for (const c of list) for (const comp of String(c.components || "UNKNOWN").split(",")) {
    const k = comp.trim() || "UNKNOWN";
    counts[k] = (counts[k] || 0) + 1;
  }
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const max = top[0]?.[1] || 1;
  const crashes = list.filter((c) => c.crash).length, fires = list.filter((c) => c.fire).length;
  const same = list.filter(sameConfig);

  const mined = minedParts(list);
  v.mined = mined; v.complaintCount = list.length;
  glanceData.mined = mined; glanceData.complaints = list.length;
  renderMaint(v);
  let filter = null, onlySame = false, shown = 10, part = null;
  const draw = () => {
    let rows = list;
    if (part) { const re = mined.find((m) => m[0] === part)?.[1]; if (re) rows = rows.filter((c) => re.test(c.summary || "")); }
    if (filter) rows = rows.filter((c) => String(c.components || "").split(",").map((s) => s.trim()).includes(filter));
    if (onlySame) rows = rows.filter(sameConfig);
    rows = [...rows].sort((a, b) => new Date(b.dateComplaintFiled) - new Date(a.dateComplaintFiled));
    $("#c-list").innerHTML = rows.slice(0, shown).map((c) => `
      <li><details class="item"><summary>
        ${c.crash ? `<span class="tag bad">Crash</span>` : ""}${c.fire ? `<span class="tag bad">Fire</span>` : ""}${sameConfig(c) ? `<span class="tag good">Same config</span>` : ""}
        <b>${esc(title(c.components))}</b>
        <div class="small muted">${esc(niceDate(c.dateComplaintFiled))}${c.odiNumber ? ` · <span class="mono">ODI ${esc(c.odiNumber)}</span>` : ""}</div>
      </summary><div class="body"><p style="white-space:pre-wrap">${esc(c.summary)}</p></div></details></li>`).join("")
      || `<li class="muted">Nothing matches.</li>`;
    $("#c-more").style.display = rows.length > shown ? "" : "none";
    $("#c-more").textContent = `Show more (${rows.length - shown} left)`;
    el.querySelectorAll(".comp").forEach((b) => b.classList.toggle("on", b.dataset.c === filter));
    el.querySelectorAll(".part").forEach((b) => b.classList.toggle("on", b.dataset.p === part));
    $("#c-count").textContent = filter || part || onlySame ? `Showing ${rows.length} of ${list.length}` : "";
  };

  el.innerHTML = `<h2>Owner complaints</h2>
    <p class="small muted">${list.length} filed${crashes ? ` · ${crashes} crash` : ""}${fires ? ` · ${fires} fire` : ""}${pat ? ` · ${same.length} from same-config VINs` : ""}. </p>
    ${mined.length ? `<h3>Most-mentioned problems</h3><p class="small muted" style="margin:0 0 4px">Counted from the complaint text. Tap to read them.</p>
      <div class="chips">${mined.map(([k, , n]) => `<button class="chip part" data-p="${esc(k)}">${esc(k)} <b>${n}</b></button>`).join("")}</div><h3>By system</h3>` : ""}
    <div>${top.map(([k, n]) => `<button class="comp bar chip" data-c="${esc(k)}" style="display:grid;width:100%;border-radius:10px;margin:4px 0;text-align:left">
      <span>${esc(title(k))}</span><b>${n}</b><div class="track"><div class="fill" style="width:${(n / max) * 100}%"></div></div></button>`).join("")}</div>
    ${pat && same.length ? `<label class="small same-cfg"><input type="checkbox" id="c-same"> Only same-configuration VINs</label>` : ""}
    <div class="small muted" id="c-count" style="margin-top:8px"></div>
    <ul class="list" id="c-list" style="margin-top:4px"></ul>
    <button class="link" id="c-more"></button>`;
  el.querySelectorAll(".part").forEach((b) => b.addEventListener("click", () => { part = part === b.dataset.p ? null : b.dataset.p; shown = 10; draw(); }));
  el.querySelectorAll(".comp").forEach((b) => b.addEventListener("click", () => { filter = filter === b.dataset.c ? null : b.dataset.c; shown = 10; draw(); }));
  $("#c-same")?.addEventListener("change", (e) => { onlySame = e.target.checked; shown = 10; draw(); });
  $("#c-more").addEventListener("click", () => { shown += 20; draw(); });
  draw();
}

// ---------- EPA certification: OEM engine code from the emissions test group ----------
// data/epa/<year>.json rows: [testGroup, make, model, displ, hp, cyl, engineCode, trans, gears, drive]
function epaEngineCode(make, raw) {
  const m = norm(make), s = String(raw || "").toUpperCase().trim();
  if (/^(VOLKSWAGEN|AUDI|PORSCHE|BENTLEY|LAMBORGHINI|BUGATTI)$/.test(m)) return (s.match(/^([A-Z]{3,4})(?:-|$)/) || [])[1] || null;
  if (/^(HYUNDAI|KIA|GENESIS)$/.test(m)) return (s.match(/^(G\d[A-Z]{2})/) || [])[1] || null;
  if (/^(BMW|MINI|ROLLSROYCE)$/.test(m)) { for (const t of s.split(/[-\s]/)) { const x = t.match(/^([NBS]\d{2}[A-Z]?)/); if (x) return x[1]; } return null; }
  if (m.startsWith("MERCEDES") || m === "SMART") return (s.match(/^(M\d{3})/) || [])[1] || null;
  if (m === "FERRARI") { const x = s.match(/^F ?(\d{3})/); return x ? "F" + x[1] : null; }
  return null;
}
const testGroupOf = (r) => (String(r?.OtherEngineInfo || "").match(/Test Group:\s*([A-Z0-9.]+)/i) || [])[1]?.toUpperCase() || "";

async function epaLookup(v) {
  const r = v.raw;
  if (!r) return null;
  const rows = await getJSON(`data/epa/${v.year}.json`).catch(() => null);
  if (!rows) return null;
  const tg = testGroupOf(r);
  const mk = norm(v.make), md = norm(v.model), disp = +r.DisplacementL || 0;
  const sameMake = (x) => { const n = norm(x[1]); return n === mk || (mk.startsWith("MERCEDES") && n.startsWith("MERCEDES")); };
  const modelMatch = (x) => { const n = norm(x[2]).replace(/^(AUDI|VOLKSWAGEN|VW)/, ""); return n.includes(md) || (md.includes(n) && n.length > 2); };
  let src = "tg";
  let pool = tg ? rows.filter((x) => x[0] === tg) : [];
  const exact = pool.filter((x) => sameMake(x) && modelMatch(x));
  if (exact.length) pool = exact;
  else if (pool.length) pool = pool.filter(sameMake).length ? pool.filter(sameMake) : pool;
  if (!pool.length) {
    src = "model";
    pool = rows.filter((x) => sameMake(x) && modelMatch(x) && (!disp || Math.abs((x[3] || 0) - disp) < 0.15));
  }
  if (!pool.length) return null;
  const ts = String(r.TransmissionStyle || "");
  if (/manual/i.test(ts)) { const p = pool.filter((x) => /^manual/i.test(x[7])); if (p.length) pool = p; }
  else if (ts) { const p = pool.filter((x) => !/^manual/i.test(x[7])); if (p.length) pool = p; }
  let codes = [...new Set(pool.map((x) => epaEngineCode(v.make, x[6])).filter(Boolean))];
  if (codes.some((c) => c.length === 4)) codes = codes.filter((c) => c.length !== 3 || /^(PORSCHE|BENTLEY|LAMBORGHINI)$/.test(mk));
  const configs = [...new Map(pool.map((x) => [`${x[4]}|${x[7]}|${x[8]}|${x[9]}`, x])).values()];
  return { src, tg, codes, configs };
}

// ---------- fueleconomy.gov ----------
function loadFuel(v) {
  const el = $("#fuel");
  if (el?.querySelector(".retry-fuel")) {
    for (const k of [...memo.keys()]) if (k.includes("fueleconomy.gov")) memo.delete(k);
    el.innerHTML = `<h2>Fuel economy & drivetrain</h2><div class="loading" role="status">Loading…</div>`;
  }
  fuelLookup(v).then((f) => !stale(v) && renderFuel(v, f)).catch((e) => !stale(v) && renderFuel(v, null, e.status >= 400 && e.status < 500 ? null : e));
}
const FE = "https://www.fueleconomy.gov/ws/rest/vehicle";
const asList = (x) => (Array.isArray(x) ? x : x ? [x] : []);
async function fuelLookup(v) {
  const r = v.raw || {};
  const models = asList((await getJSON(`${FE}/menu/model?year=${v.year}&make=${encodeURIComponent(title(v.make))}`))?.menuItem).map((m) => m.value);
  const first = norm(String(v.model).split(/[\s-]/)[0]);
  const md = norm(v.model);
  let cands = models.filter((m) => norm(m).startsWith(md));
  if (!cands.length) cands = models.filter((m) => norm(m).startsWith(first));
  const awd = /4WD|AWD|4X4|ALL/i.test(r.DriveType || "");
  if (r.DriveType) {
    const byDrive = cands.filter((m) => (/4WD|AWD|4X4/i.test(m) ? awd : /2WD|FWD|RWD/i.test(m) ? !awd : true));
    if (byDrive.length) cands = byDrive;
  }
  cands = cands.slice(0, 5);
  if (!cands.length) return null;
  // Keep the first fetch failure: if every request fails, fueleconomy.gov is down,
  // which is not the same as "no listing for this car".
  let failed = null;
  const soft = (p, d) => p.catch((e) => { failed = failed || e; return d; });
  const optLists = await Promise.all(cands.map((m) => soft(getJSON(`${FE}/menu/options?year=${v.year}&make=${encodeURIComponent(title(v.make))}&model=${encodeURIComponent(m)}`).then((d) => asList(d?.menuItem)), [])));
  let opts = optLists.flat();
  if (!opts.length && failed) throw failed;
  const disp = +r.DisplacementL || 0, cyl = +r.EngineCylinders || 0;
  if (disp) { const o = opts.filter((x) => { const m = x.text.match(/([\d.]+) L/); return !m || Math.abs(+m[1] - disp) < 0.15; }); if (o.length) opts = o; }
  if (cyl) { const o = opts.filter((x) => { const m = x.text.match(/(\d+) cyl/); return !m || +m[1] === cyl; }); if (o.length) opts = o; }
  if (/manual/i.test(r.TransmissionStyle || "")) { const o = opts.filter((x) => /^Man/i.test(x.text)); if (o.length) opts = o; }
  else if (r.TransmissionStyle) { const o = opts.filter((x) => !/^Man/i.test(x.text)); if (o.length) opts = o; }
  const spd = +r.TransmissionSpeeds || 0;
  if (spd) { const o = opts.filter((x) => new RegExp(`(\\D|^)${spd}(-spd|\\))`).test(x.text)); if (o.length) opts = o; }
  opts = opts.slice(0, 8);
  const details = (await Promise.all(opts.map((o) => soft(getJSON(`${FE}/${o.value}`), null)))).filter(Boolean);
  if (!details.length) { if (failed) throw failed; return null; }
  const tg = testGroupOf(r);
  const byTg = details.filter((d) => asList(d.emissionsList?.emissionsInfo).some((e) => String(e.efid).toUpperCase() === tg));
  const pick = (byTg.length ? byTg : details)[0];
  return { best: pick, others: details.length - 1, exact: byTg.length > 0 };
}

function renderFuel(v, f, err) {
  const el = $("#fuel");
  if (!el) return;
  if (err) {
    el.innerHTML = `<h2>Fuel economy & drivetrain</h2><p class="error">fueleconomy.gov isn't responding right now (it may be down for maintenance), so fuel economy couldn't load.</p><button class="btn-sec retry-fuel" type="button">Try again</button>`;
    el.querySelector(".retry-fuel").addEventListener("click", (e) => { e.preventDefault(); loadFuel(v); });
    return;
  }
  if (!f) { el.innerHTML = `<h2>Fuel economy & drivetrain</h2><p class="small muted">No EPA fuel economy listing matched this vehicle.</p>`; return; }
  const d = f.best;
  const desc = String(d.eng_dscr || "").split(";").map((s) => s.trim()).filter(Boolean);
  const DESC = { SIDI: "Direct injection", PZEV: "PZEV emissions", FFV: "Flex fuel", HEV: "Hybrid", PHEV: "Plug-in hybrid", TURBO: "Turbo", "S-CHARGE": "Supercharged", GUZZLER: "Gas guzzler tax", "CA model": "California model", SS: "Stop-start", CYL_DEACT: "Cylinder deactivation" };
  const feat = [
    d.tCharger === "T" && "Turbo", d.sCharger === "S" && "Supercharged",
    ...desc.map((x) => DESC[x] || x),
    d.startStop === "Y" && "Auto stop-start",
    d.cylDeact === "Y" && "Cylinder deactivation",
  ].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i);
  const isEV = d.atvType === "EV";
  el.innerHTML = `<h2>Fuel economy & drivetrain</h2>
    <div class="mpg">
      ${isEV
        ? `<div><b>${esc(d.comb08)}</b><span>MPGe comb</span></div><div><b>${esc(d.range || "–")}</b><span>mi range</span></div>`
        : `<div><b>${esc(d.city08)}</b><span>city</span></div><div><b>${esc(d.highway08)}</b><span>hwy</span></div><div><b>${esc(d.comb08)}</b><span>combined</span></div>`}
    </div>
    <dl class="specs">
      <dt>Transmission</dt><dd>${esc(d.trany)}</dd>
      <dt>Drive</dt><dd>${esc(d.drive)}</dd>
      <dt>Fuel</dt><dd>${esc(d.fuelType1 || d.fuelType)}${/premium/i.test(d.fuelType || "") ? ` <span class="tag warn">Premium</span>` : ""}</dd>
      ${feat.length ? `<dt>Features</dt><dd>${esc(feat.join(" · "))}</dd>` : ""}
      ${d.VClass ? `<dt>EPA class</dt><dd>${esc(d.VClass)}</dd>` : ""}
    </dl>
    <p class="small muted" style="margin:8px 0 0">${f.exact ? "Matched by this VIN's emissions test group." : "Closest EPA listing for this year/model/engine."}${f.others ? ` ${f.others} other configuration${f.others > 1 ? "s" : ""} listed.` : ""} <a href="https://www.fueleconomy.gov/feg/noframes/${esc(d.id)}.shtml" target="_blank" rel="noopener">fueleconomy.gov ›</a></p>`;
}

// ---------- NHTSA vehicle record: TSBs, investigations, crash ratings ----------
async function nhtsaVehicle(v, model) {
  const names = [...new Set([model, ...candidateNames(v), ...fallbackNames(v)])];
  for (const n of names) {
    const url = `${NHTSA}/vehicles/byYmmt?modelYear=${v.year}&make=${encodeURIComponent(v.make)}&model=${encodeURIComponent(n)}&productDetail=all&data=crashtestratings,investigations`;
    const d = await getJSON(url).catch(() => null);
    if (d?.results?.length) return { model: n, vehicles: d.results };
  }
  return null;
}
const stripHtml = (h) => { const t = document.createElement("div"); t.innerHTML = String(h || "").replace(/<\/p>/gi, "\n\n").replace(/<br\s*\/?>/gi, "\n"); return t.textContent.replace(/ /g, " ").replace(/\n{3,}/g, "\n\n").trim(); };

function renderRatings(nv) {
  const el = $("#ratings");
  const rated = nv?.vehicles.filter((x) => x.safetyRatings?.crashTestRatings?.length) || [];
  if (!rated.length) { el.dataset.rst = ""; el.innerHTML = `<h2>Crash test ratings</h2><p class="small muted">Not rated by NHTSA for this year/model.</p>`; return; }
  const LABEL = { overall: "Overall", frontOverall: "Frontal", sideOverall: "Side", rolloverOverall: "Rollover" };
  const stars = (n) => (/^\d$/.test(n) ? `<span class="stars" aria-label="${n} stars">${"★".repeat(+n)}<span class="off">${"★".repeat(5 - +n)}</span></span>` : `<span class="muted small">${esc(n || "Not rated")}</span>`);
  const overall = rated.map((x) => (x.safetyRatings.crashTestRatings.find((r) => r.type === "overall")?.ratings || []).find((r) => r.position === "overall")?.rating).filter((r) => /^\d$/.test(r)).map(Number);
  el.dataset.rst = !overall.length ? "" : Math.min(...overall) >= 5 ? "good" : Math.min(...overall) <= 3 ? "warn" : "";
  el.innerHTML = `<h2>Crash test ratings</h2>${rated.slice(0, 4).map((x) => {
    const g = x.safetyRatings.crashTestRatings.find((r) => r.type === "overall") || x.safetyRatings.crashTestRatings[0];
    const rs = (g.ratings || []).filter((r) => LABEL[r.position]);
    return `<div class="rating-row"><div class="small muted">${esc([x.trim, x.series].filter(Boolean).join(" "))}</div>
      <dl class="specs" style="margin-top:4px">${rs.map((r) => `<dt>${LABEL[r.position]}</dt><dd>${stars(r.rating)}</dd>`).join("")}</dl></div>`;
  }).join("")}${rated.length > 4 ? `<p class="small muted">${rated.length - 4} more body styles rated.</p>` : ""}`;
}

function renderInvestigations(nv) {
  const el = $("#investigations");
  const seen = new Set();
  const inv = (nv?.vehicles || []).flatMap((x) => x.safetyIssues?.investigations || []).filter((i) => !seen.has(i.nhtsaActionNumber) && seen.add(i.nhtsaActionNumber));
  setCount("investigations", inv.length, inv.some((i) => !i.dateClosed || i.dateClosed === "None"));
  glanceData.inv = inv; updateGlance();
  if (!inv.length) { el.innerHTML = `<h2>Defect investigations</h2><p class="small muted">No NHTSA defect investigations list this vehicle.</p>`; return; }
  const TYPE = { PE: "Preliminary evaluation", EA: "Engineering analysis", RQ: "Recall query", DP: "Defect petition", AQ: "Audit query", RP: "Recall petition" };
  inv.sort((a, b) => String(b.dateOpened).localeCompare(String(a.dateOpened)));
  el.innerHTML = `<h2>Defect investigations</h2><ul class="list">${inv.map((i) => {
    const open = !i.dateClosed || i.dateClosed === "None";
    return `<li><details class="item"><summary>
      <span class="tag ${open ? "bad" : ""}">${open ? "Open" : "Closed"}</span><b>${esc(i.subject)}</b>
      <div class="small muted"><span class="mono">${esc(i.nhtsaActionNumber)}</span> · ${esc(TYPE[i.type] || i.type || "")} · opened ${esc(niceDate(i.dateOpened))}${!open ? `, closed ${esc(niceDate(i.dateClosed))}` : ""}</div>
    </summary><div class="body"><p style="white-space:pre-wrap">${esc(stripHtml(i.summary))}</p></div></details></li>`;
  }).join("")}</ul>`;
}

const tsbUrl = (v, model) => `${NHTSA}/vehicles/byYmmt?modelYear=${v.year}&make=${encodeURIComponent(v.make)}&model=${encodeURIComponent(model)}&productDetail=all&data=manufacturercommunications&max=1`;
const clip = (s, n) => { s = String(s || ""); return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s; };
async function loadTsbs(v, nv) {
  const el = $("#tsbs");
  const total = Math.max(0, ...(nv?.vehicles || []).map((x) => x.manufacturerCommunicationsCount || 0));
  setCount("tsbs", nv ? total : "–");
  if (!nv || !total) { el.innerHTML = `<h2>Service bulletins (TSBs)</h2><p class="small muted">No manufacturer communications on file with NHTSA.</p>`; return; }
  el.innerHTML = `<h2>Service bulletins (TSBs)</h2><div class="loading">Loading ${total} bulletins…</div>`;
  const url = tsbUrl(v, nv.model);
  let list;
  try { list = (await getJSON(url)).results?.[0]?.safetyIssues?.manufacturerCommunications || []; }
  catch (e) { el.innerHTML = `<h2>Service bulletins (TSBs)</h2><p class="error">Couldn't load bulletins (${esc(e.message)}).</p>`; return; }
  if (!$("#tsbs") || stale(v)) return;
  list.sort((a, b) => String(b.communicationDate).localeCompare(String(a.communicationDate)));
  const comps = {};
  for (const m of list) for (const c of m.components || []) comps[c.name] = (comps[c.name] || 0) + 1;
  const top = Object.entries(comps).sort((a, b) => b[1] - a[1]).slice(0, 10);
  let filter = null, q = "", shown = 10;
  const draw = () => {
    let rows = list;
    if (filter) rows = rows.filter((m) => (m.components || []).some((c) => c.name === filter));
    if (q) { const words = q.toLowerCase().split(/\s+/).filter(Boolean); rows = rows.filter((m) => { const s = `${m.summary} ${m.subject || ""} ${m.manufacturerCommunicationNumber}`.toLowerCase(); return words.every((w) => s.includes(w)); }); }
    $("#t-count").textContent = `${rows.length} of ${list.length}`;
    $("#t-list").innerHTML = rows.slice(0, shown).map((m) => {
      const s = String(m.summary || m.subject || "");
      const head = clip(s, 150);
      return `<li><details class="item tsb" data-id="${esc(m.nhtsaIdNumber)}"><summary>
        <b class="small" style="font-weight:600">${esc(head)}</b>
        <div class="small muted"><span class="mono">${esc(m.manufacturerCommunicationNumber || "")}</span> · ${esc(niceDate(m.communicationDate))}${m.components?.[0] ? ` · ${esc(title(m.components[0].name))}` : ""}</div>
      </summary><div class="body"><p style="white-space:pre-wrap">${esc(s)}</p><div class="docs small muted">Loading documents…</div></div></details></li>`;
    }).join("") || `<li class="muted">Nothing matches.</li>`;
    $("#t-more").style.display = rows.length > shown ? "" : "none";
    $("#t-more").textContent = `Show more (${rows.length - shown} left)`;
    el.querySelectorAll(".tcomp").forEach((b) => b.classList.toggle("on", b.dataset.c === filter));
    el.querySelectorAll("details.tsb").forEach((d) => d.addEventListener("toggle", () => d.open && loadDocs(d), { once: true }));
  };
  el.innerHTML = `<h2>Service bulletins (TSBs)</h2>
    <p class="small muted">Manufacturer bulletins, tech tips and service campaigns filed with NHTSA. Tap one for the PDF.</p>
    <input id="t-q" type="search" placeholder="Search bulletins (e.g. oil, P0420, noise)" autocorrect="off" enterkeyhint="search">
    <div class="chips" style="margin-top:8px">${top.map(([k, n]) => `<button class="chip tcomp" data-c="${esc(k)}">${esc(title(k))} <span class="muted">${n}</span></button>`).join("")}</div>
    <div class="small muted" id="t-count"></div>
    <ul class="list" id="t-list"></ul>
    <button class="link" id="t-more"></button>`;
  el.querySelectorAll(".tcomp").forEach((b) => b.addEventListener("click", () => { filter = filter === b.dataset.c ? null : b.dataset.c; shown = 10; draw(); }));
  let tmr;
  $("#t-q").addEventListener("input", (e) => { clearTimeout(tmr); tmr = setTimeout(() => { q = e.target.value.trim(); shown = 10; draw(); }, 200); });
  $("#t-more").addEventListener("click", () => { shown += 20; draw(); });
  draw();
}
async function loadDocs(det) {
  const box = det.querySelector(".docs");
  try {
    const d = await getJSON(`${NHTSA}/safetyIssues/byNhtsaId?nhtsaId=${encodeURIComponent(det.dataset.id)}&filter=issueType&filterValue=manufacturerCommunications`);
    const m = d.results?.[0]?.manufacturerCommunications?.[0];
    const docs = m?.associatedDocuments || [];
    const prods = (m?.associatedProducts || []).filter((p) => p.type === "Vehicle");
    box.innerHTML = (docs.length
      ? docs.map((x, i) => `<a class="doc-link" href="${esc(x.url)}" target="_blank" rel="noopener">📄 ${esc(x.summary || "Document")}${docs.length > 1 ? ` ${i + 1}` : ""} (PDF)</a>`).join("")
      : "No document attached.")
      + (prods.length ? `<div style="margin-top:6px">Applies to: ${esc([...new Set(prods.map((p) => `${p.productYear} ${title(p.productModel)}`))].slice(0, 12).join(", "))}${prods.length > 12 ? "…" : ""}</div>` : "");
  } catch { box.textContent = "Couldn't load documents."; }
}

// ---------- common failures mined from complaint text ----------
const PARTS = [
  ["Transmission", /\btransmission|\btrans\b|gear ?box|\bshift(ing|s|ed)?\b|\bcvt\b/i], ["Torque converter", /torque converter/i], ["Clutch", /\bclutch/i],
  ["Engine stall", /\bstall(s|ed|ing)?\b|shut(s)? off while|engine (died|shut down)/i], ["Hesitation / power loss", /hesitat|loss of power|lost power|reduced power|limp mode|power loss/i],
  ["Misfire / rough idle", /misfir|rough idle|runs rough|shak(es|ing) at idle/i], ["Check engine light", /check engine|\bcel\b|\bmil\b|engine light/i],
  ["Oil consumption / leak", /oil (consumption|leak|burn)|burn(s|ing)? oil|low oil|oil level/i], ["Coolant leak / overheating", /coolant|overheat|antifreeze/i],
  ["Water pump", /water pump/i], ["Thermostat", /thermostat/i], ["Head gasket", /head gasket/i], ["Timing chain / belt", /timing (chain|belt)|tensioner/i],
  ["Turbo", /turbo/i], ["Fuel pump", /fuel pump/i], ["Fuel injectors", /injector/i], ["Fuel leak / smell", /fuel (leak|smell|odor)|smell(s)? (of )?gas|gas (smell|odor)/i],
  ["Ignition coils / plugs", /ignition coil|coil pack|spark plug/i], ["Catalytic converter", /catalytic|\bcat(alyst)? converter/i], ["EVAP / purge", /\bevap\b|purge valve|charcoal canister/i],
  ["Battery / drain", /battery|parasitic|drain/i], ["Alternator", /alternator/i], ["Starter / no-start", /\bstarter\b|won'?t start|no[- ]start|would not start|did not start/i],
  ["Infotainment / screen", /infotainment|touch ?screen|display (screen|unit)|radio|head unit|carplay|android auto|navigation/i], ["Backup camera", /backup camera|rear ?view camera|rear camera/i],
  ["Bluetooth / phone", /bluetooth/i], ["Instrument cluster", /instrument (cluster|panel)|gauge cluster|dash(board)? (lights|went)/i], ["Wiring / electrical short", /wiring|harness|short circuit|electrical (problem|issue|failure)/i],
  ["Key fob / push start", /key ?fob|push[- ]button start|keyless/i], ["Door locks / latches", /door lock|door latch|lock actuator/i], ["Power windows", /window (regulator|motor)|power window/i],
  ["Sunroof", /sun ?roof|moon ?roof|panoramic/i], ["Headlights", /headlight|head lamp|headlamp/i], ["Airbags", /air ?bag/i], ["Seat belts", /seat ?belt/i],
  ["Auto emergency braking", /(automatic )?emergency brak|collision mitigation|phantom brak|aeb|brakes? (applied|engaged) (by )?(itself|on (its|their) own)/i],
  ["Lane keep / steering assist", /lane (keep|assist|departure)/i], ["Adaptive cruise", /adaptive cruise|cruise control/i],
  ["Brake pedal / booster", /brake pedal|brake booster|vacuum pump|hard pedal|pedal (went|goes) to the floor/i], ["ABS", /\babs\b|anti-?lock/i],
  ["Brake pads / rotors", /brake pads?|rotors?\b|calipers?/i], ["Parking brake", /parking brake|e-?brake|emergency brake/i],
  ["Steering", /steering (wheel|rack|column|assist|failure|loss)|power steering|loss of steering|hard to steer/i], ["Suspension", /strut|shock absorber|control arm|ball joint|tie rod|sway bar|spring/i],
  ["Wheel bearing / hub", /wheel bearing|hub (bearing|assembly)/i], ["Axle / driveshaft", /\baxle|cv joint|drive ?shaft/i], ["4WD / AWD / transfer case", /transfer case|4wd|4x4|awd|all wheel drive|differential/i],
  ["A/C & heat", /\ba\/?c\b|air condition|compressor|heater|blower|hvac|defrost/i], ["Tires", /\btires?\b|sidewall|tread/i], ["TPMS", /tpms|tire pressure (sensor|light|monitor)/i],
  ["Rust / corrosion", /\brust|corrosion|corroded/i], ["Windshield / glass", /windshield|glass (crack|shatter)/i], ["Wipers", /wiper/i], ["Seats", /\bseats?\b(?! ?belt)/i],
  ["Paint / trim", /\bpaint\b|peeling|trim piece/i], ["Water leak", /water leak|leaks water|water (inside|in the car|on the floor)/i], ["Hood / tailgate latch", /hood latch|tailgate|liftgate|trunk latch/i],
];
function minedParts(list) {
  const counts = PARTS.map(([name, re]) => [name, re, list.reduce((n, c) => n + (re.test(c.summary || "") ? 1 : 0), 0)]);
  const min = Math.max(3, Math.round(list.length * 0.01));
  return counts.filter((x) => x[2] >= min).sort((a, b) => b[2] - a[2]).slice(0, 12);
}

// ---------- maintenance: oil schedule + preventive upgrades ----------
function maintCtx(v) {
  const r = v.raw || {};
  const e = v.raw ? engineInfo(v.raw, makeGroup(v.make)) : null;
  const family = e?.family || "";
  const em = String(r.EngineModel || ""), other = String(r.OtherEngineInfo || "");
  const turbo = r.Turbo === "Yes" || /TSI|TFSI|turbo|ecoboost|T-GDI|\bTDI\b|twin-turbo|biturbo/i.test(`${em} ${other} ${family}`);
  const portAndDi = /port\/direct|port \+ direct/i.test(`${other} ${family}`) || /EcoBoost V6 Gen 2|Coyote V8 Gen [34]|A25A|M20A|2GR-FKS|V35A|T24A|EA888 Gen 3/.test(family);
  const di = portAndDi || /direct|\bDI\b|GDI|TSI|TFSI|FSI|EcoBoost|EcoTec3|Skyactiv|Earth Dreams|L15B|K20C|FA20DIT|FA24|N20|N55|N63|B58|B46|B48|M274|M264|VQ35DD|VR30|Ecotec turbo|Gen V small-block/i.test(`${em} ${other} ${family}`);
  const cylDeact = /AFM|Dynamic Fuel|EcoTec3 V8|Gen V small-block|Vortec Gen IV|VCM|MDS|Hemi/i.test(family);
  return {
    group: makeGroup(v.make), make: v.make, family, year: v.year, turbo, di, portAndDi, cylDeact,
    diesel: /diesel/i.test(r.FuelTypePrimary || ""), trans: String(r.TransmissionStyle || ""), gears: r.TransmissionSpeeds,
    mined: v.mined || [], complaints: v.complaintCount || 0,
  };
}
function renderMaint(v) {
  const el = $("#maint");
  if (!el) return;
  if (!v.raw) { glanceData.maint = null; el.innerHTML = `<h2>Maintenance & prevention</h2><p class="small muted">Look up by VIN to get an engine-specific oil schedule and preventive upgrades.</p>`; queueMicrotask(() => renderParts(v)); return; }
  const m = maintenancePlan(maintCtx(v));
  const mi = (n) => (n ? `${n.toLocaleString()} mi` : "—");
  glanceData.maint = m; updateGlance();
  queueMicrotask(() => renderParts(v));
  el.innerHTML = `<h2>Maintenance & prevention</h2><div>
    <h3 style="margin-top:4px">Oil change interval</h3>
    <div class="oil-grid">
      <div class="oil-box"><div class="lbl">Manufacturer</div><b>${m.oem.miles ? `up to ${mi(m.oem.miles)}` : "See manual"}</b><div class="small muted">${esc(m.oem.text)}</div></div>
      <div class="oil-box ${m.differs ? "diff" : ""}"><div class="lbl">Expert consensus</div><b>${m.expert ? `every ${mi(m.expert)}` : "Follow OEM"}</b><div class="small muted">${m.differs ? "Shorter than the manufacturer's interval" : "Same as the manufacturer's interval"}</div></div>
    </div>
    <p class="small" style="margin:8px 0 4px"><b>Oil:</b> ${esc(m.oem.oil)}</p>
    <div class="small"><b>${m.differs ? "Why experts go shorter" : "Notes"}:</b><ul class="why">${m.reasons.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
    <p class="small muted" style="margin:4px 0 0">Severe service (towing, short trips in the cold, lots of idling, dust) — use the severe schedule, typically about half the normal interval. <button class="link small" id="oil-tsb" type="button">Search TSBs for "oil" ›</button></p>
    <h3>Preventive upgrades & services</h3>
    <ul class="list ups">${m.upgrades.map((u) => `<li><details class="item"><summary>
        <span class="tag ${PRIORITY[u.p][0]}">${PRIORITY[u.p][1]}</span><b>${esc(u.t)}</b>
        <div class="small muted">${esc(u.src)}</div></summary>
        <div class="body"><p><b>Why:</b> ${esc(u.why)}</p><p><b>When:</b> ${esc(u.when)}</p></div></details></li>`).join("")}</ul>
    <p class="small muted" style="margin:8px 0 0">${m.family ? `Matched on engine family: ${esc(m.family)}. ` : ""}Manufacturer intervals are typical US schedules for the brand — confirm in the owner's manual or oil-life monitor. Expert recommendations reflect independent-shop consensus and are general guidance, not a warranty requirement.</p>
  </div>`;
  $("#oil-tsb").addEventListener("click", () => {
    const q = $("#t-q");
    if (!q) return;
    q.value = "oil"; q.dispatchEvent(new Event("input"));
    openSection("tsbs");
  });
}

// ---------- parts & donor vehicles ----------
function partsCtx(v) {
  const r = v.raw || {};
  const g = makeGroup(v.make);
  const e = v.raw ? engineInfo(v.raw, g) : null;
  const confirmed = store.get("engcode:" + vKey(v), "");
  const codes = [...new Set([confirmed, ...(v.epa?.codes || []), ...((e?.codes || []).filter((c) => c.src === "vin").map((c) => c.code))].filter(Boolean))];
  const hp = +r.EngineHP || +(v.epa?.configs?.[0]?.[4]) || 0;
  return {
    year: v.year, make: v.make, model: v.model,
    group: /^(VW|AUDI)$/.test(g) ? "VWAG" : g || norm(v.make),
    liters: +r.DisplacementL || 0, cyl: +r.EngineCylinders || 0, hp, codes,
  };
}
const money = (x) => `$${(+x).toFixed(2)}`;
function renderParts(v) {
  const el = $("#parts");
  if (!el || stale(v)) return;
  const ctx = partsCtx(v);
  const texts = [...(glanceData.maint?.upgrades || []).map((u) => u.t), ...(v.mined || []).slice(0, 8).map((m) => m[0])];
  let sugg = suggestedParts(texts);
  if (/manual/i.test(v.raw?.TransmissionStyle || "")) sugg = sugg.map((p) => (p.id === "auto" ? PART_CATALOG.find((q) => q.id === "manual") : p));
  const sel = store.get("part:" + vKey(v), "");
  const cats = [...new Set(PART_CATALOG.map((p) => p.cat))];
  el.innerHTML = `<h2>Parts & donors</h2><div>
    <p class="small muted" style="margin:0 0 8px">Pick a part to see which cars share it, what a self-serve yard charges, and where to compare prices.</p>
    ${sugg.length ? `<div class="lbl">Suggested for this car</div><div class="chips">${sugg.map((p) => `<button class="chip pchip${p.id === sel ? " on" : ""}" data-p="${p.id}">${esc(p.label)}</button>`).join("")}</div>` : ""}
    <label for="part-sel" style="margin-top:8px">Part</label>
    <select id="part-sel"><option value="">Choose a part…</option>${cats.map((c) => `<optgroup label="${esc(c)}">${PART_CATALOG.filter((p) => p.cat === c).map((p) => `<option value="${p.id}"${p.id === sel ? " selected" : ""}>${esc(p.label)}</option>`).join("")}</optgroup>`).join("")}</select>
    <div id="part-out"></div></div>`;
  const pick = (id) => { store.set("part:" + vKey(v), id); el.querySelectorAll(".pchip").forEach((b) => b.classList.toggle("on", b.dataset.p === id)); $("#part-sel").value = id; showPart(v, ctx, id); };
  el.querySelectorAll(".pchip").forEach((b) => b.addEventListener("click", () => pick(b.dataset.p)));
  $("#part-sel").addEventListener("change", (e) => pick(e.target.value));
  if (sel) showPart(v, ctx, sel);
}
async function showPart(v, ctx, id) {
  const outEl = $("#part-out");
  const part = PART_CATALOG.find((p) => p.id === id);
  if (!outEl) return;
  if (!part) { outEl.innerHTML = ""; return; }
  const [codes, engines] = await Promise.all([getJSON("data/donors/codes.json").catch(() => ({})), getJSON("data/donors/engines.json").catch(() => ({}))]);
  if (stale(v) || $("#part-sel")?.value !== id) return;
  const groups = donorGroups(ctx, part, { codes, engines });
  const links = partLinks(ctx, part);
  const conf = { high: ["good", "Strong match"], med: ["warn", "Likely — verify"] };
  const donorText = groups.flatMap((g) => g.rows.map((r) => `${r.name} (${r.years})`)).join("\n");
  outEl.innerHTML = `
    <h3 style="margin-top:14px">${esc(part.label)} <span class="small muted" style="font-weight:500">for ${esc(vName(v))}</span></h3>
    <div class="price-grid">
      <div class="pbox"><div class="lbl">Self-serve yard price</div>
        ${part.yard.map(([l, p, c]) => `<div class="prow"><span>${esc(l)}</span><b>${money(p)}</b></div>${c ? `<div class="small muted pcore">+ ${money(c)} core, refunded when you return the old part</div>` : ""}`).join("")}
      </div>
      <div class="pbox"><div class="lbl">Live eBay prices</div>
        <div class="small muted">Coming soon: used and new prices with fitment, once eBay approves API access. Use the links below meanwhile.</div>
      </div>
    </div>
    <p class="small muted" style="margin:6px 0 0">Yard price from the <a href="${PRICE_SOURCE.url}" target="_blank" rel="noopener">${esc(PRICE_SOURCE.name)}</a> (${PRICE_SOURCE.date}). Self-serve yards price by part type, not by car, so other yards are usually in the same range — plus a small entry or environmental fee.</p>
    <h3>Compare prices</h3>
    <div class="link-grid">${links.price.map((l) => `<a class="lnk" href="${esc(l.url)}" target="_blank" rel="noopener"><span><b>${esc(l.label)}</b><span class="small muted">${esc(l.note)}</span></span><span aria-hidden="true">↗</span></a>`).join("")}</div>
    <h3>Donor vehicles</h3>
    ${groups.length ? groups.map((g) => `<div class="dgroup"><div class="dg-head"><b>${esc(g.title)}</b> <span class="tag ${conf[g.conf][0]}">${conf[g.conf][1]}</span></div>
      <ul class="drows">${g.rows.map((r) => `<li><span>${esc(r.name)}${r.own ? ` <span class="small muted">(this model)</span>` : ""}</span><span class="small muted">${esc(r.years)}</span></li>`).join("")}</ul>
      <div class="small muted">${esc(g.note)}</div></div>`).join("")
      : `<p class="small muted">No donor data for this engine yet — use the same model in nearby years.</p>`}
    ${donorText ? `<button class="link small" id="copy-donors" type="button">Copy donor list</button>` : ""}
    <h3>Yards near you</h3>
    <div id="near-yards"></div>
    <div class="link-grid" style="margin-top:8px">${links.yards.map((l) => `<a class="lnk" href="${esc(l.url)}" target="_blank" rel="noopener"><span><b>${esc(l.label)}</b><span class="small muted">${esc(l.note)}</span></span><span aria-hidden="true">↗</span></a>`).join("")}</div>
    <p class="small fit-tip"><b>Fit check:</b> ${esc(fitTip(part.rule))}</p>`;
  renderNearYards();
  $("#copy-donors")?.addEventListener("click", async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(donorText); b.textContent = "Copied ✓"; }
    catch { b.textContent = "Couldn't copy — long-press to select"; }
    setTimeout(() => (b.textContent = "Copy donor list"), 2000);
  });
}

// ---------- yards near you (directory + links; no inventory crawling) ----------
const R_MI = 3958.8;
function miles(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const dLat = r(b[0] - a[0]), dLon = r(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R_MI * Math.asin(Math.sqrt(h));
}
async function renderNearYards() {
  const el = $("#near-yards");
  if (!el) return;
  const home = store.get("home", null);
  if (!home) {
    el.innerHTML = `<div class="pbox"><p class="small" style="margin:0 0 8px">Enter your ZIP to list the Pull-A-Part, U-Pull-&amp;-Pay and Pick-n-Pull yards near you, with one-tap links to their inventory.</p>
      <form class="row" id="zip-form"><input id="zip-in" inputmode="numeric" pattern="[0-9]*" maxlength="5" autocomplete="postal-code" placeholder="ZIP code" aria-label="ZIP code"><button class="primary" type="submit">Find yards</button></form>
      ${"geolocation" in navigator ? `<button class="link small" id="geo-btn" type="button">Use my current location</button>` : ""}
      <div class="small muted" id="zip-msg"></div></div>`;
    $("#zip-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const z = $("#zip-in").value.replace(/\D/g, "");
      if (z.length !== 5) { $("#zip-msg").textContent = "Enter a 5-digit ZIP code."; return; }
      const zips = await getJSON("data/geo/zip3.json").catch(() => ({}));
      const ll = zips[z.slice(0, 3)];
      if (!ll) { $("#zip-msg").textContent = "That ZIP isn't in our list — try a nearby one."; return; }
      store.set("home", { ll, label: `ZIP ${z}` });
      renderNearYards();
    });
    $("#geo-btn")?.addEventListener("click", () => {
      $("#zip-msg").textContent = "Finding your location…";
      navigator.geolocation.getCurrentPosition(
        (p) => { store.set("home", { ll: [+p.coords.latitude.toFixed(3), +p.coords.longitude.toFixed(3)], label: "your location" }); renderNearYards(); },
        () => { $("#zip-msg").textContent = "Location unavailable — enter a ZIP instead."; },
        { timeout: 10000, maximumAge: 3600e3 });
    });
    return;
  }
  const yards = await getJSON("data/yards.json").catch(() => []);
  const near = yards.filter((y) => y.ll).map((y) => ({ ...y, d: miles(home.ll, y.ll) })).sort((a, b) => a.d - b.d);
  const within = near.filter((y) => y.d <= 150).slice(0, 8);
  const list = within.length ? within : near.slice(0, 3);
  el.innerHTML = `<div class="small muted near-head">Nearest to ${esc(home.label)} · <button class="link small" id="zip-change" type="button">Change</button></div>
    ${within.length ? "" : `<p class="small muted" style="margin:4px 0 8px">No Pull-A-Part, U-Pull-&amp;-Pay or Pick-n-Pull yard within 150 miles — the closest are below. Car-Part.com and LKQ cover more areas.</p>`}
    <ul class="list yard-list">${list.map((y) => `<li>
      <div class="yard-top"><span><b>${esc(y.chain)} ${esc(y.name)}</b>${y.state ? `<span class="small muted">, ${esc(y.state)}</span>` : ""}</span><span class="dist">${Math.round(y.d)} mi</span></div>
      <div class="yard-actions">
        ${y.new ? `<a class="btn-s" href="${esc(y.new)}" target="_blank" rel="noopener">New this week ↗</a>` : ""}
        <a class="btn-s" href="${esc(y.search)}" target="_blank" rel="noopener">Search inventory ↗</a>
        ${y.page && y.chain === "Pick-n-Pull" ? `<a class="btn-s" href="${esc(y.page)}" target="_blank" rel="noopener">Yard info ↗</a>` : ""}
      </div></li>`).join("")}</ul>
    <p class="small muted" style="margin:6px 0 0">Look for the donor models above. Yards update inventory daily; Jess Car doesn't read their inventory, it just takes you there.</p>`;
  $("#zip-change").addEventListener("click", () => { store.set("home", null); renderNearYards(); });
}

// ---------- notes / fixes (per vehicle, local only) ----------
const notesFor = (v) => store.get("notes", {})[vKey(v)] || [];
function saveNotes(v, list) { const all = store.get("notes", {}); all[vKey(v)] = list; store.set("notes", all); }

function renderNotes(v) {
  const el = $("#notes");
  const list = notesFor(v);
  el.innerHTML = `<h2>Your notes & fixes</h2>
    ${list.map((n, i) => `<div class="notes-item"><div class="when"><span>${esc(new Date(n.t).toLocaleDateString())}${n.miles ? ` · ${esc(n.miles)} mi` : ""}</span><button class="link" data-del="${i}">Delete</button></div>${esc(n.text)}</div>`).join("") || `<p class="small muted">Log codes, the fix that worked, parts used. Stored on this device only.</p>`}
    <form id="note-form" style="margin-top:10px">
      <textarea id="note-text" placeholder="e.g. P0171 – cracked PCV hose, replaced. Trims back to ±3%."></textarea>
      <div class="row" style="margin-top:8px">
        <input id="note-miles" inputmode="numeric" pattern="[0-9]*" placeholder="Mileage (optional)">
        <button class="primary" type="submit">Add</button>
      </div>
    </form>`;
  $("#note-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $("#note-text").value.trim();
    if (!text) return;
    const l = notesFor(v);
    l.unshift({ t: Date.now(), text, miles: $("#note-miles").value.replace(/\D/g, "") });
    saveNotes(v, l);
    if (!isSaved(v)) { toggleSave(v); syncSaveBtn(v); }
    renderNotes(v);
  });
  el.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
    if (!confirm("Delete this note?")) return;
    const l = notesFor(v); l.splice(+b.dataset.del, 1); saveNotes(v, l); renderNotes(v);
  }));
}

// ---------- garage ----------
const slim = (v) => ({ vin: v.vin, year: v.year, make: v.make, model: v.model, series: v.series, trim: v.trim, ymm: !!v.ymm });
const isSaved = (v) => store.get("garage", []).some((g) => vKey(g) === vKey(v));
function syncSaveBtn(v) {
  const b = $("#save-btn");
  if (!b) return;
  const on = isSaved(v);
  b.classList.toggle("on", on);
  b.setAttribute("aria-pressed", String(on));
  b.innerHTML = `${icon("star")}<span>${on ? "Saved" : "Save"}</span>`;
}
function toggleSave(v) {
  let g = store.get("garage", []);
  g = isSaved(v) ? g.filter((x) => vKey(x) !== vKey(v)) : [slim(v), ...g];
  store.set("garage", g);
}
function addRecent(v) {
  const r = store.get("recent", []).filter((x) => vKey(x) !== vKey(v));
  r.unshift(slim(v));
  store.set("recent", r.slice(0, 15));
}

function renderGarage() {
  const el = $("#garage-out");
  const g = store.get("garage", []), r = store.get("recent", []).filter((x) => !g.some((s) => vKey(s) === vKey(x)));
  const item = (v) => `<li><button class="link" style="text-align:left;width:100%;color:inherit" data-k="${esc(vKey(v))}">
      <b>${esc(vName(v))}</b> ${notesFor(v).length ? `<span class="tag">${notesFor(v).length} note${notesFor(v).length === 1 ? "" : "s"}</span>` : ""}
      <div class="small muted">${esc(v.vin || "No VIN")}${v.trim ? " · " + esc(v.trim) : ""}</div></button></li>`;
  el.innerHTML = `
    <div class="card"><h2>Saved vehicles</h2>${g.length ? `<ul class="list">${g.map(item).join("")}</ul>` : `<p class="small muted">Look up a vehicle and tap Save to keep it here.</p>`}</div>
    ${r.length ? `<div class="card"><h2>Recent lookups</h2><ul class="list">${r.map(item).join("")}</ul></div>` : ""}
    <div class="card small">
      <h2>About</h2>
      <p>Free and ad-free. Everything you save stays on this device.</p>
      <p class="muted">Sources: NHTSA vPIC VIN decoder, NHTSA recalls & complaints, the <a href="https://github.com/foerbsnavi/OBDex" target="_blank" rel="noopener">OBDex</a> trouble-code dataset (CC0), and <a href="https://github.com/Wal33D/dtc-database" target="_blank" rel="noopener">dtc-database</a> for make-specific codes (MIT). Not affiliated with NHTSA. Always verify against OEM service information.</p>
      <p class="muted">Add to Home Screen: tap Share → Add to Home Screen in Safari.</p>
      <button type="button" class="link small" id="terms-open">Terms of use</button>
    </div>`;
  $("#terms-open").addEventListener("click", openTerms);
  const all = [...g, ...r];
  el.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => {
    const v = all.find((x) => vKey(x) === b.dataset.k);
    showTab("vehicle");
    if (v.vin) { vinInput.value = v.vin; lookupVin(v.vin); } else lookupYmm(v.year, v.make, v.model);
  }));
}

// ---------- year / make / model picker ----------
const ySel = $("#ymm-year"), mkSel = $("#ymm-make"), mdSel = $("#ymm-model"), ymmGo = $("#ymm-go");
(() => {
  const now = new Date().getFullYear() + 1;
  ySel.innerHTML = `<option value="">Year</option>` + Array.from({ length: now - 1980 }, (_, i) => `<option>${now - i}</option>`).join("");
})();
// Make and model lists come from data/ymm/<year>.json (tools/build_ymm.py), so the
// dropdowns fill instantly. NHTSA's live lists are the fallback when a year or make
// isn't bundled, and for the newest years they quietly top up the bundled list.
const ymmFile = (y) => getJSON(`data/ymm/${y}.json`).catch(() => null);
const ymmRecent = (y) => +y >= new Date().getFullYear() - 1;
async function liveMakes(year) {
  // NHTSA's product list is tidier; fall back to the VIN decoder's make lists.
  const types = ["car", "truck", "multipurpose passenger vehicle (mpv)"];
  const vpicP = Promise.allSettled(types.map((t) => getJSON(`${VPIC}/GetMakesForVehicleType/${encodeURIComponent(t)}?format=json`)));
  let makes = [];
  try {
    const d = await within(getJSON(`${NHTSA}/products/vehicle/makes?modelYear=${year}&issueType=c`), 5000);
    makes = (d.results || []).map((x) => x.make);
  } catch {}
  if (!makes.length) {
    const lists = await vpicP;
    makes = lists.flatMap((l) => (l.status === "fulfilled" ? l.value.Results || [] : []).map((x) => String(x.MakeName || "").toUpperCase().trim()));
  }
  return makes.filter(Boolean);
}
async function liveModels(year, make) {
  const url = (t) => `${NHTSA}/products/vehicle/models?modelYear=${year}&make=${encodeURIComponent(make)}&issueType=${t}`;
  const vpic = `${VPIC}/GetModelsForMakeYear/make/${encodeURIComponent(make)}/modelyear/${year}?format=json`;
  const lists = await Promise.allSettled([within(getJSON(url("c")), 5000), within(getJSON(url("r")), 5000), within(getJSON(vpic), 8000)]);
  return lists.flatMap((l) => (l.status === "fulfilled" ? l.value.results || l.value.Results || [] : []).map((x) => x.model || x.Model_Name));
}
// Merge case-insensitively, keeping the first spelling seen (bundled / NHTSA first)
const mergeNames = (...lists) => {
  const byKey = new Map();
  for (const n of lists.flat()) if (n && !byKey.has(norm(n))) byKey.set(norm(n), String(n).toUpperCase().trim());
  return [...byKey.values()].sort();
};
function fillMakes(makes) {
  const keep = mkSel.value;
  mkSel.innerHTML = `<option value="">Make</option>` + makes.map((m) => `<option value="${esc(m)}">${esc(makeName(m))}</option>`).join("");
  mkSel.value = keep;
  mkSel.disabled = false;
}
function fillModels(models) {
  const keep = mdSel.value;
  mdSel.innerHTML = `<option value="">Model</option>` + models.map((m) => `<option>${esc(m)}</option>`).join("");
  mdSel.value = keep;
  mdSel.disabled = false;
  ymmGo.disabled = !mdSel.value;
}
ySel.addEventListener("change", async () => {
  mkSel.disabled = mdSel.disabled = ymmGo.disabled = true;
  mkSel.innerHTML = `<option value="">Make</option>`;
  mdSel.innerHTML = `<option value="">Model</option>`;
  const year = ySel.value;
  if (!year) return;
  mkSel.innerHTML = `<option value="">Loading…</option>`;
  const file = await ymmFile(year);
  if (ySel.value !== year) return;
  const bundled = file ? Object.keys(file) : [];
  if (bundled.length) {
    fillMakes(mergeNames(bundled));
    if (!ymmRecent(year)) return;
  }
  try {
    const live = await liveMakes(year);
    if (ySel.value !== year) return;
    const makes = mergeNames(bundled, live);
    if (!makes.length) throw new Error("no makes");
    if (makes.length !== bundled.length) fillMakes(makes);
  } catch { if (!bundled.length) mkSel.innerHTML = `<option value="">Couldn't load makes</option>`; }
});
mkSel.addEventListener("change", async () => {
  mdSel.disabled = ymmGo.disabled = true;
  mdSel.innerHTML = `<option value="">Model</option>`;
  const year = ySel.value, make = mkSel.value;
  if (!make) return;
  const bundled = (await ymmFile(year))?.[make] || [];
  if (ySel.value !== year || mkSel.value !== make) return;
  if (bundled.length) {
    fillModels(bundled);
    if (!ymmRecent(year)) return;
  } else mdSel.innerHTML = `<option value="">Loading…</option>`;
  try {
    const models = mergeNames(bundled, await liveModels(year, make));
    if (ySel.value !== year || mkSel.value !== make) return;
    if (!models.length) throw new Error("no models");
    if (models.length !== bundled.length) fillModels(models);
  } catch { if (!bundled.length) mdSel.innerHTML = `<option value="">Couldn't load models</option>`; }
});
mdSel.addEventListener("change", () => { ymmGo.disabled = !mdSel.value; });
ymmGo.addEventListener("click", () => lookupYmm(ySel.value, mkSel.value, mdSel.value));

// ---------- trouble codes ----------
const dtcInput = $("#dtc"), dtcOut = $("#dtc-out"), makeSel = $("#dtc-make");
const CODE_RE = /^[PBCU][0-9A-F]{4}$/;
let dtcIndex = null;
const loadIndex = () => (dtcIndex ||= getJSON("data/dtc/index.json"));
const hasFile = async (dir, k) => (await getJSON(`data/${dir}/files.json`).catch(() => [])).includes(k);
const loadCode = async (code) => ((await hasFile("dtc", code.slice(0, 3))) ? (await getJSON(`data/dtc/${code.slice(0, 3)}.json`).catch(() => ({})))[code] : undefined);
const loadOem = async (code) => ((await hasFile("oem", code.slice(0, 3))) ? (await getJSON(`data/oem/${code.slice(0, 3)}.json`).catch(() => ({})))[code] : null) || {};

// Vehicle make -> manufacturer code group (brands that share code definitions)
const GROUP_NAMES = { GM: "GM", FORD: "Ford", CHRYSLER: "Chrysler / Dodge / Jeep / Ram", TOYOTA: "Toyota / Lexus", HONDA: "Honda / Acura",
  NISSAN: "Nissan / Infiniti", VW: "Volkswagen", AUDI: "Audi", BMW: "BMW / Mini", MERCEDES: "Mercedes-Benz", MAZDA: "Mazda",
  SUBARU: "Subaru", MITSUBISHI: "Mitsubishi", KIA: "Kia / Hyundai", JAGUAR: "Jaguar", SUZUKI: "Suzuki" };
function makeGroup(make) {
  const m = norm(make);
  if (/^(CHEVROLET|CHEVY|GMC|BUICK|CADILLAC|PONTIAC|OLDSMOBILE|SATURN|HUMMER|GEO)$/.test(m)) return "GM";
  if (/^(FORD|LINCOLN|MERCURY)$/.test(m)) return "FORD";
  if (/^(CHRYSLER|DODGE|JEEP|RAM|PLYMOUTH)$/.test(m)) return "CHRYSLER";
  if (/^(TOYOTA|LEXUS|SCION)$/.test(m)) return "TOYOTA";
  if (/^(HONDA|ACURA)$/.test(m)) return "HONDA";
  if (/^(NISSAN|INFINITI|DATSUN)$/.test(m)) return "NISSAN";
  if (m === "VOLKSWAGEN") return "VW";
  if (/^(BMW|MINI)$/.test(m)) return "BMW";
  if (m.startsWith("MERCEDES")) return "MERCEDES";
  if (/^(KIA|HYUNDAI|GENESIS)$/.test(m)) return "KIA";
  return GROUP_NAMES[m] ? m : "";
}
makeSel.innerHTML = `<option value="">Any make</option>` + Object.entries(GROUP_NAMES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
makeSel.value = store.get("dtcGroup", "");
// The car codes are being looked up for: the last one opened or read. Picking a different make by hand turns it off.
let codeCar = store.get("codeCar", null);
const activeCodeCar = () => (codeCar && makeGroup(codeCar.make) === makeSel.value ? codeCar : null);
makeSel.addEventListener("change", () => { store.set("dtcGroup", makeSel.value); if (dtcInput.value.trim()) searchDtc(dtcInput.value); });
function setCodeVehicle(v) {
  const g = makeGroup(v.make);
  makeSel.value = g;
  store.set("dtcGroup", g);
  codeCar = v.year && v.model ? { year: v.year, make: v.make, model: v.model, series: v.series || "", trim: v.trim || "", litres: v.litres || v.raw?.DisplacementL || "", fuel: v.fuel || v.raw?.FuelTypePrimary || "" } : null;
  store.set("codeCar", codeCar);
}

$("#dtc-form").addEventListener("submit", (e) => { e.preventDefault(); dtcInput.blur(); searchDtc(dtcInput.value); });

async function searchDtc(q) {
  q = q.trim();
  if (!q) return;
  const tokens = q.toUpperCase().split(/[\s,;]+/).filter(Boolean);
  const codes = tokens.map((t) => t.replace(/^([PBCU])-?/, "$1")).filter((t) => CODE_RE.test(t));
  dtcOut.innerHTML = `<div class="loading">Searching…</div>`;
  if (codes.length && codes.length === tokens.length) {
    const recs = await Promise.all(codes.map((c) => Promise.all([loadCode(c), loadOem(c)])));
    dtcOut.innerHTML = codes.map((c, i) => codeCard(c, recs[i][0], recs[i][1], makeSel.value)).join("");
    bindRelated();
    fillCarCauses();
    return;
  }
  // keyword search over titles
  const idx = await loadIndex().catch(() => []);
  // Common shop words -> the abbreviations used in code titles
  const SYN = { oxygen: ["o2", "ho2s", "oxygen"], o2: ["o2", "ho2s", "oxygen"], throttle: ["throttle", "tp ", "tac"], egr: ["egr", "exhaust gas recirculation"],
    evap: ["evap", "evaporative"], maf: ["maf", "mass air flow", "mass or volume air flow"], map: ["map ", "manifold absolute pressure"],
    cat: ["catalyst"], catalytic: ["catalyst"], coolant: ["coolant", "ect"], transmission: ["transmission", "trans "], abs: ["abs", "anti-lock", "antilock"], can: ["can ", "communication"] };
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = idx.filter(([c, t]) => { const s = (c + " " + t + " ").toLowerCase(); return words.every((w) => (SYN[w] || [w]).some((x) => s.includes(x))); });
  dtcOut.innerHTML = hits.length
    ? `<div class="card"><div class="small muted">${hits.length} match${hits.length === 1 ? "" : "es"}${hits.length > 100 ? " — showing first 100" : ""}</div>
       <ul class="list">${hits.slice(0, 100).map(([c, t]) => `<li><button class="link rel" data-code="${c}" style="text-align:left;color:inherit"><b class="code-title" style="font-size:15px">${c}</b> ${esc(t)}</button></li>`).join("")}</ul></div>`
    : `<div class="card empty">No codes match “${esc(q)}”.</div>`;
  bindRelated();
}

const DIFF = { easy: ["good", "Easy"], medium: ["warn", "Medium"], hard: ["bad", "Hard"], shop_only: ["bad", "Shop tools needed"] };
const isMfrRange = (code) => /^[PBCU]1|^P3[0-3]|^[BCU][23]/.test(code);

function codeCard(code, r, oem, group) {
  const mine = group && oem[group];
  const others = Object.entries(oem).filter(([g]) => g !== group);
  const gName = GROUP_NAMES[group] || "";
  const mfrRange = isMfrRange(code);

  const mfrBox = mine
    ? `<div class="mfr-box"><div class="lbl">${esc(gName)} meaning</div><div class="mfr-desc">${esc(mine)}</div></div>`
    : group && mfrRange
      ? `<div class="mfr-box none"><div class="lbl">${esc(gName)} meaning</div><div class="small">No ${esc(gName)}-specific definition on file${r ? " — the generic meaning below normally applies" : " — check OEM service info"}.</div></div>`
      : "";

  const othersBox = others.length
    ? `<details class="item others"${!r && !mine ? " open" : ""}><summary><b class="small">${group ? "Other makes" : "Meaning by make"} (${others.length})</b></summary><div class="body">
        <ul class="list">${others.map(([g, d]) => `<li><div class="small muted">${esc(GROUP_NAMES[g] || g)}</div>${esc(d)}</li>`).join("")}</ul></div></details>`
    : "";

  const generic = r
    ? (() => {
        const d = DIFF[r.df];
        return `<div class="lbl" style="margin-top:${mine || mfrBox ? 14 : 2}px">Generic (SAE J2012)</div>
          <h2 style="margin-top:2px">${esc(r.t)}</h2>
          <div>${d ? `<span class="tag ${d[0]}">${d[1]}</span>` : ""}${r.h ? `<span class="tag">${esc(r.h[0])}–${esc(r.h[1])} h</span>` : ""}${r.f.includes("mil") ? `<span class="tag">MIL on</span>` : ""}${r.f.includes("limp_mode_possible") ? `<span class="tag warn">Limp mode possible</span>` : ""}${r.f.includes("emissions_relevant") ? `<span class="tag">Emissions</span>` : ""}</div>
          <p class="small">${esc(r.d)}</p>
          ${r.c.length ? `<h3>Common causes</h3><ul class="list causes">${r.c.map(([l, t]) => `<li><span class="dot ${l}"></span><span>${esc(t)}</span></li>`).join("")}</ul>
            <p class="small muted"><span class="dot h" style="display:inline-block"></span> likely <span class="dot m" style="display:inline-block;margin-left:8px"></span> possible <span class="dot l" style="display:inline-block;margin-left:8px"></span> less likely</p>` : ""}
          ${r.s.length ? `<h3>Symptoms</h3><ul class="small" style="margin:0;padding-left:18px">${r.s.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
          ${r.rel.length ? `<h3>Related codes</h3><div class="chips">${r.rel.map((c) => `<button class="chip rel" data-code="${esc(c)}">${esc(c)}</button>`).join("")}</div>` : ""}`;
      })()
    : `<p class="small muted" style="margin-top:10px">${mfrRange ? "Manufacturer-specific code — not part of the generic SAE list, so its meaning depends on the make." : "Not in the generic SAE list."}${!group && others.length ? " Pick the make above to highlight the right meaning." : ""}${!others.length && !mine ? " No make-specific definitions on file — check OEM service info." : ""}</p>`;

  return `<div class="card">
    <div class="code-title">${esc(code)}</div>
    <div class="car-causes" data-code="${esc(code)}"></div>
    ${mfrBox}
    ${generic}
    ${othersBox}
    ${mine || others.length ? `<p class="small muted" style="margin:10px 0 0">Make-specific meanings are community-sourced — confirm in OEM service info.</p>` : ""}
  </div>`;
}
// ---------- this code on this car: NHTSA bulletins and complaints that name it, plus a forum search ----------
const carNames = (v) => [...new Set([store.get("model:" + vKey(v), null), ...candidateNames(v), ...fallbackNames(v)].filter(Boolean))];
async function carBulletins(v) {
  for (const n of carNames(v)) {
    const url = tsbUrl(v, n);
    const d = await getJSON(url).catch((e) => { if (e.status === 400 || e.status === 404) return null; throw e; });
    const l = d?.results?.[0]?.safetyIssues?.manufacturerCommunications;
    if (l?.length) return l;
  }
  return [];
}
async function carComplaints(v) {
  for (const n of carNames(v)) { const l = await nhtsaList(`${NHTSA}/complaints/complaintsByVehicle?${safetyQ(v, n)}`); if (l.length) return l; }
  return [];
}
// One engine fault often switches these off too, so they say nothing about the cause of a P code.
const DRIVER_AIDS = /cruise|emergency braking|lane keep|parking brake|camera|infotainment|cluster|ABS|steering/i;
const ccMore = (html, n) => (n > 0 ? `<details class="item cc-more"><summary><b class="small">${n} more</b></summary><div class="body"><ul class="list">${html}</ul></div></details>` : "");

const fixNoteHtml = (n) => `<div class="fix-note"><h3>${esc(n.title)}</h3><ol>${n.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
  ${n.tip ? `<p class="small">${esc(n.tip)}</p>` : ""}
  <p class="small muted">Covers ${esc(n.applies)}. Our summary of ${n.src.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join(" and ")}.</p></div>`;

async function fillCarCauses() {
  const boxes = [...dtcOut.querySelectorAll(".car-causes")];
  const car = activeCodeCar();
  const forum = (code) => `<a class="btn-s cc-forum" href="${esc(forumSearchUrl(car, code))}" target="_blank" rel="noopener">Search forums for ${esc(code)}${car ? " on this car" : ""}</a>`;
  if (!car) {
    for (const b of boxes) b.innerHTML = `<p class="small muted">Look up the car first and this shows its own bulletins and owner complaints for ${esc(b.dataset.code)}.</p>${forum(b.dataset.code)}`;
    return;
  }
  const head = `<div class="lbl">On this car · ${esc(vName(car))}${+car.litres ? ` ${(+car.litres).toFixed(1)}L` : ""}</div>`;
  const notes = (code) => fixNotesFor(car, code).map(fixNoteHtml).join("");
  for (const b of boxes) { b.classList.add("on"); b.innerHTML = `${head}${notes(b.dataset.code)}<div class="loading" role="status">Checking its bulletins and complaints…</div>${forum(b.dataset.code)}`; }
  const [bul, com] = await Promise.all([carBulletins(car), carComplaints(car)].map((p) => p.catch(() => null)));
  for (const b of boxes) {
    if (!b.isConnected) continue; // a newer search replaced it
    const code = b.dataset.code;
    const tsbs = matchBulletins(bul, code), cs = matchComplaints(com, code);
    const tsbLi = (m) => `<li><details class="item tsb" data-id="${esc(m.nhtsaIdNumber)}"><summary><b class="small">${esc(clip(m.summary || m.subject, 200))}</b>
        <div class="small muted"><span class="mono">${esc(m.manufacturerCommunicationNumber || "")}</span> · ${esc(niceDate(m.communicationDate))}</div></summary>
        <div class="body"><p style="white-space:pre-wrap">${esc(m.summary || m.subject)}</p><div class="docs small muted">Loading documents…</div></div></details></li>`;
    const comLi = (c) => `<li><details class="item"><summary><span class="small">${esc(clip(c.summary, 130))}</span>
        <div class="small muted">${esc(niceDate(c.dateComplaintFiled))}</div></summary><div class="body"><p style="white-space:pre-wrap">${esc(c.summary)}</p></div></details></li>`;
    const parts = cs.length >= 3 ? minedParts(cs).filter(([k]) => k !== "Check engine light" && !(code[0] === "P" && DRIVER_AIDS.test(k))).slice(0, 5) : [];
    const failed = [!bul && "bulletins", !com && "complaints"].filter(Boolean);
    const none = [bul && !tsbs.length && !notes(code) && "bulletin summary", com && !cs.length && "owner complaint"].filter(Boolean);
    b.innerHTML = `${head}${notes(code)}
      ${tsbs.length ? `<h3>Maker bulletins that name ${esc(code)}</h3><ul class="list">${tsbs.slice(0, 3).map(tsbLi).join("")}</ul>${ccMore(tsbs.slice(3).map(tsbLi).join(""), tsbs.length - 3)}
        <p class="small muted">Open the PDF to check that it covers this engine.</p>` : ""}
      ${cs.length ? `<h3>Owner complaints that name ${esc(code)}</h3><p class="small">${cs.length} of ${com.length} filed for this car.${parts.length ? ` They also mention: ${parts.map(([k, , n]) => `${esc(k.toLowerCase())} (${n})`).join(", ")}.` : ""}</p>
        <ul class="list">${cs.slice(0, 2).map(comLi).join("")}</ul>${ccMore(cs.slice(2, 22).map(comLi).join(""), Math.min(cs.length, 22) - 2)}` : ""}
      ${none.length ? `<p class="small muted">No ${none.join(" or ")} on file for this car names ${esc(code)}.</p>` : ""}
      ${failed.length ? `<p class="small error">Couldn't load this car's ${failed.join(" or ")} from NHTSA. <button type="button" class="link small cc-retry">Try again</button></p>` : ""}
      ${forum(code)}`;
    b.querySelectorAll("details.tsb").forEach((d) => d.addEventListener("toggle", () => d.open && loadDocs(d), { once: true }));
    b.querySelector(".cc-retry")?.addEventListener("click", fillCarCauses);
  }
}

function bindRelated() {
  dtcOut.querySelectorAll(".rel").forEach((b) => b.addEventListener("click", () => {
    dtcInput.value = b.dataset.code; searchDtc(b.dataset.code); window.scrollTo(0, 0);
  }));
}

// ---------- read codes from the car (Bluetooth LE OBD2 reader, see obd.js) ----------
const obdEl = $("#obd"), clearDlg = $("#obd-clear");
const OBD_DEMO = new URLSearchParams(location.search).get("obd") === "demo";
const BLUEFY = "https://apps.apple.com/app/id1492822055";
const obd = { elm: null, phase: "idle", steps: [], err: null, report: "", last: store.get("obdLast", null), titles: {} };
const OBD_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/><path d="M8 11h.01M12 11h.01M16 11h.01M10 14h.01M14 14h.01"/></svg>`;
const BT_ICON = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10-5 5V2l5 5L7 17"/></svg>`;
const OBD_MSG = {
  noserial: "The reader connected, but Jess Car didn't recognize its Bluetooth service. The reader report below lists what it offered.",
  picker: "This browser didn't open the Bluetooth device list. Check that Bluetooth is on and that this browser is allowed to use it (on iPhone: Settings, then the browser's name, then Bluetooth), then try again.",
  connect: "Couldn't connect to the reader. Unplug it for a few seconds, plug it back in, and connect within a minute.",
  nocar: "The reader is on, but the car didn't answer. Turn the key to ON (or start the engine) and try again.",
  timeout: "The reader stopped answering. Unplug it for a few seconds, plug it back in, and try again.",
  lost: "The reader disconnected.",
  blocked: "This browser blocked Bluetooth for this page.",
};
const hm = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const when = (t) => (new Date(t).toDateString() === new Date().toDateString() ? hm(t) : new Date(t).toLocaleDateString([], { month: "short", day: "numeric" }) + ", " + hm(t));

function renderObd() {
  if (!obdEl) return;
  if (!obdSupported()) { obdEl.innerHTML = obdUnsupported(); bindObd(); return; }
  const r = obd.last;
  let html = "";
  if (obd.phase === "connecting" || obd.phase === "reading" && !r) html = obdSteps();
  else if (!obd.elm) html = obdConnectCard(!!r);
  if (obd.err) html = `<div class="card obd-err"><b>Couldn't read the car</b><p class="small" style="margin:4px 0 0">${esc(obd.err)}</p>${obdReport()}</div>` + html;
  if (r) html += obdResults(r);
  obdEl.innerHTML = html;
  bindObd();
}
const obdReport = () => obd.report ? `<details class="item obd-help"><summary><b class="small">Reader report</b></summary><div class="body small">
      <p class="muted" style="margin:0 0 8px">What the reader offered over Bluetooth and how it answered. It doesn't include your VIN.</p>
      <pre class="obd-report">${esc(obd.report)}</pre><button type="button" class="btn-s" id="obd-copy-report">Copy report</button></div></details>` : "";
const obdSupported = () => OBD_DEMO || OBD.supported();

function obdUnsupported() {
  if (OBD.isIOS()) return `<div class="card">
      <div class="obd-head"><div class="obd-ico off">${OBD_ICON}</div><div><h2>Read codes from the car</h2><div class="sub">Not available in Safari</div></div></div>
      <p style="margin:0">iPhone's Safari can't talk to Bluetooth devices. To read codes with a Bluetooth reader, open Jess Car in the free <b>Bluefy</b> browser. Everything else works right here.</p>
      <div class="obd-btns"><a class="btn-s" href="${BLUEFY}" target="_blank" rel="noopener">Get Bluefy</a><button type="button" class="btn-s" id="obd-copy">Copy link</button></div>
      <p class="hint">Already have a reader with its own app? Type the codes it shows into the search below.</p>
    </div>`;
  return `<div class="card"><div class="obd-head"><div class="obd-ico off">${OBD_ICON}</div><div><h2>Read codes from the car</h2><div class="sub">Needs Chrome or Edge</div></div></div>
      <p class="small" style="margin:0">Reading codes with a Bluetooth OBD2 reader works in Chrome or Edge (Android, Windows, Mac). This browser can't use Bluetooth.</p></div>`;
}

function obdConnectCard(compact) {
  const sub = obd.phase === "picking" ? "Looking for readers…" : "No sensor connected";
  return `<div class="card">
    <div class="obd-head"><div class="obd-ico">${OBD_ICON}</div><div><h2>Read codes from the car</h2><div class="sub"><span class="status-dot"></span>${sub}${OBD_DEMO ? " · demo" : ""}</div></div></div>
    <button type="button" class="primary wide" id="obd-connect" style="margin-top:0">${BT_ICON} ${compact ? "Connect and re-read" : "Connect sensor"}</button>
    ${compact ? "" : `<p class="hint">Plug a Bluetooth OBD2 reader into the port under the dash, turn the key to ON (engine can be running), then tap Connect.</p>`}
    <details class="item obd-help"${compact ? "" : ""}><summary><b class="small">Which readers work?</b></summary>
      <div class="body small">Bluetooth <b>LE</b> readers that use ELM327 commands, such as:
        <ul class="obd-readers"><li>Veepeak OBDCheck BLE / BLE+</li><li>OBDLink CX</li><li>Vgate iCar Pro BLE (4.0)</li></ul>
        <p class="muted" style="margin:8px 0 0">Older "classic Bluetooth" ELM327 readers (the kind you pair in phone Settings with PIN 1234) can't talk to a web page.</p>
        <button type="button" class="link small" id="obd-all">Reader not in the list? Show all Bluetooth devices</button>
      </div></details>
  </div>`;
}

function obdSteps() {
  const ORDER = [["paired", "Paired with reader"], ["ready", "Reader ready"], ["car", "Talking to the car"], ["reading", "Reading codes, readiness and VIN"]];
  const done = Object.fromEntries(obd.steps);
  const cur = ORDER.findIndex(([k]) => !(k in done));
  return `<div class="card">
    <div class="obd-head"><div class="obd-ico">${OBD_ICON}</div><div><h2>${obd.phase === "reading" ? "Reading" : "Connecting"}</h2><div class="sub"><span class="status-dot on"></span>${esc(done.paired || "Bluetooth reader")}</div></div></div>
    <ul class="obd-steps">${ORDER.map(([k, label], i) => `<li><span class="s ${i < cur || cur < 0 ? "done" : i === cur ? "run" : "wait"}">${i < cur || cur < 0 ? "✓" : ""}</span><div>${label}${done[k] && k !== "reading" ? `<small>${esc(done[k])}</small>` : ""}</div></li>`).join("")}</ul>
    <p class="hint">Takes 5 to 15 seconds. Keep the key ON.</p>
  </div>`;
}

const carName = (r) => (r.car ? vName(r.car) + (r.car.trim ? " " + r.car.trim : "") : "Your car");
function codeRows(list, note = () => "") {
  return `<ul class="list">${list.map((c) => `<li class="obd-code"><b class="code-title">${esc(c)}</b><div class="t">${esc(obd.titles[c] || (isMfrRange(c) ? "Manufacturer-specific code" : "Trouble code"))}${note(c) ? `<small>${note(c)}</small>` : ""}</div><button type="button" class="link small obd-look" data-code="${esc(c)}">Look up ›</button></li>`).join("")}</ul>`;
}

// "Codes cleared" stays on the card, and says which of them have come back.
function obdClearedLine(r) {
  const c = r.cleared;
  if (!c) return "";
  const back = c.codes.filter((x) => r.stored.includes(x) || r.pending.includes(x));
  return `<p class="small obd-cleared"><span class="tag good">Codes cleared</span> ${esc(when(c.t))}${c.codes.length ? ` · was ${esc(c.codes.join(", "))}` : ""}${back.length ? `. <b>${esc(back.join(", "))} came back</b>, so the fault is probably still there` : ""}.</p>`;
}
function obdResults(r) {
  const live = !!obd.elm;
  const all = [...new Set([...r.stored, ...r.pending, ...r.permanent])];
  const counts = [r.stored.length && `${r.stored.length} stored`, r.pending.length && `${r.pending.length} pending`, r.permanent.length && `${r.permanent.length} permanent`].filter(Boolean).join(", ");
  const mil = r.mil
    ? `<div class="obd-mil on"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 15h5l2-4h9v4h3l3-3h3v15h-3l-3-3h-3v5H14l-3-4H8z"/><path d="M4 17v8"/></svg><div><b>Check engine light is ON</b><span>${r.milMiles ? `On for ${r.milMiles.toLocaleString()} miles · ` : ""}${counts || "no codes reported"}</span></div></div>`
    : `<div class="obd-mil"><div><b>Check engine light is off</b><span>${counts || "No trouble codes stored"}</span></div></div>`;
  const grp = (label, note, list, rowNote) => list.length ? `<div class="obd-grp">${label} <em>${note}</em></div>${codeRows(list, rowNote)}` : "";
  const notesCar = obdNotesCar(r);
  const mons = r.monitors.filter((m) => m.done !== null);
  const incomplete = mons.filter((m) => !m.done).length;
  const verdict = r.mil ? ["bad", "Would fail", "Check engine light is on."]
    : !mons.length ? ["", "Unknown", "The car didn't report readiness."]
    : incomplete === 0 ? ["good", "Ready", "All monitors complete."]
    : incomplete === 1 ? ["warn", "Likely OK", "Most states allow one incomplete monitor on 2001 and newer cars."]
    : ["bad", "Not ready", "Drive it more before an emissions test."];
  const ff = r.freeze;
  const trimSum = ff ? ff.rows.filter((x) => x.pid === 0x06 || x.pid === 0x07).reduce((s, x) => s + (x.n || 0), 0) : 0;
  const tip = trimSum >= 15 ? "Both fuel trims high and positive means the computer is adding fuel to make up for extra air. Check for a vacuum leak or cracked intake boot first, then the MAF sensor and fuel pressure."
    : trimSum <= -15 ? "Both fuel trims strongly negative means the computer is pulling fuel. Look for a leaking injector, high fuel pressure, or a sensor reading wrong."
    : "";
  return `<div class="obd-bar"><span><span class="status-dot${live ? " on" : ""}"></span><b>${esc(r.reader || "Reader")}</b> · read ${esc(when(r.t))}</span>
      ${live ? `<span><button type="button" class="link small" id="obd-reread"${obd.scan ? " disabled" : ""}>Re-read</button> <button type="button" class="link small muted" id="obd-disc">Disconnect</button></span>` : `<button type="button" class="link small" id="obd-forget">Hide</button>`}</div>
    <div class="card">
      <h2 style="margin-bottom:2px">${esc(carName(r))}</h2>
      ${r.vin ? `<div class="vin-mono">VIN ${esc(r.vin)} · read from car${!r.car ? "" : ` · <button type="button" class="link small" id="obd-open" style="min-height:0;padding:0">Open car</button>`}</div>` : ""}
      ${mil}
      ${obdClearedLine(r)}
      ${grp("Stored", "confirmed, turned the light on", r.stored, (c) => (ff && ff.code === c ? "Freeze frame saved" : ""))}
      ${grp("Pending", "seen once, not confirmed", r.pending, () => "Sets for real if it happens again next drive")}
      ${grp("Permanent", "can't be cleared by a reader", r.permanent, () => "Clears itself once the car re-tests and passes")}
      ${!all.length ? `<p class="small muted" style="margin:8px 0 0">No stored, pending${r.permanentSupported ? " or permanent" : ""} codes in the engine computer. ABS, airbag and body codes need a maker-specific scan tool.</p>` : ""}
      <div class="obd-btns">
        ${all.length > 1 ? `<button type="button" class="btn-s" id="obd-all-codes">Look up all ${all.length}</button>` : ""}
        ${notesCar && all.length ? `<button type="button" class="btn-s" id="obd-note">Save to notes</button>` : ""}
        ${live && (r.stored.length || r.pending.length || r.mil) ? `<button type="button" class="btn-s obd-danger" id="obd-clear-btn"${obd.scan ? " disabled" : ""}>Clear codes…</button>` : ""}
      </div>
      <p class="small muted obd-saved" id="obd-saved" hidden></p>
    </div>
    ${obdModulesCard(r, live)}
    ${mons.length ? `<div class="card">
      <h2>Emissions readiness</h2>
      <p class="small" style="margin:0">${verdict[0] ? `<span class="tag ${verdict[0]}">${verdict[1]}</span> ` : ""}${esc(verdict[2])} ${mons.length - incomplete} of ${mons.length} monitors done.</p>
      <div class="obd-mon">${r.monitors.map((m) => `<div class="${m.done === null ? "na" : m.done ? "ok" : "no"}">${esc(m.name)}${m.done === null ? " (n/a)" : ""}</div>`).join("")}</div>
      <dl class="specs">
        ${r.clearedMiles !== null ? `<dt>Since codes cleared</dt><dd>${r.clearedMiles.toLocaleString()} mi${r.warmups !== null ? ` · ${r.warmups} warm-ups` : ""}</dd>` : ""}
        ${r.mil && r.milMiles !== null ? `<dt>Light on for</dt><dd>${r.milMiles.toLocaleString()} mi</dd>` : ""}
        ${r.volts ? `<dt>Battery at port</dt><dd>${r.volts} V</dd>` : ""}
        ${r.protocol ? `<dt>Protocol</dt><dd class="small">${esc(r.protocol)}</dd>` : ""}
      </dl></div>` : ""}
    ${ff && ff.rows.length ? `<div class="card">
      <h2>Snapshot when ${esc(ff.code)} set</h2>
      <p class="hint" style="margin:0 0 4px">Freeze frame: what the engine was doing the moment the code was stored.</p>
      <div class="obd-ff">${ff.rows.map((x) => `<span>${esc(x.label)}</span><b${x.flag ? ` class="hi"` : ""}>${esc(x.v)}${x.unit ? (x.unit === "%" || x.unit === "°F" ? "" : " ") + esc(x.unit) : ""}</b>`).join("")}</div>
      ${tip ? `<div class="obd-tip"><b>Reading it:</b> ${tip}</div>` : ""}
    </div>` : ""}`;
}

function obdModulesCard(r, live) {
  const ms = r.modules;
  const scanning = obd.scan;
  let body;
  if (scanning) body = `<p class="small" style="margin:0">Checking ${esc(scanning.name)}… ${scanning.i + 1} of ${scanning.n}</p>
      <div class="bar" style="margin-top:8px"><div class="track"><div class="fill" style="width:${Math.round((scanning.i + 1) / scanning.n * 100)}%"></div></div></div>`;
  else if (ms && !ms.supported) body = `<p class="small muted" style="margin:0">This car uses an older diagnostic protocol, so only the engine computer can be read with this reader.</p>`;
  else if (ms) {
    const hit = ms.modules.filter((m) => m.answered), quiet = ms.modules.filter((m) => !m.answered);
    body = `${hit.length ? `<ul class="list obd-mods">${hit.map((m) => `<li><div class="obd-mod-h"><b>${esc(m.name)}</b><span class="small muted mono">${esc(m.addr)}</span>${m.codes.length ? `<span class="tag bad">${m.codes.length} code${m.codes.length > 1 ? "s" : ""}</span>` : m.noReport ? `<span class="tag">Can't read codes</span>` : `<span class="tag good">No codes</span>`}</div>
        ${m.codes.length ? `<ul class="list">${m.codes.map((c) => `<li class="obd-code"><b class="code-title">${esc(c.code)}</b><div class="t">${esc(obd.titles[c.code] || "Trouble code")}<small>${[c.active ? "Active now" : c.confirmed ? "Stored" : "Pending", c.ftb ? `type ${c.ftb.toString(16).toUpperCase().padStart(2, "0")}` : ""].filter(Boolean).join(" · ")}</small></div><button type="button" class="link small obd-look" data-code="${esc(c.code)}">Look up ›</button></li>`).join("")}</ul>` : ""}</li>`).join("")}</ul>`
      : `<p class="small muted" style="margin:0">No other modules answered.</p>`}
      ${quiet.length ? `<p class="small muted" style="margin:10px 0 0">Didn't answer: ${esc([...new Set(quiet.map((m) => m.name))].join(", "))}. That module may not exist on this car, may use a different address, or may sit behind a security gateway (many 2018+ Chrysler / Jeep / Ram and 2020+ GM).</p>` : ""}
      <p class="small muted" style="margin:6px 0 0">Scanned ${esc(when(ms.t))}. Read-only: Clear codes only clears the engine computer.</p>`;
  } else body = `<p class="small muted" style="margin:0">Check ABS, airbag, body, steering and transmission computers for their own codes. Read-only, takes about 10 seconds.</p>`;
  return `<div class="card" id="obd-mods-card">
    <h2>Other modules</h2>
    ${body}
    ${live && !scanning && (!ms || ms.supported) ? `<button type="button" class="btn-s" id="obd-scan" style="margin-top:10px">${ms ? "Scan again" : "Scan ABS, airbag, body and more"}</button>` : ""}
    ${!live && !ms ? `<p class="small muted" style="margin:6px 0 0">Connect the reader to scan.</p>` : ""}
  </div>`;
}

async function obdScanModules() {
  if (!obd.elm || obd.scan) return;
  const r = obd.last;
  const group = (r.car && makeGroup(r.car.make)) || makeSel.value;
  obd.scan = { i: 0, n: 1, name: "modules" };
  renderObd();
  try {
    const res = await OBD.scanModules(obd.elm, group, (i, n, name) => { obd.scan = { i, n, name }; const c = $("#obd-mods-card"); if (c) c.outerHTML = obdModulesCard(r, true); });
    r.modules = { ...res, t: Date.now() };
    const extra = { stored: res.modules.flatMap((m) => m.codes.map((c) => c.code)), pending: [], permanent: [] };
    await obdTitles(extra);
    store.set("obdLast", r);
  } catch (e) {
    obd.err = OBD_MSG[e.kind] || e.message;
    if (e.kind === "lost") obd.elm = null;
  }
  obd.scan = null;
  renderObd();
}

function obdNotesCar(r) {
  if (r.car && r.vin) return { vin: r.vin, year: r.car.year, make: r.car.make, model: r.car.model, trim: r.car.trim };
  if (!r.vin && curVehicle) return curVehicle;
  return null;
}
function obdNoteText(r) {
  const t = (c) => `${c}${obd.titles[c] ? " " + obd.titles[c] : ""}`;
  return [`Code scan (${r.reader || "reader"}): light ${r.mil ? "ON" : "off"}.`,
    r.stored.length && `Stored: ${r.stored.map(t).join("; ")}.`,
    r.pending.length && `Pending: ${r.pending.map(t).join("; ")}.`,
    r.permanent.length && `Permanent: ${r.permanent.join(", ")}.`,
    ...(r.modules?.modules || []).filter((m) => m.codes.length).map((m) => `${m.name}: ${m.codes.map((c) => t(c.code)).join("; ")}.`),
    r.freeze && r.freeze.rows.length && `Freeze frame (${r.freeze.code}): ${r.freeze.rows.slice(0, 7).map((x) => `${x.label} ${x.v}${x.unit === "%" ? "%" : x.unit ? " " + x.unit : ""}`).join(", ")}.`,
  ].filter(Boolean).join("\n");
}
function obdSaveNote(r) {
  const v = obdNotesCar(r);
  if (!v) return false;
  const l = notesFor(v);
  const n = { t: Date.now(), text: obdNoteText(r), miles: "" };
  l.unshift(n);
  saveNotes(v, l);
  if (!isSaved(v)) toggleSave(v);
  if (curVehicle && vKey(curVehicle) === vKey(v) && $("#notes")) renderNotes(curVehicle);
  return n.t;
}
function obdNoteCleared(r, noteT, t) {
  const v = obdNotesCar(r), l = v ? notesFor(v) : [], n = l.find((x) => x.t === noteT);
  if (!n) return;
  n.text += `\nCodes cleared ${when(t)}.`;
  saveNotes(v, l);
  if (curVehicle && vKey(curVehicle) === vKey(v) && $("#notes")) renderNotes(curVehicle);
}

function bindObd() {
  $("#obd-connect")?.addEventListener("click", () => obdAgreed(() => obdConnect(false)));
  $("#obd-all")?.addEventListener("click", () => obdAgreed(() => obdConnect(true)));
  $("#obd-copy")?.addEventListener("click", (e) => {
    navigator.clipboard?.writeText(location.origin + location.pathname).then(() => { e.target.textContent = "Copied"; }, () => {});
  });
  $("#obd-copy-report")?.addEventListener("click", (e) => {
    navigator.clipboard?.writeText(obd.report).then(() => { e.target.textContent = "Copied"; }, () => {});
  });
  $("#obd-reread")?.addEventListener("click", () => obdRead());
  $("#obd-disc")?.addEventListener("click", () => { obd.elm?.link.close(); obd.elm = null; renderObd(); });
  $("#obd-forget")?.addEventListener("click", () => { obd.last = null; store.set("obdLast", null); renderObd(); });
  $("#obd-open")?.addEventListener("click", () => { showTab("vehicle"); vinInput.value = obd.last.vin; lookupVin(obd.last.vin); });
  $("#obd-clear-btn")?.addEventListener("click", openClear);
  $("#obd-scan")?.addEventListener("click", obdScanModules);
  $("#obd-note")?.addEventListener("click", (e) => {
    if (obdSaveNote(obd.last)) { e.target.disabled = true; e.target.textContent = "Saved to notes"; }
  });
  const look = (q) => { if (obd.last?.car) setCodeVehicle(obd.last.car); dtcInput.value = q; searchDtc(q); setTimeout(() => dtcOut.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };
  obdEl.querySelectorAll(".obd-look").forEach((b) => b.addEventListener("click", () => look(b.dataset.code)));
  $("#obd-all-codes")?.addEventListener("click", () => { const r = obd.last; look([...new Set([...r.stored, ...r.pending, ...r.permanent])].join(" ")); });
}

// One more "I agree" before the first connection on this device, and again when the terms change.
// Browsers only open the Bluetooth device list straight from a tap, so connect() has to run inside
// the "I agree" click itself: no await or timer in between.
const readerDlg = $("#obd-terms"), TERMS = document.documentElement.dataset.terms;
let readerOk = store.get("obdTerms", null)?.v === TERMS, connectAfter = null;
function obdAgreed(connect) {
  if (readerOk) return connect();
  connectAfter = connect;
  readerDlg.showModal();
}
$("#obd-terms-yes").addEventListener("click", () => {
  readerOk = true;
  store.set("obdTerms", { v: TERMS, at: new Date().toISOString() });
  readerDlg.close();
  connectAfter();
});
$("#obd-terms-no").addEventListener("click", () => readerDlg.close());
$("#obd-terms-read").addEventListener("click", () => { readerDlg.close(); openTerms(); });
readerDlg.addEventListener("click", (e) => { if (e.target === readerDlg) readerDlg.close(); });

async function obdConnect(showAll) {
  obd.err = null; obd.report = "";
  let link;
  try {
    if (OBD_DEMO) link = new OBD.DemoLink();
    else { obd.phase = "picking"; renderObd(); link = new OBD.BleLink(await OBD.pickReader(showAll)); }
    obd.phase = "connecting"; obd.steps = []; renderObd();
    const step = (k, v) => { obd.steps.push([k, v ?? ""]); renderObd(); };
    obd.elm = await OBD.connect(link, step);
    obd.elm.onClose = () => { if (obd.elm) { obd.elm = null; renderObd(); } };
    await obdRead(step);
  } catch (e) {
    link?.close();
    obd.elm = null;
    obd.report = e?.report || (link?.log ? link.report : "");
    if (e?.kind !== "cancelled") obd.err = OBD_MSG[e?.kind] || e?.message || "Something went wrong talking to the reader.";
  }
  obd.phase = "idle";
  renderObd();
}

async function obdRead(step, sameCar) {
  if (!obd.elm) return;
  obd.err = null; obd.report = "";
  obd.phase = "reading";
  if (!step) { obdEl.querySelector("#obd-reread")?.setAttribute("disabled", ""); }
  try {
    const r = await OBD.readAll(obd.elm, step);
    if (r.vin) {
      const prev = obd.last?.vin === r.vin && "fuel" in (obd.last.car || {}) ? obd.last.car : null;
      r.car = prev || await getJSON(`${VPIC}/DecodeVinValues/${r.vin}?format=json`)
        .then((d) => { const x = d.Results?.[0] || {}; return x.Make && x.ModelYear ? { year: x.ModelYear, make: x.Make, model: x.Model, trim: x.Trim, series: x.Series || "", litres: x.DisplacementL || "", fuel: x.FuelTypePrimary || "" } : null; })
        .catch(() => null);
      if (r.car) setCodeVehicle(r.car);
    }
    if (obd.last?.cleared && (sameCar || r.vin && r.vin === obd.last.vin)) r.cleared = obd.last.cleared;
    await obdTitles(r);
    obd.last = r;
    store.set("obdLast", r);
  } catch (e) {
    obd.err = OBD_MSG[e.kind] || e.message;
    if (e.kind === "lost") obd.elm = null;
  }
  obd.phase = "idle";
  renderObd();
}

async function obdTitles(r) {
  const group = makeSel.value;
  const codes = [...new Set([...r.stored, ...r.pending, ...r.permanent, r.freeze?.code].filter(Boolean))].filter((c) => !obd.titles[c]);
  await Promise.all(codes.map(async (c) => {
    const [g, o] = await Promise.all([loadCode(c).catch(() => null), loadOem(c).catch(() => ({}))]);
    const t = (group && o[group]) || g?.t || Object.values(o)[0];
    if (t) obd.titles[c] = t;
  }));
}

function openClear() {
  const r = obd.last;
  const v = obdNotesCar(r);
  const codes = [...new Set([...r.stored, ...r.pending])];
  clearDlg.innerHTML = `<form method="dialog" class="obd-sheet">
    <div class="grab"></div>
    <h2>Clear codes and turn off the light?</h2>
    <p class="small muted" style="margin:0">Turn the engine off and leave the key ON first.</p>
    <ul class="obd-warn">
      <li><span>Erases ${codes.length ? esc(codes.join(", ")) + (r.freeze ? " and the freeze frame snapshot" : "") : "the stored data"}.</span></li>
      <li><span>Resets all readiness monitors. The car will <b>fail an emissions test</b> until it has been driven 50 to 100 miles over a few days.</span></li>
      <li><span>Doesn't fix anything. If the fault is still there, the light comes back.</span></li>
      ${r.modules?.modules?.some((m) => m.codes.length) ? `<li><span>Only clears the engine computer. ABS, airbag and other module codes stay.</span></li>` : ""}
      ${r.permanent.length ? `<li><span>Permanent code${r.permanent.length > 1 ? "s" : ""} ${esc(r.permanent.join(", "))} stay${r.permanent.length > 1 ? "" : "s"} until the car re-tests itself.</span></li>` : ""}
    </ul>
    ${v ? `<label class="obd-check"><input type="checkbox" id="obd-keep" checked> Save these codes to ${esc(vName(v))} notes first</label>` : ""}
    <p class="small error" id="obd-clear-msg" hidden></p>
    <div class="obd-btns two"><button value="cancel" class="btn-s">Cancel</button><button type="button" id="obd-clear-go" class="btn-s obd-danger fill">Clear codes</button></div>
  </form>`;
  clearDlg.showModal();
  let noteT = 0; // saved once, however many tries it takes
  $("#obd-clear-go").addEventListener("click", async (e) => {
    const msg = $("#obd-clear-msg"), btn = e.target;
    msg.hidden = true;
    if (!obd.elm) { msg.textContent = "The reader disconnected. Connect again first."; msg.hidden = false; return; }
    btn.disabled = true; btn.textContent = "Clearing…";
    const stop = (text) => { msg.textContent = text; msg.hidden = false; btn.disabled = false; btn.textContent = "Clear codes"; };
    try {
      const rpm = await OBD.engineRpm(obd.elm);
      if (rpm && rpm > 300) return stop("The engine is running. Turn it off, leave the key ON, then try again.");
      if (!noteT && $("#obd-keep")?.checked) noteT = obdSaveNote(r) || 0;
      const { cleared, refused, state } = await OBD.clearCodes(obd.elm);
      if (cleared === null) return stop("The clear was sent, but the car stopped answering, so I can't tell if it worked. Check the key is ON, close this and tap Re-read.");
      if (!cleared) {
        const left = [...new Set([...state.stored, ...state.pending])];
        return stop(`${refused === null ? "The car didn't clear" : "The car refused to clear"}: ${left.length ? `${left.join(", ")} ${left.length > 1 ? "are" : "is"} still there` : "the light is still on"}. Turn the engine off, leave the key ON, then try again.`);
      }
      // Save the result before the full re-read, so it isn't lost if the reader drops out.
      const t = Date.now();
      obd.last = { ...r, ...(state || { mil: false, stored: [], pending: [] }), t, freeze: null, cleared: { t, codes } };
      store.set("obdLast", obd.last);
      if (noteT) obdNoteCleared(r, noteT, t);
      clearDlg.close();
      renderObd();
      await obdRead(undefined, true);
    } catch (err) { stop(OBD_MSG[err.kind] || err.message); }
  });
}
clearDlg?.addEventListener("click", (e) => { if (e.target === clearDlg) clearDlg.close(); });
if (obd.last) obdTitles(obd.last).then(renderObd);
renderObd();
if (!OBD_DEMO && OBD.supported() && navigator.bluetooth.getAvailability) {
  navigator.bluetooth.getAvailability().then((ok) => { if (!ok && !obd.elm) { const s = obdEl.querySelector(".obd-head .sub"); if (s) s.textContent = "Bluetooth looks off. Turn it on to connect."; } }).catch(() => {});
}

// ---------- home: recent + saved vehicles ----------
function renderHome() {
  navVin = null; curVehicle = null;
  $("#vin-form").classList.remove("compact");
  document.body.classList.remove("has-car", "car-pinned", "vin-open");
  const g = store.get("garage", []), r = store.get("recent", []);
  const seen = new Set(), list = [];
  for (const x of [...r, ...g]) { const k = vKey(x); if (!seen.has(k)) { seen.add(k); list.push(x); } }
  out.innerHTML = list.length
    ? `<div class="card"><h2>Recent vehicles</h2><ul class="list home-list">${list.slice(0, 8).map((x) => `<li><button class="row-btn" data-k="${esc(vKey(x))}">
        <span><b>${esc(vName(x))}</b>${g.some((s) => vKey(s) === vKey(x)) ? ` <span class="tag">Saved</span>` : ""}<span class="small muted" style="display:block">${esc(x.vin || "No VIN")}${x.trim ? " · " + esc(x.trim) : ""}</span></span><span class="chev" aria-hidden="true">›</span></button></li>`).join("")}</ul></div>`
    : `<div class="card intro">
        <h2>Look up a vehicle</h2>
        <p class="muted">Enter a VIN above to get its recalls, service bulletins, known problems, maintenance advice, donor cars for parts, and full specs.</p>
        <ul class="intro-list">
          <li>${icon("alert")}<span>Recalls, bulletins and owner complaints from NHTSA</span></li>
          <li>${icon("wrench")}<span>Oil intervals and preventive fixes for the exact engine</span></li>
          <li>${icon("search")}<span>Donor cars and nearby yards for used parts</span></li>
        </ul>
        <button class="btn-sec" id="demo" type="button">Try a sample VIN</button>
      </div>`;
  $("#demo")?.addEventListener("click", () => { vinInput.value = "1HGCV1F35JA000000"; lookupVin("1HGCV1F35JA000000"); });
  out.querySelectorAll(".home-list [data-k]").forEach((b) => b.addEventListener("click", () => {
    const v = list.find((x) => vKey(x) === b.dataset.k);
    if (v.vin) { vinInput.value = v.vin; lookupVin(v.vin); } else lookupYmm(v.year, v.make, v.model);
  }));
}

// ---------- startup ----------
(function init() {
  // Sticky section strip sits exactly under the header, whatever its height (notch, font size).
  // Bottom tab bar in the Home Screen app on a phone. (In a phone browser the tabs sit under the
  // header instead, so none of this applies there.)
  // - While a text field has focus the bar hides (it would sit on the keyboard). After the field
  //   loses focus it stays hidden until the keyboard has finished closing, so it never chases it.
  // - iOS sometimes lays fixed elements out against a too-short viewport mid-scroll or after the
  //   keyboard closes, leaving the bar floating above the bottom edge. Measure where the bar really
  //   ends and move it back down by the difference (never more than MAX_LIFT, so a keyboard-sized
  //   change is left alone). Same fix as yugeweather #102.
  const vv = window.visualViewport, bar = $(".tabbar");
  const phone = matchMedia("(max-width: 959px) and (display-mode: standalone)");
  const MAX_LIFT = 120;
  if (bar) {
    let settle = 0, raf = 0, hideUntil = 0, lift = 0;
    const typing = () => {
      const f = document.activeElement;
      return !!f && (f.tagName === "TEXTAREA" || f.tagName === "SELECT" || (f.tagName === "INPUT" && !/^(button|submit|reset|checkbox|radio|range|color|file)$/.test(f.type)));
    };
    const setLift = (n) => {
      if (n === lift) return;
      lift = n;
      bar.style.transform = n ? `translate3d(0, ${n}px, 0)` : "";
      bar.dataset.lift = String(n);
    };
    const apply = () => {
      raf = 0;
      if (!phone.matches) { setLift(0); bar.classList.remove("kb"); return; }
      if (typing() || Date.now() < hideUntil) { bar.classList.add("kb"); setLift(0); return; }
      bar.classList.remove("kb");
      const want = Math.round(innerHeight - (bar.getBoundingClientRect().bottom - lift));
      setLift(want > 0 && want <= MAX_LIFT ? want : 0);
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(apply); };
    document.addEventListener("scroll", schedule, { passive: true, capture: true });
    addEventListener("scrollend", schedule);
    addEventListener("resize", schedule);
    vv?.addEventListener("resize", schedule);
    vv?.addEventListener("scroll", schedule);
    document.addEventListener("focusin", () => { if (typing()) { cancelAnimationFrame(raf); apply(); } });
    document.addEventListener("focusout", () => { hideUntil = Date.now() + 500; clearTimeout(settle); settle = setTimeout(schedule, 550); });
    phone.addEventListener?.("change", schedule);
    apply();
  }
  // (0 when the header isn't pinned, e.g. landscape phones)
  const setTopH = () => document.documentElement.style.setProperty("--top-h", (getComputedStyle($(".top")).position === "sticky" ? $(".top").getBoundingClientRect().height : 0) + "px");
  setTopH();
  addEventListener("resize", setTopH);
  if ("ResizeObserver" in window) new ResizeObserver(setTopH).observe($(".top"));
  if (/Android/i.test(navigator.userAgent)) $("#vin-hint").textContent = "Tip: long-press the field and choose the camera / Google Lens option to read the VIN off the dash or door jamb.";
  // Nothing is looked up, not even a VIN in the link that opened the app, until the terms are agreed to.
  whenAgreed(openFromLink);
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();

function openFromLink() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith("vin=")) { vinInput.value = h.slice(4); lookupVin(cleanVin(h.slice(4))); }
  else if (h.startsWith("ymm=")) { const [y, mk, md] = h.slice(4).split("|"); if (md) lookupYmm(y, mk, md); }
  else if (h.startsWith("code=")) { showTab("codes"); dtcInput.value = h.slice(5); searchDtc(h.slice(5)); }
  else {
    renderHome();
  }
  addEventListener("hashchange", () => {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h.startsWith("vin=")) { const vin = cleanVin(h.slice(4)); if (navVin !== vin) { showTab("vehicle"); vinInput.value = vin; lookupVin(vin); } }
    else if (h.startsWith("ymm=")) { const [y, mk, md] = h.slice(4).split("|"); if (md && vKey(curVehicle || {}) !== `${y}|${mk}|${md}`) { showTab("vehicle"); lookupYmm(y, mk, md); } }
    else if (!h) { showTab("vehicle"); renderHome(); }
  });
}
