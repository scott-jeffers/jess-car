// Engine family / manufacturer engine-code knowledge.
//
// Two kinds of result:
//  - "vin":    an identifier NHTSA decodes straight from this VIN (GM RPO like L84, Toyota
//              codes like A25A-FKS, Chrysler sales codes like ERB, the emissions test group).
//  - "likely": a hand-curated rule keyed on make + year + displacement + cylinders + power.
//              Good for narrowing it down; always confirm on the engine/data label.
//
// Rule fields (all optional except fam): g make group, y [from,to] model years, l liters,
// c cylinders, t turbo (true/false), hp [min,max], m model regex, e EngineModel regex,
// fam family/generation, codes likely OEM engine codes, note.

const R = (o) => o;
export const RULES = [
  // ---------------- Volkswagen / Audi ----------------
  R({ g: ["VW", "AUDI"], y: [2015, 2021], l: 1.8, c: 4, t: true, m: /golf|sportwagen|alltrack/i, fam: "EA888 Gen 3 (1.8 TSI)", codes: ["CXBB", "CXBA"], note: "Golf Mk7 family, 170 hp" }),
  R({ g: ["VW"], y: [2014, 2018], l: 1.8, c: 4, t: true, m: /jetta|passat|beetle/i, fam: "EA888 Gen 3 (1.8 TSI)", codes: ["CPKA", "CPRA"] }),
  R({ g: ["VW", "AUDI"], y: [2014, 2021], l: 1.8, c: 4, t: true, fam: "EA888 Gen 3 (1.8 TSI)", codes: ["CJSA", "CJSB", "CXBB", "CPKA", "CPRA"] }),
  R({ g: ["VW", "AUDI"], y: [2015, 2021], l: 2.0, c: 4, t: true, m: /golf r$/i, fam: "EA888 Gen 3 (2.0 TSI, high output)", codes: ["CJXC", "DJHA"] }),
  R({ g: ["VW"], y: [2015, 2021], l: 2.0, c: 4, t: true, m: /gti/i, fam: "EA888 Gen 3 (2.0 TSI)", codes: ["CHHB", "CNTC", "DLBA"] }),
  R({ g: ["VW", "AUDI"], y: [2015, 2024], l: 2.0, c: 4, t: true, fam: "EA888 Gen 3 / 3B (2.0 TSI)" }),
  R({ g: ["VW", "AUDI"], y: [2012, 2014], l: 2.0, c: 4, t: true, fam: "EA888 Gen 2 (2.0 TSI)", codes: ["CPLA", "CAEB", "CDNC"] }),
  R({ g: ["VW", "AUDI"], y: [2008, 2011], l: 2.0, c: 4, t: true, fam: "EA888 Gen 1 (2.0 TSI)", codes: ["CCTA", "CBFA"] }),
  R({ g: ["VW", "AUDI"], y: [2005, 2008], l: 2.0, c: 4, t: true, fam: "EA113 (2.0T FSI)", codes: ["BPY", "BWA"] }),
  R({ g: ["VW"], y: [2016, 2021], l: 1.4, c: 4, t: true, fam: "EA211 (1.4 TSI)", codes: ["CZTA", "DGXA"] }),
  R({ g: ["VW"], y: [2022, 2026], l: 1.5, c: 4, t: true, fam: "EA211 evo (1.5 TSI)" }),
  R({ g: ["VW"], y: [2005, 2014], l: 2.5, c: 5, fam: "EA855 2.5L inline-5", codes: ["BGQ", "CBTA", "CCCA"] }),
  R({ g: ["VW", "AUDI"], y: [2009, 2015], l: 2.0, c: 4, f: /diesel/i, fam: "EA189 (2.0 TDI)", codes: ["CJAA", "CBEA"] }),
  R({ g: ["VW", "AUDI"], y: [2015, 2016], l: 2.0, c: 4, f: /diesel/i, fam: "EA288 (2.0 TDI)", codes: ["CRUA"] }),
  R({ g: ["AUDI"], y: [2010, 2020], l: 3.0, c: 6, t: true, f: /gas/i, fam: "EA837 (3.0 TFSI supercharged V6)", codes: ["CCAA", "CTUA", "CREC"] }),

  // ---------------- Ford ----------------
  R({ g: ["FORD"], y: [2015, 2017], l: 2.7, c: 6, fam: "2.7L EcoBoost V6 Gen 1 (\"Nano\")" }),
  R({ g: ["FORD"], y: [2018, 2026], l: 2.7, c: 6, fam: "2.7L EcoBoost V6 Gen 2 (\"Nano\")" }),
  R({ g: ["FORD"], y: [2011, 2016], l: 3.5, c: 6, hp: [340, 700], fam: "3.5L EcoBoost V6 Gen 1" }),
  R({ g: ["FORD"], y: [2017, 2026], l: 3.5, c: 6, hp: [340, 700], fam: "3.5L EcoBoost V6 Gen 2" }),
  R({ g: ["FORD"], y: [2011, 2016], l: 3.5, c: 6, t: true, fam: "3.5L EcoBoost V6 Gen 1" }),
  R({ g: ["FORD"], y: [2017, 2026], l: 3.5, c: 6, t: true, fam: "3.5L EcoBoost V6 Gen 2" }),
  R({ g: ["FORD"], y: [2007, 2026], l: 3.5, c: 6, fam: "3.5L Cyclone V6 (Duratec 35 / Ti-VCT)" }),
  R({ g: ["FORD"], y: [2018, 2023], l: 3.3, c: 6, fam: "3.3L Cyclone V6 (Ti-VCT, port + direct injection)" }),
  R({ g: ["FORD"], y: [2011, 2014], l: 5.0, c: 8, fam: "5.0L Coyote V8 Gen 1" }),
  R({ g: ["FORD"], y: [2015, 2017], l: 5.0, c: 8, fam: "5.0L Coyote V8 Gen 2" }),
  R({ g: ["FORD"], y: [2018, 2020], l: 5.0, c: 8, fam: "5.0L Coyote V8 Gen 3 (port + direct injection)" }),
  R({ g: ["FORD"], y: [2021, 2026], l: 5.0, c: 8, fam: "5.0L Coyote V8 Gen 4" }),
  R({ g: ["FORD"], y: [2011, 2022], l: 6.2, c: 8, fam: "6.2L Boss V8 (SOHC)" }),
  R({ g: ["FORD"], y: [2020, 2026], l: 7.3, c: 8, fam: "7.3L \"Godzilla\" V8 (pushrod)" }),
  R({ g: ["FORD"], y: [2011, 2026], l: 6.7, c: 8, f: /diesel/i, fam: "6.7L Power Stroke V8 diesel (\"Scorpion\")" }),
  R({ g: ["FORD"], y: [2008, 2010], l: 6.4, c: 8, f: /diesel/i, fam: "6.4L Power Stroke V8 diesel" }),
  R({ g: ["FORD"], y: [2003, 2007], l: 6.0, c: 8, f: /diesel/i, fam: "6.0L Power Stroke V8 diesel" }),
  R({ g: ["FORD"], y: [2018, 2021], l: 3.0, c: 6, f: /diesel/i, fam: "3.0L Power Stroke V6 diesel (\"Lion\")" }),
  R({ g: ["FORD"], y: [2015, 2026], l: 2.3, c: 4, fam: "2.3L EcoBoost I4" }),
  R({ g: ["FORD"], y: [2010, 2026], l: 2.0, c: 4, t: true, fam: "2.0L EcoBoost I4" }),
  R({ g: ["FORD"], y: [2019, 2026], l: 1.5, c: 3, fam: "1.5L EcoBoost I3 (\"Dragon\")" }),
  R({ g: ["FORD"], y: [2014, 2019], l: 1.5, c: 4, fam: "1.5L EcoBoost I4" }),
  R({ g: ["FORD"], y: [2013, 2026], l: 1.0, c: 3, fam: "1.0L EcoBoost I3 (\"Fox\")" }),
  R({ g: ["FORD"], y: [2012, 2019], l: 1.6, c: 4, t: true, fam: "1.6L EcoBoost I4" }),
  R({ g: ["FORD"], y: [2009, 2020], l: 2.5, c: 4, fam: "2.5L Duratec I4 (Mazda L-series based)" }),

  // ---------------- Chrysler / Dodge / Jeep / Ram ----------------
  R({ g: ["CHRYSLER"], y: [2011, 2026], l: 3.6, c: 6, fam: "3.6L Pentastar V6", note: "2016+ is the upgraded Pentastar (two-step VVL on most applications)" }),
  R({ g: ["CHRYSLER"], y: [2009, 2026], l: 5.7, c: 8, fam: "5.7L Hemi V8 (\"Eagle\", VVT/MDS)" }),
  R({ g: ["CHRYSLER"], y: [2003, 2008], l: 5.7, c: 8, fam: "5.7L Hemi V8 (early, pre-VVT)" }),
  R({ g: ["CHRYSLER"], y: [2011, 2026], l: 6.4, c: 8, fam: "6.4L Hemi V8 (392 / \"Apache\")" }),
  R({ g: ["CHRYSLER"], y: [2015, 2026], l: 6.2, c: 8, fam: "6.2L supercharged Hemi V8 (Hellcat)" }),
  R({ g: ["CHRYSLER"], y: [2014, 2023], l: 3.0, c: 6, f: /diesel/i, fam: "3.0L EcoDiesel V6 (VM Motori)" }),
  R({ g: ["CHRYSLER"], y: [2007, 2026], l: 6.7, c: 6, f: /diesel/i, fam: "6.7L Cummins I6 diesel (ISB)" }),
  R({ g: ["CHRYSLER"], y: [2018, 2026], l: 2.0, c: 4, t: true, fam: "2.0L Hurricane I4 turbo (GME-T4)" }),
  R({ g: ["CHRYSLER"], y: [2022, 2026], l: 3.0, c: 6, t: true, fam: "3.0L Hurricane I6 twin-turbo" }),
  R({ g: ["CHRYSLER"], y: [2013, 2022], l: 2.4, c: 4, fam: "2.4L Tigershark I4 (MultiAir)" }),
  R({ g: ["CHRYSLER"], y: [2007, 2012], l: 2.4, c: 4, fam: "2.4L World Engine I4 (GEMA)" }),

  // ---------------- Honda / Acura ----------------
  R({ g: ["HONDA"], y: [2018, 2022], l: 1.5, c: 4, hp: [170, 250], m: /accord/i, fam: "L15B turbo I4 (Earth Dreams)", codes: ["L15BE"] }),
  R({ g: ["HONDA"], y: [2016, 2026], l: 1.5, c: 4, hp: [170, 250], fam: "L15B turbo I4 (Earth Dreams)", codes: ["L15B7"] }),
  R({ g: ["HONDA"], y: [2016, 2026], l: 1.5, c: 4, t: true, fam: "L15B turbo I4 (Earth Dreams)", codes: ["L15B7"] }),
  R({ g: ["HONDA"], y: [2013, 2022], l: 2.4, c: 4, fam: "K24 Earth Dreams (direct injection)", codes: ["K24W"] }),
  R({ g: ["HONDA"], y: [2002, 2012], l: 2.4, c: 4, fam: "K24 (port injection)", codes: ["K24Z", "K24A"] }),
  R({ g: ["HONDA"], y: [2017, 2026], l: 2.0, c: 4, t: true, fam: "K20C turbo I4", codes: ["K20C1", "K20C4"] }),
  R({ g: ["HONDA"], y: [2018, 2022], l: 2.0, c: 4, hp: [240, 320], fam: "K20C turbo I4", codes: ["K20C1", "K20C4"] }),
  R({ g: ["HONDA"], y: [2016, 2021], l: 2.0, c: 4, fam: "K20C2 I4 (naturally aspirated)", codes: ["K20C2"] }),
  R({ g: ["HONDA"], y: [2006, 2015], l: 1.8, c: 4, fam: "R18 I4", codes: ["R18A", "R18Z"] }),
  R({ g: ["HONDA"], y: [2003, 2026], l: 3.5, c: 6, fam: "J35 V6 (VCM on many applications)", codes: ["J35Y", "J35Z", "J35A"] }),
  R({ g: ["HONDA"], y: [2017, 2026], l: 3.0, c: 6, t: true, fam: "J30AC turbo V6", codes: ["J30AC"] }),

  // ---------------- Toyota / Lexus (VIN usually decodes the code; this fills the family) ----------------
  R({ g: ["TOYOTA"], y: [2018, 2026], l: 2.5, c: 4, fam: "A25A Dynamic Force I4" }),
  R({ g: ["TOYOTA"], y: [2009, 2018], l: 2.5, c: 4, fam: "2AR-FE I4", codes: ["2AR-FE"] }),
  R({ g: ["TOYOTA"], y: [2007, 2026], l: 3.5, c: 6, fam: "GR V6 (2GR)", codes: ["2GR-FE", "2GR-FKS"] }),
  R({ g: ["TOYOTA"], y: [2010, 2024], l: 4.0, c: 6, fam: "1GR-FE V6", codes: ["1GR-FE"] }),
  R({ g: ["TOYOTA"], y: [2007, 2021], l: 5.7, c: 8, fam: "3UR-FE V8", codes: ["3UR-FE"] }),
  R({ g: ["TOYOTA"], y: [2009, 2019], l: 1.8, c: 4, fam: "2ZR I4", codes: ["2ZR-FE", "2ZR-FAE"] }),
  R({ g: ["TOYOTA"], y: [2019, 2026], l: 2.0, c: 4, fam: "M20A Dynamic Force I4", codes: ["M20A-FKS"] }),
  R({ g: ["TOYOTA"], y: [2022, 2026], l: 3.4, c: 6, t: true, fam: "V35A twin-turbo V6", codes: ["V35A-FTS"] }),
  R({ g: ["TOYOTA"], y: [2022, 2026], l: 2.4, c: 4, t: true, fam: "T24A turbo I4", codes: ["T24A-FTS"] }),

  // ---------------- Nissan / Infiniti ----------------
  R({ g: ["NISSAN"], y: [2002, 2026], l: 2.5, c: 4, fam: "QR25DE I4", codes: ["QR25DE"] }),
  R({ g: ["NISSAN"], y: [2017, 2026], l: 3.5, c: 6, m: /pathfinder|murano|maxima|altima|qx60/i, fam: "VQ35DD V6 (direct injection)", codes: ["VQ35DD"] }),
  R({ g: ["NISSAN"], y: [2002, 2026], l: 3.5, c: 6, fam: "VQ35 V6", codes: ["VQ35DE", "VQ35HR"] }),
  R({ g: ["NISSAN"], y: [2009, 2020], l: 3.7, c: 6, fam: "VQ37VHR V6", codes: ["VQ37VHR"] }),
  R({ g: ["NISSAN"], y: [2016, 2026], l: 3.0, c: 6, t: true, fam: "VR30DDTT twin-turbo V6", codes: ["VR30DDTT"] }),
  R({ g: ["NISSAN"], y: [2004, 2026], l: 5.6, c: 8, fam: "VK56 V8", codes: ["VK56DE", "VK56VD"] }),
  R({ g: ["NISSAN"], y: [2007, 2019], l: 1.8, c: 4, fam: "MRA8DE I4", codes: ["MRA8DE"] }),
  R({ g: ["NISSAN"], y: [2019, 2026], l: 2.0, c: 4, t: true, fam: "KR20DDET VC-Turbo I4", codes: ["KR20DDET"] }),

  // ---------------- Hyundai / Kia / Genesis ----------------
  R({ g: ["KIA"], y: [2011, 2019], l: 2.4, c: 4, e: /gdi/i, fam: "Theta II 2.4 GDI", codes: ["G4KJ"], note: "Theta II engines were subject to recalls and an extended engine warranty. Check the recalls below." }),
  R({ g: ["KIA"], y: [2009, 2019], l: 2.4, c: 4, fam: "Theta II 2.4", codes: ["G4KJ", "G4KE"] }),
  R({ g: ["KIA"], y: [2011, 2020], l: 2.0, c: 4, t: true, fam: "Theta II 2.0 T-GDI", codes: ["G4KH"] }),
  R({ g: ["KIA"], y: [2011, 2020], l: 2.0, c: 4, hp: [230, 300], fam: "Theta II 2.0 T-GDI", codes: ["G4KH"] }),
  R({ g: ["KIA"], y: [2020, 2026], l: 2.5, c: 4, t: false, fam: "Smartstream G2.5 (Theta III)", codes: ["G4KN"] }),
  R({ g: ["KIA"], y: [2013, 2022], l: 1.6, c: 4, t: true, fam: "Gamma 1.6 T-GDI", codes: ["G4FJ"] }),
  R({ g: ["KIA"], y: [2010, 2021], l: 2.0, c: 4, fam: "Nu 2.0 I4", codes: ["G4NA", "G4NC"] }),
  R({ g: ["KIA"], y: [2011, 2026], l: 3.3, c: 6, fam: "Lambda II 3.3 V6", codes: ["G6DH", "G6DB"] }),
  R({ g: ["KIA"], y: [2011, 2026], l: 3.8, c: 6, fam: "Lambda II 3.8 V6", codes: ["G6DA", "G6DN"] }),

  // ---------------- Subaru ----------------
  R({ g: ["SUBARU"], y: [2013, 2026], l: 2.5, c: 4, t: false, fam: "FB25 flat-4", codes: ["FB25"] }),
  R({ g: ["SUBARU"], y: [2011, 2012], l: 2.5, c: 4, t: false, m: /forester/i, fam: "FB25 flat-4", codes: ["FB25"] }),
  R({ g: ["SUBARU"], y: [1996, 2012], l: 2.5, c: 4, t: false, fam: "EJ25 flat-4", codes: ["EJ253", "EJ251"] }),
  R({ g: ["SUBARU"], y: [2004, 2021], l: 2.5, c: 4, t: true, m: /sti/i, fam: "EJ257 turbo flat-4", codes: ["EJ257"] }),
  R({ g: ["SUBARU"], y: [2015, 2021], l: 2.0, c: 4, t: true, fam: "FA20DIT turbo flat-4", codes: ["FA20DIT"] }),
  R({ g: ["SUBARU"], y: [2019, 2026], l: 2.4, c: 4, t: true, fam: "FA24 turbo flat-4", codes: ["FA24F"] }),
  R({ g: ["SUBARU"], y: [2012, 2026], l: 2.0, c: 4, fam: "FB20 flat-4", codes: ["FB20"] }),
  R({ g: ["SUBARU"], y: [2008, 2019], l: 3.6, c: 6, fam: "EZ36 flat-6", codes: ["EZ36"] }),

  // ---------------- BMW / Mini ----------------
  R({ g: ["BMW"], y: [2012, 2016], l: 2.0, c: 4, fam: "N20 turbo I4", codes: ["N20B20"] }),
  R({ g: ["BMW"], y: [2016, 2026], l: 2.0, c: 4, fam: "B46/B48 turbo I4", codes: ["B46B20", "B48B20"] }),
  R({ g: ["BMW"], y: [2010, 2016], l: 3.0, c: 6, fam: "N55 turbo I6", codes: ["N55B30"] }),
  R({ g: ["BMW"], y: [2016, 2026], l: 3.0, c: 6, fam: "B58 turbo I6", codes: ["B58B30"] }),
  R({ g: ["BMW"], y: [2009, 2026], l: 4.4, c: 8, fam: "N63 twin-turbo V8", codes: ["N63B44"] }),

  // ---------------- Mazda ----------------
  R({ g: ["MAZDA"], y: [2014, 2026], l: 2.5, c: 4, t: true, fam: "Skyactiv-G 2.5T", codes: ["PY-VPTS"] }),
  R({ g: ["MAZDA"], y: [2014, 2026], l: 2.5, c: 4, fam: "Skyactiv-G 2.5", codes: ["PY-VPS"] }),
  R({ g: ["MAZDA"], y: [2012, 2026], l: 2.0, c: 4, fam: "Skyactiv-G 2.0", codes: ["PE-VPS"] }),

  // ---------------- Mercedes-Benz ----------------
  R({ g: ["MERCEDES"], y: [2015, 2019], l: 2.0, c: 4, fam: "M274 turbo I4" }),
  R({ g: ["MERCEDES"], y: [2019, 2026], l: 2.0, c: 4, fam: "M264 turbo I4" }),
  R({ g: ["MERCEDES"], y: [2015, 2020], l: 3.0, c: 6, fam: "M276 biturbo V6" }),
  R({ g: ["MERCEDES"], y: [2018, 2026], l: 3.0, c: 6, fam: "M256 turbo I6 (EQ Boost)" }),
];

