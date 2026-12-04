// Parts & donor vehicles (Phase 1: no crawling).
//
// - Part catalog with the matching rule for donor vehicles and a self-service yard price
//   reference (Carolina Pick-N-Pull published price list, captured Dec 2026).
// - Donor vehicles come from EPA certification data (data/donors): same OEM engine code,
//   or same maker + engine size + similar power, plus same-model and known "twin" vehicles.

export const PRICE_SOURCE = { name: "Carolina Pick-N-Pull published price list", url: "https://carolinapicknpull.com/price-list", date: "Dec 2026" };

// rule: engine | trans | model | module | body | wheel | safety
// yard: [[label, price, core], ...] from the price list
// q: search words for eBay / RockAuto
export const PARTS = [
  // Engine & fuel
  { id: "alternator", label: "Alternator", cat: "Engine & charging", rule: "engine", yard: [["Alternator", 39.99, 10.99]], q: "alternator" },
  { id: "starter", label: "Starter", cat: "Engine & charging", rule: "engine", yard: [["Starter", 34.99, 10.99]], q: "starter" },
  { id: "waterpump", label: "Water pump", cat: "Cooling", rule: "engine", yard: [["Water pump", 9.99, 2.99], ["Water pump – electric", 54.99, 5.99]], q: "water pump" },
  { id: "thermostat", label: "Thermostat housing", cat: "Cooling", rule: "engine", yard: [["Thermostat housing w/ coolant outlet", 11.99, 0]], q: "thermostat housing" },
  { id: "radiator", label: "Radiator", cat: "Cooling", rule: "model", yard: [["Radiator", 44.99, 9.99]], q: "radiator" },
  { id: "fan", label: "Radiator fan", cat: "Cooling", rule: "model", yard: [["Radiator fan (single)", 19.99, 2.99], ["Radiator fan (double)", 36.99, 4.99]], q: "radiator cooling fan" },
  { id: "coil", label: "Ignition coil", cat: "Engine & charging", rule: "engine", yard: [["Coil (individual)", 9.99, 0.99]], q: "ignition coil" },
  { id: "injector", label: "Fuel injector", cat: "Fuel & air", rule: "engine", yard: [["Fuel injector", 9.99, 0.99]], q: "fuel injector" },
  { id: "hpfp", label: "High-pressure fuel pump", cat: "Fuel & air", rule: "engine", yard: [["Fuel pump electric or high pressure", 32.99, 2.99]], q: "high pressure fuel pump" },
  { id: "fuelpump", label: "Fuel pump (in tank)", cat: "Fuel & air", rule: "model", yard: [["Fuel tank sender w/ pump", 39.99, 4.99]], q: "fuel pump assembly" },
  { id: "throttle", label: "Throttle body", cat: "Fuel & air", rule: "engine", yard: [["Throttle body (drive by wire)", 59.99, 6.99]], q: "throttle body" },
  { id: "maf", label: "Mass air flow sensor", cat: "Fuel & air", rule: "engine", yard: [["MAF sensor", 15.99, 0], ["MAF sensor w/ housing", 29.99, 1.99]], q: "mass air flow sensor" },
  { id: "o2", label: "Oxygen sensor", cat: "Fuel & air", rule: "engine", yard: [["Oxygen sensor", 15.99, 0]], q: "oxygen sensor" },
  { id: "turbo", label: "Turbocharger", cat: "Fuel & air", rule: "engine", yard: [["Turbo / supercharger", 69.99, 9.99]], q: "turbocharger" },
  { id: "intake", label: "Intake manifold", cat: "Fuel & air", rule: "engine", yard: [["Intake manifold (plastic)", 24.99, 0], ["Intake manifold (aluminum)", 39.99, 7.99]], q: "intake manifold" },
  { id: "pcv", label: "PCV valve / oil separator", cat: "Engine & charging", rule: "engine", yard: [["PCV valve oil separator", 19.99, 0]], q: "pcv valve oil separator" },
  { id: "oilhousing", label: "Oil filter housing / cooler", cat: "Engine & charging", rule: "engine", yard: [["Oil filter housing w/ cooler", 24.99, 4.99]], q: "oil filter housing" },
  { id: "phaser", label: "Cam phaser", cat: "Engine & charging", rule: "engine", yard: [["Camshaft phaser/actuator", 24.99, 2.99]], q: "cam phaser" },
  { id: "engine", label: "Engine (complete)", cat: "Engine & charging", rule: "engine", yard: [["Engine fuel injected complete w/ accessories", 379.99, 54.99], ["Engine fuel injected, no accessories", 359.99, 44.99]], q: "engine motor" },
  { id: "ac", label: "A/C compressor", cat: "Heating & A/C", rule: "engine", yard: [["A/C compressor", 49.99, 9.99]], q: "ac compressor" },
  { id: "blower", label: "Blower motor", cat: "Heating & A/C", rule: "model", yard: [["Blower motor", 12.99, 0]], q: "blower motor" },
  { id: "pspump", label: "Power steering pump", cat: "Steering & suspension", rule: "engine", yard: [["Power steering pump w/ reservoir", 29.99, 5.99], ["Power steering pump (electric)", 49.99, 4.99]], q: "power steering pump" },
  // Drivetrain
  { id: "auto", label: "Transmission (automatic)", cat: "Drivetrain", rule: "trans", yard: [["Transmission automatic w/ converter", 219.99, 24.99]], q: "automatic transmission" },
  { id: "manual", label: "Transmission (manual)", cat: "Drivetrain", rule: "trans", yard: [["Transmission manual", 179.99, 24.99]], q: "manual transmission" },
  { id: "tcase", label: "Transfer case", cat: "Drivetrain", rule: "trans", yard: [["Transfer case", 129.99, 24.99]], q: "transfer case" },
  { id: "axle", label: "CV axle", cat: "Drivetrain", rule: "model", yard: [["Axle (CV type)", 32.99, 5.99]], q: "cv axle shaft" },
  { id: "driveshaft", label: "Driveshaft", cat: "Drivetrain", rule: "model", yard: [["Drive shaft, 1 piece", 39.99, 6.99], ["Drive shaft, 2 piece", 59.99, 6.99]], q: "drive shaft" },
  // Steering, suspension, brakes
  { id: "strut", label: "Strut / shock", cat: "Steering & suspension", rule: "model", yard: [["Strut w/ spring", 24.99, 4.99], ["Shock absorber", 8.99, 2.99]], q: "strut assembly" },
  { id: "arm", label: "Control arm", cat: "Steering & suspension", rule: "model", yard: [["Control arm (upper or lower)", 24.99, 1.99]], q: "control arm" },
  { id: "hub", label: "Wheel hub / bearing", cat: "Steering & suspension", rule: "model", yard: [["Hub", 24.99, 1.99]], q: "wheel hub bearing" },
  { id: "rack", label: "Steering rack", cat: "Steering & suspension", rule: "model", yard: [["Rack and pinion (power/electric)", 69.99, 7.99]], q: "steering rack" },
  { id: "caliper", label: "Brake caliper", cat: "Brakes", rule: "model", yard: [["Brake caliper", 19.99, 4.99]], q: "brake caliper" },
  { id: "abs", label: "ABS module / pump", cat: "Brakes", rule: "module", yard: [["ABS module w/ pump & reservoir", 69.99, 7.99]], q: "abs pump module" },
  // Electrical & modules
  { id: "ecu", label: "Engine computer (ECU/PCM)", cat: "Modules & electrical", rule: "module", yard: [["Engine control module / ECU", 35.99, 5.99]], q: "engine control module ecu" },
  { id: "tcm", label: "Transmission control module", cat: "Modules & electrical", rule: "module", yard: [["Transmission control module", 39.99, 5.99]], q: "transmission control module" },
  { id: "bcm", label: "Body control module", cat: "Modules & electrical", rule: "module", yard: [["Body/chassis control module", 35.99, 5.99]], q: "body control module" },
  { id: "cluster", label: "Instrument cluster", cat: "Modules & electrical", rule: "module", yard: [["Instrument cluster", 39.99, 0]], q: "instrument cluster speedometer" },
  { id: "radio", label: "Radio / infotainment", cat: "Modules & electrical", rule: "module", yard: [["Radio stock", 15.99, 0], ["Factory infotainment system", 69.99, 0]], q: "radio infotainment" },
  { id: "camera", label: "Backup camera", cat: "Modules & electrical", rule: "body", yard: [["Camera onboard or backup", 19.99, 0]], q: "backup camera" },
  { id: "regulator", label: "Window regulator / motor", cat: "Body & interior", rule: "body", yard: [["Window regulator w/ motor", 24.99, 1.99], ["Window motor", 21.99, 2.99]], q: "window regulator motor" },
  { id: "lockact", label: "Door lock actuator", cat: "Body & interior", rule: "body", yard: [["Door lock actuator", 15.99, 0]], q: "door lock actuator" },
  { id: "sunroof", label: "Sunroof motor", cat: "Body & interior", rule: "body", yard: [["Sunroof motor", 34.99, 2.99]], q: "sunroof motor" },
  // Body, lights, interior
  { id: "headlight", label: "Headlight", cat: "Lights", rule: "body", yard: [["Headlight halogen", 26.99, 0], ["Headlight HID assembly", 49.99, 0], ["Headlight LED housing", 69.99, 0]], q: "headlight assembly" },
  { id: "taillight", label: "Taillight", cat: "Lights", rule: "body", yard: [["Taillight assembly", 29.99, 0]], q: "tail light" },
  { id: "mirror", label: "Side mirror", cat: "Body & interior", rule: "body", yard: [["Door mirror (electric)", 26.99, 0], ["Door mirror w/ turn signal", 34.99, 0]], q: "side mirror" },
  { id: "door", label: "Door (complete)", cat: "Body & interior", rule: "body", yard: [["Door assembly w/ hinges", 79.99, 11.99]], q: "door assembly" },
  { id: "fender", label: "Fender", cat: "Body & interior", rule: "body", yard: [["Fender", 51.99, 6.99]], q: "fender" },
  { id: "hood", label: "Hood", cat: "Body & interior", rule: "body", yard: [["Hood (steel)", 74.99, 11.99], ["Hood (aluminum)", 84.99, 19.99]], q: "hood" },
  { id: "bumper", label: "Bumper cover", cat: "Body & interior", rule: "body", yard: [["Bumper cover (bare)", 51.99, 0]], q: "bumper cover" },
  { id: "seat", label: "Seat", cat: "Body & interior", rule: "body", yard: [["Bucket seat, power track", 44.99, 0], ["Bucket seat w/ airbag, power", 64.99, 0]], q: "seat" },
  { id: "wheel", label: "Wheel (rim)", cat: "Wheels", rule: "wheel", yard: [["Wheel (aluminum)", 34.99, 19.99], ["Wheel (steel)", 12.99, 2.99]], q: "wheel rim oem" },
  // Safety
  { id: "airbagmod", label: "Airbag control module", cat: "Safety (read the warning)", rule: "safety", yard: [["Airbag control module", 35.99, 5.99]], q: "airbag control module" },
];

