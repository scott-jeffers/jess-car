// Oil-change schedule (manufacturer vs. independent-expert consensus) and preventive upgrades.
//
// Everything here is curated general knowledge, not an OEM data feed:
//  - "Manufacturer" = the typical US schedule for that brand. Always confirm in the owner's
//    manual / oil-life monitor for the exact vehicle.
//  - "Expert" = the common recommendation of independent shops and engine specialists, with
//    the reasoning, so the user can decide.
//  - Upgrades come from (a) known issues for the engine family, (b) drivetrain features
//    (CVT, DSG, direct injection, cylinder deactivation, timing belt), and (c) what this
//    vehicle's own NHTSA complaints mention most.

const OEM = {
  GM: { miles: 7500, text: "Oil Life Monitor — usually 7,500–10,000 mi, max 1 year", oil: "dexos1 Gen 3 approved (viscosity on the cap, often 0W-20)" },
  FORD: { miles: 10000, text: "Intelligent Oil-Life Monitor — up to 10,000 mi / 1 year", oil: "Ford-spec synthetic blend or synthetic (EcoBoost usually 5W-30, others often 5W-20)" },
  CHRYSLER: { miles: 10000, text: "Oil change indicator — up to 10,000 mi / 1 year", oil: "Chrysler MS-6395 (0W-20 or 5W-20 typical; check the cap)" },
  TOYOTA: { miles: 10000, text: "10,000 mi / 12 months with synthetic oil", oil: "Synthetic 0W-16 or 0W-20 on most newer engines (5W-30 on some trucks / older engines)" },
  HONDA: { miles: 7500, text: "Maintenance Minder — usually 5,000–10,000 mi, max 1 year", oil: "0W-20 on most engines" },
  NISSAN: { miles: 5000, text: "5,000 mi / 6 months (standard schedule)", oil: "0W-20 or 5W-30 per the cap" },
  KIA: { miles: 7500, text: "7,500 mi / 12 months normal; 3,750–5,000 mi severe", oil: "API SP 5W-20 / 5W-30 (0W-20 on newer Smartstream engines)" },
  SUBARU: { miles: 6000, text: "6,000 mi / 6 months", oil: "0W-20 synthetic (FB/FA engines); 5W-30 on turbo EJ" },
  VW: { miles: 10000, text: "10,000 mi / 1 year", oil: "VW 502 00 / 504 00 (some 2019+ engines VW 508 00 0W-20) — check the cap" },
  AUDI: { miles: 10000, text: "10,000 mi / 1 year", oil: "VW 502 00 / 504 00 / 508 00 per engine" },
  BMW: { miles: 10000, text: "Condition Based Service — up to 10,000 mi / 1 year", oil: "BMW Longlife-01 or LL-17 FE+ (newer B-series 0W-20)" },
  MERCEDES: { miles: 10000, text: "Service A/B — 10,000 mi / 1 year", oil: "MB 229.5 / 229.71" },
  MAZDA: { miles: 7500, text: "7,500 mi / 12 months or oil-life monitor", oil: "0W-20 (Skyactiv-G), 5W-30 on 2.5T" },
  MITSUBISHI: { miles: 7500, text: "7,500 mi / 12 months", oil: "0W-20 / 5W-20 per the cap" },
};