// GM RPO engine codes -> family (vPIC returns the RPO for most GM VINs)
const GM_RPO = {
  L84: "5.3L EcoTec3 V8 (Gen V small-block, Dynamic Fuel Management)", L82: "5.3L EcoTec3 V8 (Gen V, AFM)", L83: "5.3L EcoTec3 V8 (Gen V, AFM)", L8B: "5.3L EcoTec3 V8 (Gen V, mild hybrid eAssist)",
  L86: "6.2L EcoTec3 V8 (Gen V, AFM)", L87: "6.2L EcoTec3 V8 (Gen V, Dynamic Fuel Management)", LT1: "6.2L Gen V small-block V8", LT2: "6.2L Gen V small-block V8 (C8 Corvette)", LT4: "6.2L supercharged Gen V small-block V8", LT5: "6.2L supercharged Gen V small-block V8",
  L8T: "6.6L Gen V gas V8 (HD)", L96: "6.0L Vortec Gen IV V8", LY6: "6.0L Vortec Gen IV V8", LC9: "5.3L Vortec Gen IV V8 (flex fuel)", LMG: "5.3L Vortec Gen IV V8 (flex fuel)", LY5: "5.3L Vortec Gen IV V8", LH6: "5.3L Vortec Gen IV V8 (AFM)", L92: "6.2L Vortec Gen IV V8", L9H: "6.2L Vortec Gen IV V8 (flex fuel)", LS3: "6.2L Gen IV small-block V8",
  LFX: "3.6L High Feature V6 (direct injection)", LGX: "3.6L High Feature V6 Gen 2", LLT: "3.6L High Feature V6 (direct injection)", LY7: "3.6L High Feature V6 (port injection)", LFY: "3.6L High Feature V6 Gen 2", LGZ: "3.6L High Feature V6 Gen 2", LF4: "3.6L twin-turbo High Feature V6", LF3: "3.6L twin-turbo High Feature V6",
  LCV: "2.5L Ecotec I4 (Gen III)", LKW: "2.5L Ecotec I4", LTG: "2.0L Ecotec turbo I4", LSY: "2.0L Ecotec turbo I4 (Gen III)", LE2: "1.4L Ecotec turbo I4 (small gas engine)", LUV: "1.4L Ecotec turbo I4", LUJ: "1.4L Ecotec turbo I4", LYX: "1.5L Ecotec turbo I4", LFV: "1.5L Ecotec turbo I4", L3T: "1.5L Ecotec turbo I4", LIH: "1.2L Ecotec turbo I3", L3B: "2.7L turbo I4 (TurboMax)",
  LEA: "2.4L Ecotec I4", LAF: "2.4L Ecotec I4 (flex fuel)", LUK: "2.4L Ecotec I4 (eAssist)", LE9: "2.4L Ecotec I4", LNF: "2.0L Ecotec turbo I4 (Gen II)", LHU: "2.0L Ecotec turbo I4",
  LM2: "3.0L Duramax I6 diesel", LZ0: "3.0L Duramax I6 diesel (LZ0)", L5P: "6.6L Duramax V8 diesel (L5P)", LML: "6.6L Duramax V8 diesel (LML)", LGH: "6.6L Duramax V8 diesel (LGH)", LMM: "6.6L Duramax V8 diesel (LMM)", LBZ: "6.6L Duramax V8 diesel (LBZ)", LLY: "6.6L Duramax V8 diesel (LLY)", LB7: "6.6L Duramax V8 diesel (LB7)", LWN: "2.8L Duramax I4 diesel", LH7: "1.6L turbo diesel I4",
  LZ9: "3.9L V6 (High Value)", LZ4: "3.5L V6 (High Value)", LV3: "4.3L EcoTec3 V6 (Gen V)", LV1: "4.3L EcoTec3 V6 (Gen V)",
};