const FIT = {
  engine: "Match the engine code on the engine label. Bolt-on parts can still differ by model year (pulley size, connectors, amperage), so compare the old part side by side or match its part number.",
  trans: "Match the transmission code/tag and drive type (FWD/AWD/4WD) — same engine isn't enough. Automatics may need the TCM matched or reprogrammed.",
  model: "Same model and generation is the safe bet; nearby years usually fit within a generation. Compare part numbers when you can.",
  module: "Must match the part number on the label exactly. Many modules are VIN-coded and need programming with a dealer or capable scan tool after swapping.",
  body: "Needs the same generation and body style; check trim (HID vs halogen, heated mirror, etc.) and paint code.",
  wheel: "Match bolt pattern, center bore, offset and size — same model and generation is the easy match. Check for TPMS sensors.",
  safety: "Used airbag modules and pretensioners are restricted in some states and many shops won't install them; crash data may need clearing. New is strongly recommended.",
};
export const fitTip = (rule) => FIT[rule] || "";

// Redesign (generation start) years for popular US models, so "same model" means the
// same generation. Not listed -> fall back to a nearby-years window with a warning.
const GENS = {
  "HONDA|ACCORD": [2008, 2013, 2018, 2023], "HONDA|CIVIC": [2006, 2012, 2016, 2022], "HONDA|CRV": [2007, 2012, 2017, 2023],
  "HONDA|PILOT": [2009, 2016, 2023], "HONDA|ODYSSEY": [2011, 2018], "TOYOTA|CAMRY": [2007, 2012, 2018, 2025],
  "TOYOTA|COROLLA": [2009, 2014, 2019], "TOYOTA|RAV4": [2006, 2013, 2019], "TOYOTA|TACOMA": [2005, 2016, 2024],
  "TOYOTA|HIGHLANDER": [2008, 2014, 2020], "CHEVROLET|SILVERADO": [2007, 2014, 2019], "GMC|SIERRA": [2007, 2014, 2019],
  "CHEVROLET|TAHOE": [2007, 2015, 2021], "CHEVROLET|EQUINOX": [2010, 2018, 2025], "CHEVROLET|MALIBU": [2008, 2013, 2016],
  "FORD|F150": [2009, 2015, 2021], "FORD|EXPLORER": [2011, 2020], "FORD|ESCAPE": [2008, 2013, 2020], "FORD|FUSION": [2006, 2013],
  "RAM|1500": [2009, 2019], "JEEP|GRANDCHEROKEE": [2011, 2022], "JEEP|WRANGLER": [2007, 2018], "NISSAN|ALTIMA": [2007, 2013, 2019],
  "NISSAN|ROGUE": [2008, 2014, 2021], "HYUNDAI|ELANTRA": [2011, 2017, 2021], "HYUNDAI|SONATA": [2011, 2015, 2020],
  "KIA|OPTIMA": [2011, 2016], "VOLKSWAGEN|GOLF": [2010, 2015, 2022], "VOLKSWAGEN|JETTA": [2011, 2019],
  "SUBARU|OUTBACK": [2010, 2015, 2020], "SUBARU|FORESTER": [2009, 2014, 2019], "DODGE|CHARGER": [2011], "DODGE|GRANDCARAVAN": [2008],
};
export function generationOf(make, model, year) {
  const k = `${n(make)}|${n(model)}`;
  const gk = Object.keys(GENS).sort((a, b) => b.length - a.length).find((g) => k.startsWith(g));
  if (!gk) return null;
  const starts = GENS[gk], y = +year;
  let i = -1;
  starts.forEach((st, j) => { if (y >= st) i = j; });
  if (i < 0) return null;
  return { from: starts[i], to: starts[i + 1] ? starts[i + 1] - 1 : null, newGen: y === starts[i] };
}

