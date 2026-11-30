// Jess Car — free vehicle lookup for mechanics.
import { engineInfo } from "./engines.js";

// Data: NHTSA vPIC (VIN decode), NHTSA recalls + complaints APIs, OBDex DTC dataset (CC0).

const VPIC = "https://vpic.nhtsa.dot.gov/api/vehicles";
const NHTSA = "https://api.nhtsa.gov";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const title = (s) => String(s || "").toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());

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
    try { r = await fetch(url); } catch (e) { if (i + 1 >= tries) throw e; await sleep(700); continue; }
    if (r.ok) return r.json();
    const err = Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
    if (i + 1 >= tries) throw err;
    await sleep(700); // NHTSA occasionally returns a transient 400/5xx
  }
}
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
  if (name === "garage") renderGarage();
  window.scrollTo(0, 0);
}
document.querySelectorAll(".tabbar button").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));

// ---------- VIN helpers ----------
const VIN_MAP = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
const VIN_W = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
function vinCheckDigitOk(vin) {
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
const cleanVin = (s) => norm(s).replace(/[IOQ]/g, (c) => ({ I: "1", O: "0", Q: "0" }[c]));

// ---------- vehicle lookup ----------
const vinInput = $("#vin");
const out = $("#vehicle-out");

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

async function lookupVin(vin) {
  location.hash = "vin=" + vin;
  out.innerHTML = `<div class="loading">Decoding ${esc(vin)}…</div>`;
  try {
    const data = await getJSON(`${VPIC}/DecodeVinValues/${vin}?format=json`);
    const r = data.Results?.[0] || {};
    if (!r.Make || !r.ModelYear) {
      out.innerHTML = `<div class="card error">NHTSA couldn't decode this VIN. ${esc(r.ErrorText || "")}</div>`;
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
  const v = { vin: null, year, make, model, series: "", trim: "", raw: null, checkOk: true, ymm: true };
  location.hash = `ymm=${encodeURIComponent([year, make, model].join("|"))}`;
  addRecent(v);
  renderVehicle(v);
}

const vKey = (v) => v.vin || `${v.year}|${v.make}|${v.model}`;
const vName = (v) => `${v.year} ${title(v.make)} ${v.model || ""}`.trim();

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
  if (!e && !confirmed) return "";
  const vinCodes = e?.codes.filter((c) => c.src === "vin") || [];
  const likely = e?.codes.filter((c) => c.src === "likely") || [];
  const codeHtml = confirmed
    ? `<b>${esc(confirmed)}</b> <span class="tag good">Confirmed by you</span>`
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
  ].filter(([, x]) => x);
  return `<div class="eng-block">
    <div class="lbl">Manufacturer engine</div>
    <dl class="specs" style="margin-top:6px">${rows.map(([k, x]) => `<dt>${esc(k)}</dt><dd>${x}</dd>`).join("")}</dl>
    ${e?.note ? `<p class="small muted" style="margin:6px 0 0">${esc(e.note)}</p>` : ""}
    ${!confirmed && !vinCodes.length && likely.length ? `<p class="small muted" style="margin:6px 0 0">"Likely" codes come from year/model/engine rules, not the VIN itself. Confirm on the engine label or vehicle data sticker (VW/Audi: spare-wheel well).</p>` : ""}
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
  const code = confirmed || e?.codes[0]?.code || "";
  const first = v.raw?.EngineModel && !/^L[A-Z0-9]{2}\b/.test(v.raw.EngineModel) ? v.raw.EngineModel : v.raw?.DisplacementL ? `${(+v.raw.DisplacementL).toFixed(1)}L` : "";
  const fam = (e?.family || "").replace(/\s*\(([^)]*)\)/, (m, g) => (first && g.includes(first) ? "" : m));
  return [first, fam, code].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(" · ");
}

function renderVehicle(v) {
  const saved = isSaved(v);
  const r = v.raw;
  out.innerHTML = `
    <div class="card">
      <div class="vh-head">
        <div>
          <h2>${esc(vName(v))}</h2>
          <div class="sub">${esc([v.trim, v.series].filter(Boolean).join(" · "))}</div>
          ${v.vin ? `<div class="vin-mono">${esc(v.vin)}</div>` : ""}
        </div>
        <button id="save-btn" class="${saved ? "" : "primary"}">${saved ? "Saved ✓" : "Save"}</button>
      </div>
      ${v.vin && !v.checkOk ? `<p class="hint"><span class="tag warn">Check digit</span>The 9th character doesn't validate. Normal for non-North-American VINs; otherwise re-check for a typo.</p>` : ""}
      ${r?.ErrorCode && !/^0/.test(r.ErrorCode) && v.checkOk ? `<p class="hint">${esc(r.ErrorText)}</p>` : ""}
      ${r && engineSummary(v) ? `<div class="eng-sum">${esc(engineSummary(v))}</div>` : ""}
      ${r ? `<details class="item"${store.get("specsOpen", false) ? " open" : ""} id="specs-d"><summary><b>Specs</b></summary><div class="body">${engineBlock(v)}${specRows(r, v)}</div></details>` : ""}
      <button id="codes-btn" class="wide" style="margin-top:12px">Look up trouble codes for this ${esc(title(v.make))} →</button>
    </div>
    <div class="stats">
      <div class="stat" id="st-recalls"><b>…</b><span>Recalls</span></div>
      <div class="stat" id="st-complaints"><b>…</b><span>Complaints</span></div>
      <div class="stat" id="st-notes"><b>${notesFor(v).length}</b><span>Your notes</span></div>
    </div>
    <div id="model-pick"></div>
    <div class="card" id="recalls"><h2>Recalls</h2><div class="loading">Loading…</div></div>
    <div class="card" id="complaints"><h2>Owner complaints</h2><div class="loading">Loading…</div></div>
    <div class="card" id="notes"></div>
    <p class="footer-note">Recall and complaint data from NHTSA, listed by year/make/model — not proof a recall applies to this exact VIN. Confirm open recalls at <a href="https://www.nhtsa.gov/recalls" target="_blank" rel="noopener">nhtsa.gov/recalls</a> or with the manufacturer.</p>
  `;
  $("#save-btn").addEventListener("click", () => { toggleSave(v); renderVehicle(v); });
  setCodeVehicle(v);
  $("#specs-d")?.addEventListener("toggle", (e) => store.set("specsOpen", e.target.open));
  out.querySelector(".eng-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const code = out.querySelector(".eng-input").value.toUpperCase().replace(/[^A-Z0-9 -]/g, "").trim();
    if (!code) return;
    store.set("engcode:" + vKey(v), code);
    renderVehicle(v);
  });
  out.querySelector(".eng-clear")?.addEventListener("click", () => { store.set("engcode:" + vKey(v), ""); renderVehicle(v); });
  $("#codes-btn").addEventListener("click", () => { setCodeVehicle(v); showTab("codes"); dtcInput.focus(); });
  renderNotes(v);
  loadSafetyData(v);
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

async function modelOptions(v) {
  const cands = candidateNames(v);
  const recallSets = await Promise.all(cands.map((c) => nhtsaList(`${NHTSA}/recalls/recallsByVehicle?${safetyQ(v, c)}`).catch(() => [])));
  const hits = cands.map((c, i) => [c, recallSets[i].length]).filter(([, n]) => n > 0);
  if (!hits.length) {
    // No recalls under any spelling: use the first spelling that has complaints.
    for (const c of cands) {
      const comp = await nhtsaList(`${NHTSA}/complaints/complaintsByVehicle?${safetyQ(v, c)}`).catch(() => []);
      if (comp.length) return [c];
    }
    return [cands[0]];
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

async function loadSafetyData(v) {
  let opts;
  try { opts = await modelOptions(v); } catch { opts = [v.model]; }
  const key = vKey(v);
  let chosen = store.get("model:" + key, null);
  if (!chosen || !opts.includes(chosen)) chosen = opts[0];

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
  fetchSafety(v, chosen);
}

async function fetchSafety(v, model) {
  const q = safetyQ(v, model);
  $("#recalls").innerHTML = `<h2>Recalls</h2><div class="loading">Loading…</div>`;
  $("#complaints").innerHTML = `<h2>Owner complaints</h2><div class="loading">Loading…</div>`;
  $("#st-recalls b").textContent = "…";
  $("#st-complaints b").textContent = "…";

  nhtsaList(`${NHTSA}/recalls/recallsByVehicle?${q}`)
    .then(renderRecalls)
    .catch((e) => { $("#recalls").innerHTML = `<h2>Recalls</h2><p class="error">Couldn't load recalls (${esc(e.message)}).</p>`; $("#st-recalls b").textContent = "–"; });

  nhtsaList(`${NHTSA}/complaints/complaintsByVehicle?${q}`)
    .then((list) => renderComplaints(v, list))
    .catch((e) => { $("#complaints").innerHTML = `<h2>Owner complaints</h2><p class="error">Couldn't load complaints (${esc(e.message)}).</p>`; $("#st-complaints b").textContent = "–"; });
}

const fmtDate = (s) => {
  if (!s) return "";
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); // NHTSA recall dates are dd/mm/yyyy
  return m ? `${m[3]}-${m[2]}-${m[1]}` : s;
};