// Toyota engine code -> family (vPIC decodes the code for most Toyota/Lexus VINs)
const TOYOTA_FAM = [
  [/^A25A/, "A25A Dynamic Force I4"], [/^M20A/, "M20A Dynamic Force I4"], [/^T24A/, "T24A turbo I4"], [/^V35A/, "V35A twin-turbo V6"],
  [/^2GR/, "GR V6 (2GR)"], [/^1GR/, "GR V6 (1GR)"], [/^3UR/, "UR V8 (3UR)"], [/^1UR/, "UR V8 (1UR)"], [/^2AR/, "AR I4 (2AR)"], [/^1AR/, "AR I4 (1AR)"],
  [/^2ZR/, "ZR I4 (2ZR)"], [/^1ZR/, "ZR I4 (1ZR)"], [/^2TR/, "TR I4 (2TR)"], [/^8AR/, "AR turbo I4 (8AR)"], [/^2AZ/, "AZ I4 (2AZ)"], [/^1NZ/, "NZ I4 (1NZ)"], [/^2NR/, "NR I4 (2NR)"], [/^M15A/, "M15A Dynamic Force I3"],
];

// Chrysler sales codes seen in vPIC "OtherEngineInfo"
const CHRYSLER_SALES = {
  ERB: "3.6L Pentastar V6", ERC: "3.6L Pentastar V6", ERG: "3.6L Pentastar V6 (eTorque)", EZH: "5.7L Hemi V8 (VVT/MDS)", EZC: "5.7L Hemi V8 (VVT)",
  EZB: "5.7L Hemi V8", EZE: "5.7L Hemi V8", EZL: "5.7L Hemi V8 (eTorque)", ESG: "6.4L Hemi V8 (392)", EXF: "3.0L EcoDiesel V6", EXN: "3.0L EcoDiesel V6 (Gen 3)",
  ED8: "2.4L Tigershark I4", ED6: "2.4L Tigershark I4", EC1: "2.0L Hurricane turbo I4", EC3: "2.0L Hurricane turbo I4 (4xe)", ETM: "6.7L Cummins I6 diesel", ETK: "6.7L Cummins I6 diesel", ETJ: "6.7L Cummins I6 diesel",
};

