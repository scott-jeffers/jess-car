// Step-by-step notes for a trouble code on a specific car, written in our own words from the
// maker's bulletin (each one read in full, linked below). Only add a note after reading its source,
// and keep `fits` to the models, years and engines that source names. Tested by tools/test_causes.mjs.
//
// fits: { y: [from, to], m: model pattern (tested on "MODEL TRIM"), l: litres, not: excluded models }
const PDF = (year, id) => `https://static.nhtsa.gov/odi/tsbs/${year}/MC-${id}.pdf`;
const GOLF_FAMILY = /^(golf|gti|golf gti|golf sportwagen|golf alltrack|alltrack)\b(?! r\b)/i;
const NOT_COVERED = /routan|^id\b|^id\.|e-golf/i;
const misfires = Array.from({ length: 9 }, (_, i) => "P030" + i);

const MZ_33 = /^cx-[79]0\b/i; // CX-70 and CX-90
const MZ_ALL = /^(mazda ?[2356]|cx-|mx-|rx-8)/i; // not the Ford-based Tribute and B-Series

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
  // Mazda. "3.3 Turbo" is the inline six in the CX-70 and CX-90; the plug-in hybrids have their own bulletins and are left out.
  {
    make: "MAZDA", codes: ["P0010", "P0011", "P0012"],
    fits: [{ y: [2024, 2025], m: MZ_33, not: /phev/i, l: 3.3 }],
    title: "Intake cam timing motor",
    steps: [
      "Check the build date. This applies to cars built before August 26, 2024.",
      "Replace the intake cam timing (EVVT) motor and its O-ring with the updated part.",
      "Leave the cam actuator alone. Mazda says not to replace it for this.",
    ],
    applies: "2025 CX-70 and 2024–2025 CX-90 with the 3.3 Turbo",
    src: [["Mazda bulletin, June 2025", PDF(2025, "11019996-0001")]],
  },
  {
    make: "MAZDA", codes: ["P0DAB"],
    fits: [{ y: [2024, 2026], m: MZ_33, not: /phev/i, l: 3.3 }],
    title: "48V battery reads unbalanced: software first",
    steps: [
      "Check the build date. The software fix covers cars built through November 17, 2025.",
      "Have a dealer reprogram the engine computer and the 48V battery's controller (Mazda program MSP66).",
      "If the code comes back after the update, the 48V battery itself may need replacing.",
    ],
    tip: "The car may run on the engine alone, with no motor assist or auto stop. Mazda says it's still safe to drive. The update is covered by the 5-year/60,000-mile powertrain warranty.",
    applies: "2025–2026 CX-70 and 2024–2026 CX-90 with the 3.3 Turbo",
    src: [["Mazda program MSP66", PDF(2026, "11032105-0001")], ["Mazda alert, March 2025", PDF(2025, "11016241-0001")]],
  },
  {
    make: "MAZDA", codes: ["P057F", "P0B3D", "P0C7B", "P0D2D", "P2502", "P2503", "U0401"],
    fits: [{ y: [2024, 2026], m: MZ_33, not: /phev/i, l: 3.3 }],
    title: "Corroded 48V battery cable connections",
    steps: [
      "Follow Mazda's 48V shutdown steps before touching the battery.",
      "Check the three cable connections at the 48V battery's busbar for corrosion.",
      "If they're corroded, replace the 48V battery, busbar and cables together. Don't tighten past 82 in-lb (9.5 Nm).",
      "If they're clean, this isn't the cause. Go back to normal diagnosis.",
    ],
    tip: "Usually comes with a \"Hybrid System Malfunction\" message.",
    applies: "2025–2026 CX-70 and 2024–2026 CX-90 with the 3.3 Turbo",
    src: [["Mazda alert, July 2026", PDF(2026, "11035607-0001")]],
  },
  {
    make: "MAZDA", codes: ["P0462"],
    fits: [{ y: [2024, 2025], m: MZ_33, not: /phev/i, l: 3.3 }],
    title: "Second fuel level sensor in the tank",
    steps: [
      "Drain the fuel using Mazda's procedure, which repeats the drain three times.",
      "With the tank empty, read FUEL_GAUGE_RES_SUB in the body module's live data.",
      "A reading of 197–203 ohms is good, so look elsewhere. Outside that range, replace the tank. The sensor comes with it.",
    ],
    tip: "The gauge can drop fast below a quarter tank, or show fuel when the tank is empty. Until it's fixed, fill up early.",
    applies: "2025 CX-70 and 2024–2025 CX-90 with the 3.3 Turbo",
    src: [["Mazda alert, March 2025", PDF(2025, "11014998-0001")]],
  },
  {
    make: "MAZDA", codes: ["P2507", "U0156"],
    fits: [{ y: [2024, 2025], m: MZ_33 }],
    title: "Loose F1 fuse or ground",
    steps: [
      "Push the F1 fuse (25A, under the hood on the driver's side) all the way in. It ships removed and may not have been seated fully.",
      "Check that the G03 ground on the front harness is tight.",
      "Clear the codes and test again.",
    ],
    tip: "Can also cause a blank center screen, many warning lights, or an engine that only starts with the key held near the button.",
    applies: "2025 CX-70 and 2024–2025 CX-90",
    src: [["Mazda alert, October 2024", PDF(2024, "11009645-0001")]],
  },
  {
    make: "MAZDA", codes: ["P1260", "B13D3"],
    fits: [{ y: [2019, 2025], m: /^mazda3\b/i }, { y: [2020, 2021], m: /^mazda6\b/i }, { y: [2020, 2025], m: /^(cx-5|cx-30|mx-5)\b/i }, { y: [2020, 2023], m: /^cx-9\b/i },
      { y: [2022, 2023], m: /^mx-30\b/i }, { y: [2023, 2025], m: /^cx-50\b/i }, { y: [2024, 2025], m: MZ_33 }],
    title: "Key fob in power saving mode, or a phone too close",
    steps: [
      "Keep the key away from phones, and unplug chargers and gadgets from the 12V outlet. Try again.",
      "Press any button on the key. If its light stays off, power saving mode is on.",
      "To turn it off, press lock 4 times within 3 seconds, then hold lock for at least 1.5 seconds while the light is on.",
    ],
    tip: "In power saving mode the car still starts if you hold the key against the start button. A new key battery doesn't turn the mode off.",
    applies: "cars with keyless entry: 2025 CX-70, 2024–2025 CX-90, 2023–2025 CX-50, 2019–2025 Mazda3, 2020–2025 CX-5, CX-30 and MX-5, and others",
    src: [["Mazda alert, February 2025", PDF(2025, "11015003-0001")], ["Mazda alert, September 2026", PDF(2026, "11037899-0001")]],
  },
  {
    make: "MAZDA", codes: ["B1252", "U0198"],
    fits: [{ y: [2024, 2026], m: /^(mazda3|cx-30)\b/i }, { y: [2024, 2027], m: /^cx-90\b/i }, { y: [2025, 2026], m: /^cx-70\b/i }, { y: [2025, 2027], m: /^cx-50\b/i }],
    title: "Connected-services unit needs a reset",
    steps: [
      "Turn the ignition off and wait 5 minutes. Unplug the telematics unit (TCU), wait 5 more, and plug it back in.",
      "Turn the ignition on and give the message about 90 seconds to show.",
      "Still there? Ignition off for 5 minutes, then disconnect the 12V battery for 15 minutes.",
      "Replace the TCU only if both resets fail. The new one has to be set up with Mazda's software.",
    ],
    tip: "Usually comes with a \"TCU Malfunction\" message. It affects the phone app, not how the car drives. Mazda says it's working on a permanent fix.",
    applies: "2025–2026 CX-70, 2024–2027 CX-90, 2025–2027 CX-50, and 2024–2026 Mazda3 and CX-30",
    src: [["Mazda alert, September 2026", PDF(2026, "11037632-0001")]],
  },
  {
    make: "MAZDA", codes: ["B10A3"],
    fits: [{ y: [2024, 2025], m: /^(cx-[79]0|mx-5)\b/i }],
    title: "Swiveling headlight false alarm",
    steps: [
      "Check the build date. This applies to a CX-70 or CX-90 built before April 11, 2025, or an MX-5 built before September 27, 2025.",
      "Have the headlight control module (AFS) reprogrammed. No parts are needed.",
      "Clear the codes and check that the light warning stays off.",
    ],
    tip: "After the update the headlights may swivel twice at a stop. That's normal.",
    applies: "2025 CX-70, 2024–2025 CX-90 and MX-5 with swiveling headlights",
    src: [["Mazda bulletin, February 2026", PDF(2026, "11029238-0001")]],
  },
  {
    make: "MAZDA", codes: ["B1451", "B1456", "U2646"],
    fits: [{ y: [2024, 2025], m: MZ_33 }],
    title: "Power liftgate software",
    steps: [
      "Check the build date. This applies to cars built before April 8, 2025.",
      "Open the liftgate fully. Pull the F15 fuse (under the hood, driver's side) for at least 30 seconds, then put it back.",
      "Have the liftgate module reprogrammed.",
      "Clear the codes. The update can leave a pending P2610 behind.",
    ],
    applies: "2025 CX-70 and 2024–2025 CX-90 with a power liftgate",
    src: [["Mazda bulletin, May 2025", PDF(2025, "11019096-0001")]],
  },
  {
    make: "MAZDA", codes: ["P2610"],
    fits: [{ y: [2024, 2025], m: MZ_33 }],
    title: "May be left over from a software update",
    steps: [
      "Ask whether a module was just reprogrammed. Mazda says that can leave this code pending, with no check engine light.",
      "Clear it once all the work is done.",
      "If it comes back, diagnose it as a real fault.",
    ],
    applies: "2025 CX-70 and 2024–2025 CX-90 after a liftgate module update",
    src: [["Mazda bulletin, May 2025", PDF(2025, "11019096-0001")], ["Mazda bulletin, August 2025", PDF(2025, "11022623-0001")]],
  },
  {
    make: "MAZDA", codes: ["U0415"],
    fits: [{ y: [2024, 2026], m: MZ_33 }],
    title: "Won't clear after a stability control module swap",
    steps: [
      "Expect this after the DSC (stability control) module was replaced.",
      "With the power on but the engine not running, open Work Support, then Brakes, in Mazda's scan tool.",
      "Run \"Self-Diagnosing Brake Line\", then clear the code.",
    ],
    applies: "2025–2026 CX-70 and 2024–2026 CX-90",
    src: [["Mazda alert, December 2025", PDF(2026, "11026910-0001")]],
  },
  {
    make: "MAZDA", codes: ["B1041", "B108E", "C0061", "C1001", "U0415", "U0420", "U3004", "U300A"],
    fits: [{ y: [2007, 2026], m: MZ_ALL }],
    title: "Something left plugged into the OBD port",
    steps: [
      "Look for an insurance or phone-company dongle on the OBD port, including splitters and extension cables. Unplug it.",
      "Clear the codes and drive the car to see whether they come back.",
      "If nothing was plugged in, diagnose the code normally.",
    ],
    tip: "These devices can also drain the battery, so don't leave a code reader plugged in either.",
    applies: "most 2007–2026 Mazdas, including the CX-70 and CX-90",
    src: [["Mazda alert, September 2026", PDF(2026, "11037899-0001")]],
  },
  {
    make: "MAZDA", codes: ["B1182", "B119F", "C0023"],
    fits: [{ y: [2007, 2026], m: MZ_ALL }],
    title: "Check for add-on gadgets first",
    steps: [
      "B1182 (tire position): look for a plug-in air freshener.",
      "B119F (phone antenna): look for a dash cam, radar detector or toll tag.",
      "C0023 (brake light circuit): look for an add-on brake light flasher.",
      "Remove it, clear the code and test again. If there's no add-on, diagnose the code normally.",
    ],
    applies: "most 2007–2026 Mazdas, including the CX-70 and CX-90",
    src: [["Mazda alert, September 2026", PDF(2026, "11037899-0001")]],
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