function renderRecalls(list) {
  const el = $("#recalls");
  const st = $("#st-recalls");
  st.querySelector("b").textContent = list.length;
  st.classList.toggle("bad", list.length > 0);
  if (!list.length) { el.innerHTML = `<h2>Recalls</h2><p class="muted">No recalls listed for this year/make/model.</p>`; return; }
  list.sort((a, b) => fmtDate(b.ReportReceivedDate).localeCompare(fmtDate(a.ReportReceivedDate)));
  el.innerHTML = `<h2>Recalls</h2><ul class="list">${list.map((r) => `
    <li><details class="item"><summary>
      ${r.parkIt ? `<span class="tag bad">Park it</span>` : ""}${r.parkOutSide ? `<span class="tag bad">Park outside</span>` : ""}${r.overTheAirUpdate ? `<span class="tag good">OTA fix</span>` : ""}
      <b>${esc(title(String(r.Component || "").split(":").pop()))}</b>
      <div class="small muted">${esc(title(String(r.Component || "").split(":").slice(0, -1).join(" › ")))}</div>
      <div class="small muted">${esc(r.NHTSACampaignNumber)} · ${esc(fmtDate(r.ReportReceivedDate))}</div>
    </summary><div class="body">
      <p>${esc(r.Summary)}</p>
      ${r.Consequence ? `<p><b>Risk:</b> ${esc(r.Consequence)}</p>` : ""}
      ${r.Remedy ? `<p><b>Remedy:</b> ${esc(r.Remedy)}</p>` : ""}
      ${r.Notes ? `<p class="small muted">${esc(r.Notes)}</p>` : ""}
    </div></details></li>`).join("")}</ul>`;
}