// Known issues by engine family. `re` matches the family string from engines.js.
// `expert` overrides the expert interval (miles) when the family needs extra care.
const FAMILY = [
  { re: /EA888 Gen 3/, expert: 5000, expertWhy: "EA888 turbo direct-injection: shorter changes reduce fuel dilution and keep the timing-chain tensioner and turbo bearings happy.",
    upgrades: [
      { p: "high", t: "Water pump / thermostat housing", why: "The plastic integrated water pump and thermostat housing on Gen 3 EA888 commonly seeps or cracks between 50k and 100k mi. Slow coolant loss can overheat the engine.", when: "Inspect at every oil change for pink crust or a sweet smell; replace with the latest revision (or an aluminum aftermarket housing) at the first sign of seepage." },
      { p: "med", t: "PCV / oil separator", why: "A torn PCV diaphragm causes whistling, rough idle, lean codes (P0171) and oil consumption.", when: "Replace when symptoms appear. It's an inexpensive, quick job." },
      { p: "low", t: "Intake valve carbon (check before cleaning)", why: "Many Gen 3 versions added port injectors alongside direct injection, which keeps the intake valves much cleaner than Gen 1/2. Carbon cleaning is often unnecessary.", when: "Borescope the valves before paying for walnut blasting; clean only if misfire codes point to carbon." },
    ] },
  { re: /EA888 Gen [12]/, expert: 5000, expertWhy: "Gen 1/2 EA888 engines are known for oil consumption and timing-chain tensioner wear, both made worse by long oil intervals.",
    upgrades: [
      { p: "high", t: "Timing chain tensioner (revised part)", why: "Early tensioners can let the chain jump teeth, which destroys the engine. VW revised the tensioner part.", when: "Confirm the revised tensioner is installed; if not, replace it (ideally with chain and guides)." },
      { p: "high", t: "Check oil level every fill-up", why: "Gen 2 piston rings are prone to high oil consumption (up to 1 qt per 1,000 mi), and running low harms the turbo and chain.", when: "Every fill-up; a consumption test documents it for any warranty claim." },
      { p: "med", t: "Intake valve carbon cleaning", why: "Direct injection only: carbon builds on the intake valves and causes misfires and power loss.", when: "Walnut blast around 60k–80k mi or when misfires/carbon are confirmed." },
      { p: "med", t: "PCV valve", why: "PCV failures cause oil leaks, whistling and lean codes.", when: "Replace when symptoms appear." },
    ] },
  { re: /EA113/, expert: 5000, expertWhy: "Older turbo FSI design; oil quality protects the cam follower and turbo.",
    upgrades: [
      { p: "high", t: "Cam follower inspection", why: "The high-pressure fuel pump follower wears through and then damages the camshaft lobe — an expensive repair if missed.", when: "Inspect or replace every 30k–40k mi (a cheap part)." },
      { p: "med", t: "Intake valve carbon cleaning", why: "Direct injection only: carbon buildup on the intake valves.", when: "Around 60k–80k mi or with misfires." },
    ] },
  { re: /EcoTec3 V8|Gen V small-block V8|Vortec Gen IV V8/, expert: 5000, expertWhy: "Active/Dynamic Fuel Management lifters are sensitive to oil level and quality, especially when towing.",
    upgrades: [
      { p: "high", t: "Keep oil full and fresh (AFM/DFM lifters)", why: "Collapsed or stuck AFM/DFM lifters are one of the most-reported failures on GM V8s: a tick, misfires, and eventually a bent pushrod or a damaged cam.", when: "Change every 5k mi with dexos1 Gen 3 oil, and keep the level at FULL." },
      { p: "med", t: "Cylinder-deactivation disabler (optional)", why: "A plug-in AFM/DFM disabler keeps the engine in V8 mode, which reduces lifter cycling. It's debated: it costs about 1 mpg, and opinions differ on whether it prevents failures.", when: "Optional, mainly for towing or high-mileage trucks." },
      { p: "med", t: "8-speed shudder: fluid exchange", why: "GM 8L90/8L45 torque-converter shudder is common. GM's bulletin fix is a fluid exchange to the updated Mobil 1 LV ATF HP.", when: "At the first shudder around 25–80 mph, or proactively around 50k mi. Search the TSBs above for 'shudder'." },
    ] },
  { re: /3\.6L High Feature V6/, expert: 5000, expertWhy: "GM 3.6 V6 timing chains stretch early when oil is changed on long intervals (common on 2008–2017 engines).",
    upgrades: [
      { p: "high", t: "Watch for timing-chain codes", why: "Codes P0008, P0016, P0017 or P0018 indicate chain stretch. Catching it early avoids engine damage.", when: "If these codes appear, replace the chains, guides and tensioners together." },
    ] },
  { re: /1\.[45]L Ecotec turbo|1\.2L Ecotec|2\.0L Ecotec turbo|2\.7L turbo I4/, expert: 5000, expertWhy: "Small turbo direct-injection engines see fuel dilution and low-speed pre-ignition (LSPI). Fresh dexos1 Gen 3 oil protects the pistons.",
    upgrades: [
      { p: "med", t: "PCV / valve-cover diaphragm", why: "On 1.4T Ecotec engines the PCV diaphragm in the valve cover tears, causing whistling, oil leaks and lean codes.", when: "Replace the valve cover (PCV is integrated) when symptoms appear." },
      { p: "med", t: "Coolant leaks (water pump / outlet)", why: "Plastic coolant outlets and water pumps commonly leak on these engines.", when: "Check the coolant level monthly and look for residue at each oil change." },
    ] },
  { re: /Duramax V8 diesel \(LML\)|Duramax V8 diesel \(LGH\)/, upgrades: [
      { p: "high", t: "CP4.2 fuel pump protection", why: "The CP4.2 high-pressure pump on LML/LGH can fail and send metal through the whole fuel system, a very expensive repair.", when: "Use quality diesel, change fuel filters on time, and drain the water separator. Many owners fit a CP4 'disaster prevention' kit or convert to a CP3 pump." },
    ] },
  { re: /2\.7L EcoBoost V6 Gen 1/, expert: 5000, expertWhy: "Turbo, direct-injection only (Gen 1): shorter intervals reduce carbon and fuel dilution.",
    upgrades: [
      { p: "med", t: "Oil pan leak", why: "The composite oil pan on the Gen 1 2.7L commonly leaks at the seam.", when: "Inspect at each oil change; replace with the updated pan if it leaks." },
      { p: "med", t: "Intake valve carbon cleaning", why: "Gen 1 has direct injection only, so carbon builds up on the intake valves.", when: "Around 60k–80k mi or with misfires." },
    ] },
  { re: /2\.7L EcoBoost V6 Gen 2/, expert: 5000, expertWhy: "Twin-turbo engine, often towing — shorter intervals protect the turbos and timing chain.", upgrades: [] },
  { re: /3\.5L EcoBoost V6 Gen 1/, expert: 5000, expertWhy: "Gen 1 3.5 EcoBoost timing chains stretch with long oil intervals.",
    upgrades: [
      { p: "high", t: "Timing chain stretch", why: "A rattle on cold start or codes P0016–P0019 indicate chain stretch. Ford updated the chain and guide parts.", when: "Replace the chains, tensioners and guides with the updated parts at the first codes or rattle." },
      { p: "med", t: "Intake valve carbon cleaning", why: "Direct injection only.", when: "Around 80k mi or with misfires." },
      { p: "low", t: "Intercooler condensation misfire", why: "Humid weather plus hard acceleration can cause a stumble or limp mode. Ford released a revised intercooler/air deflector.", when: "If stumbling happens under load in humid weather, check the TSBs above for 'intercooler'." },
    ] },
  { re: /3\.5L EcoBoost V6 Gen 2/, expert: 5000, expertWhy: "Twin-turbo engine and a known cam-phaser issue, so shorter intervals help.",
    upgrades: [
      { p: "high", t: "Cam phaser rattle", why: "A cold-start rattle of a few seconds comes from the cam phasers. Ford released updated phasers through a customer satisfaction program.", when: "At the first cold-start rattle — check the recalls and TSBs above for a campaign." },
    ] },
  { re: /5\.0L Coyote V8 Gen 3|5\.0L Coyote V8 Gen 4/, upgrades: [
      { p: "med", t: "Monitor oil consumption", why: "Some 2018+ Coyote engines use noticeable oil (often blamed on the PCV system and ring design).", when: "Check the dipstick every other fill-up. If it needs more than 1 qt per 3,000 mi, document it for warranty." },
    ] },
  { re: /1\.[56]L EcoBoost I4|2\.0L EcoBoost I4|1\.5L EcoBoost I3/, expert: 5000, expertWhy: "Small turbo direct-injection engines — shorter intervals limit fuel dilution.",
    upgrades: [
      { p: "high", t: "Check coolant level monthly", why: "Several 1.5/1.6/2.0 EcoBoost engines are known for coolant leaking into the cylinders (white smoke, misfire, coolant loss). Ford ran recalls and service programs on some years.", when: "Check monthly. Unexplained coolant loss means a pressure test — check the recalls above." },
    ] },
  { re: /6\.7L Power Stroke/, upgrades: [
      { p: "high", t: "Protect the high-pressure fuel pump", why: "CP4.2 fuel pump failures are widely reported on 6.7L Power Stroke trucks. Water or poor fuel can trigger a failure that contaminates the whole fuel system.", when: "Use top-tier diesel, drain the water separator, and replace both fuel filters on schedule. Some owners add a CP4 protection kit." },
    ] },
  { re: /3\.6L Pentastar/, expert: 6000, expertWhy: "Pentastar rocker arms and lifters wear faster on long intervals or the wrong oil.",
    upgrades: [
      { p: "high", t: "Oil filter housing / cooler", why: "The plastic oil filter housing and cooler cracks and leaks oil (and sometimes coolant) at the back of the valley — very common.", when: "Look for oil pooling behind the intake. Replace with the updated (or aluminum) housing at the first leak." },
      { p: "med", t: "Rocker arm / lifter tick", why: "A ticking sound and misfire codes point to a failed rocker roller, common on 2014–2017 engines.", when: "Address it early; replace the rockers and lifters on the affected bank." },
      { p: "med", t: "Left cylinder head (2011–2013)", why: "Early engines had a cylinder-2 valve seat problem (P0300/P0302 and a tick) covered by an extended warranty.", when: "If a 2011–2013 engine shows these symptoms, check its warranty-extension status." },
    ] },
  { re: /5\.7L Hemi|6\.4L Hemi/, expert: 5000, expertWhy: "Hemi lifters and camshafts (the 'Hemi tick') are sensitive to oil condition and long idling.",
    upgrades: [
      { p: "high", t: "Lifter / camshaft health", why: "Failed roller lifters wipe the cam lobe, often linked to MDS cylinder deactivation, extended idling, and long oil intervals.", when: "Change every 5k mi, avoid long idling, and investigate any new tick right away. An MDS disabler is optional (and debated)." },
      { p: "med", t: "Exhaust manifold bolts", why: "Manifold bolts commonly snap, causing an exhaust tick when cold.", when: "When the tick appears, replace with an upgraded stud kit." },
    ] },
  { re: /Tigershark|World Engine/, expert: 5000, expertWhy: "The 2.4L Tigershark is known for oil consumption, and its MultiAir actuator needs clean oil.",
    upgrades: [
      { p: "high", t: "Check oil level every fill-up", why: "Many 2014–2017 2.4L engines burn oil, and running low ruins the MultiAir brick and bearings. FCA ran a warranty extension on some.", when: "Every fill-up. Document consumption for warranty." },
    ] },
  { re: /L15B turbo/, expert: 5000, expertWhy: "Honda's 1.5T is known for oil dilution (fuel in the oil), especially in cold climates with short trips.",
    upgrades: [
      { p: "high", t: "Oil dilution check", why: "Fuel washing into the oil raises the dipstick level and thins the oil. Honda released software updates and a warranty extension for affected CR-V/Civic models.", when: "Make sure the PCM software is updated. If the dipstick reads above FULL or smells of fuel, change the oil early." },
    ] },
  { re: /K20C turbo/, expert: 5000, expertWhy: "High-output turbo direct-injection engine — oil quality protects the turbo and cam phaser.", upgrades: [] },
  { re: /K24 Earth Dreams|K24 \(port/, upgrades: [
      { p: "low", t: "VTC actuator rattle", why: "A brief grinding rattle on cold start comes from the VTC (cam phaser) actuator.", when: "Replace the actuator if the rattle appears; it isn't urgent at first." },
    ] },
  { re: /J35 V6/, expert: 5000, expertWhy: "VCM (cylinder deactivation) increases oil consumption and plug fouling on many J35 engines.",
    upgrades: [
      { p: "high", t: "Timing belt + water pump", why: "J35 is an interference engine with a timing belt — if the belt breaks, the engine is destroyed.", when: "Per the Maintenance Minder (typically ~100k mi or 7 years). Always replace the water pump and tensioner with it." },
      { p: "med", t: "VCM side-effects", why: "Cylinder deactivation is linked to oil consumption, fouled plugs on the rear bank, and worn engine mounts.", when: "Check oil level often. A VCM disabler is optional and debated." },
    ] },
  { re: /GR V6|2GR|1GR/, upgrades: [
      { p: "med", t: "Water pump", why: "2GR/1GR water pumps commonly weep around 80k–120k mi.", when: "Look for pink crust at the pump; replace when wet." },
      { p: "med", t: "VVT-i oil line (2005–2010 2GR-FE)", why: "The rubber section of the VVT-i oil feed line can burst and dump oil. Toyota replaced it with an all-metal line.", when: "Confirm the all-metal line is installed on 2005–2010 engines." },
    ] },
  { re: /UR V8|3UR/, upgrades: [
      { p: "low", t: "Secondary air injection pump", why: "Tundra/Sequoia AI pumps and valves fail, causing limp mode and codes P2440/P2442.", when: "Replace when codes appear (Toyota extended coverage on some years)." },
    ] },
  { re: /Theta II/, expert: 5000, expertWhy: "Theta II engines had widespread connecting-rod bearing failures. Fresh oil and documented service protect both the engine and the lifetime engine warranty.",
    upgrades: [
      { p: "high", t: "Knock Sensor Detection System (KSDS) software update", why: "Hyundai/Kia's fix for Theta II rod-bearing failures includes a KSDS software update, plus a lifetime engine warranty on covered VINs.", when: "Confirm the update was done (check the recalls above) and keep every oil-change receipt." },
      { p: "high", t: "Check oil level monthly", why: "Oil consumption and low oil often come before bearing failure.", when: "Check monthly. A knock, a flashing oil light, or sudden consumption means stop and get a dealer inspection." },
    ] },
  { re: /Gamma 1\.6 T-GDI|Nu 2\.0/, expert: 5000, expertWhy: "Direct-injection engines with reported oil consumption on some years.", upgrades: [
      { p: "med", t: "Check oil level every other fill-up", why: "Some Gamma and Nu engines consume oil, and some had piston-related warranty extensions.", when: "Every other fill-up. Document consumption." },
    ] },
  { re: /FB25|FB20/, expert: 5000, expertWhy: "Early FB engines (2011–2014) had piston-ring oil consumption.",
    upgrades: [
      { p: "med", t: "Monitor oil consumption", why: "Subaru issued a piston/ring bulletin for oil consumption on early FB engines.", when: "Check monthly; run a consumption test if more than about 1 qt per 1,200 mi." },
    ] },
  { re: /EJ25 flat-4/, upgrades: [
      { p: "high", t: "Head gaskets", why: "EJ25 head gaskets commonly leak (external oil/coolant seep, or internal overheating).", when: "At the first seep, replace with multi-layer-steel (MLS) gaskets — often combined with the timing belt service." },
      { p: "high", t: "Timing belt + water pump", why: "EJ25 is a belt engine; Subaru's interval is about 105k mi.", when: "Replace the belt, idlers, tensioner and water pump together." },
    ] },
  { re: /FA20DIT|EJ257|FA24/, expert: 4000, expertWhy: "Subaru turbo direct-injection engines are sensitive to oil dilution and ring-land stress (EJ257).",
    upgrades: [
      { p: "med", t: "Intake valve carbon cleaning (FA20DIT)", why: "Direct injection only — carbon builds on the intake valves.", when: "Around 60k–80k mi or with misfires." },
      { p: "med", t: "Air/oil separator (EJ257)", why: "Reduces oil ingestion into the intake, which contributes to detonation and ring-land failure.", when: "Recommended on modified cars and those driven hard." },
    ] },
  { re: /N20 turbo I4/, expert: 6000, expertWhy: "N20 timing-chain guides wear faster with degraded oil.",
    upgrades: [
      { p: "high", t: "Timing chain guide (2012–2015)", why: "Early N20 plastic chain guides break, which can destroy the engine. A whine at 2,000–3,000 rpm is the warning sign.", when: "Inspect or replace with the updated guide and chain around 60k–80k mi on early builds." },
      { p: "med", t: "Electric water pump + thermostat", why: "BMW electric water pumps commonly fail between 60k and 90k mi with little warning (sudden overheat).", when: "Replace preventively around 70k–80k mi." },
    ] },
  { re: /N55|B58|B46\/B48/, expert: 6000, expertWhy: "Turbo direct-injection — shorter than CBS intervals reduce varnish and leak-prone gaskets.",
    upgrades: [
      { p: "med", t: "Oil filter housing & valve cover gaskets", why: "BMW gaskets harden and leak; an oil filter housing leak can drip onto the belt.", when: "Inspect at every oil change; reseal at the first seep." },
      { p: "med", t: "Electric water pump + thermostat", why: "Electric pumps fail suddenly between 60k and 90k mi.", when: "Replace preventively around 70k–80k mi (N55 especially)." },
    ] },
  { re: /N63/, expert: 5000, expertWhy: "N63 V8s run very hot in the V; oil breaks down fast and consumption is common.",
    upgrades: [
      { p: "high", t: "Oil consumption & valve stem seals", why: "N63 engines are known for high oil consumption, valve stem seals, injectors and timing chains. BMW ran an N63 'customer care package'.", when: "Change every 5k mi, check oil level every fill-up, and confirm the care-package work was done." },
    ] },
  { re: /Skyactiv-G 2\.[05]$|Skyactiv-G 2\.5$/, upgrades: [
      { p: "med", t: "Intake valve carbon", why: "Direct injection only — some 2014–2018 Skyactiv engines develop carbon-related misfires.", when: "Induction cleaning / walnut blast around 60k–80k mi or with misfires (check the TSBs above)." },
    ] },
  { re: /M274/, expert: 6000, expertWhy: "Turbo direct-injection.", upgrades: [
      { p: "med", t: "Camshaft adjuster magnet oil leak", why: "Oil leaks through the cam adjuster solenoids into the wiring harness and can reach the ECU.", when: "Check the connectors for oil; replace the magnets (and harness if oil-soaked)." },
    ] },
  { re: /QR25DE|VQ35|VQ37/, upgrades: [] },
];

const PRIORITY = { high: ["bad", "High"], med: ["warn", "Medium"], low: ["", "Low"] };

// What complaints mention -> a preventive habit, with the complaint count as the rationale.
const COMPLAINT_TIPS = {
  "Head gasket": ["Head gasket: watch coolant", "Check the coolant level monthly and stop driving at the first sign of overheating or white exhaust smoke. A combustion-gas (block) test confirms a leak early."],
  "Transmission": ["Transmission fluid service", "Many 'lifetime' fluids aren't. A drain-and-fill every 50k–60k mi (30k–40k if towing) helps prevent shift flare and shudder."],
  "Coolant leak / overheating": ["Cooling system checks", "Check the coolant level monthly, inspect hoses and the water pump at oil changes, and change coolant on the OEM interval."],
  "Water pump": ["Water pump", "Inspect for weeping at each oil change; replace with the timing service if applicable."],
  "Oil consumption / leak": ["Track oil consumption", "Check the dipstick every other fill-up and log top-ups. Documented consumption supports warranty claims."],
  "Turbo": ["Turbo care", "Warm the engine up before using boost, change oil on time, and let it idle 30–60 s after towing or hard runs."],
  "Fuel injectors": ["Injector health", "Use Top Tier fuel; a misfire on one cylinder that follows the injector when swapped confirms a bad injector."],
  "Fuel pump": ["Fuel pump", "Avoid running the tank near empty — the fuel cools the pump. Check for an open recall."],
  "Battery / drain": ["Battery", "Load-test the battery every year after year 3. Many electrical complaints trace back to a weak battery."],
  "Timing chain / belt": ["Timing chain/belt", "Change oil on time (chains) or replace the belt on schedule (belts); investigate any cold-start rattle immediately."],
  "Sunroof": ["Sunroof drains", "Clear the four sunroof drain tubes once a year to prevent water leaks and wet electronics."],
  "Water leak": ["Water leaks", "Clear the sunroof and cowl drains every year; check door membranes."],
  "Brake pads / rotors": ["Brakes", "Inspect pads and rotors at every tire rotation; replace brake fluid every 2–3 years."],
  "Tires": ["Tires", "Rotate every 5k–7.5k mi and check alignment if you see uneven wear."],
  "Ignition coils / plugs": ["Plugs & coils", "Replace spark plugs on time (turbo engines often 40k–60k mi); a misfire on one cylinder is often a coil."],
  "A/C & heat": ["A/C", "Run the A/C monthly (also in winter) to keep the seals lubricated; replace the cabin filter yearly."],
  "Rust / corrosion": ["Rust prevention", "Rinse the underbody in salt season and consider an annual oil-based undercoating."],
  "Steering": ["Steering", "Inspect tie rods and boots at every tire rotation; check for any steering recalls."],
  "Suspension": ["Suspension", "Inspect bushings and mounts at every tire rotation; clunks usually start small."],
  "Wheel bearing / hub": ["Wheel bearings", "A hum that changes when turning is a bearing; replace before it gets loose."],
};

export function maintenancePlan(ctx) {
  const { group, family = "", turbo, di, portAndDi, diesel, trans = "", gears, cylDeact, year, mined = [], complaints = 0, make = "" } = ctx;
  const oem = OEM[group] || { miles: 0, text: "Follow the owner's manual / oil-life monitor", oil: "Per the oil filler cap / owner's manual" };
  const fam = FAMILY.find((f) => f.re.test(family));
  const reasons = [];
  let expert = oem.miles || 7500;

  if (diesel) {
    reasons.push("Diesels: follow the manufacturer's interval, using the low-ash oil spec (protects the DPF). Shorten it only for heavy towing or idling.");
  } else {
    if (turbo) { expert = Math.min(expert, 5000); reasons.push("Turbocharged: oil cools the turbo's bearings and breaks down faster with heat. Most independent shops recommend about 5,000 mi."); }
    if (di && !portAndDi) { expert = Math.min(expert, turbo ? 5000 : 6000); reasons.push("Direct injection only: fuel dilution and blow-by thin the oil and feed intake-valve carbon, so shorter intervals help."); }
    else if (di && !turbo) { expert = Math.min(expert, 6000); reasons.push("Direct injection: some fuel dilution — slightly shorter intervals are cheap insurance."); }
    if (cylDeact) { expert = Math.min(expert, 5000); reasons.push("Cylinder deactivation: the switching lifters depend on clean oil at the right level."); }
    if (fam?.expert && fam.expert < expert) expert = fam.expert;
    if (fam?.expertWhy) reasons.push(fam.expertWhy);
    if (year && new Date().getFullYear() - +year >= 12) { expert = Math.min(expert, 5000); reasons.push("Older engine: worn seals and rings contaminate oil faster."); }
  }
  const differs = oem.miles && expert < oem.miles;
  if (!differs && !diesel) reasons.unshift("For this engine, independent shops generally agree with the manufacturer's interval.");

  // Upgrades: engine family first, then drivetrain features, then complaint-driven habits.
  const ups = (fam?.upgrades || []).map((u) => ({ ...u, src: "Known issue" }));
  const t = trans.toLowerCase();
  if (/continuously variable|cvt/.test(t)) ups.push({ p: "high", t: "CVT fluid service", why: "CVT belts and pulleys rely on the fluid's friction properties, which break down with heat. Most CVT failures follow neglected fluid, even when the manual says 'inspect' or 'lifetime'.", when: "Drain-and-fill every 30k–60k mi (30k if towing, in hot climates, or in city traffic) using the OEM fluid only.", src: "Drivetrain" });
  else if (/automated manual|dsg|dual.?clutch/.test(t) && /^(VW|AUDI)$/.test(group) && (+gears === 6 || /\b(2\.0|1\.8)\b/.test(family))) ups.push({ p: "high", t: "DSG fluid & filter", why: "VW's wet-clutch DSG gearboxes need fluid and filter changes; old fluid causes harsh shifts and mechatronic failure.", when: "Every 40,000 mi (VW's own interval for wet-clutch DSG).", src: "Drivetrain" });
  else if (/automatic/.test(t)) ups.push({ p: "med", t: "Automatic transmission fluid", why: "'Filled for life' usually means the warranty period. Fresh fluid reduces shudder, flare and solenoid wear.", when: "Drain-and-fill every 50k–60k mi (30k–40k if towing). Avoid power-flushing a high-mileage unit that has never been serviced.", src: "Drivetrain" });
  if (di && !portAndDi && !ups.some((u) => /carbon/i.test(u.t))) ups.push({ p: "med", t: "Intake valve carbon cleaning", why: "With direct injection only, no fuel washes the intake valves, so carbon builds up and causes misfires and power loss.", when: "Walnut blast or induction cleaning around 60k–80k mi, or when misfires point to carbon. A catch can is optional (and debated).", src: "Engine design" });
  if (turbo && !diesel) ups.push({ p: "low", t: "Spark plugs on a shorter interval", why: "Turbo engines put more stress on plugs. Worn plugs cause misfires that damage catalytic converters and can stress coils.", when: "Often 40k–60k mi, even when the schedule says 100k.", src: "Engine design" });
  ups.push({ p: "low", t: "Brake fluid flush", why: "Brake fluid absorbs water, which lowers its boiling point and corrodes ABS parts. European OEMs require it every 2 years; many others only say 'inspect'.", when: "Every 2–3 years regardless of mileage.", src: "General" });

  for (const [name, , n] of mined) {
    const tip = COMPLAINT_TIPS[name];
    if (!tip || n < Math.max(5, complaints * 0.03)) continue;
    if (ups.some((u) => u.t === tip[0])) continue;
    const pr = n >= complaints * 0.15 ? "high" : "med";
    if (name === "Transmission") {
      const tu = ups.find((u) => /transmission|CVT|DSG/i.test(u.t));
      if (tu) { tu.why += ` ${n} of ${complaints} owner complaints for this year/model mention the transmission.`; if (pr === "high") tu.p = "high"; continue; }
    }
    ups.push({ p: pr, t: tip[0], why: `${n} of ${complaints} NHTSA owner complaints for this year/model mention ${name.toLowerCase()}.`, when: tip[1], src: "Owner complaints" });
  }
  const order = { high: 0, med: 1, low: 2 };
  ups.sort((a, b) => order[a.p] - order[b.p]);
  return { oem, expert, differs, reasons, upgrades: ups, family: fam ? family : "" };
}

export { PRIORITY };