function matchRule(rule, ctx) {
  if (!rule.g.includes(ctx.group)) return false;
  if (rule.y && (ctx.year < rule.y[0] || ctx.year > rule.y[1])) return false;
  if (rule.l != null && Math.abs(ctx.liters - rule.l) > 0.06) return false;
  if (rule.c != null && ctx.cyl && ctx.cyl !== rule.c) return false;
  if (rule.t === true && !ctx.turbo) return false;
  if (rule.t === false && ctx.turbo) return false;
  if (rule.hp && !(ctx.hp >= rule.hp[0] && ctx.hp <= rule.hp[1])) return false;
  if (rule.m && !rule.m.test(ctx.model)) return false;
  if (rule.e && !rule.e.test(ctx.em)) return false;
  if (rule.f && !rule.f.test(ctx.fuel)) return false;
  if (!rule.f && /diesel/i.test(ctx.fuel) && rule.fam && !/diesel|tdi|cummins|duramax|power stroke/i.test(rule.fam)) return false;
  return true;
}

/**
 * @param r     vPIC DecodeVinValues result row
 * @param group make group from makeGroup()
 * @returns { family, codes:[{code, src:"vin"|"likely"}], testGroup, salesCode, note, fuelSystem }
 */
export function engineInfo(r, group) {
  if (!r) return null;
  const em = String(r.EngineModel || "");
  const other = String(r.OtherEngineInfo || "");
  const ctx = {
    group,
    year: +r.ModelYear,
    liters: +r.DisplacementL || 0,
    cyl: +r.EngineCylinders || 0,
    hp: +r.EngineHP || 0,
    turbo: r.Turbo === "Yes" || /TSI|TFSI|turbo|ecoboost|\bT-?GDI|\bTDI\b/i.test(em + " " + other),
    model: String(r.Model || ""),
    em,
    fuel: String(r.FuelTypePrimary || ""),
  };
  const out = { family: "", codes: [], testGroup: "", salesCode: "", note: "", fuelSystem: "" };

  const tg = other.match(/Test Group:\s*([A-Z0-9.]+)/i);
  if (tg) out.testGroup = tg[1];
  const sc = other.match(/Sales Code:\s*([A-Z0-9]+)/i);
  if (sc) out.salesCode = sc[1].toUpperCase();
  const fs = other.match(/(Port\/Direct Fuel Injection|Direct Injection|Port Fuel Injection|Multipoint)/i);
  if (fs) out.fuelSystem = fs[1];

  // 1) Identifiers decoded straight from the VIN
  const rpo = em.match(/^\s*(L[A-Z0-9]{2})\b/);
  if (group === "GM" && rpo) {
    out.codes.push({ code: rpo[1], src: "vin", kind: "RPO" });
    out.family = GM_RPO[rpo[1]] || "";
  }
  const tcode = em.match(/\b(\d?[A-Z]{1,2}\d{2}[A-Z]?(-[A-Z]{2,4})?)\b/);
  if (group === "TOYOTA" && tcode) {
    out.codes.push({ code: tcode[1], src: "vin" });
    out.family = (TOYOTA_FAM.find(([re]) => re.test(tcode[1])) || [])[1] || "";
  }
  if (group === "CHRYSLER" && out.salesCode) out.family = CHRYSLER_SALES[out.salesCode] || out.family;
  if (group === "KIA") {
    const kc = em.match(/\b(G\d[A-Z]{2})\b/);
    if (kc) out.codes.push({ code: kc[1], src: "vin" });
  }

  // 2) Curated rules fill in what the VIN didn't give us
  const rule = RULES.find((x) => matchRule(x, ctx));
  if (rule) {
    if (!out.family) out.family = rule.fam;
    if (!out.codes.length && rule.codes) for (const c of rule.codes) out.codes.push({ code: c, src: "likely" });
    out.note = rule.note || "";
  }
  return out.family || out.codes.length || out.testGroup || out.salesCode ? out : null;
}