function renderComplaints(v, list) {
  const el = $("#complaints");
  $("#st-complaints b").textContent = list.length;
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

  let filter = null, onlySame = false, shown = 25;
  const draw = () => {
    let rows = list;
    if (filter) rows = rows.filter((c) => String(c.components || "").split(",").map((s) => s.trim()).includes(filter));
    if (onlySame) rows = rows.filter(sameConfig);
    rows = [...rows].sort((a, b) => new Date(b.dateComplaintFiled) - new Date(a.dateComplaintFiled));
    $("#c-list").innerHTML = rows.slice(0, shown).map((c) => `
      <li><details class="item"><summary>
        ${c.crash ? `<span class="tag bad">Crash</span>` : ""}${c.fire ? `<span class="tag bad">Fire</span>` : ""}${sameConfig(c) ? `<span class="tag good">Same config</span>` : ""}
        <b>${esc(title(c.components))}</b>
        <div class="small muted">${esc(c.dateComplaintFiled || "")}${c.odiNumber ? ` · ODI ${esc(c.odiNumber)}` : ""}</div>
      </summary><div class="body"><p style="white-space:pre-wrap">${esc(c.summary)}</p></div></details></li>`).join("")
      || `<li class="muted">Nothing matches.</li>`;
    $("#c-more").style.display = rows.length > shown ? "" : "none";
    $("#c-more").textContent = `Show more (${rows.length - shown} left)`;
    el.querySelectorAll(".comp").forEach((b) => b.classList.toggle("on", b.dataset.c === filter));
  };

  el.innerHTML = `<h2>Owner complaints</h2>
    <p class="small muted">${list.length} filed${crashes ? ` · ${crashes} crash` : ""}${fires ? ` · ${fires} fire` : ""}${pat ? ` · ${same.length} from same-config VINs` : ""}. Tap a system to filter.</p>
    <div>${top.map(([k, n]) => `<button class="comp bar chip" data-c="${esc(k)}" style="display:grid;width:100%;border-radius:10px;margin:4px 0;text-align:left">
      <span>${esc(title(k))}</span><b>${n}</b><div class="track"><div class="fill" style="width:${(n / max) * 100}%"></div></div></button>`).join("")}</div>
    ${pat && same.length ? `<label class="small" style="display:flex;gap:8px;align-items:center;margin:10px 0 0;font-weight:500"><input type="checkbox" id="c-same"> Only same-configuration VINs</label>` : ""}
    <ul class="list" id="c-list" style="margin-top:8px"></ul>
    <button class="link" id="c-more"></button>`;
  el.querySelectorAll(".comp").forEach((b) => b.addEventListener("click", () => { filter = filter === b.dataset.c ? null : b.dataset.c; shown = 25; draw(); }));
  $("#c-same")?.addEventListener("change", (e) => { onlySame = e.target.checked; shown = 25; draw(); });
  $("#c-more").addEventListener("click", () => { shown += 25; draw(); });
  draw();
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
    if (!isSaved(v)) toggleSave(v);
    renderVehicle(v);
  });
  el.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
    if (!confirm("Delete this note?")) return;
    const l = notesFor(v); l.splice(+b.dataset.del, 1); saveNotes(v, l); renderVehicle(v);
  }));
}