// Sister vehicles that share most mechanical parts (body panels often differ).
const TWINS = [
  [["Chevrolet|Silverado", "GMC|Sierra"], "Most mechanical, many body and interior parts (front ends differ)"],
  [["Chevrolet|Tahoe", "Chevrolet|Suburban", "GMC|Yukon", "Cadillac|Escalade"], "Mechanical and many interior parts"],
  [["Chevrolet|Colorado", "GMC|Canyon"], "Mechanical and most body parts"],
  [["Chevrolet|Equinox", "GMC|Terrain"], "Mechanical parts"],
  [["Chevrolet|Traverse", "GMC|Acadia", "Buick|Enclave"], "Mechanical parts (2009–2017 generation)"],
  [["Ford|Expedition", "Lincoln|Navigator"], "Mechanical parts"],
  [["Ford|Fusion", "Lincoln|MKZ"], "Mechanical parts"],
  [["Ford|Escape", "Lincoln|MKC", "Lincoln|Corsair"], "Mechanical parts"],
  [["Dodge|Grand Caravan", "Chrysler|Town & Country"], "Most parts (2008–2016)"],
  [["Jeep|Grand Cherokee", "Dodge|Durango"], "Mechanical parts (2011–2021)"],
  [["Dodge|Charger", "Chrysler|300", "Dodge|Challenger"], "Mechanical parts (LX/LC platform)"],
  [["Toyota|Tundra", "Toyota|Sequoia"], "Mechanical parts"],
  [["Toyota|Corolla", "Toyota|Matrix", "Pontiac|Vibe"], "Mechanical parts (2009–2013)"],
  [["Honda|Pilot", "Honda|Ridgeline"], "Mechanical parts (2017+)"],
  [["Nissan|Pathfinder", "Infiniti|QX60", "Infiniti|JX35"], "Mechanical parts (2013–2020)"],
  [["Nissan|Titan", "Nissan|Armada"], "Mechanical parts"],
  [["Nissan|Frontier", "Nissan|Xterra"], "Mechanical parts (2005–2015)"],
  [["Hyundai|Sonata", "Kia|Optima"], "Mechanical parts"],
  [["Hyundai|Santa Fe", "Kia|Sorento"], "Mechanical parts"],
  [["Hyundai|Tucson", "Kia|Sportage"], "Mechanical parts"],
  [["Hyundai|Elantra", "Kia|Forte"], "Mechanical parts"],
  [["Volkswagen|Golf", "Volkswagen|GTI", "Volkswagen|Jetta", "Audi|A3"], "Mechanical parts on the MQB platform (Golf 2015+, Jetta 2019+, A3 2015+)"],
  [["Subaru|Impreza", "Subaru|Crosstrek", "Subaru|XV"], "Mechanical and many body parts"],
  [["Subaru|Outback", "Subaru|Legacy"], "Mechanical parts"],
];

