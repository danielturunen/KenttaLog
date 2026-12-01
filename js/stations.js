// Helsingin pelastuslaitoksen pelastusasemat ja yksikkötunnukset.
// Lähde: Ensihoidon harjoitteluohje 3/2026 (17.3.2026), AS-numerot ohjeesta
// 19.8.2025. Suutarila käyttäjän tiedon mukaan (ohje listaa HE1252:n Malmin
// alle). code puuttuu asemalta, jolle ohjeissa ei ole AS-numeroa.
//
// subtitle = näkyvä lisärivi aseman nimen alla (esim. sivuasema).
// motif = aseman taustakuvio, joka viittaa aseman erityisosaamiseen. Vain
// julkisista lähteistä varmistetut (palvelutasopäätös 2024–2026, Konalan
// avaustiedote 2023, Pelastustieto 6/2012); muut saavat neutraalin kuvion.
//   radar  = Kallio, keskuspelastusasema
//   waves  = Erottaja, pelastussukeltajat
//   hex    = Konala, CBRNE-erikoisyksikkö
//   mirg   = Malmi, MIRG-ryhmä (helikopterilla aluksille)
//   harbor = Herttoniemi, venepelastus ja öljyntorjunta

export const STATIONS = [
  { code: "AS.10", name: "Kallio", full: "Kallion keskuspelastusasema", address: "Agricolankatu 15, 00530 Helsinki", units: ["HE10", "HE11", "HE1211", "HE1311", "HE1312"], color: "#e5484d", motif: "radar" },
  { code: "AS.20", name: "Erottaja", full: "Erottajan pelastusasema", address: "Korkeavuorenkatu 26, 00130 Helsinki", units: ["HE1321"], color: "#e8731f", motif: "waves" },
  { code: "AS.21", name: "Jätkäsaari", full: "Jätkäsaaren pelastusasema", address: "Tyynenmerenkatu 1, 00220 Helsinki", units: ["HE1322"], note: "Vuoronvaihto Erottajalla", color: "#d8a200" },
  { code: "AS.30", name: "Haaga", full: "Haagan pelastusasema", address: "Vanha Turun maantie 2, 00320 Helsinki", units: ["HE1231"], color: "#46a758" },
  { code: "AS.31", name: "Konala", full: "Konalan pelastusasema", address: "Muonamiehentie 13, 00390 Helsinki", units: ["HE1331"], color: "#12a594", motif: "hex" },
  { code: "AS.40", name: "Käpylä", full: "Käpylän pelastusasema", address: "Kullervonkatu 7, 00600 Helsinki", units: ["HE1341", "HE1342"], color: "#0ea5b7" },
  { code: "AS.50", name: "Malmi", full: "Malmin pelastusasema", address: "Malmin lentoasema, 00700 Helsinki", units: ["HE1251"], color: "#3b82f6", motif: "mirg" },
  // Malmin sivuasema. Väri Malmin sinisen vaaleampi sävy; erityisosaamista ei
  // ole varmistettu, joten kuvio on neutraali.
  { code: "AS.51", name: "Suutarila", full: "Suutarilan paloasema", subtitle: "Malmin sivuasema", units: ["HE1252"], color: "#60a5fa" },
  { code: "AS.60", name: "Mellunkylä", full: "Mellunkylän pelastusasema", address: "Linnanpajantie 6, 00950 Helsinki", units: ["HE1261", "HE1363"], color: "#6366f1" },
  { code: "AS.61", name: "Kontula", full: "Kontulan pelastusasema", address: "Lirokuja 6, 00940 Helsinki", units: ["HE1361"], color: "#8b5cf6" },
  // Mellunkylän sivuasema: väri Mellunkylän indigon vaaleampi sävy.
  { code: "", name: "Vuosaari", full: "Vuosaaren pelastusasema", address: "Siltikuja 1, 00980 Helsinki", units: ["HE1362"], note: "Vuoronvaihto Mellunkylässä", color: "#818cf8" },
  { code: "AS.70", name: "Herttoniemi", full: "Herttoniemen pelastusasema", address: "Sorvaajankatu 16, 00880 Helsinki", units: ["HE1371"], color: "#d6409f", motif: "harbor" },
];

// Oletuskorostusväri kun asemaa ei ole valittu.
export const DEFAULT_ACCENT = "#1f9d57";

// Aseman tunnusväri vapaan syötteen perusteella (tai oletus).
export function stationColor(value) {
  return findStation(value)?.color || null;
}

// Yksikkötunnuksen taso: HE12xx → hoitotaso (true), HE13xx → perustaso (false).
// Muut → null (ei automaattista päättelyä), esim. HE10 lääkäriyksikkö ja
// HE11 kenttäjohtaja.
export function unitLevel(unit) {
  const m = (unit || "").toUpperCase().match(/HE\s*(\d{2})/);
  if (!m) return null;
  if (m[1] === "12") return true;
  if (m[1] === "13") return false;
  return null;
}

// Aseman näyttönimi esim. "Malmi (AS.50)", tai pelkkä nimi ilman AS-numeroa.
export function stationLabel(s) {
  return s.code ? `${s.name} (${s.code})` : s.name;
}

// Päiväyksiköt: 12 tunnin yksiköt, jotka ajavat vain päivävuoroa. Lähde:
// AMK:n hoitotason harjoitteluvuorotaulukko (vihreällä merkityt), käyttäjä
// vahvisti.
export const DAY_UNITS = new Set(["HE1312", "HE1342", "HE1363"]);
export function isDayUnit(unit) {
  return DAY_UNITS.has((unit || "").trim().toUpperCase());
}

// Kaikki yksikkötunnukset (litteä lista).
export const ALL_UNITS = STATIONS.flatMap((s) => s.units);

// Etsi asema näyttötekstin tai vapaan syötteen perusteella.
export function findStation(value) {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  return (
    STATIONS.find((s) => stationLabel(s).toLowerCase() === v) ||
    STATIONS.find((s) => s.name.toLowerCase() === v) ||
    STATIONS.find((s) => s.code && s.code.toLowerCase() === v) ||
    // Tyhjä koodi sisältyisi mihin tahansa merkkijonoon, joten se ohitetaan.
    STATIONS.find((s) => (s.code && v.includes(s.code.toLowerCase())) || v.includes(s.name.toLowerCase())) ||
    null
  );
}

// Etsi asema yksikkötunnuksen perusteella.
export function stationForUnit(unit) {
  if (!unit) return null;
  const u = unit.trim().toUpperCase();
  return STATIONS.find((s) => s.units.includes(u)) || null;
}