// ---------- garage ----------
const slim = (v) => ({ vin: v.vin, year: v.year, make: v.make, model: v.model, series: v.series, trim: v.trim, ymm: !!v.ymm });
const isSaved = (v) => store.get("garage", []).some((g) => vKey(g) === vKey(v));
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
      <b>${esc(vName(v))}</b> ${notesFor(v).length ? `<span class="tag">${notesFor(v).length} notes</span>` : ""}
      <div class="small muted">${esc(v.vin || "No VIN")}${v.trim ? " · " + esc(v.trim) : ""}</div></button></li>`;
  el.innerHTML = `
    <div class="card"><h2>Saved vehicles</h2>${g.length ? `<ul class="list">${g.map(item).join("")}</ul>` : `<p class="small muted">Look up a vehicle and tap Save to keep it here.</p>`}</div>
    ${r.length ? `<div class="card"><h2>Recent lookups</h2><ul class="list">${r.map(item).join("")}</ul></div>` : ""}
    <div class="card small">
      <h2>About</h2>
      <p>Free and ad-free. Everything you save stays on this device.</p>
      <p class="muted">Sources: NHTSA vPIC VIN decoder, NHTSA recalls & complaints, the <a href="https://github.com/foerbsnavi/OBDex" target="_blank" rel="noopener">OBDex</a> trouble-code dataset (CC0), and <a href="https://github.com/Wal33D/dtc-database" target="_blank" rel="noopener">dtc-database</a> for make-specific codes (MIT). Not affiliated with NHTSA. Always verify against OEM service information.</p>
      <p class="muted">Add to Home Screen: tap Share → Add to Home Screen in Safari.</p>
    </div>`;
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
ySel.addEventListener("change", async () => {
  mkSel.disabled = mdSel.disabled = ymmGo.disabled = true;
  mdSel.innerHTML = `<option value="">Model</option>`;
  if (!ySel.value) return;
  mkSel.innerHTML = `<option value="">Loading…</option>`;
  try {
    const d = await getJSON(`${NHTSA}/products/vehicle/makes?modelYear=${ySel.value}&issueType=c`);
    const makes = [...new Set((d.results || []).map((x) => x.make))].sort();
    mkSel.innerHTML = `<option value="">Make</option>` + makes.map((m) => `<option>${esc(m)}</option>`).join("");
    mkSel.disabled = false;
  } catch { mkSel.innerHTML = `<option value="">Couldn't load makes</option>`; }
});
mkSel.addEventListener("change", async () => {
  mdSel.disabled = ymmGo.disabled = true;
  if (!mkSel.value) return;
  mdSel.innerHTML = `<option value="">Loading…</option>`;
  try {
    const url = (t) => `${NHTSA}/products/vehicle/models?modelYear=${ySel.value}&make=${encodeURIComponent(mkSel.value)}&issueType=${t}`;
    const vpic = `${VPIC}/GetModelsForMakeYear/make/${encodeURIComponent(mkSel.value)}/modelyear/${ySel.value}?format=json`;
    const lists = await Promise.allSettled([getJSON(url("c")), getJSON(url("r")), getJSON(vpic)]);
    const names = lists.flatMap((l) => (l.status === "fulfilled" ? l.value.results || l.value.Results || [] : []).map((x) => x.model || x.Model_Name));
    // Merge case-insensitively, preferring NHTSA's recall/complaint spelling
    const byKey = new Map();
    for (const n of names) if (n && !byKey.has(norm(n))) byKey.set(norm(n), n.toUpperCase());
    const models = [...byKey.values()].sort();
    mdSel.innerHTML = `<option value="">Model</option>` + models.map((m) => `<option>${esc(m)}</option>`).join("");
    mdSel.disabled = false;
  } catch { mdSel.innerHTML = `<option value="">Couldn't load models</option>`; }
});
mdSel.addEventListener("change", () => { ymmGo.disabled = !mdSel.value; });
ymmGo.addEventListener("click", () => lookupYmm(ySel.value, mkSel.value, mdSel.value));