const n = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const tc = (s) => String(s || "").toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
const key = (make, model) => `${n(make)}|${n(model)}`;

const tkey = (t) => { const [mk, md] = t.split("|"); return key(mk, md); };
export function twinsFor(make, model) {
  const k = key(make, model);
  const hit = TWINS.find(([list]) => list.some((t) => k.startsWith(tkey(t))));
  if (!hit) return null;
  return { note: hit[1], models: hit[0].filter((t) => !k.startsWith(tkey(t))).map((t) => t.split("|")) };
}

// Merge EPA model rows like "VOLKSWAGEN|Golf Alltrack" across case/spelling variants.
function mergeModels(obj) {
  const out = new Map();
  for (const [mk, v] of Object.entries(obj || {})) {
    const [make, model] = mk.split("|");
    const k = key(make, model);
    const cur = out.get(k);
    if (!cur) out.set(k, { make: tc(make), model: /[a-z]/.test(model) ? model : tc(model), y0: v[0], y1: v[1], hp0: v[2], hp1: v[3] });
    else { cur.y0 = Math.min(cur.y0, v[0]); cur.y1 = Math.max(cur.y1, v[1]); if (v[2]) cur.hp0 = cur.hp0 ? Math.min(cur.hp0, v[2]) : v[2]; cur.hp1 = Math.max(cur.hp1 || 0, v[3] || 0); }
  }
  return [...out.values()];
}

