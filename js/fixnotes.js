// Step-by-step notes for a trouble code on a specific car, written in our own words from the
// maker's bulletin (each one read in full, linked below). Only add a note after reading its source,
// and keep `fits` to the models, years and engines that source names. Tested by tools/test_causes.mjs.
//
// fits: { y: [from, to], m: model pattern (tested on "MODEL TRIM"), l: litres, not: excluded models }
const PDF = (year, id) => `https://static.nhtsa.gov/odi/tsbs/${year}/MC-${id}.pdf`;
const GOLF_FAMILY = /^(golf|gti|golf gti|golf sportwagen|golf alltrack|alltrack)\b(?! r\b)/i;
const NOT_COVERED = /routan|^id\b|^id\.|e-golf/i;
const misfires = Array.from({ length: 9 }, (_, i) => "P030" + i);

export const FIX_NOTES = [
  {
    make: "VOLKSWAGEN", codes: ["P00AF", "P2563"],
    fits: [
      { y: [2015, 2018], m: /^golf\b(?! (r|gti|sportwagen|alltrack)\b)/i, l: 1.8 },
      { y: [2015, 2019], m: /sportwagen|alltrack/i, l: 1.8 },
      { y: [2015, 2021], m: /\bgti\b/i, l: 2 },
      { y: [2015, 2019], m: /^golf r\b/i, l: 2 },
      { y: [2019, 2024], m: /^jetta.*\bgli\b/i, l: 2 },
      { y: [2019, 2021], m: /^arteon/i, l: 2 },
      { y: [2018, 2023], m: /^atlas\b(?! cross)/i, l: 2 },
      { y: [2020, 2023], m: /^atlas cross/i, l: 2 },
    ],
    title: "Stuck turbo wastegate",
    steps: [
      "With the engine cool, try to move the wastegate rod on the turbo. If it moves easily, this isn't the fault, so keep diagnosing.",
      "If it's stiff, soak the linkage with rust remover, wait at least 30 minutes, then run the wastegate basic settings with a scan tool.",
      "If basic settings pass, grease the clevis with hot screw paste (G 052 112 A3) and clear the code. That's the whole repair.",
      "If not, remove the turbo and try to free the linkage by hand. Replace the turbo only if it stays stuck.",
    ],
    tip: "P2563 counts only with VW symptom code 14846. VW extended turbo coverage to 8.5 years or 85,000 miles, at 50%, for many of these cars. Ask a dealer to check the VIN.",
    applies: "1.8T Golf, SportWagen and Alltrack, and several 2.0T models",
    src: [["VW bulletin 21-25-01", PDF(2025, "11025438-0001")], ["Warranty extension", PDF(2025, "11023844-0001")]],
  },
  {
    make: "VOLKSWAGEN", codes: [...misfires, "P130A"], gas: true,
    fits: [{ y: [2008, 2026], not: NOT_COVERED }],
    title: "Misfire: find the one bad part first",
    steps: [
      "Fix any other stored codes first. If P1250 is stored too, the tank was probably just low.",
      "If the misfire comes and goes and P130A isn't stored, suspect the gas. Clear the code, add one bottle of VW additive (G 001770A2) to a tank at least half full, and drive it.",
      "If one cylinder keeps misfiring, swap its plug and coil (and injector if practical) with another cylinder. If the misfire follows a part, replace that part only.",
      "If it stays on the same cylinder, test the injector for internal leaks, then check compression.",
    ],
    tip: "P0300 alone is no reason to replace every coil, plug or injector.",
    applies: "all 2008–2026 gasoline VWs except the Routan",
    src: [["VW bulletin 01-16-13", PDF(2025, "11025430-0001")], ["VW bulletin 00-17-13", PDF(2025, "11025429-0001")]],
  },
  {
    make: "VOLKSWAGEN", codes: ["P0171", "P0174", "P1128", "P1130", "P1136", "P1138"], gas: true,
    fits: [{ y: [2000, 2027], not: NOT_COVERED }],
    title: "Running lean: rule out bad gas",
    steps: [
      "Ask where the car was last filled, and whether it runs rough after a cold start.",
      "Check a fuel sample. Cloudiness, water, sediment or an odd smell or color points to contaminated gas.",
      "Change stations and use Top Tier gas. VW's additive (G 001770A2) helps clear injector deposits.",
    ],
    tip: "This bulletin only covers fuel. Check the other causes below too.",
    applies: "all 2000–2027 gasoline VWs except the Routan",
    src: [["VW bulletin 01-16-15", PDF(2026, "11038146-0001")]],
  },
  {
    make: "VOLKSWAGEN", codes: ["C101C", "C101D", "C1146", "B10B3"],
    fits: [{ y: [2015, 2018], m: GOLF_FAMILY }],
    title: "Water in the driver's A-pillar connector",
    steps: [
      "Suspect this when the ABS, airbag, traction and tire pressure lights are on together with rear wheel speed sensor codes.",
      "Open the lower driver's A-pillar and check the TIUL coupling connector for water or corrosion.",
      "Find and fix the leak first. Start with clogged sunroof drains.",
      "Clean or re-pin the connector.",
    ],
    applies: "2015–2018 Golf, SportWagen and GTI (also filed for the Alltrack)",
    src: [["VW tech tip 97-19-02TT", PDF(2019, "10163514-0001")]],
  },
  {
    make: "VOLKSWAGEN", codes: ["B10F4", "B105F"],
    fits: [{ y: [2015, 2019], m: /^(golf|gti|e-golf|alltrack|sportwagen|jetta|passat|cc|tiguan|atlas|touareg)\b(?! (r|cross)\b)/i }],
    title: "Loose antenna connector",
    steps: [
      "Before you replace the satellite radio or GPS antenna, check the connectors at the antenna itself.",
      "Repair any bad connection and test again. Replace the antenna only if the connections are good.",
    ],
    applies: "2015–2019 Golf family, Jetta, Passat, CC, Tiguan, Atlas and Touareg",
    src: [["VW tech tip 91-17-06TT", PDF(2019, "10161639-0001")]],
  },
  {
    make: "VOLKSWAGEN", codes: ["B2032", "B2012"],
    fits: [{ y: [2016, 2018], m: /^(jetta|passat|cc|beetle|golf|e-golf|gti|sportwagen|alltrack|atlas|tiguan)\b(?! cross)/i }],
    title: "Cruise radar module needs coding",
    steps: [
      "Expect this after the distance control module (J428) was replaced or worked on.",
      "Put a battery maintainer on the car. This needs VW's ODIS software, online.",
      "Run the control module software configuration for J428 (address 13), then re-create or restore the function.",
      "Cycle the key between each test plan and before clearing the codes.",
    ],
    applies: "2016–2018 Golf family, Jetta, Passat, CC, Beetle, Atlas and Tiguan",
    src: [["VW tech tip 27-17-05TT", PDF(2017, "10133472-9999")]],
  },
  {
    make: "VOLKSWAGEN", codes: ["C101F"],
    fits: [{ y: [1997, 2020] }],
    title: "ABS function test left running",
    steps: [
      "The stability control test can fail to end on its own, which stores this code.",
      "In the ABS module (address 03), enter basic settings group 103. It should read \"function test inactive\". Don't press Activate.",
      "Check the ABS codes to see whether the test finished. If not, repeat it with group 93 or the guided test.",
    ],
    applies: "all 1997–2020 VWs",
    src: [["VW tech tip 45-09-05TT", PDF(2020, "10180603-0001")]],
  },
];

// car: { year, make, model, trim, litres, fuel }. An unknown engine size or fuel doesn't rule a note out
// (year/make/model lookups don't have them); the card always says which cars the note applies to.
export function fixNotesFor(car, code) {
  if (!car) return [];
  const make = String(car.make || "").toUpperCase(), year = +car.year, litres = +car.litres || 0;
  const model = String(car.model || "").trim(), name = `${model} ${car.trim || ""}`.trim();
  return FIX_NOTES.filter((n) => n.make === make && n.codes.includes(code)
    && !(n.gas && /diesel|electric/i.test(car.fuel || ""))
    && n.fits.some((f) => year >= f.y[0] && year <= f.y[1] && (!f.m || f.m.test(name)) && !(f.not && f.not.test(name)) && !(f.l && litres && Math.abs(litres - f.l) > 0.1)));
}