// ---------- trouble codes ----------
const dtcInput = $("#dtc"), dtcOut = $("#dtc-out"), makeSel = $("#dtc-make");
const CODE_RE = /^[PBCU][0-9A-F]{4}$/;
let dtcIndex = null;
const loadIndex = () => (dtcIndex ||= getJSON("data/dtc/index.json"));
const loadCode = async (code) => (await getJSON(`data/dtc/${code.slice(0, 3)}.json`).catch(() => ({})))[code];
const loadOem = async (code) => (await getJSON(`data/oem/${code.slice(0, 3)}.json`).catch(() => ({})))[code] || {};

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
makeSel.addEventListener("change", () => { store.set("dtcGroup", makeSel.value); if (dtcInput.value.trim()) searchDtc(dtcInput.value); });
function setCodeVehicle(v) {
  const g = makeGroup(v.make);
  makeSel.value = g;
  store.set("dtcGroup", g);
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
    ${mfrBox}
    ${generic}
    ${othersBox}
    ${mine || others.length ? `<p class="small muted" style="margin:10px 0 0">Make-specific meanings are community-sourced — confirm in OEM service info.</p>` : ""}
  </div>`;
}
function bindRelated() {
  dtcOut.querySelectorAll(".rel").forEach((b) => b.addEventListener("click", () => {
    dtcInput.value = b.dataset.code; searchDtc(b.dataset.code); window.scrollTo(0, 0);
  }));
}

// ---------- startup ----------
(function init() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith("vin=")) { vinInput.value = h.slice(4); lookupVin(cleanVin(h.slice(4))); }
  else if (h.startsWith("ymm=")) { const [y, mk, md] = h.slice(4).split("|"); if (md) lookupYmm(y, mk, md); }
  else if (h.startsWith("code=")) { showTab("codes"); dtcInput.value = h.slice(5); searchDtc(h.slice(5)); }
  else {
    const g = store.get("garage", []);
    if (!g.length) out.innerHTML = `<div class="card empty">Enter a VIN to see specs, recalls, owner complaints, and your notes for that vehicle.<br><br><button class="link" id="demo">Try a sample VIN</button></div>`;
    $("#demo")?.addEventListener("click", () => { vinInput.value = "1HGCV1F35JA000000"; lookupVin("1HGCV1F35JA000000"); });
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