/**
 * Donor groups for a vehicle + part.
 * ctx: { year, make, model, group, liters, cyl, hp, codes: [engine codes] }
 * data: { codes: codes.json, engines: engines.json }
 */
export function donorGroups(ctx, part, data) {
  const groups = [];
  const y = +ctx.year;
  const own = key(ctx.make, ctx.model);
  const near = (d, span) => d.y1 >= y - span && d.y0 <= y + span;
  const fmt = (d) => ({ name: `${d.make} ${d.model}`, years: d.y0 === d.y1 ? `${d.y0}` : `${d.y0}–${d.y1}`, own: key(d.make, d.model) === own });
  const seen = new Set();
  const push = (title, list, conf, note) => {
    const rows = list.filter((d) => { const k = key(d.make, d.model); if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => b.y1 - a.y1).map(fmt);
    if (rows.length) groups.push({ title, rows, conf, note });
  };

  if (part.rule === "engine" || part.rule === "trans") {
    for (const c of ctx.codes || []) {
      const list = mergeModels(data.codes?.[c]);
      push(`Same engine code (${c})`, list.filter((d) => near(d, 10)), "high", "From EPA certification records — the strongest free match for engine parts.");
    }
    const ek = `${ctx.group}|${(+ctx.liters).toFixed(1)}|${ctx.cyl}`;
    let list = mergeModels(data.engines?.[ek]).filter((d) => near(d, 6));
    if (ctx.hp) list = list.filter((d) => !d.hp0 || (d.hp1 >= ctx.hp * 0.88 && d.hp0 <= ctx.hp * 1.12));
    push(`Same maker, ${(+ctx.liters).toFixed(1)}L ${ctx.cyl}-cyl${ctx.hp ? `, ~${Math.round(ctx.hp)} hp` : ""}`, list, "med",
      "Likely the same engine family — confirm the engine code on the donor before pulling.");
    if (part.rule === "trans") groups.forEach((g) => (g.note += " For transmissions, also match the trans code and drive type."));
  }
  if (part.rule === "model" || part.rule === "body" || part.rule === "wheel" || part.rule === "module" || part.rule === "safety" || part.rule === "trans") {
    const span = part.rule === "module" || part.rule === "safety" ? 1 : part.rule === "body" ? 2 : 3;
    const gen = generationOf(ctx.make, ctx.model, y);
    let from = y - span, to = y + span, note;
    if (gen && part.rule !== "module" && part.rule !== "safety") {
      from = gen.from; to = gen.to ?? Math.max(y, new Date().getFullYear());
      note = `This generation runs ${gen.from}–${gen.to ?? "present"}${gen.newGen ? ` and ${y} was a redesign year, so earlier years won't match` : ""}. Mid-generation facelifts can change lights and bumpers.`;
    } else if (gen) {
      from = Math.max(gen.from, y - span); to = gen.to ? Math.min(gen.to, y + span) : y + span;
      note = "Closest years first; the part number must match.";
    } else {
      note = part.rule === "module" ? "Closest years first; the part number must match." : "Check that the donor is the same generation (body style unchanged) — redesign years don't interchange.";
    }
    groups.push({ title: gen && part.rule !== "module" && part.rule !== "safety" ? `Same model, same generation` : `Same model, nearby years`, rows: [{ name: `${tc(ctx.make)} ${ctx.model}`, years: `${from}–${to}`, own: true }],
      conf: part.rule === "module" || (!gen && part.rule === "body") ? "med" : "high", note });
  }
  if (part.rule !== "module" && part.rule !== "safety") {
    const tw = twinsFor(ctx.make, ctx.model);
    const rows = tw ? tw.models.filter(([mk, md]) => !seen.has(key(mk, md))).map(([mk, md]) => ({ name: `${mk} ${md}`, years: `around ${y}` })) : [];
    if (rows.length) groups.push({ title: "Sister vehicles", rows, conf: "med", note: tw.note + ". Body panels may differ." });
  }
  return groups;
}

// Link-outs (no scraping). Each opens the site's own search.
export function partLinks(ctx, part) {
  const ymm = `${ctx.year} ${ctx.make} ${ctx.model}`;
  const eng = part.rule === "engine" && ctx.codes?.[0] ? ` ${ctx.codes[0]}` : "";
  const q = encodeURIComponent(`${ymm} ${part.q}${eng}`);
  const rock = `https://www.rockauto.com/en/catalog/${encodeURIComponent(String(ctx.make).toLowerCase())},${ctx.year},${String(ctx.model).toLowerCase().replace(/\s+/g, "+")}`;
  return {
    price: [
      { label: "Used on eBay", url: `https://www.ebay.com/sch/i.html?_nkw=${q}&_sacat=6030&LH_ItemCondition=3000`, note: "Recyclers ship with fitment" },
      { label: "New on eBay", url: `https://www.ebay.com/sch/i.html?_nkw=${q}&_sacat=6030&LH_ItemCondition=1000`, note: "Aftermarket and OEM" },
      { label: "RockAuto (new)", url: rock, note: "Aftermarket catalog" },
      { label: "OEM part number", url: `https://www.google.com/search?q=${encodeURIComponent(`${ymm} ${part.q} OEM part number`)}`, note: "Find the genuine part # to compare" },
    ],
    yards: [
      { label: "Car-Part.com", url: "https://www.car-part.com/", note: "Full-service recyclers: priced, graded, shipped" },
      { label: "Row52 (Pick-n-Pull)", url: "https://row52.com/Search/", note: "Self-service: cars with row + date added" },
      { label: "LKQ Pick Your Part", url: "https://www.pyp.com/inventory/", note: "Self-service, 70+ yards" },
      { label: "Pull-A-Part", url: "https://www.pullapart.com/inventory/", note: "Self-service, new arrivals" },
    ],
  };
}

// Map known issues / complaint themes to parts, for "Suggested for this car".
const SUGGEST = [
  [/water pump|thermostat/i, ["waterpump", "thermostat"]], [/pcv|oil separator/i, ["pcv"]], [/coil|plug/i, ["coil"]], [/turbo/i, ["turbo"]],
  [/oil filter housing/i, ["oilhousing"]], [/cam phaser/i, ["phaser"]], [/transmission|shudder|8-speed/i, ["auto"]], [/cvt/i, ["auto"]], [/dsg/i, ["auto"]],
  [/fuel pump/i, ["fuelpump", "hpfp"]], [/injector/i, ["injector"]], [/sunroof|water leak/i, ["sunroof"]], [/power windows/i, ["regulator"]],
  [/door locks/i, ["lockact"]], [/infotainment|bluetooth/i, ["radio"]], [/backup camera/i, ["camera"]], [/a\/c/i, ["ac", "blower"]],
  [/alternator/i, ["alternator"]], [/starter/i, ["starter"]], [/headlight/i, ["headlight"]], [/steering/i, ["rack"]],
  [/wheel bearing/i, ["hub"]], [/suspension/i, ["strut", "arm"]], [/instrument cluster/i, ["cluster"]], [/abs/i, ["abs"]], [/axle/i, ["axle"]],
];
export function suggestedParts(texts) {
  const ids = [];
  for (const t of texts) for (const [re, list] of SUGGEST) if (re.test(t)) for (const id of list) if (!ids.includes(id)) ids.push(id);
  return ids.slice(0, 8).map((id) => PARTS.find((p) => p.id === id)).filter(Boolean);
}
