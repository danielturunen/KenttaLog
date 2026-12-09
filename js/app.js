import {
  getShifts, getShift, addShift, updateShift, deleteShift,
  addCall, updateCall, deleteCall, getAllCalls,
  getSettings, updateSettings,
  exportJSON, importJSON, clearAll,
} from "./storage.js";
import { CODE_GROUPS, CODE_MAP, ALL_CODES, URGENCY, PROCEDURES, X_SUBCODES } from "./codes.js";
import { codeInfo } from "./codeinfo.js";
import { computeStats, shiftHours, DAYPARTS, WEEKDAYS, effectiveUrgency, weekLabel, countedShifts, countedCalls } from "./stats.js";
import { ekgWaveSvg } from "./ekgwave.js";
import { STATIONS, stationLabel, ALL_UNITS, findStation, stationForUnit, stationColor, DEFAULT_ACCENT, unitLevel, isDayUnit } from "./stations.js";
import { TAB_ICONS, stationIcon, stationMotif } from "./icons.js";

// ---------- Lista + oma syöte -valitsimet (asema / yksikkö) ----------
// Sovelluksen versio – pidä samana kuin sw.js:n välimuistiversio.
const APP_VERSION = "v84";

const CUSTOM = "__custom__";

function stationComboHtml(id, value) {
  const v = value || "";
  const inList = STATIONS.some((s) => stationLabel(s) === v);
  const custom = !!v && !inList;
  return `
    <select id="${id}">
      <option value="">– valitse asema –</option>
      ${STATIONS.map((s) => `<option value="${esc(stationLabel(s))}" ${v === stationLabel(s) ? "selected" : ""}>${esc(stationLabel(s))}</option>`).join("")}
      <option value="${CUSTOM}" ${custom ? "selected" : ""}>Muu (kirjoita itse)…</option>
    </select>
    <input type="text" id="${id}-custom" placeholder="Kirjoita asema" value="${custom ? esc(v) : ""}" style="${custom ? "" : "display:none"}">
  `;
}

function unitOptionList(units, value) {
  const list = units || ALL_UNITS;
  const v = value || "";
  const inList = list.includes(v);
  const custom = !!v && !inList;
  return `
    <option value="">– valitse yksikkö –</option>
    ${list.map((u) => `<option value="${esc(u)}" ${v === u ? "selected" : ""}>${esc(u)}${isDayUnit(u) ? " · päiväyksikkö" : ""}</option>`).join("")}
    <option value="${CUSTOM}" ${custom ? "selected" : ""}>Muu (kirjoita itse)…</option>
  `;
}

function unitComboHtml(id, value, units) {
  const v = value || "";
  const inList = (units || ALL_UNITS).includes(v);
  const custom = !!v && !inList;
  return `
    <select id="${id}">${unitOptionList(units, v)}</select>
    <input type="text" id="${id}-custom" placeholder="Kirjoita yksikkö" value="${custom ? esc(v) : ""}" style="${custom ? "" : "display:none"}">
  `;
}

// Lue valitsimen arvo (lista tai oma syöte).
function readCombo(id) {
  const sel = document.getElementById(id);
  if (!sel) return "";
  if (sel.value === CUSTOM) return (val(id + "-custom") || "").trim();
  return sel.value;
}

// Kytke asema- ja yksikkövalitsin yhteen: oma-syöte näkyviin tarvittaessa,
// yksikkölista suodattuu aseman mukaan, ja yksikkö esitäyttyy.
function wireStationUnit(stationId, unitId, { onStationChange, onUnitChange } = {}) {
  const stSel = document.getElementById(stationId);
  const stCustom = document.getElementById(stationId + "-custom");
  const unSel = document.getElementById(unitId);
  const unCustom = document.getElementById(unitId + "-custom");
  const unitChanged = () => { if (onUnitChange) onUnitChange(readCombo(unitId)); };

  function refreshUnitOptions(prefill) {
    const station = findStation(readCombo(stationId));
    const current = readCombo(unitId);
    unSel.innerHTML = unitOptionList(station?.units, current);
    if (prefill && station && station.units.length && !current) {
      // Esitäytä ensimmäinen ambulanssi: lääkäriyksikkö (HE10) ja kenttäjohtaja
      // (HE11) ovat listan alussa mutta harvoin oma vuoro.
      unSel.value = station.units.find((u) => unitLevel(u) !== null) || station.units[0];
    }
    unCustom.style.display = unSel.value === CUSTOM ? "" : "none";
  }

  stSel.onchange = () => {
    stCustom.style.display = stSel.value === CUSTOM ? "" : "none";
    if (stSel.value === CUSTOM) stCustom.focus();
    refreshUnitOptions(true);
    if (onStationChange) onStationChange(findStation(readCombo(stationId)));
    unitChanged();
  };
  stCustom.oninput = () => { if (onStationChange) onStationChange(findStation(readCombo(stationId))); };
  unSel.onchange = () => {
    unCustom.style.display = unSel.value === CUSTOM ? "" : "none";
    if (unSel.value === CUSTOM) unCustom.focus();
    unitChanged();
  };
  unCustom.oninput = unitChanged;
}

const app = document.getElementById("app");
const X_OUTCOMES = CODE_GROUPS.find((g) => g.id === "x").categories[0].codes
  .map(([code, name]) => `${code} – ${name}`);
const DISPOSITIONS = [
  "Kuljetettu",
  ...X_OUTCOMES,
  "Muu",
];
// Kuljetuskohteiden pikavalinnat (Asetukset → Kuljetuskohteet). Perään tulevat
// omista keikoista useimmin käytetyt muut kohteet, jotta lista mukautuu siihen
// mitä oikeasti ajetaan.
function baseDests() {
  return getSettings().quickDests || [];
}
function quickDestinations() {
  const base = baseDests();
  const counts = {};
  for (const c of getAllCalls()) {
    if (c.destination) counts[c.destination] = (counts[c.destination] || 0) + 1;
  }
  const extra = Object.entries(counts)
    .filter(([d, n]) => n >= 2 && !base.some((b) => b.toLowerCase() === d.toLowerCase()))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([d]) => d);
  return [...base, ...extra];
}

// Potilaan ikäryhmä ilman tunnistetietoja. Rajat kuten Fisdapissa:
// lapsi alle 18 v, iäkäs 65 v ja yli.
const AGE_GROUPS = [
  { id: "lapsi", label: "Lapsi", hint: "alle 18 v" },
  { id: "aikuinen", label: "Aikuinen", hint: "18–64 v" },
  { id: "iakas", label: "Iäkäs", hint: "65 v +" },
];
const AGE_LABEL = Object.fromEntries(AGE_GROUPS.map((a) => [a.id, a.label]));

// Meilahden teho-osaston moduulit (valitaan, kun kohde on teho-osasto)
const TEHO_MODULES = ["Moduuli AB", "Moduuli C", "Moduuli ED"];
// Onko kuljetuskohde Meilahden teho-osasto?
function isTeho(dest) {
  return /teho/i.test(dest || "");
}

// X-koodin tarkennevalikon optiot (esim. X-4 -> X-41…X-45).
function xSubOptions(disposition, selected) {
  const base = (disposition || "").split(" ")[0];
  const subs = X_SUBCODES[base];
  if (!subs) return "";
  // Vanhat kirjaukset voivat sisältää tarkenteen, jota ei enää ole listalla
  // (koodisto on päivittynyt) – säilytetään valinta silti näkyvissä.
  const list = selected && !subs.some(([code]) => code === selected)
    ? [...subs, [selected, "(poistunut tarkenne)"]]
    : subs;
  return `<option value="">— valitse tarkenne —</option>` +
    list.map(([code, name]) => `<option value="${code}" ${selected === code ? "selected" : ""}>${esc(code)} ${esc(name)}</option>`).join("");
}

// ---------- Lisätietolinkit (ensihoito-online.fi) ----------
const EHO = "https://www.ensihoito-online.fi/";
const INFO_BASE = EHO + "ensihoidon-tehtavakoodit/";
// Tehtäväkoodikohtaiset sivut (varmistetut osoitteet).
const INFO_CODE = {
  "700": EHO + "eloton/", "701": EHO + "eloton/",
  "702": EHO + "702-tajuttomuus/", "703": EHO + "703-hengitysvaikeus/",
  "704": EHO + "rintakipu/", "705": EHO + "705-rytmihairio/",
  "706": EHO + "aivoverenkiertohairio/", "714": EHO + "hukkuminen/",
  "752": EHO + "752-myrkytys/", "754": EHO + "754-palovamma/",
  "771": EHO + "sokeritasapainon-hairio/", "772": EHO + "kouristelu/",
  "773": EHO + "yliherkkyysreaktio/", "774": EHO + "774-heikentynyt-yleistila-muu-sairastuminen/",
};
// Kategoriakohtaiset sivut koodin alun perusteella.
const INFO_CATEGORY = [
  { test: (c) => /^74\d?$/.test(c) || /^2\d\d$/.test(c), url: EHO + "vamma-liikenneonnettomuus/" },
];
// Poliisin koodeille ei ole sivuja ensihoito-online.fi:ssä; 2xx-kategoriasääntö
// veisi esim. 241 (rattijuopumus) liikenneonnettomuussivulle.
function hasInfoPage(code) {
  return CODE_MAP.get((code || "").toUpperCase())?.groupId !== "pol";
}
function infoUrlForCode(code) {
  if (!code) return INFO_BASE;
  if (INFO_CODE[code]) return INFO_CODE[code];
  for (const m of INFO_CATEGORY) if (m.test(code)) return m.url;
  return INFO_BASE;
}
// Avainsanavihjeet: kuvauksesta tunnistetut aiheet nostavat esiin lisätietolinkin.
const KEYWORD_TIPS = [
  // Rytmihäiriöt
  { kw: ["svt", "supraventrikulaari"], label: "Supraventrikulaarinen takykardia (SVT)", url: EHO + "supraventrikulaarinen-takykardia/" },
  { kw: ["kammiotakykardia", " vt ", "vt,", "leveäkompleksi"], label: "Kammiotakykardia", url: EHO + "kammiotakykardia/" },
  { kw: ["kääntyvien kärkien", "torsades"], label: "Kääntyvien kärkien kammiotakykardia", url: EHO + "kaantyvien-karkien-kammiotakykardia/" },
  { kw: ["eteisvärinä", "flimmeri", "flutteri", "flutter"], label: "Eteisvärinä", url: EHO + "eteisvarina/" },
  { kw: ["rytmihäiri", "takykardia", "bradykardia", "nopea syke", "tiheälyönti"], label: "Rytmihäiriö", url: EHO + "705-rytmihairio/" },
  // Sydän & rintakipu
  { kw: ["stemi", "sydäninfarkti", "infarkti", "rintakipu", "sepelvaltimo", "nstemi"], label: "Rintakipu / sydäninfarkti", url: EHO + "rintakipu/" },
  // Elvytys
  { kw: ["elvytys", "eloton", "kammiovärinä", "vf", "rosc", "defibrillaatio"], label: "Eloton / elvytys", url: EHO + "eloton/" },
  // Hengitys
  { kw: ["hengitysvaik", "astma", "copd", "keuhkopöhö", "hengenahdistus"], label: "Hengitysvaikeus", url: EHO + "703-hengitysvaikeus/" },
  // Neurologia
  { kw: ["aivoinfarkti", "avh", "halvaus", "aivoverenkierto", "tia", "fast"], label: "Aivoverenkiertohäiriö (AVH)", url: EHO + "aivoverenkiertohairio/" },
  { kw: ["kouristel", "epilept", "status epilepticus"], label: "Kouristelu", url: EHO + "kouristelu/" },
  { kw: ["tajuttom", "gcs"], label: "Tajuttomuus", url: EHO + "702-tajuttomuus/" },
  // Aineenvaihdunta
  { kw: ["hypoglykemia", "matala sokeri", "hypo ", "verensokeri", "diabet", "ketoasidoosi"], label: "Sokeritasapainon häiriö", url: EHO + "sokeritasapainon-hairio/" },
  // Allergia
  { kw: ["anafylak", "yliherkkyys", "allerg"], label: "Yliherkkyysreaktio / anafylaksia", url: EHO + "yliherkkyysreaktio/" },
  // Myrkytys
  { kw: ["myrkytys", "intoksikaatio", "yliannos", "intox"], label: "Myrkytys", url: EHO + "752-myrkytys/" },
  // Trauma
  { kw: ["aivovamma", "kallovamma", "päävamma", "pää vamma", "ptt", "kallonsisä"], label: "Aivovammapotilas", url: EHO + "vamma-liikenneonnettomuus/" },
  { kw: ["palovamma", "palanut", "savukaasu"], label: "Palovamma", url: EHO + "754-palovamma/" },
  { kw: ["hukku", "veteen", "upos"], label: "Hukkuminen", url: EHO + "hukkuminen/" },
];
function tipsFor(text) {
  const t = (text || "").toLowerCase();
  return KEYWORD_TIPS.filter((tip) => tip.kw.some((k) => t.includes(k)));
}
function tipsHtml(tips) {
  return tips.map((tip) => `<a class="tip" href="${tip.url}" target="_blank" rel="noopener">💡 ${esc(tip.label)}</a>`).join("");
}
// Lyhyt lopputulosmerkintä (X-koodille tarkenne mukaan, esim. X-51).
function dispositionShort(c) {
  if (!c.disposition) return "Kesken";
  if (c.disposition.startsWith("X-")) {
    return c.xSub || c.disposition.split(" ")[0];
  }
  return c.disposition;
}

// ---------- Reititys ----------
function route() {
  const hash = location.hash.slice(1) || "/";
  const [path, param] = hash.split("/").filter(Boolean).length
    ? parseHash(hash)
    : ["home", null];
  setActiveTab(path);
  app.scrollTop = 0;          // sisältö vierii #appissa (ks. sovelluskuori styles.css)
  window.scrollTo(0, 0);
  applyAccent(); // oletusaseman teema; vuoronäkymät korvaavat omalla asemallaan
  switch (path) {
    case "home": return renderHome();
    case "shift": return renderShiftDetail(param);
    case "summary": return renderShiftSummary(param);
    case "calls": return renderCalls();
    case "stats": return renderStats();
    case "codes": return renderCodes();
    case "tools": return renderTools();
    case "report": return renderReport();
    case "weekreport": return renderWeekReport();
    case "portfolio": return renderPortfolio();
    case "fieldguide": return renderFieldGuide();
    case "ekg": return renderEkg();
    case "settings": return renderSettings();
    default: return renderHome();
  }
}

function parseHash(hash) {
  const parts = hash.split("/").filter(Boolean);
  return [parts[0] || "home", parts[1] || null];
}

function setActiveTab(path) {
  const tab = ["shift", "summary"].includes(path) ? "home" : (["report", "weekreport", "portfolio", "fieldguide", "ekg"].includes(path) ? "tools" : path);
  document.querySelectorAll(".tabbar a").forEach((a) => {
    a.classList.toggle("active", a.dataset.tab === tab);
  });
}

// ---------- Etusivu: vuorolista / kalenteri ----------
let homeView = "list";
const calCursor = new Date();
calCursor.setDate(1);

function renderHome() {
  const shifts = getShifts();
  const s = computeStats();
  const incompleteCount = getAllCalls().filter((c) => !c.disposition).length;
  app.innerHTML = `
    <header class="page-head">
      <div>
        <h1>Vuorot</h1>
        <p class="sub">${s.shiftCount} vuoroa · ${s.callCount} keikkaa · ${s.hoursLogged} h${shifts.length > s.shiftCount ? ` · ${shifts.length - s.shiftCount} tulossa` : ""}</p>
      </div>
      <button class="btn primary" id="newShift">+ Vuoro</button>
    </header>
    ${reflectCardHtml(shifts)}
    ${todayCardHtml(shifts) || startDayCardHtml()}
    <div class="seg view-seg">
      <button type="button" data-v="list" class="${homeView === "list" ? "on" : ""}">Lista</button>
      <button type="button" data-v="calendar" class="${homeView === "calendar" ? "on" : ""}">Kalenteri</button>
    </div>
    ${incompleteCount ? `<button type="button" class="reminder" id="goIncomplete"><span class="rem-ic">⏳</span> <span><b>${incompleteCount}</b> keskeneräistä keikkaa – täydennä loppuun</span><span class="rem-go">›</span></button>` : ""}
    ${backupReminderHtml(shifts)}
    ${shifts.length === 0 ? emptyState() : ""}
    <div id="home-body"></div>
  `;
  document.getElementById("newShift").onclick = () => openShiftForm();
  wireReflectCard();
  const qsStation = document.getElementById("qs-station");
  if (qsStation) qsStation.onclick = () => openStationPicker();
  const quickStart = document.getElementById("qs-day");
  if (quickStart) {
    quickStart.onclick = () => {
      const created = addShift(newShiftDefaults());
      haptic("tap");
      location.hash = `#shift/${created.id}`;
    };
  }
  const curShift = shifts.find((x) => shiftCategory(x) === 0);
  if (curShift) {
    const tcOpen = document.getElementById("tc-open");
    const tcCall = document.getElementById("tc-call");
    if (tcOpen) tcOpen.onclick = () => { location.hash = `#shift/${curShift.id}`; };
    if (tcCall) tcCall.onclick = () => openCallForm(curShift.id);
  }
  const goInc = document.getElementById("goIncomplete");
  if (goInc) goInc.onclick = () => { callFilter = { ...callFilter, incomplete: true }; location.hash = "#calls"; };
  document.querySelectorAll(".view-seg button").forEach((b) => {
    b.onclick = () => { homeView = b.dataset.v; renderHome(); };
  });
  const body = document.getElementById("home-body");
  if (homeView === "calendar") body.innerHTML = calendarHtml(shifts);
  // Tänään-kortissa näkyvä vuoro ei toistu listassa heti sen alla.
  else body.innerHTML = shiftGroupsHtml(curShift ? shifts.filter((x) => x.id !== curShift.id) : shifts);

  if (homeView === "calendar") {
    document.getElementById("cal-prev").onclick = () => { calCursor.setMonth(calCursor.getMonth() - 1); renderHome(); };
    document.getElementById("cal-next").onclick = () => { calCursor.setMonth(calCursor.getMonth() + 1); renderHome(); };
    body.querySelectorAll("[data-shift]").forEach((el) => { el.onclick = () => { location.hash = `#shift/${el.dataset.shift}`; }; });
    body.querySelectorAll("[data-newdate]").forEach((el) => { el.onclick = () => openShiftForm(null, { date: el.dataset.newdate }); });
  }
}

function calendarHtml(shifts) {
  const y = calCursor.getFullYear(), m = calCursor.getMonth();
  const months = ["Tammikuu", "Helmikuu", "Maaliskuu", "Huhtikuu", "Toukokuu", "Kesäkuu",
    "Heinäkuu", "Elokuu", "Syyskuu", "Lokakuu", "Marraskuu", "Joulukuu"];
  const byDate = {};
  for (const s of shifts) (byDate[s.date] = byDate[s.date] || []).push(s);

  const first = new Date(y, m, 1);
  let startDow = (first.getDay() + 6) % 7; // ma=0
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const todayIso = today();

  let cells = "";
  for (let i = 0; i < startDow; i++) cells += `<div class="cal-cell empty"></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const dayShifts = byDate[iso] || [];
    const isToday = iso === todayIso;
    if (dayShifts.length) {
      const sft = dayShifts[0];
      const cls = sft.type === "day" ? "day" : sft.type === "night" ? "night" : "custom";
      const totalCalls = dayShifts.reduce((n, s) => n + (s.calls?.length || 0), 0);
      cells += `<div class="cal-cell ${cls} ${isToday ? "today" : ""}" data-shift="${sft.id}">
        <span class="cal-day">${d}</span>
        <span class="cal-badge">${totalCalls}</span>
      </div>`;
    } else {
      cells += `<div class="cal-cell ${isToday ? "today" : ""}" data-newdate="${iso}"><span class="cal-day">${d}</span></div>`;
    }
  }

  return `
    <div class="cal-head">
      <button class="iconbtn" id="cal-prev">‹</button>
      <strong>${months[m]} ${y}</strong>
      <button class="iconbtn" id="cal-next">›</button>
    </div>
    <div class="cal-grid">
      ${["ma", "ti", "ke", "to", "pe", "la", "su"].map((d) => `<div class="cal-dow">${d}</div>`).join("")}
      ${cells}
    </div>
    <div class="cal-legend">
      <span><i class="lg day"></i> Päivä 9–21</span>
      <span><i class="lg night"></i> Yö 21–9</span>
      <span><i class="lg custom"></i> Muu</span>
      <span class="muted">Numero = keikat</span>
    </div>`;
}

// Tämän päivän / käynnissä oleva vuoro nostetaan etusivun kärkeen omana
// korttinaan, josta keikan kirjaus onnistuu yhdellä napautuksella.
function todayCardHtml(shifts) {
  const cur = shifts.find((s) => shiftCategory(s) === 0);
  if (!cur) return "";
  const calls = cur.calls || [];
  const now = new Date();
  const startMin = shiftStartMin(cur);
  const endRaw = cur.endTime || (cur.type === "night" ? "09:00" : "21:00");
  const [eh, em] = endRaw.split(":").map(Number);
  let endMin = eh * 60 + em;
  let nowMin = now.getHours() * 60 + now.getMinutes();
  let total = endMin - startMin;
  if (total <= 0) total += 24 * 60; // yli keskiyön
  // Yövuorolla aamupuolella kello on "seuraavan päivän" puolella
  if (cur.date !== today()) nowMin += 24 * 60;
  const elapsed = nowMin - startMin;
  const running = elapsed >= 0 && elapsed <= total;
  const pct = running ? Math.round((elapsed / total) * 100) : 0;
  const left = running ? total - elapsed : 0;
  const leftTxt = running ? `${Math.floor(left / 60)} h ${String(left % 60).padStart(2, "0")} min jäljellä` : (elapsed < 0 ? "Alkaa myöhemmin tänään" : "Päättynyt");
  const head = cur.type === "day" ? "Päivävuoro 9–21" : cur.type === "night" ? "Yövuoro 21–9" : `Vuoro ${esc(cur.startTime || "")}–${esc(cur.endTime || "")}`;
  const st = findStation(cur.station);
  return `
    <div class="today-card" style="--sc:${stationColor(cur.station) || "var(--primary)"}">
      ${stationMotif(st)}
      <div class="tc-top">
        <span class="tc-live ${running ? "is-live" : ""}">${running ? "Vuoro käynnissä" : "Tämän päivän vuoro"}</span>
        <span class="tc-type">${head}</span>
      </div>
      ${stationLineHtml(cur.station, cur.unit)}
      <div class="tc-hero">
        <span class="tc-big">${calls.length}</span>
        <span class="tc-biglab">${calls.length === 1 ? "keikka" : "keikkaa"}</span>
        <span class="tc-left">${leftTxt}</span>
      </div>
      ${running ? `<div class="bartrack tc-bar"><div class="barfill" style="width:${pct}%"></div></div>` : ""}
      <div class="tc-actions">
        <button class="btn tinted" id="tc-open">Avaa vuoro</button>
        <button class="btn tc-newcall" id="tc-call">＋ Keikka</button>
      </div>
    </div>`;
}

// Asema kuvakkeella ja yksiköllä. Tuntematon (itse kirjoitettu) asema näkyy
// tekstinä yleiskuvakkeella.
function stationLineHtml(stationValue, unit, extra = "") {
  const st = findStation(stationValue);
  if (!stationValue) {
    return `<div class="station-line"><span class="sl-ic">${stationIcon(null, 18)}</span><span class="sl-text"><span class="sl-name muted">Asema valitsematta</span></span>${extra}</div>`;
  }
  const name = st ? st.name : stationValue;
  return `<div class="station-line">
    <span class="sl-ic">${stationIcon(st, 18)}</span>
    <span class="sl-text">
      <span class="sl-name">${esc(name)}${st ? ` <span class="sc-code">${esc(st.code)}</span>` : ""}${unit ? ` · ${esc(unit)}` : ""}</span>
      ${st?.subtitle ? `<span class="sl-sub">${esc(st.subtitle)}</span>` : ""}
    </span>
    ${extra}
  </div>`;
}

// Vuoron loppuhetki (päivä 21:00, yö seuraavana aamuna 09:00, muu oma loppuaika).
function shiftEndDate(s) {
  const startMin = shiftStartMin(s);
  const [h, m] = (s.endTime || (s.type === "night" ? "09:00" : "21:00")).split(":").map(Number);
  let endMin = h * 60 + m;
  if (endMin <= startMin) endMin += 24 * 60;
  const d = new Date(s.date + "T00:00:00");
  d.setMinutes(endMin);
  return d;
}

// Päivän oppi: kun vuoro on päättynyt eikä sille ole kirjoitettu mitään,
// etusivu kysyy yhden asian. Ilmoitukset eivät toimi iPhonen kotivalikko-
// sovelluksessa ilman palvelinta, joten kysymys tulee seuraavalla avauksella.
// Vain kolmen päivän sisällä päättyneet: vanhempaa ei enää muista tarkasti.
function pendingReflectShift(shifts) {
  const now = new Date();
  return shifts
    .filter((s) => (s.calls || []).length && !(s.notes || "").trim() && !s.reflectAsked)
    .map((s) => ({ s, end: shiftEndDate(s) }))
    .filter(({ end }) => end <= now && now - end < 3 * 86400000)
    .sort((a, b) => b.end - a.end)[0]?.s || null;
}
function reflectCardHtml(shifts) {
  const s = pendingReflectShift(shifts);
  if (!s) return "";
  const calls = (s.calls || []).slice().sort((a, b) => callShiftMinute(s, a) - callShiftMinute(s, b));
  // Muistin tueksi päivän tehtävät, sama koodi kertaalleen lukumäärällä.
  const byCode = new Map();
  for (const c of calls) byCode.set(c.code || "?", (byCode.get(c.code || "?") || 0) + 1);
  const codes = [...byCode].map(([code, n]) => {
    const name = CODE_MAP.get(code)?.name || "";
    return `<span class="rc-code"><b>${esc(code)}</b>${name ? " " + esc(name) : ""}${n > 1 ? ` ×${n}` : ""}</span>`;
  }).join("");
  return `
    <div class="reflect-card" data-rshift="${s.id}">
      <div class="rc-top">${shiftTypeName(s)} päättyi · ${formatDate(s.date)} · ${calls.length} keikkaa</div>
      <h3>Mikä oli päivän tärkein oppi?</h3>
      <div class="rc-codes">${codes}</div>
      <textarea id="rc-text" rows="3" placeholder="Yksi asia riittää. Tallentuu vuoron oppimispäiväkirjaan."></textarea>
      <div class="rc-actions">
        <button type="button" class="btn ghost" id="rc-skip">Ohita</button>
        <button type="button" class="btn primary" id="rc-save">Tallenna</button>
      </div>
    </div>`;
}
function wireReflectCard() {
  const card = document.querySelector(".reflect-card");
  if (!card) return;
  const id = card.dataset.rshift;
  document.getElementById("rc-save").onclick = () => {
    const text = val("rc-text").trim();
    if (!text) { document.getElementById("rc-text").focus(); return; }
    updateShift(id, { notes: text });
    haptic("ok");
    toast("Tallennettu oppimispäiväkirjaan");
    renderHome();
  };
  document.getElementById("rc-skip").onclick = () => {
    updateShift(id, { reflectAsked: true });
    renderHome();
  };
}

// Kun tälle päivälle ei ole vuoroa, etusivun kärjessä on yhden napautuksen
// päivävuoron aloitus oletusasemalle. Tavallinen vuoro on päivävuoro, joten
// sen ei pitäisi vaatia lomaketta.
function startDayCardHtml() {
  const d = newShiftDefaults();
  const st = findStation(d.station);
  return `
    <div class="today-card start-card" style="--sc:${stationColor(d.station) || "var(--primary)"}">
      ${stationMotif(st)}
      <div class="tc-top">
        <span class="tc-live">Ei vuoroa tänään</span>
        <span class="tc-type">Päivävuoro 9–21 · ${d.ht ? "HT" : "PT"}</span>
      </div>
      ${stationLineHtml(d.station, d.unit, `<button type="button" class="link-btn" id="qs-station">${d.station ? "Vaihda" : "Valitse asema"}</button>`)}
      <button class="btn primary qs-btn" id="qs-day">Aloita päivävuoro</button>
      <p class="qs-note">Muu vuoro tai päivä: <b>+ Vuoro</b> ylhäältä.</p>
    </div>`;
}

// Muistuta varmuuskopiosta, kun dataa on kertynyt eikä kopiota ole otettu
// kahteen viikkoon (tiedot ovat vain tämän selaimen muistissa).
function backupReminderHtml(shifts) {
  if (shifts.length < 3) return "";
  const last = getSettings().lastBackup || "";
  if (last) {
    const days = Math.floor((new Date(today() + "T00:00:00") - new Date(last + "T00:00:00")) / 86400000);
    if (days < 14) return "";
  }
  return `<a class="reminder backup-rem" href="#settings"><span class="rem-ic">💾</span> <span>${last ? "Edellisestä varmuuskopiosta on yli 2 viikkoa" : "Et ole vielä ottanut varmuuskopiota"} – tiedot ovat vain tällä laitteella</span><span class="rem-go">›</span></a>`;
}

function emptyState() {
  return `
    <div class="empty">
      <div class="empty-icon">🚑</div>
      <h2>Tervetuloa KenttäLogiin</h2>
      <p>Kirjaa työharjoittelusi vuorot ja niiden keikat. Aloita lisäämällä ensimmäinen vuoro.</p>
      <p class="note">🔒 Älä kirjaa potilaan tunnistetietoja (nimi, hetu, osoite). Pidä merkinnät yleisellä tasolla.</p>
    </div>`;
}

// Vuoron suhde nykyhetkeen: 0 = tänään / käynnissä, 1 = tuleva, 2 = mennyt.
function shiftCategory(s, now = new Date()) {
  const todayISO = localISO(now);
  const yest = new Date(now); yest.setDate(yest.getDate() - 1);
  if (s.date === todayISO) return 0;
  // Yövuoro (21–9) jatkuu seuraavan päivän aamuun → käynnissä klo < 9
  if (s.type === "night" && s.date === localISO(yest) && now.getHours() < 9) return 0;
  if (s.date > todayISO) return 1;
  return 2;
}

function shiftStartMin(s) {
  const t = s.startTime || (s.type === "night" ? "21:00" : "09:00");
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
// Keikan paikka vuorossa minuutteina vuoron alusta. Yövuorossa 00:30 on
// myöhemmin kuin 23:00, vaikka kellonaikana pienempi. Ilman aikaa = alkuun.
function callShiftMinute(shift, c) {
  if (!c.time) return -1;
  const [h, m] = c.time.split(":").map(Number);
  let min = h * 60 + m;
  if (min < shiftStartMin(shift)) min += 24 * 60;
  return min;
}
// Uusin ensin: ensin päivämäärä, sitten paikka vuorossa.
function newestCallFirst(a, b) {
  if (a.shift.date !== b.shift.date) return a.shift.date < b.shift.date ? 1 : -1;
  return callShiftMinute(b.shift, b) - callShiftMinute(a.shift, a);
}

function shiftTypeName(s) {
  return s.type === "day" ? "Päivävuoro" : s.type === "night" ? "Yövuoro" : "Vuoro";
}

// Ryhmittely: nykyinen + tulevat ylhäällä (aikajärjestyksessä), menneet erikseen alla.
function shiftGroupsHtml(shifts) {
  const now = new Date();
  const active = [], past = [];
  for (const s of shifts) (shiftCategory(s, now) === 2 ? past : active).push(s);
  const byDateAsc = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : shiftStartMin(a) - shiftStartMin(b));
  active.sort(byDateAsc);
  past.sort((a, b) => -byDateAsc(a, b)); // menneet: uusin ensin

  const block = (s, isPast) =>
    `<div class="shift-block${isPast ? " past" : ""}"><div class="shift-date">${formatDateLong(s.date)}</div>${shiftCard(s)}</div>`;

  let html = `<div class="list">${active.map((s) => block(s, false)).join("")}</div>`;
  if (past.length) {
    html += `<div class="group-div">Menneet vuorot</div>`;
    html += `<div class="list">${past.map((s) => block(s, true)).join("")}</div>`;
  }
  return html;
}

function shiftCard(s) {
  const calls = s.calls || [];
  const tag = s.type === "day"
    ? `<span class="pill day">Päivä 9–21</span>`
    : s.type === "night"
      ? `<span class="pill night">Yö 21–9</span>`
      : `<span class="pill">${esc(s.startTime || "")}–${esc(s.endTime || "")}</span>`;
  const dots = calls.slice(0, 12).map((c) => {
    const col = URGENCY[effectiveUrgency(c)]?.color || "#888";
    return `<span class="dot" style="background:${col}" title="${esc(c.code || "")}"></span>`;
  }).join("");
  const level = s.ht === false ? `<span class="pill pt">PT</span>` : `<span class="pill ht">HT</span>`;
  const today = shiftCategory(s) === 0 ? `<span class="pill now">Tänään</span>` : "";
  const sub = [s.unit, s.station].filter(Boolean).map(esc).join(" · ");
  const accent = stationColor(s.station) || "var(--primary)";
  return `
    <a class="card shift-card${today ? " is-today" : ""}" href="#shift/${s.id}" style="--sc:${accent}">
      <div class="card-top">
        <div class="date">${shiftTypeName(s)}</div>
        <span class="pills">${today}${level}${tag}</span>
      </div>
      ${sub ? `<div class="muted card-sub">${sub}</div>` : ""}
      <div class="card-bottom">
        <span class="count">${calls.length} keikkaa</span>
        <span class="dots">${dots}</span>
      </div>
    </a>`;
}

// ---------- Vuoron lisäys / muokkaus ----------
// Uuden vuoron oletukset: päivävuoro, oletusasema ja -yksikkö. Taso päätellään
// yksiköstä (HE12xx = HT), muuten asetuksesta.
function newShiftDefaults(date = today()) {
  const st = getSettings();
  const unit = st.defaultUnit || "";
  const lvl = unitLevel(unit);
  return {
    date,
    type: "day",
    station: st.defaultStation || "",
    unit,
    ht: lvl !== null ? lvl : st.defaultHt !== false,
  };
}

// existing = muokattava vuoro; preset = uuden vuoron esitäytöt (esim. kalenterin päivä).
function openShiftForm(existing, preset = {}) {
  const s = existing || { ...newShiftDefaults(), ...preset };
  const isDay = s.type === "day", isNight = s.type === "night";
  const isCustom = !isDay && !isNight;
  const isHt = s.ht !== false;
  openModal(existing ? "Muokkaa vuoroa" : "Uusi vuoro", `
    <label>Päivämäärä
      <input type="date" id="f-date" value="${esc(s.date)}">
    </label>
    <label>Vuorotyyppi
      <div class="seg" id="f-type">
        <button type="button" data-t="day" class="${isDay ? "on" : ""}">Päivä 9–21</button>
        <button type="button" data-t="night" class="${isNight ? "on" : ""}">Yö 21–9</button>
        <button type="button" data-t="custom" class="${isCustom ? "on" : ""}">Muu</button>
      </div>
    </label>
    <div id="f-customtimes" class="row" style="${isCustom ? "" : "display:none"}">
      <label>Alku<input type="time" id="f-start" value="${esc(s.startTime || "")}"></label>
      <label>Loppu<input type="time" id="f-end" value="${esc(s.endTime || "")}"></label>
    </div>
    <label>Taso
      <div class="seg" id="f-ht">
        <button type="button" data-ht="1" class="${isHt ? "on" : ""}">Hoitotaso (HT)</button>
        <button type="button" data-ht="0" class="${isHt ? "" : "on"}">Perustaso (PT)</button>
      </div>
    </label>
    <label>Asema / tukikohta
      ${stationComboHtml("f-station", s.station)}
    </label>
    <label>Yksikkö
      ${unitComboHtml("f-unit", s.unit, findStation(s.station)?.units)}
      <div class="hint" id="f-unithint"></div>
    </label>
    <label>Muistiinpanot / oppimispäiväkirja
      <textarea id="f-notes" rows="3" placeholder="Mitä opit tänään?">${esc(s.notes || "")}</textarea>
    </label>
  `, {
    onSave: () => {
      let type = document.querySelector("#f-type .on")?.dataset.t || "day";
      const patch = {
        date: val("f-date") || today(),
        type,
        startTime: type === "custom" ? val("f-start") : "",
        endTime: type === "custom" ? val("f-end") : "",
        ht: (document.querySelector("#f-ht .on")?.dataset.ht ?? "1") === "1",
        unit: readCombo("f-unit"),
        station: readCombo("f-station"),
        notes: val("f-notes"),
      };
      if (existing) updateShift(existing.id, patch);
      else {
        const created = addShift(patch);
        location.hash = `#shift/${created.id}`;
      }
      closeModal();
      route();
    },
    extra: existing ? {
      label: "Poista vuoro",
      danger: true,
      action: () => {
        if (confirm("Poistetaanko vuoro ja sen keikat?")) {
          const removed = structuredClone(existing);
          deleteShift(existing.id);
          closeModal();
          location.hash = "#/";
          toast("Vuoro poistettu", {
            label: "Kumoa",
            ms: 8000,
            action: () => { addShift(removed); route(); },
          });
        }
      },
    } : null,
  });

  // tyyppivalinnan logiikka
  // Päiväyksikkö (12 h) yö- tai muussa vuorossa on todennäköisesti valintavirhe.
  const updateUnitHint = () => {
    const type = document.querySelector("#f-type .on")?.dataset.t || "day";
    const unit = readCombo("f-unit");
    document.getElementById("f-unithint").textContent = type !== "day" && isDayUnit(unit)
      ? `${unit} on päiväyksikkö (12 h) – ajaa vain päivävuoroa.` : "";
  };
  document.querySelectorAll("#f-type button").forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll("#f-type button").forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      document.getElementById("f-customtimes").style.display = b.dataset.t === "custom" ? "" : "none";
      updateUnitHint();
    };
  });
  // tasovalinnan logiikka
  const setHt = (ht) => document.querySelectorAll("#f-ht button").forEach((x) => x.classList.toggle("on", x.dataset.ht === (ht ? "1" : "0")));
  document.querySelectorAll("#f-ht button").forEach((b) => {
    b.onclick = () => setHt(b.dataset.ht === "1");
  });
  // asema → suodata yksikkövalinnat; yksikkö → automaattinen taso (HE12=HT, HE13=PT)
  wireStationUnit("f-station", "f-unit", {
    onUnitChange: (unit) => { const lvl = unitLevel(unit); if (lvl !== null) setHt(lvl); updateUnitHint(); },
  });
  updateUnitHint();
  // uudessa vuorossa esitäytä taso oletusyksikön mukaan
  if (!existing) { const lvl = unitLevel(readCombo("f-unit")); if (lvl !== null) setHt(lvl); }
}

// ---------- Vuoron tarkka näkymä + keikat ----------
function renderShiftDetail(id) {
  const s = getShift(id);
  if (!s) { location.hash = "#/"; return; }
  applyShiftAccent(s);
  // Uusin keikka ylimpänä: vuoron aikana kiinnostaa juuri edellinen tehtävä.
  const calls = (s.calls || []).slice().sort((a, b) => callShiftMinute(s, b) - callShiftMinute(s, a));
  const head = s.type === "day" ? "Päivävuoro 9–21"
    : s.type === "night" ? "Yövuoro 21–9"
      : `Vuoro ${esc(s.startTime || "")}–${esc(s.endTime || "")}`;
  app.innerHTML = `
    <header class="page-head stacked">
      <div>
        <a class="back" href="#/">‹ Vuorot</a>
        <h1>${formatDate(s.date)}</h1>
        <p class="sub">${s.ht === false ? "PT" : "HT"} · ${head} · ${shiftHours(s)} h</p>
        ${s.station || s.unit ? stationLineHtml(s.station, s.unit) : ""}
      </div>
      <div class="head-actions">
        <button class="btn ghost" id="summaryBtn">Yhteenveto</button>
        <button class="btn ghost" id="editShift">Muokkaa</button>
      </div>
    </header>
    ${s.notes ? `<div class="notebox">📝 ${esc(s.notes)}</div>` : ""}
    <div class="section-head">
      <h2>Keikat (${calls.length})</h2>
      <button class="btn primary" id="newCall">+ Keikka</button>
    </div>
    <div class="list">
      ${calls.length === 0 ? `<p class="muted center">Ei vielä keikkoja tällä vuorolla.</p>` : calls.map((c) => callRow(s.id, c)).join("")}
    </div>
    <button class="fab" id="fabCall" aria-label="Lisää keikka">+</button>
  `;
  document.getElementById("editShift").onclick = () => openShiftForm(s);
  document.getElementById("summaryBtn").onclick = () => { location.hash = `#summary/${s.id}`; };
  document.getElementById("newCall").onclick = () => openCallForm(s.id);
  document.getElementById("fabCall").onclick = () => openCallForm(s.id);
  app.querySelectorAll("[data-call]").forEach((el) => {
    el.onclick = (e) => {
      if (e.target.closest("[data-dup]")) return;
      openCallForm(s.id, (s.calls || []).find((c) => c.id === el.dataset.call));
    };
  });
  app.querySelectorAll("[data-dup]").forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      const src = (s.calls || []).find((c) => c.id === b.dataset.dup);
      if (!src) return;
      const { id, ...rest } = src;
      // Kopio pitää tehtävän tiedot, mutta potilaskohtaiset kentät tyhjenevät.
      const dup = { ...rest, time: nowTime(), description: "", reflection: "", photos: null, ageGroup: "" };
      addCall(s.id, dup);
      toast("Keikka kopioitu");
      renderShiftDetail(s.id);
    };
  });
}

function callRow(shiftId, c) {
  const eu = effectiveUrgency(c);
  const u = URGENCY[eu];
  const info = CODE_MAP.get(c.code);
  return `
    <div class="call" data-call="${c.id}" style="${u ? `--uc:${u.color}` : ""}">
      <div class="call-left">
        ${u ? `<span class="urg" style="background:${u.color}">${u.label}</span>` : `<span class="urg none">–</span>`}
      </div>
      <div class="call-body">
        <div class="call-title">
          <span class="code">${esc(c.code || "?")}</span>
          <span class="cname">${esc(c.codeName || info?.name || "")}</span>
          ${c.time ? `<span class="time">${esc(c.time)}</span>` : ""}
        </div>
        ${c.description ? `<div class="call-desc">${esc(c.description)}</div>` : ""}
        <div class="call-meta">
          ${c.disposition ? `<span class="meta-pill">${esc(dispositionShort(c))}</span>` : `<span class="meta-pill kesken">Kesken</span>`}
          ${c.destination ? `<span class="meta-pill dest">${esc(c.destination)}${c.tehoModule ? " · " + esc(c.tehoModule) : ""}</span>` : ""}
          ${c.disposition === "Kuljetettu" && c.transportCode ? `<span class="meta-pill">Kulj. ${esc(c.transportCode)}${c.transportUrgency ? " " + esc(c.transportUrgency) : ""}</span>` : ""}
          ${c.ageGroup && c.ageGroup !== "aikuinen" ? `<span class="meta-pill age">${esc(AGE_LABEL[c.ageGroup] || "")}</span>` : ""}
          ${(c.tags || []).map((t) => `<span class="meta-pill tag">${esc(t)}</span>`).join("")}
          ${(c.photos || []).length ? `<span class="meta-pill">📷 ${c.photos.length}</span>` : ""}
        </div>
      </div>
      <button class="dup-btn" data-dup="${c.id}" title="Kopioi keikka">⧉</button>
    </div>`;
}

// ---------- Vuoron yhteenveto (tulostettava) ----------
function renderShiftSummary(id) {
  const s = getShift(id);
  if (!s) { location.hash = "#/"; return; }
  applyShiftAccent(s);
  const calls = (s.calls || []).slice().sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  const head = s.type === "day" ? "Päivävuoro 9–21"
    : s.type === "night" ? "Yövuoro 21–9"
      : `Vuoro ${esc(s.startTime || "")}–${esc(s.endTime || "")}`;
  const urg = { A: 0, B: 0, C: 0, D: 0 };
  let transported = 0;
  const tagCount = {};
  for (const c of calls) {
    const eu = effectiveUrgency(c);
    if (urg[eu] != null) urg[eu]++;
    if (c.disposition === "Kuljetettu") transported++;
    for (const t of c.tags || []) tagCount[t] = (tagCount[t] || 0) + 1;
  }
  const tagSummary = Object.entries(tagCount).map(([t, n]) => `${esc(t)}${n > 1 ? " ×" + n : ""}`).join(", ");

  app.innerHTML = `
    <div class="no-print page-head">
      <a class="back" href="#shift/${s.id}">‹ Takaisin</a>
      <button class="btn primary" id="printBtn">🖨️ Tulosta / Tallenna PDF</button>
    </div>
    <article class="print-view">
      <div class="pv-head">
        <h1>KenttäLog – vuoroyhteenveto</h1>
        <div class="pv-meta">
          <strong>${formatDate(s.date)}</strong> · ${s.ht === false ? "Perustaso (PT)" : "Hoitotaso (HT)"} · ${head} · ${shiftHours(s)} h
          ${s.unit ? "<br>Yksikkö: " + esc(s.unit) : ""}${s.station ? " · " + esc(s.station) : ""}
        </div>
      </div>

      <div class="pv-stats">
        <span><b>${calls.length}</b> keikkaa</span>
        <span><b>${transported}</b> kuljetusta</span>
        <span>A:${urg.A} B:${urg.B} C:${urg.C} D:${urg.D}</span>
      </div>
      ${tagSummary ? `<p class="pv-tags"><b>Merkittävät tapaukset:</b> ${tagSummary}</p>` : ""}

      <table class="pv-table">
        <thead>
          <tr><th>Aika</th><th>Aste</th><th>Koodi</th><th>Tehtävä</th><th>Kuvaus</th><th>Kuljetus</th></tr>
        </thead>
        <tbody>
          ${calls.length ? calls.map((c) => {
            const destLabel = c.destination ? (c.tehoModule ? `${c.destination} (${c.tehoModule})` : c.destination) : "";
            let disp = c.disposition ? [dispositionShort(c), destLabel].filter(Boolean).join(": ") : "Kesken";
            if (c.disposition === "Kuljetettu" && c.transportCode) {
              disp += ` (${c.transportCode}${c.transportUrgency ? " " + c.transportUrgency : ""})`;
            }
            const tagsLine = (c.tags || []).length ? `<div class="pv-rowtags">${(c.tags || []).map(esc).join(", ")}</div>` : "";
            const refl = c.reflection ? `<div class="pv-rowrefl">💡 ${esc(c.reflection)}</div>` : "";
            return `<tr>
              <td>${esc(c.time || "")}</td>
              <td>${esc(c.urgency || "")}</td>
              <td>${esc(c.code || "")}</td>
              <td>${esc(c.codeName || "")}</td>
              <td>${esc(c.description || "")}${tagsLine}${refl}</td>
              <td>${esc(disp)}</td>
            </tr>`;
          }).join("") : `<tr><td colspan="6" class="muted">Ei keikkoja.</td></tr>`}
        </tbody>
      </table>

      ${s.notes ? `<div class="pv-notes"><h2>Oppimispäiväkirja</h2><p>${esc(s.notes)}</p></div>` : ""}

      <p class="pv-foot">Henkilökohtainen oppimispäiväkirja. Ei sisällä potilaan tunnistetietoja. Ei virallinen potilasasiakirja.</p>
    </article>
  `;
  document.getElementById("printBtn").onclick = () => window.print();
}

// ---------- Keikan lisäys / muokkaus ----------
// opts.afterChange: mitä tehdään tallennuksen/poiston jälkeen. Oletuksena
// palataan vuoron näkymään; tilastoista avattaessa piirretään tilastot.
function openCallForm(shiftId, existing, opts = {}) {
  const settings = getSettings();
  const c = existing || { time: nowTime(), urgency: "", disposition: "" };
  let photos = (c.photos || []).slice();
  // Sisäänrakennetut toimenpiteet + käyttäjän omat tagit
  const allTags = [...new Set([...PROCEDURES, ...(settings.tags || [])])];
  const isX = (c.disposition || "").startsWith("X-");
  const quickDests = quickDestinations();
  // Ehdotuslista: omat kohteet + pikavalinnat (SeHo näkyy myös vanhoille
  // asennuksille, joiden tallennettu kohdelista on tehty ennen sitä).
  const destOptions = [...new Set([...baseDests(), ...settings.destinations])];
  const isQuickOn = (d) => c.disposition === "Kuljetettu" && (c.destination || "").toLowerCase() === d.toLowerCase();
  openModal(existing ? "Muokkaa keikkaa" : "Uusi keikka", `
    <div class="row">
      <label>Kellonaika<input type="time" id="c-time" value="${esc(c.time || "")}"></label>
      <label>Hälytysaste
        <div class="seg urg-seg" id="c-urg">
          ${["A", "B", "C", "D"].map((k) => `<button type="button" data-u="${k}" class="${c.urgency === k ? "on" : ""}" style="--uc:${URGENCY[k].color}">${k}</button>`).join("")}
        </div>
      </label>
    </div>
    <label>Potilas
      <div class="seg age-seg" id="c-age">
        ${AGE_GROUPS.map((a) => `<button type="button" data-a="${a.id}" class="${c.ageGroup === a.id ? "on" : ""}">${a.label}<small>${a.hint}</small></button>`).join("")}
      </div>
    </label>
    <label>Tehtäväkoodi (hälytyskoodi)
      <input type="text" id="c-codesearch" list="codelist" value="${esc(c.code || "")}" placeholder="Hae numerolla tai sanalla, esim. 704 tai rintakipu" autocomplete="off">
      <datalist id="codelist">
        ${ALL_CODES.map((x) => `<option value="${x.code}">${x.code} – ${esc(x.name)} (${x.lead})</option>`).join("")}
      </datalist>
      <div class="quickcodes" id="c-quick">${quickCodesHtml(c.code)}</div>
      <div class="hint" id="c-codehint">${codeHint(c.code)}</div>
      <a class="info-link" id="c-info" href="${infoUrlForCode(c.code)}" target="_blank" rel="noopener" style="${hasInfoPage(c.code) ? "" : "display:none"}">ⓘ Lisätiedot ensihoito-online.fi</a>
    </label>
    <p class="form-note">Voit tallentaa pelkän hälytyskoodin nyt ja täydentää loput myöhemmin.</p>
    <div id="c-guide">${guidanceHtml(c.code, c.urgency)}</div>
    <label>Kuvaus
      <textarea id="c-desc" rows="3" placeholder="Lyhyt kuvaus keikasta (ei tunnistetietoja)">${esc(c.description || "")}</textarea>
      <div class="tips" id="c-tips">${tipsHtml(tipsFor(c.description))}</div>
    </label>
    <label>Lopputulos / kuljetus
      <span class="dq-cap">Kuljetettu kohteeseen</span>
      <div class="dest-quick" id="c-qdest">
        ${quickDests.map((d) => `<button type="button" class="dq ${isQuickOn(d) ? "on" : ""}" data-dest="${esc(d)}">${esc(d)}</button>`).join("")}
      </div>
      <span class="dq-cap">tai valitse muu lopputulos</span>
      <select id="c-disp">
        <option value="" ${!c.disposition ? "selected" : ""}>— Kesken (täydennä myöhemmin)</option>
        ${DISPOSITIONS.map((d) => `<option ${c.disposition === d ? "selected" : ""}>${esc(d)}</option>`).join("")}
      </select>
    </label>
    <div id="c-xwrap" style="${isX ? "" : "display:none"}">
      <label>Tarkenne
        <select id="c-xsub">${isX ? xSubOptions(c.disposition, c.xSub) : ""}</select>
      </label>
    </div>
    <div id="c-destwrap" style="${c.disposition === "Kuljetettu" ? "" : "display:none"}">
      <label>Kuljetuskohde
        <input type="text" id="c-dest" list="destlist" value="${esc(c.destination || "")}" placeholder="esim. Meilahti">
        <datalist id="destlist">
          ${destOptions.map((d) => `<option value="${esc(d)}">`).join("")}
        </datalist>
      </label>
      <div id="c-tehowrap" style="${isTeho(c.destination) ? "" : "display:none"}">
        <label>Teho-osaston moduuli
          <div class="seg" id="c-teho">
            ${TEHO_MODULES.map((m) => `<button type="button" data-m="${esc(m)}" class="${(c.tehoModule || "") === m ? "on" : ""}">${esc(m)}</button>`).join("")}
          </div>
        </label>
      </div>
      <div class="row">
        <label>Kuljetuskoodi
          <input type="text" id="c-tcode" list="codelist" value="${esc(c.transportCode || c.code || "")}" placeholder="oletus = hälytyskoodi" autocomplete="off">
        </label>
        <label>Kuljetuksen kiireellisyys
          <div class="seg urg-seg" id="c-turg">
            ${["A", "B", "C", "D"].map((k) => `<button type="button" data-u="${k}" class="${(c.transportUrgency || c.urgency) === k ? "on" : ""}" style="--uc:${URGENCY[k].color}">${k}</button>`).join("")}
          </div>
        </label>
      </div>
    </div>
    <label>Merkittävät tapaukset / toimenpiteet
      <div class="chips" id="c-tags">
        ${allTags.map((t) => `<button type="button" class="chip ${(c.tags || []).includes(t) ? "on" : ""}" data-tag="${esc(t)}">${esc(t)}</button>`).join("")}
      </div>
      <input type="text" id="c-tagextra" placeholder="Muu, lisää pilkulla eroteltuna" value="${esc((c.tags || []).filter((t) => !allTags.includes(t)).join(", "))}">
    </label>
    <label>Reflektio – mitä opin
      <textarea id="c-reflect" rows="2" placeholder="Lyhyt oppi tästä keikasta">${esc(c.reflection || "")}</textarea>
    </label>
    <label>Kuvat (vapaaehtoinen, ei potilastietoja)
      <input type="file" id="c-photo" accept="image/*" multiple capture="environment">
      <div class="photo-grid" id="c-photos"></div>
      <p class="form-note">Esim. rytmistrippi, tilannekuva (anonymisoitu). Tallentuu tähän laitteeseen.</p>
    </label>
  `, {
    onSave: () => {
      const code = val("c-codesearch").trim().toUpperCase();
      const urgency = document.querySelector("#c-urg .on")?.dataset.u || "";
      const chipTags = [...document.querySelectorAll("#c-tags .chip.on")].map((b) => b.dataset.tag);
      const extraTags = splitList(val("c-tagextra"));
      const disposition = val("c-disp");
      const transported = disposition === "Kuljetettu";
      const xSub = disposition.startsWith("X-") ? val("c-xsub") : "";
      // Kuljetuskoodi/-kiireellisyys: oletus = hälytyskoodi/-aste (millä HäKe hälytti)
      const transportCode = transported ? (val("c-tcode").trim().toUpperCase() || code) : "";
      const transportUrgency = transported ? (document.querySelector("#c-turg .on")?.dataset.u || urgency) : "";
      const patch = {
        time: val("c-time"),
        urgency,
        code,
        codeName: CODE_MAP.get(code)?.name || "",
        lead: CODE_MAP.get(code)?.lead || "",
        description: val("c-desc"),
        disposition,
        xSub,
        destination: transported ? val("c-dest") : "",
        tehoModule: transported && isTeho(val("c-dest")) ? (document.querySelector("#c-teho .on")?.dataset.m || "") : "",
        transportCode,
        transportCodeName: CODE_MAP.get(transportCode)?.name || "",
        transportUrgency,
        tags: [...new Set([...chipTags, ...extraTags])],
        ageGroup: document.querySelector("#c-age .on")?.dataset.a || "",
        reflection: val("c-reflect"),
        photos: photos.length ? photos : null,
      };
      if (existing) updateCall(shiftId, existing.id, patch);
      else addCall(shiftId, patch);
      closeModal();
      if (opts.afterChange) { opts.afterChange(); return; }
      // Etusivun Tänään-kortista tultaessa hash on vielä "#/" → siirry vuoroon
      if (location.hash.startsWith("#shift/")) renderShiftDetail(shiftId);
      else location.hash = `#shift/${shiftId}`;
    },
    extra: existing ? {
      label: "Poista keikka",
      danger: true,
      action: () => {
        // Ei confirm-dialogia: poisto on peruttavissa Kumoa-napilla (6 s)
        const removed = structuredClone(existing);
        const refresh = opts.afterChange || (() => renderShiftDetail(shiftId));
        deleteCall(shiftId, existing.id);
        closeModal();
        refresh();
        toast("Keikka poistettu", {
          label: "Kumoa",
          ms: 6000,
          action: () => { addCall(shiftId, removed); refresh(); },
        });
      },
    } : null,
  });

  // Onko kuljetuskenttiä muokattu käsin? Jos ei, ne peilaavat hälytyskoodia/-astetta.
  let tcodeEdited = !!(existing && existing.transportCode && existing.transportCode !== existing.code);
  let turgEdited = !!(existing && existing.transportUrgency && existing.transportUrgency !== existing.urgency);
  const tcodeEl = document.getElementById("c-tcode");
  tcodeEl.addEventListener("input", () => { tcodeEdited = true; });

  function selectUrg(container, value) {
    container.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x.dataset.u === value));
  }

  const currentUrg = () => document.querySelector("#c-urg .on")?.dataset.u || "";
  const refreshGuide = () => {
    document.getElementById("c-guide").innerHTML = guidanceHtml(search.value.trim().toUpperCase(), currentUrg());
  };
  document.querySelectorAll("#c-urg button").forEach((b) => {
    b.onclick = () => {
      selectUrg(document.getElementById("c-urg"), b.dataset.u);
      if (!turgEdited) selectUrg(document.getElementById("c-turg"), b.dataset.u);
      refreshGuide();
    };
  });
  document.querySelectorAll("#c-turg button").forEach((b) => {
    b.onclick = () => { turgEdited = true; selectUrg(document.getElementById("c-turg"), b.dataset.u); };
  });
  const search = document.getElementById("c-codesearch");
  const applyCode = () => {
    const code = search.value.trim().toUpperCase();
    document.getElementById("c-codehint").innerHTML = codeHint(code);
    const infoEl = document.getElementById("c-info");
    infoEl.href = infoUrlForCode(code);
    infoEl.style.display = hasInfoPage(code) ? "" : "none";
    refreshGuide();
    document.querySelectorAll("#c-quick .qc-chip").forEach((x) => x.classList.toggle("on", x.dataset.qc === code));
    if (!tcodeEdited) tcodeEl.value = code;
  };
  search.oninput = applyCode;
  document.querySelectorAll("#c-quick .qc-chip").forEach((b) => {
    b.onclick = () => { search.value = b.dataset.qc; applyCode(); };
  });
  const descEl = document.getElementById("c-desc");
  descEl.addEventListener("input", () => {
    document.getElementById("c-tips").innerHTML = tipsHtml(tipsFor(descEl.value));
  });
  const dispEl = document.getElementById("c-disp");
  const destEl = document.getElementById("c-dest");
  // Pikavalinta on päällä vain, kun lopputulos on kuljetus juuri siihen kohteeseen
  // – myös silloin, kun kohde on kirjoitettu käsin.
  const markQuickDest = () => {
    const dest = destEl.value.trim().toLowerCase();
    document.querySelectorAll("#c-qdest .dq").forEach((b) =>
      b.classList.toggle("on", dispEl.value === "Kuljetettu" && b.dataset.dest.toLowerCase() === dest));
  };
  const applyDisposition = () => {
    const v = dispEl.value;
    document.getElementById("c-destwrap").style.display = v === "Kuljetettu" ? "" : "none";
    const xwrap = document.getElementById("c-xwrap");
    const isXnow = v.startsWith("X-");
    xwrap.style.display = isXnow ? "" : "none";
    if (isXnow) document.getElementById("c-xsub").innerHTML = xSubOptions(v, "");
    markQuickDest();
  };
  dispEl.onchange = applyDisposition;
  const applyDest = () => {
    document.getElementById("c-tehowrap").style.display = isTeho(destEl.value) ? "" : "none";
    markQuickDest();
  };
  destEl.addEventListener("input", applyDest);
  // Yksi napautus: lopputulos = kuljetettu ja kohde valittu.
  document.querySelectorAll("#c-qdest .dq").forEach((b) => {
    b.onclick = () => {
      dispEl.value = "Kuljetettu";
      destEl.value = b.dataset.dest;
      applyDisposition();
      applyDest();
    };
  });
  document.querySelectorAll("#c-teho button").forEach((b) => {
    b.onclick = () => document.querySelectorAll("#c-teho button").forEach((x) => x.classList.toggle("on", x === b));
  });
  document.querySelectorAll("#c-tags .chip").forEach((b) => {
    b.onclick = () => b.classList.toggle("on");
  });
  // Ikäryhmä on valinnainen: uusi napautus samaan poistaa valinnan.
  document.querySelectorAll("#c-age button").forEach((b) => {
    b.onclick = () => {
      const wasOn = b.classList.contains("on");
      document.querySelectorAll("#c-age button").forEach((x) => x.classList.remove("on"));
      if (!wasOn) b.classList.add("on");
    };
  });
  // Kuvaliitteet
  const photosEl = document.getElementById("c-photos");
  const renderPhotos = () => {
    photosEl.innerHTML = photos.map((p, i) => `<div class="photo-thumb"><img src="${esc(p)}" alt="" data-pi="${i}"><button type="button" class="photo-del" data-pi="${i}">×</button></div>`).join("");
    photosEl.querySelectorAll(".photo-del").forEach((b) => {
      b.onclick = () => { photos.splice(Number(b.dataset.pi), 1); renderPhotos(); };
    });
    photosEl.querySelectorAll("img").forEach((im) => {
      im.onclick = () => openImageLightbox(photos[Number(im.dataset.pi)], "");
    });
  };
  renderPhotos();
  document.getElementById("c-photo").onchange = async (e) => {
    for (const file of e.target.files) {
      try {
        photos.push(await compressImage(file));
      } catch {
        toast("Kuvan lisäys epäonnistui");
      }
    }
    renderPhotos();
    e.target.value = "";
  };
}

// Pienennä ja pakkaa kuva ennen tallennusta: localStorageen mahtuu vain
// ~5 Mt yhteensä, joten kamerakuvat skaalataan ja muunnetaan JPEG:ksi.
function compressImage(file, maxDim = 1280, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Kuvan luku epäonnistui")); };
    img.src = url;
  });
}

function codeHint(code) {
  const info = CODE_MAP.get((code || "").toUpperCase());
  if (!info) return "";
  return `<span class="lead-tag" style="--lc:${info.color}">${info.lead}</span> ${esc(info.name)} · <span class="muted">${esc(info.category)}</span>`;
}
// Pikavalinta: ehdotukset omasta keikkahistoriasta. Jokainen keikka painaa
// sitä enemmän, mitä tuoreempi se on (puoliintumisaika 14 päivää), joten lista
// seuraa sitä mitä nykyisellä asemalla ja tässä jaksossa oikeasti ajetaan
// eikä jää kiinni kuukausien takaisiin keikkoihin. Kun historiaa on vähän,
// loput paikat täytetään yleisillä koodeilla.
const QUICK_DEFAULTS = ["745", "704", "703", "702", "774", "781", "785", "770"];
const QUICK_HALF_LIFE_DAYS = 14;
function topCodesForQuickPick(limit = 8) {
  const score = {};
  const now = new Date(today() + "T12:00:00");
  for (const c of getAllCalls()) {
    const code = (c.code || "").toUpperCase();
    if (!CODE_MAP.has(code) || code.startsWith("X-")) continue;
    const d = new Date((c.shift?.date || today()) + "T12:00:00");
    const ageDays = Math.max(0, (now - d) / 86400000);
    score[code] = (score[code] || 0) + Math.pow(0.5, ageDays / QUICK_HALF_LIFE_DAYS);
  }
  const fromHistory = Object.keys(score).sort((a, b) => score[b] - score[a]).slice(0, limit);
  const fill = QUICK_DEFAULTS.filter((c) => CODE_MAP.has(c) && !fromHistory.includes(c));
  return { codes: [...fromHistory, ...fill].slice(0, limit), fromHistory: fromHistory.length };
}
function quickCodesHtml(currentCode) {
  const cur = (currentCode || "").toUpperCase();
  const { codes, fromHistory } = topCodesForQuickPick(8);
  if (!codes.length) return "";
  const chip = (code, own) => {
    const name = CODE_MAP.get(code)?.name || "";
    return `<button type="button" class="qc-chip ${own ? "" : "qc-default"} ${cur === code ? "on" : ""}" data-qc="${esc(code)}"><b>${esc(code)}</b> ${esc(name)}</button>`;
  };
  const own = codes.slice(0, fromHistory), rest = codes.slice(fromHistory);
  return `${own.length ? `<div class="qc-label">Omista keikoistasi</div><div class="qc-row">${own.map((c) => chip(c, true)).join("")}</div>` : ""}
    ${rest.length ? `<div class="qc-label">${own.length ? "Muita yleisiä" : "Yleisiä tehtäviä"}</div><div class="qc-row">${rest.map((c) => chip(c, false)).join("")}</div>` : ""}`;
}
// ---- Kiireellisyyspainotukset per tehtäväkoodi ----
// Työnjako sisällössä (ei toistoa):
//   ab/cd (tässä)        = 1–2 riviä: mikä juuri tällä kiireellisyydellä painottuu
//   codeinfo.js actions  = koodikohtaiset hoidon linjat
//   codeinfo.js assess   = mitä arvioidaan/mitataan
//   codeinfo.js red      = hälytysmerkit
// acute: true = tehtävä hoidetaan aina kiireellisenä hälytysasteesta riippumatta.
const GUIDE_BASE_AB = [
  "Tunnista ja hoida henkeä uhkaavat löydökset heti (cABCDE)",
  "Ennakkoilmoitus ja kuljetus oikeaan hoitopaikkaan viiveettä",
];
const GUIDE_BASE_CD = [
  "Systemaattinen tutkiminen, esitiedot (SAMPLE) ja oireanalyysi",
  "Jos ei kuljeteta: selkeät jatko-ohjeet ja turvaverkko",
];
const GUIDE_CODE = {
  "700": { primary: "ab", acute: true, ab: ["Paina mieleen tapahtuma-ajat (painelun alku, defibrillaatiot, ROSC) – ne ohjaavat jatkohoitoa"], cd: [] },
  "701": { primary: "ab", acute: true, ab: ["Työnjako heti selväksi: painelija, ilmatie, defibrillaattori, kirjaaja"], cd: [] },
  "702": { primary: "ab", ab: ["Matala GCS: ilmatie ja hengitys etusijalla, älä viivytä kuljetusta syyn etsinnällä"], cd: ["Seuraa tajuntaa toistuvasti – vakaakin tajunnanhäiriö voi syventyä matkalla"] },
  "703": { primary: "ab", ab: ["Uupumisen merkit ratkaisevat: tuki heti, älä jää odottamaan vastetta kohteeseen"], cd: ["Vertaa potilaan omaan normaalitilaan (esim. COPD) – kysy mikä on muuttunut"] },
  "704": { primary: "ab", ab: ["Suuren riskin rintakipu: minimoi viiveet, PCI-ennakkoilmoitus matalalla kynnyksellä"], cd: ["Kiireetönkin rintakipu voi olla ACS – epätyypilliset oireet yleisiä iäkkäillä ja diabeetikoilla"] },
  "705": { primary: "ab", ab: ["Epävakauden merkit (matala paine, tajunnan häiriö, rintakipu) → hoito ei odota"], cd: ["Tallenna rytmi EKG:lle oireen aikana – se on arvokkain yksittäinen löydös"] },
  "706": { primary: "ab", ab: ["Aika on aivoja: minimoi kohdeaika, suoraan AVH-yksikköön"], cd: ["Myös ohimenneet oireet (TIA) vaativat kiireellisen arvion – kirjaa alkuaika tarkasti"] },
  "711": { primary: "ab", ab: ["Täydellinen este ei odota: poista este ja varaudu elvytykseen"], cd: ["Osittainen este voi täydentyä äkisti – seuraa ja varaudu koko ajan"] },
  "713": { primary: "ab", ab: ["Turvaa ilmatie varhain – turvotus voi pahentua nopeasti"], cd: ["Oireettomankin kuristumisen jälkeen seuranta: ilmatieongelma voi kehittyä viiveellä"] },
  "714": { primary: "ab", ab: ["Hapetus ja ventilaatio ohittavat kaiken muun"], cd: ["Keuhko-oireet voivat ilmaantua tuntien viiveellä – matala kynnys kuljetukselle"] },
  "771": { primary: "ab", ab: ["Tajunnanhäiriöiselle ei mitään suun kautta"], cd: ["Korjauksen jälkeen selvitä syy: miksi sokeri laski, toistuuko ilman muutoksia?"] },
  "772": { primary: "ab", ab: ["Pitkittynyt kohtaus (yli 5 min) on hätätilanne – lääkitys viiveettä"], cd: ["Ensimmäinen kohtaus vaatii aina jatkoselvittelyn – kirjaa kulku silminnäkijöiltä"] },
  "773": { primary: "ab", ab: ["Anafylaksiassa adrenaliini ei odota – anna heti hoito-ohjeen mukaan"], cd: ["Seuraa riittävän pitkään myös lievässä reaktiossa – kaksivaiheinen reaktio mahdollinen"] },
  "785": { primary: "cd", ab: ["Välitön vaara tai peruselintoimintojen häiriö edellä – muu odottaa"], cd: ["Sulje somaattinen syy pois (sokeri, happi, myrkytys) ennen psykiatrista tulkintaa"] },
  "791": { primary: "ab", ab: ["Ponnistusvaihe käynnissä: valmistaudu synnytykseen kohteessa, älä lähde ajamaan"], cd: ["Ehtiikö sairaalaan? Supistusten tiheys ja kesto, aiemmat synnytykset, matka"] },
  "796": { primary: "ab", ab: ["Ensimmäinen yksikkö johtaa ja tekee triagen – älä sitoudu yhteen potilaaseen"], cd: ["Pienessäkin monipotilastilanteessa: priorisointi ja selkeä työnjako ensin"] },
};
const GUIDE_PREFIX = {
  trauma: { primary: "ab", ab: ["Suuri energia: kokonaisarvio ja nopea kuljetus menevät yksityiskohtien edelle", "Raskaana oleva: hoida normaalein traumaperiaattein – äidin hapetus ja perfuusio on sikiön paras hoito; puolivälin jälkeen vasen kylkiasento / kohdun siirto vasemmalle"], cd: ["Paikallinen vamma: tutki huolella, arvioi toimintakyky ja kotona pärjääminen"] },
  expo: { primary: "ab", ab: ["Oma turvallisuus ja altistuksen katkaisu aina ensin"], cd: ["Kirjaa aine, määrä ja altistusaika tarkasti myös lievässä altistuksessa"] },
  bleed: { primary: "ab", ab: ["Arvioi hukattu määrä ja sokin merkit – nuori kompensoi pitkään"], cd: ["Toistuva vähäinenkin vuoto voi kertoa vakavasta syystä – matala konsultaatiokynnys"] },
  symptom: { primary: "cd", ab: ["Peruselintoimintojen häiriö kivun taustalla → hoida löydös, älä vain oiretta"], cd: ["Punaisten lippujen poissulku on kiireettömän kipukeikan tärkein tehtävä"] },
};
const GUIDE_GROUP = {
  x: { primary: "cd", ab: ["Jos löydökset eivät tue X-koodia, hälytysaste ja kuljetuspäätös uusiksi"], cd: ["X-päätös on hoitopäätös: perustelu, suostumus ja turvaverkko kirjataan aina"] },
  pel: { primary: "ab", ab: ["Oma turvallisuus ja työnjako viranomaisten kesken", "Potilaiden triage ja ensihoidon priorisointi", "Tilannekuva ja raportointi johdolle"], cd: ["Pienemmässä tilanteessa systemaattinen arvio", ...GUIDE_BASE_CD] },
  pol: { primary: "ab", ab: ["Oma turvallisuus ensin; toimi vasta kun kohde on poliisin turvaama", "cABCDE ja ulkoisen vuodon hallinta", "Dokumentoi löydökset huolellisesti"], cd: ["Vakaa potilas: systemaattinen arvio ja jatko", ...GUIDE_BASE_CD] },
};
// Kenttäoppaan kuvakortit per tehtäväkoodi (näkyvät keikkalomakkeen ohjeessa).
const HUD_BASE = "./img/hud/";
const HUD_CODE = {
  "702": [["tajuttomuus-faint.jpg", "Tajuttomuus & lyhistyminen (FAINT)"]],
  "703": [["hengitys-breath.jpg", "Hengitysvaikeus (BREATH) & auskultaatio"]],
  "704": [["rintakipu-anatomia.jpg", "Rintakivun anatomia"], ["rintakipu-matriisi.jpg", "Rintakivun erotusdiagnostiikka"]],
  "706": [["avh-stroke.jpg", "Aivoverenkiertohäiriö (STROKE) & FAST"]],
  "772": [["kouristelu-captured.jpg", "Kouristelu (CAPTURED)"]],
  "773": [["anafylaksia-racer.jpg", "Anafylaksia (RACER)"]],
  "781": [["vatsakipu-anatomia.jpg", "Vatsakivun anatomia"], ["vatsakipu-matriisi.jpg", "Vatsakivun erotusdiagnostiikka"]],
  "782": [["paansarky.jpg", "Päänsäryn aikajana ja punaiset liput"]],
  "783": [["selkakipu.jpg", "Selkäkivun erotusdiagnostiikka"]],
  "791": [["raskaus-pregnant.jpg", "Raskausajan arviointi (PREGNANT)"], ["obstetriset-hatatilanteet.jpg", "Obstetriset hätätilanteet"]],
};
// Koodikohtaiset Käypä hoito -suositukset (julkiset, kaypahoito.fi).
const KH_LINKS = {
  "700": ["Elvytys", "https://www.kaypahoito.fi/hoi17010"],
  "701": ["Elvytys", "https://www.kaypahoito.fi/hoi17010"],
  "703": ["Astma", "https://www.kaypahoito.fi/hoi06030"],
  "704": ["Sepelvaltimotautikohtaus", "https://www.kaypahoito.fi/hoi50130"],
  "705": ["Eteisvärinä", "https://www.kaypahoito.fi/hoi50036"],
  "706": ["Aivoinfarkti ja TIA", "https://www.kaypahoito.fi/hoi50051"],
  "745": ["Aivovammat", "https://www.kaypahoito.fi/hoi18020"],
  "752": ["Huumeongelmat", "https://www.kaypahoito.fi/hoi50041"],
  "771": ["Insuliininpuutosdiabetes", "https://www.kaypahoito.fi/hoi50116"],
  "772": ["Epileptinen kohtaus (pitkittynyt)", "https://www.kaypahoito.fi/hoi50030"],
  "782": ["Migreeni", "https://www.kaypahoito.fi/hoi36050"],
  "783": ["Alaselkäkipu", "https://www.kaypahoito.fi/hoi20001"],
  "785": ["Itsemurhien ehkäisy", "https://www.kaypahoito.fi/hoi50122"],
};
function hudCardsHtml(code) {
  const cards = HUD_CODE[(code || "").toUpperCase()];
  if (!cards) return "";
  return `<details class="g-sec g-hud" open><summary>📋 Kenttäoppaan kortit (${cards.length})</summary>
    ${cards.map(([f, t]) => `<figure class="hud-fig"><img class="hud-img" src="${HUD_BASE}${f}" alt="${esc(t)}" loading="lazy"><figcaption>${esc(t)}</figcaption></figure>`).join("")}
  </details>`;
}
function codeGuidance(code) {
  code = (code || "").toUpperCase();
  const info = CODE_MAP.get(code);
  if (!info) return null;
  let spec = GUIDE_CODE[code];
  if (!spec) {
    if (/^74/.test(code)) spec = GUIDE_PREFIX.trauma;
    else if (/^75/.test(code)) spec = GUIDE_PREFIX.expo;
    else if (/^76/.test(code)) spec = GUIDE_PREFIX.bleed;
    else if (/^78/.test(code)) spec = GUIDE_PREFIX.symptom;
  }
  if (!spec) spec = GUIDE_GROUP[info.groupId];
  // generic = ei koodikohtaista painotusta → tier-listaa ei näytetä, jos
  // codeinfo (hoidon linjat + arvio) kattaa sisällön muutenkin.
  const generic = !spec;
  const ab = (spec?.ab || GUIDE_BASE_AB).slice(0, 6);
  const cd = (spec?.cd || GUIDE_BASE_CD).slice(0, 6);
  return { ab, cd, primary: spec?.primary || "ab", acute: !!spec?.acute, generic };
}
function guidanceHtml(code, urgency) {
  code = (code || "").toUpperCase();
  const g = codeGuidance(code);
  if (!g) return "";
  const info = codeInfo(code);
  const u = (urgency || "").toUpperCase();
  const tier = (u === "A" || u === "B") ? "ab" : (u === "C" || u === "D") ? "cd" : null;
  const list = (arr) => `<ul class="g-list">${arr.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  const what = info?.what ? `<p class="g-what">${esc(info.what)}</p>` : "";
  // Aikatavoitteet omana osionaan: aikamääre vasemmassa sarakkeessa ja
  // täysi kuvaus suoritettavasta asiasta oikealla ({ t, d } -muoto).
  const timeGoals = info?.time?.length ? `<div class="g-sec g-time"><h4>⏱ Aikatavoitteet – mitä on suoritettuna mihinkin mennessä</h4><div class="tg-rows">${info.time.map((x) => {
    const t = typeof x === "string" ? x.split(" – ")[0] : x.t;
    const d = typeof x === "string" ? x.slice(t.length + 3) : x.d;
    return `<div class="tg-row"><span class="tg-time">${esc(t)}</span><span class="tg-desc">${esc(d)}</span></div>`;
  }).join("")}</div></div>` : "";
  // Haastattelu / selvitettävät asiat: kysymys + lyhyt perustelu (miksi kysytään)
  const ask = info?.ask?.length ? `<div class="g-sec g-ask"><h4>🗣️ Haastattele ja selvitä</h4><ul class="g-list g-asklist">${info.ask.map((x) => {
    const i = x.indexOf(" – ");
    return i > 0 ? `<li><b>${esc(x.slice(0, i))}</b> – ${esc(x.slice(i + 3))}</li>` : `<li>${esc(x)}</li>`;
  }).join("")}</ul></div>` : "";
  // Vaiheistettu toimintaprotokolla (esim. matkasynnytys): otsikoidut vaiheet,
  // numeroitu lista kun suoritusjärjestys on olennainen (ord: true).
  const steps = info?.steps?.length ? info.steps.map((s) =>
    `<div class="g-sec g-steps"><h4>${esc(s.t)}</h4><${s.ord ? "ol" : "ul"} class="g-list">${s.items.map((i) => `<li>${esc(i)}</li>`).join("")}</${s.ord ? "ol" : "ul"}></div>`).join("") : "";
  const actions = steps + (info?.actions?.length ? `<div class="g-sec"><h4>Hoidon linjat</h4>${list(info.actions)}</div>` : "");
  const assess = info?.assess?.length ? `<div class="g-sec"><h4>Keskeinen arvio</h4>${list(info.assess)}</div>` : "";
  const kh = KH_LINKS[code] ? `<a class="info-link g-kh" href="${KH_LINKS[code][1]}" target="_blank" rel="noopener">📖 Käypä hoito: ${esc(KH_LINKS[code][0])}</a>` : "";
  const note = `<p class="g-note">Yleistä, itse koostettua ensihoidon tietoa (lähteinä mm. Käypä hoito -suositusten julkiset versiot, ERC, AHA/ASA, StatPearls). Lääkeannokset ovat aikuisen esimerkkiannoksia opiskelukäyttöön – tarkista aina alueellinen hoito-ohje, joka ratkaisee.</p>`;
  const hud = hudCardsHtml(code);
  // Painotuslista näytetään vain, jos se tuo koodikohtaista lisäarvoa
  // (geneeriset perusrungot jätetään pois kun hoidon linjat + arvio kattavat sisällön).
  const tierList = (arr, cls, title) =>
    (arr.length && !(g.generic && info)) ? `<div class="g-tier ${cls}"><h4>${title}</h4>${list(arr)}</div>` : "";

  // Aina kiireellinen tehtävä (esim. eloton/elvytys): C/D-valinta ei muuta lähestymistä
  if (g.acute && tier) {
    return `<section class="guidance g-acute">
      <div class="g-title">🚨 ${esc(u)}-${esc(code)} · aina kiireellinen tehtävä</div>
      <div class="g-body">
        ${what}
        ${timeGoals}
        ${tier === "cd" ? `<p class="g-hint">Hälytysasteesta riippumatta tämä tehtävä hoidetaan kiireellisen mallin mukaan.</p>` : ""}
        ${tierList(g.ab, "g-ab", "Painopisteet")}
        ${info?.red?.length ? `<div class="g-sec g-redflags"><h4>⚠️ Tunnista heti</h4>${list(info.red)}</div>` : ""}
        ${ask}
        ${actions}
        ${assess}
        ${hud}
        ${kh}
        ${note}
      </div>
    </section>`;
  }
  if (tier === "ab") {
    return `<section class="guidance g-acute">
      <div class="g-title">🚨 ${esc(u)}-${esc(code)} · kiireellinen lähestyminen</div>
      <div class="g-body">
        ${what}
        ${timeGoals}
        ${tierList(g.ab, "g-ab", "Painopisteet tällä keikalla")}
        ${info?.red?.length ? `<div class="g-sec g-redflags"><h4>⚠️ Tunnista / sulje pois heti</h4>${list(info.red)}</div>` : ""}
        ${ask}
        ${actions}
        ${assess}
        ${hud}
        ${kh}
        ${note}
      </div>
    </section>`;
  }
  if (tier === "cd") {
    return `<section class="guidance g-stable">
      <div class="g-title">🩺 ${esc(u)}-${esc(code)} · vakaa, kiireetön lähestyminen</div>
      <div class="g-body">
        ${what}
        ${timeGoals}
        ${tierList(g.cd, "g-cd", "Painopisteet tällä keikalla")}
        ${info?.red?.length ? `<div class="g-sec g-redflags"><h4>⚠️ Sulje pois ennen kuin hoidat kiireettömänä</h4>${list(info.red)}</div>` : ""}
        ${ask}
        ${actions}
        ${assess}
        ${hud}
        ${kh}
        ${note}
      </div>
    </section>`;
  }
  // Ei valittua hälytysastetta → referenssinäkymä (esim. koodikirjasto)
  return `<section class="guidance">
    <div class="g-title">🧭 Tietoa tehtävästä & lähestyminen kiireellisyyden mukaan</div>
    <div class="g-body">
      ${what}
      ${timeGoals}
      ${g.acute ? `<p class="g-hint">Aina kiireellinen tehtävä hälytysasteesta riippumatta.</p>` : `<p class="g-hint">Valitse hälytysaste, niin näet juuri sille keikalle painottuvan ohjeen.</p>`}
      ${!g.acute ? tierList(g.ab, "g-ab", "A / B · kiireellisenä painottuu") : tierList(g.ab, "g-ab", "Painopisteet")}
      ${!g.acute ? tierList(g.cd, "g-cd", "C / D · vakaana painottuu") : ""}
      ${info?.red?.length ? `<div class="g-sec g-redflags"><h4>⚠️ Hälyttävät löydökset</h4>${list(info.red)}</div>` : ""}
      ${ask}
      ${actions}
      ${assess}
      ${hud}
      ${kh}
      ${note}
    </div>
  </section>`;
}
// ---------- Kaikki keikat (haku + suodatus) ----------
let callFilter = { q: "", urgency: "", lead: "", incomplete: false };
function renderCalls() {
  let calls = (function () {
    const out = [];
    for (const s of getShifts()) for (const c of s.calls || []) out.push({ ...c, shift: s });
    return out;
  })();
  calls.sort(newestCallFirst);
  const incompleteCount = calls.filter((c) => !c.disposition).length;

  const f = callFilter;
  let filtered = calls.filter((c) => {
    if (f.incomplete && c.disposition) return false;
    if (f.urgency && effectiveUrgency(c) !== f.urgency) return false;
    if (f.lead && (c.lead || CODE_MAP.get(c.code)?.lead) !== f.lead) return false;
    if (f.q) {
      const hay = `${c.code} ${c.codeName} ${c.description} ${c.destination}`.toLowerCase();
      if (!hay.includes(f.q.toLowerCase())) return false;
    }
    return true;
  });

  app.innerHTML = `
    <header class="page-head"><h1>Kaikki keikat</h1></header>
    <input type="search" id="q" class="search" placeholder="Hae koodia, kuvausta, kohdetta…" value="${esc(f.q)}">
    <div class="filters">
      <select id="f-urg">
        <option value="">Kaikki asteet</option>
        ${["A", "B", "C", "D"].map((k) => `<option ${f.urgency === k ? "selected" : ""}>${k}</option>`).join("")}
      </select>
      <select id="f-lead">
        <option value="">Kaikki johtovastuut</option>
        ${["Ensihoito", "Pelastus", "Poliisi"].map((k) => `<option ${f.lead === k ? "selected" : ""}>${k}</option>`).join("")}
      </select>
      <button type="button" id="f-incomplete" class="filter-chip ${f.incomplete ? "on" : ""}">Vain kesken${incompleteCount ? ` (${incompleteCount})` : ""}</button>
    </div>
    <p class="muted">${filtered.length} / ${calls.length} keikkaa</p>
    <div class="list">
      ${filtered.length === 0 ? `<p class="muted center">Ei osumia.</p>` : filtered.map((c) => { const eu = effectiveUrgency(c); const u = URGENCY[eu]; return `
        <a class="call linkrow" href="#shift/${c.shift.id}" style="${u ? `--uc:${u.color}` : ""}">
          <div class="call-left">${u ? `<span class="urg" style="background:${u.color}">${u.label}</span>` : `<span class="urg none">–</span>`}</div>
          <div class="call-body">
            <div class="call-title"><span class="code">${esc(c.code || "?")}</span><span class="cname">${esc(c.codeName || "")}</span></div>
            <div class="call-meta"><span class="muted">${formatDate(c.shift.date)} ${esc(c.time || "")}</span> · ${c.disposition ? `<span class="meta-pill">${esc(dispositionShort(c))}</span>` : `<span class="meta-pill kesken">Kesken</span>`}${c.destination ? ` <span class="meta-pill dest">${esc(c.destination)}${c.tehoModule ? " · " + esc(c.tehoModule) : ""}</span>` : ""}</div>
            ${c.description ? `<div class="call-desc">${esc(c.description)}</div>` : ""}
          </div>
        </a>`; }).join("")}
    </div>
  `;
  const q = document.getElementById("q");
  q.oninput = frameThrottle(() => { callFilter.q = q.value; renderCalls(); restoreFocus("q"); });
  document.getElementById("f-urg").onchange = (e) => { callFilter.urgency = e.target.value; renderCalls(); };
  document.getElementById("f-lead").onchange = (e) => { callFilter.lead = e.target.value; renderCalls(); };
  document.getElementById("f-incomplete").onclick = () => { callFilter.incomplete = !callFilter.incomplete; renderCalls(); };
}

// ---------- Tilastot ----------
let statsActivityMode = "day"; // "day" | "week"
// Tilastojen kausivalinta: gran = "all" | "week" | "day"; value = valittu viikko/päivä.
let statsGran = "all";
let statsValue = null;
function statsWeeks() {
  const set = new Set();
  for (const sh of countedShifts()) if (sh.date) set.add(isoWeekOf(sh.date));
  return [...set].sort().reverse();
}
function statsDays() {
  const set = new Set();
  for (const sh of countedShifts()) if (sh.date) set.add(sh.date);
  return [...set].sort().reverse();
}
function dayLabel(iso) {
  const d = new Date(iso + "T00:00:00");
  const days = ["su", "ma", "ti", "ke", "to", "pe", "la"];
  return `${days[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`;
}
function weekChipLabel(wk) {
  const m = wk.match(/W(\d+)$/);
  return m ? `vk ${+m[1]}` : wk;
}
function statsFilterFn() {
  if (statsGran === "week" && statsValue) return (date) => isoWeekOf(date) === statsValue;
  if (statsGran === "day" && statsValue) return (date) => date === statsValue;
  return null;
}
function renderStats() {
  // Varmista että valittu arvo on yhä olemassa
  if (statsGran === "week" && statsValue && !statsWeeks().includes(statsValue)) statsValue = statsWeeks()[0] || null;
  if (statsGran === "day" && statsValue && !statsDays().includes(statsValue)) statsValue = statsDays()[0] || null;
  const s = computeStats(statsFilterFn());
  const periodBar = countedShifts().length ? statsPeriodBarHtml() : "";
  if (s.callCount === 0) {
    app.innerHTML = `
      <header class="page-head"><h1>Tilastot</h1></header>
      ${periodBar}
      <div class="stats-swipe"><div class="swipe-body">
      <div class="empty">
        <div class="empty-icon">📊</div>
        <h2>${statsGran !== "all" ? "Ei keikkoja tältä ajalta" : "Ei vielä dataa"}</h2>
        <p>${statsGran !== "all" ? "Valitse toinen viikko/päivä tai pyyhkäise sivuun." : "Kirjaa vuoroja ja keikkoja, niin tilastot kertyvät tähän automaattisesti."}</p>
      </div>
      </div></div>`;
    wireStatsPeriod();
    return;
  }
  const calls = periodCalls();
  const shifts = periodShifts();
  statsDrill = new Map();
  const section = STATS_SECTIONS.some(([id]) => id === statsSection) ? statsSection : "overview";
  const body = {
    overview: () => statsOverviewHtml(s, calls, shifts),
    tasks: () => statsTasksHtml(s, calls),
    patients: () => statsPatientsHtml(s, calls),
    procedures: () => statsProceduresHtml(s, calls, shifts),
    places: () => statsPlacesHtml(shifts),
    time: () => statsTimeHtml(s),
  }[section]();

  app.innerHTML = `
    <header class="page-head"><h1>Tilastot</h1></header>
    ${periodBar}
    <nav class="seg stats-tabs" aria-label="Tilastojen osiot">
      ${STATS_SECTIONS.map(([id, label]) => `<button type="button" class="${section === id ? "on" : ""}" data-sec="${id}">${label}</button>`).join("")}
    </nav>
    <div class="stats-swipe"><div class="swipe-body">
    ${statsPeriodNote()}
    ${body}
    </div></div>
  `;

  app.querySelectorAll("[data-sec]").forEach((b) => {
    b.onclick = () => { statsSection = b.dataset.sec; renderStats(); app.scrollTop = 0; };
  });
  const toggle = document.getElementById("act-toggle");
  if (toggle) toggle.querySelectorAll("button").forEach((b) => {
    b.onclick = () => { statsActivityMode = b.dataset.m; renderStats(); };
  });
  app.querySelectorAll("[data-unseen]").forEach((b) => {
    b.onclick = () => openCodeInfo(b.dataset.unseen);
  });
  app.querySelectorAll("[data-drill]").forEach((b) => {
    b.onclick = () => openDrillSheet(b.dataset.drill);
  });
  app.querySelectorAll("[data-ref]").forEach((b) => {
    b.onclick = () => openCallFromStats(b.dataset.ref);
  });
  app.querySelectorAll("[data-goshift]").forEach((b) => {
    b.onclick = () => { location.hash = `#shift/${b.dataset.goshift}`; };
  });
  app.querySelectorAll("[data-metric]").forEach((b) => {
    b.onclick = () => { statsCompareMetric = b.dataset.metric; renderStats(); };
  });
  const allShifts = document.getElementById("st-allshifts");
  if (allShifts) allShifts.onclick = () => { statsShowAllShifts = true; renderStats(); };
  wireStatsPeriod();
}

// ---------- Tilastojen osiot ----------
// Jokainen luku on porautuva: napautus avaa listan niistä keikoista, joista
// luku koostuu, ja keikan voi avata siitä suoraan.
const STATS_SECTIONS = [
  ["overview", "Yleiskuva"],
  ["tasks", "Tehtävät"],
  ["patients", "Potilaat"],
  ["procedures", "Taidot"],
  ["places", "Asemat"],
  ["time", "Aika"],
];
let statsCompareMetric = "perShift";
let statsSection = "overview";
let statsShowAllShifts = false;
let statsDrill = new Map();

function periodCalls() {
  const f = statsFilterFn();
  return countedCalls().filter((c) => !f || f(c.shift?.date || ""));
}
function periodShifts() {
  const f = statsFilterFn();
  return countedShifts().filter((s) => !f || f(s.date || ""));
}
// Ryhmittele keikat avaimen mukaan; tyhjä avain jätetään pois.
function groupCalls(calls, keyFn) {
  const m = new Map();
  for (const c of calls) {
    const keys = [].concat(keyFn(c)).filter(Boolean);
    for (const k of keys) (m.get(k) || m.set(k, []).get(k)).push(c);
  }
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length || String(a[0]).localeCompare(String(b[0]), "fi"));
}
function drillAttr(title, calls, sub = "") {
  const id = `d${statsDrill.size}`;
  statsDrill.set(id, { title, calls, sub });
  return `data-drill="${id}"`;
}
// Rivi, jossa nimi, valinnainen palkki ja määrä; napautus avaa keikat.
function drillRowHtml(label, calls, { code = "", color = "var(--primary)", max = 0, extra = "", title = "" } = {}) {
  const n = calls.length;
  const w = max ? Math.max(3, Math.round((n / max) * 100)) : 0;
  return `<button type="button" class="drill-row" ${drillAttr(title || label, calls)}>
    <span class="dr-main">
      <span class="dr-label">${code ? `<b class="dr-code" style="color:${color}">${esc(code)}</b> ` : ""}${esc(label)}</span>
      ${extra}
      ${max ? `<span class="bartrack dr-bar"><span class="barfill" style="width:${w}%;background:${color}"></span></span>` : ""}
    </span>
    <span class="rcount">${n}</span><span class="coderow-go">›</span>
  </button>`;
}
// Kiireellisyysjakauma pienenä pinottuna palkkina (A–D).
function urgMiniHtml(calls) {
  const by = { A: 0, B: 0, C: 0, D: 0 };
  for (const c of calls) { const u = effectiveUrgency(c); if (by[u] != null) by[u]++; }
  const tot = by.A + by.B + by.C + by.D;
  if (!tot) return "";
  return `<span class="urg-mini" title="A ${by.A} · B ${by.B} · C ${by.C} · D ${by.D}">${["A", "B", "C", "D"].map((k) =>
    by[k] ? `<span style="flex:${by[k]};background:${URGENCY[k].color}"></span>` : "").join("")}</span>`;
}
function drillCallHtml(c) {
  const eu = effectiveUrgency(c);
  const u = URGENCY[eu];
  const name = c.codeName || CODE_MAP.get(c.code)?.name || "";
  const meta = [
    `${dayLabel(c.shift.date)}${c.time ? " " + esc(c.time) : ""}`,
    esc(dispositionShort(c)) + (c.destination ? ` → ${esc(c.destination)}` : ""),
    ...(c.ageGroup && c.ageGroup !== "aikuinen" ? [esc(AGE_LABEL[c.ageGroup] || "")] : []),
    ...((c.tags || []).length ? [c.tags.map(esc).join(", ")] : []),
  ].join(" · ");
  return `<button type="button" class="drill-call" data-ref="${esc(c.shift.id)}|${esc(c.id)}">
    <span class="urg sm" style="${u ? `background:${u.color}` : ""}">${u ? u.label : "–"}</span>
    <span class="dc-body"><span class="dc-top"><b>${esc(c.code || "?")}</b> ${esc(name)}</span><span class="dc-meta">${meta}</span></span>
    <span class="coderow-go">›</span>
  </button>`;
}
function openDrillSheet(id) {
  const d = statsDrill.get(id);
  if (!d) return;
  const calls = d.calls.slice().sort(newestCallFirst);
  openModal(`${d.title} · ${calls.length}`, `
    ${d.sub ? `<p class="muted">${esc(d.sub)}</p>` : ""}
    <div class="drill-list">${calls.map(drillCallHtml).join("")}</div>
  `);
  document.querySelectorAll(".modal .drill-call").forEach((el) => {
    el.onclick = () => openCallFromStats(el.dataset.ref);
  });
}
function openCallFromStats(ref) {
  const [sid, cid] = ref.split("|");
  // Raaka keikka vuorolta, ei tilastojen kopiota (jossa on mukana vuoro).
  const call = (getShift(sid)?.calls || []).find((x) => x.id === cid);
  if (!call) return;
  if (document.querySelector(".modal-wrap:not([data-closing])")) closeModal();
  openCallForm(sid, call, { afterChange: () => renderStats() });
}
function sectionHtml(title, inner, sub = "") {
  return `<h2 class="block-h">${title}${sub ? ` <span class="block-sub">${sub}</span>` : ""}</h2>${inner}`;
}
const pct = (n, tot) => (tot ? Math.round((n / tot) * 100) : 0);

// --- Yleiskuva ---
function statsOverviewHtml(s, calls, shifts) {
  const aCount = calls.filter((c) => effectiveUrgency(c) === "A").length;
  const tagCount = calls.reduce((n, c) => n + (c.tags || []).length, 0);
  const latest = calls.slice().sort(newestCallFirst);
  return `
    <div class="kpis kpis-4">
      ${kpi(s.shiftCount, "vuoroa")}
      ${kpi(s.callCount, "keikkaa")}
      ${kpi(s.hoursLogged + " h", "tuntia")}
      ${kpi(s.callsPerShift, "keikkaa / vuoro")}
    </div>
    <div class="kpis kpis-4 kpis-2nd">
      <button type="button" class="kpi kpi-drill" ${drillAttr("Kuljetetut", calls.filter((c) => c.disposition === "Kuljetettu"))}><div class="kpi-val">${s.transportRate} %</div><div class="kpi-lab">kuljetettu</div></button>
      <button type="button" class="kpi kpi-drill" ${drillAttr("A-tehtävät", calls.filter((c) => effectiveUrgency(c) === "A"))}><div class="kpi-val">${aCount}</div><div class="kpi-lab">A-tehtävää</div></button>
      <button type="button" class="kpi kpi-drill" ${drillAttr("Keikat, joissa toimenpide", calls.filter((c) => (c.tags || []).length))}><div class="kpi-val">${tagCount}</div><div class="kpi-lab">toimenpidettä</div></button>
      ${kpi(s.distinctCodes, "eri koodia")}
    </div>

    ${statsGran === "all" ? internshipHtml(s) : ""}
    ${insightsHtml(s)}

    ${sectionHtml("Viimeisimmät keikat", `
      <div class="drill-list card-list">${latest.slice(0, 5).map(drillCallHtml).join("")}</div>
      ${latest.length > 5 ? `<button type="button" class="btn ghost show-all" ${drillAttr("Kaikki keikat", calls)}>Näytä kaikki ${latest.length} keikkaa</button>` : ""}`)}

    ${shiftsListHtml(shifts)}
    ${recordsHtml(shifts)}
    ${achievementsHtml(s)}
  `;
}
// Vuorot listana: mitä kussakin vuorossa tapahtui.
function shiftsListHtml(shifts) {
  if (!shifts.length) return "";
  const sorted = shifts.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : shiftStartMin(b) - shiftStartMin(a)));
  const shown = statsShowAllShifts ? sorted : sorted.slice(0, 6);
  const rows = shown.map((sh) => {
    const cs = sh.calls || [];
    const tr = cs.filter((c) => c.disposition === "Kuljetettu").length;
    const a = cs.filter((c) => effectiveUrgency(c) === "A").length;
    const tags = cs.reduce((n, c) => n + (c.tags || []).length, 0);
    const st = findStation(sh.station);
    return `<button type="button" class="shift-row" data-goshift="${esc(sh.id)}" style="--sc:${st?.color || "var(--primary)"}">
      <span class="sr-date"><b>${dayLabel(sh.date)}</b><small>${esc(shiftTypeName(sh))}${st ? " · " + esc(st.name) : ""}${sh.unit ? " · " + esc(sh.unit) : ""}</small></span>
      <span class="sr-nums">
        <span><b>${cs.length}</b> keikkaa</span>
        ${tr ? `<span><b>${tr}</b> kulj.</span>` : ""}
        ${a ? `<span class="sr-a"><b>${a}</b> A</span>` : ""}
        ${tags ? `<span><b>${tags}</b> toimenp.</span>` : ""}
      </span>
      <span class="coderow-go">›</span>
    </button>`;
  }).join("");
  return sectionHtml("Vuorot", `<div class="list compact">${rows}</div>
    ${sorted.length > shown.length ? `<button type="button" class="btn ghost show-all" id="st-allshifts">Näytä kaikki ${sorted.length} vuoroa</button>` : ""}`, `${shifts.length}`);
}
// Ennätykset: kiinnostavimmat yksittäiset vuorot jaksolta.
function recordsHtml(shifts) {
  if (shifts.length < 2) return "";
  const best = (fn) => shifts.reduce((b, sh) => (fn(sh) > (b ? fn(b) : 0) ? sh : b), null);
  const n = (sh) => (sh.calls || []).length;
  const recs = [
    ["Vilkkain vuoro", n, "keikkaa"],
    ["Eniten kuljetuksia", (sh) => (sh.calls || []).filter((c) => c.disposition === "Kuljetettu").length, "kuljetusta"],
    ["Eniten A-tehtäviä", (sh) => (sh.calls || []).filter((c) => effectiveUrgency(c) === "A").length, "A-tehtävää"],
    ["Eniten toimenpiteitä", (sh) => (sh.calls || []).reduce((k, c) => k + (c.tags || []).length, 0), "toimenpidettä"],
    ["Monipuolisin vuoro", (sh) => new Set((sh.calls || []).map((c) => c.code).filter(Boolean)).size, "eri koodia"],
  ].map(([label, fn, unit]) => {
    const sh = best(fn);
    return sh && fn(sh) ? `<button type="button" class="ranked drill" data-goshift="${esc(sh.id)}">
      <span class="cname">${label}</span><span class="muted small">${dayLabel(sh.date)}</span><span class="rcount">${fn(sh)}</span><span class="rec-unit muted small">${unit}</span><span class="coderow-go">›</span>
    </button>` : "";
  }).join("");
  return recs ? sectionHtml("Ennätykset", `<div class="list compact">${recs}</div>`) : "";
}

// --- Tehtävät ---
function statsTasksHtml(s, calls) {
  const byCat = groupCalls(calls, (c) => {
    const info = CODE_MAP.get((c.code || "").toUpperCase());
    return info ? `${info.lead} · ${info.category}` : (c.code ? "Tuntematon koodi" : "Koodi puuttuu");
  });
  const byCode = groupCalls(calls, (c) => (c.code || "").toUpperCase());
  const byUrg = ["A", "B", "C", "D"].map((k) => [k, calls.filter((c) => effectiveUrgency(c) === k)]);
  const byLead = groupCalls(calls, (c) => CODE_MAP.get((c.code || "").toUpperCase())?.lead || "Muu");
  const trans = groupCalls(calls.filter((c) => c.disposition === "Kuljetettu" && c.urgency && c.transportUrgency && c.urgency !== c.transportUrgency),
    (c) => `${c.urgency} → ${c.transportUrgency}`);
  return `
    ${sectionHtml("Kiireellisyys", `<div class="list compact">${byUrg.map(([k, cs]) =>
      drillRowHtml(`${k} · ${URGENCY[k].desc}`, cs, { color: URGENCY[k].color, max: calls.length, title: `Kiireellisyys ${k}` })).join("")}</div>
      <p class="muted small">Kuljetetuilla kuljetuksen kiireellisyys, muilla hälytysaste.</p>`)}

    ${sectionHtml("Tehtäväluokat", `<div class="list compact">${byCat.map(([k, cs]) =>
      drillRowHtml(k, cs, { color: leadColor(k.split(" · ")[0]), extra: urgMiniHtml(cs) })).join("")}</div>`, `${byCat.length}`)}

    ${sectionHtml("Kaikki tehtäväkoodit", `<div class="list compact">${byCode.map(([code, cs]) => {
      const info = CODE_MAP.get(code);
      return drillRowHtml(info?.name || "Tuntematon koodi", cs, { code, color: info?.color || "var(--muted)", extra: urgMiniHtml(cs), title: `${code} ${info?.name || ""}` });
    }).join("")}</div>`, `${byCode.length} eri koodia`)}

    ${byLead.length > 1 ? sectionHtml("Johtovastuu", `<div class="list compact">${byLead.map(([k, cs]) =>
      drillRowHtml(k, cs, { color: leadColor(k), max: calls.length })).join("")}</div>`) : ""}

    ${sectionHtml("Hälytys → kuljetus", s.compare.total ? `
      <div class="kpis">
        ${kpi(s.compare.changeRate + " %", "kiireellisyys muuttui")}
        ${kpi(s.compare.urgDown, "laski (esim. B→C)")}
        ${kpi(s.compare.urgUp, "nousi (esim. C→B)")}
      </div>
      <p class="muted" style="margin-top:10px">${s.compare.urgSame}/${s.compare.total} kuljetuksessa kiireellisyys pysyi samana · koodi muuttui ${s.compare.codeChanged} kertaa</p>
      ${trans.length ? `<div class="list compact" style="margin-top:10px">${trans.map(([k, cs]) => drillRowHtml(k, cs, { title: `Kiireellisyys muuttui ${k}` })).join("")}</div>` : ""}
    ` : `<p class="muted">Ei vielä kuljetuksia, joissa sekä hälytys- että kuljetusaste on kirjattu.</p>`)}

    ${unseenHtml()}
  `;
}

// --- Potilaat ja lopputulos ---
function statsPatientsHtml(s, calls) {
  const outcome = (c) => {
    if (!c.disposition) return "Kesken";
    if (c.disposition.startsWith("X-")) return c.disposition;
    return c.disposition;
  };
  const byOutcome = groupCalls(calls, outcome);
  const transported = calls.filter((c) => c.disposition === "Kuljetettu");
  const byDest = groupCalls(transported, (c) => c.destination ? (c.tehoModule ? `${c.destination} · ${c.tehoModule}` : c.destination) : "Kohde puuttuu");
  const maxDest = byDest[0]?.[1].length || 1;
  const byTUrg = ["A", "B", "C", "D"].map((k) => [k, transported.filter((c) => (c.transportUrgency || c.urgency) === k)]);
  const aged = calls.filter((c) => c.ageGroup);
  return `
    ${sectionHtml("Kuljetus", `<div class="ring-wrap">
      <div class="ring" style="--p:${s.transportRate}"><span>${s.transportRate}%</span></div>
      <div class="ring-info">
        <h3>${s.transported} / ${s.callCount} kuljetettu</h3>
        <p class="muted">${s.callCount - s.transported} ei kuljetusta</p>
      </div>
    </div>`)}

    ${sectionHtml("Lopputulokset", `<div class="list compact">${byOutcome.map(([k, cs]) => {
      const subs = k.startsWith("X-") ? groupCalls(cs, (c) => c.xSub) : [];
      const extra = subs.length ? `<span class="dr-subs">${subs.map(([x, xs]) => `${esc(x)} ×${xs.length}`).join(" · ")}</span>` : "";
      return drillRowHtml(k === "Kuljetettu" ? "Kuljetettu" : k, cs, { max: calls.length, color: k === "Kuljetettu" ? "var(--primary)" : k === "Kesken" ? "#f5b301" : "#8a8f98", extra });
    }).join("")}</div>`)}

    ${transported.length ? sectionHtml("Kuljetuskohteet", `<div class="list compact">${byDest.map(([k, cs]) =>
      drillRowHtml(k, cs, { max: maxDest, extra: `<span class="dr-subs">${pct(cs.length, transported.length)} % kuljetuksista</span>` })).join("")}</div>`, `${byDest.length}`) : ""}

    ${transported.length ? sectionHtml("Kuljetuksen kiireellisyys", `<div class="list compact">${byTUrg.map(([k, cs]) =>
      drillRowHtml(`${k} · ${URGENCY[k].desc}`, cs, { color: URGENCY[k].color, max: transported.length, title: `Kuljetus ${k}` })).join("")}</div>`) : ""}

    ${sectionHtml("Ikäryhmät", aged.length ? `<div class="list compact">${AGE_GROUPS.map((a) =>
      drillRowHtml(`${a.label} (${a.hint})`, calls.filter((c) => c.ageGroup === a.id), { color: AGE_COLORS[a.id], extra: urgMiniHtml(calls.filter((c) => c.ageGroup === a.id)) })).join("")}
      ${calls.length - aged.length ? drillRowHtml("Ikäryhmä kirjaamatta", calls.filter((c) => !c.ageGroup), { color: "var(--muted)" }) : ""}</div>`
      : `<p class="muted">Ikäryhmää ei ole vielä kirjattu yhteenkään keikkaan. Sen voi valita keikkalomakkeen kohdasta Potilas.</p>`)}
  `;
}

// --- Toimenpiteet ja oppiminen ---
function statsProceduresHtml(s, calls, shifts) {
  const byTag = groupCalls(calls, (c) => c.tags || []);
  const notes = [
    ...calls.filter((c) => (c.reflection || "").trim()).map((c) => ({ date: c.shift.date, min: callShiftMinute(c.shift, c), text: c.reflection, call: c })),
    ...shifts.filter((sh) => (sh.notes || "").trim()).map((sh) => ({ date: sh.date, min: -2, text: sh.notes, shift: sh })),
  ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.min - a.min));
  return `
    ${sectionHtml("Toimenpiteet ja merkittävät tapaukset", byTag.length
      ? `<div class="list compact">${byTag.map(([k, cs]) => drillRowHtml(k, cs, { color: "#8b5cf6", extra: urgMiniHtml(cs) })).join("")}</div>`
      : `<p class="muted">Ei vielä merkittyjä toimenpiteitä. Ne valitaan keikkalomakkeen kohdasta Merkittävät tapaukset / toimenpiteet.</p>`, byTag.length ? `${byTag.length} eri` : "")}

    ${goalsSectionHtml(s)}

    ${sectionHtml("Oppimispäiväkirja", notes.length ? `<div class="list compact">${notes.map((n) => n.call
      ? `<button type="button" class="note-row" data-ref="${esc(n.call.shift.id)}|${esc(n.call.id)}">
          <span class="nr-head">${dayLabel(n.date)} · <b>${esc(n.call.code || "?")}</b> ${esc(n.call.codeName || CODE_MAP.get(n.call.code)?.name || "")}</span>
          <span class="nr-text">${esc(n.text)}</span></button>`
      : `<button type="button" class="note-row" data-goshift="${esc(n.shift.id)}">
          <span class="nr-head">${dayLabel(n.date)} · vuoron muistiinpano</span>
          <span class="nr-text">${esc(n.text)}</span></button>`).join("")}</div>`
      : `<p class="muted">Ei vielä reflektioita. Keikan reflektio ja vuoron päivän oppi kertyvät tähän.</p>`, notes.length ? `${notes.length}` : "")}
  `;
}

// --- Asemat ja yksiköt ---
// Vertailu vuorokohtaisina lukuina ja osuuksina: asemilla on eri määrä
// vuoroja, joten pelkät summat suosisivat sitä, jossa on ollut eniten.
const COMPARE_METRICS = [
  { id: "perShift", label: "Keikkaa / vuoro", fmt: (p) => p.perShift.toFixed(1), val: (p) => p.perShift },
  { id: "transport", label: "Kuljetus %", fmt: (p) => `${p.transportRate} %`, val: (p) => p.transportRate, max: 100 },
  { id: "ab", label: "A+B %", fmt: (p) => `${p.abRate} %`, val: (p) => p.abRate, max: 100 },
  { id: "tags", label: "Toimenp. / vuoro", fmt: (p) => p.tagsPerShift.toFixed(1), val: (p) => p.tagsPerShift },
];
const FEW_SHIFTS = 3;
const shiftsTxt = (n) => `${n} ${n === 1 ? "vuoro" : "vuoroa"}`;
function shiftProfile(shifts) {
  const calls = shifts.flatMap((sh) => (sh.calls || []).map((c) => ({ ...c, shift: sh })));
  const n = shifts.length;
  const hours = shifts.reduce((h, sh) => h + shiftHours(sh), 0);
  const transported = calls.filter((c) => c.disposition === "Kuljetettu");
  const ab = calls.filter((c) => ["A", "B"].includes(effectiveUrgency(c)));
  const xCalls = calls.filter((c) => (c.disposition || "").startsWith("X-"));
  const tags = calls.reduce((k, c) => k + (c.tags || []).length, 0);
  return {
    shifts, calls, n, hours: Math.round(hours * 10) / 10,
    perShift: n ? calls.length / n : 0,
    transported, transportRate: pct(transported.length, calls.length),
    ab, abRate: pct(ab.length, calls.length),
    xCalls, xRate: pct(xCalls.length, calls.length),
    tags, tagsPerShift: n ? tags / n : 0,
  };
}
function groupShifts(shifts, keyFn) {
  const m = new Map();
  for (const sh of shifts) {
    const k = keyFn(sh);
    (m.get(k) || m.set(k, []).get(k)).push(sh);
  }
  return [...m.entries()];
}
function statsPlacesHtml(shifts) {
  const stations = groupShifts(shifts, (sh) => findStation(sh.station)?.name || (sh.station || "").trim() || "Asema puuttuu")
    .map(([name, shs]) => {
      const st = findStation(shs[0].station);
      return { key: name, label: st ? `${st.name}${st.code ? " " + st.code : ""}` : name, color: st?.color || "#8a8f98", icon: stationIcon(st, 18), sub: st?.subtitle || "", prof: shiftProfile(shs) };
    });
  const units = groupShifts(shifts, (sh) => (sh.unit || "").trim().toUpperCase() || "Yksikkö puuttuu")
    .map(([unit, shs]) => {
      const st = stationForUnit(unit) || findStation(shs[0].station);
      const lvl = unitLevel(unit);
      const tagsTxt = [lvl === true ? "HT" : lvl === false ? "PT" : "", isDayUnit(unit) ? "päiväyksikkö" : "", st?.name || ""].filter(Boolean).join(" · ");
      return { key: unit, label: unit, color: st?.color || "#8a8f98", icon: stationIcon(st, 18), sub: tagsTxt, prof: shiftProfile(shs) };
    });
  if (!shifts.length) return `<p class="muted">Ei vuoroja tällä jaksolla.</p>`;
  const metric = COMPARE_METRICS.find((m) => m.id === statsCompareMetric) || COMPARE_METRICS[0];
  return `
    <p class="muted small">Luvut ovat vuorokohtaisia tai osuuksia, koska asemilla ja yksiköillä on eri määrä vuoroja. Alle ${FEW_SHIFTS} vuoron otos on merkitty – siitä ei kannata vetää johtopäätöksiä.</p>
    <div class="seg cmp-metrics">
      ${COMPARE_METRICS.map((m) => `<button type="button" data-metric="${m.id}" class="${m.id === metric.id ? "on" : ""}">${m.label}</button>`).join("")}
    </div>
    ${compareBlockHtml("Asemat", stations, metric)}
    ${compareBlockHtml("Yksiköt", units, metric)}
  `;
}
function compareBlockHtml(title, items, metric) {
  if (!items.length) return "";
  const sorted = items.slice().sort((a, b) => metric.val(b.prof) - metric.val(a.prof) || b.prof.n - a.prof.n);
  const max = metric.max || Math.max(...sorted.map((x) => metric.val(x.prof)), 0.0001);
  const bars = sorted.map((x) => {
    const v = metric.val(x.prof);
    const w = Math.max(2, Math.round((v / max) * 100));
    const few = x.prof.n < FEW_SHIFTS;
    return `<button type="button" class="drill-row cmp-row" ${drillAttr(`${x.label} – kaikki keikat`, x.prof.calls)}>
      <span class="cmp-ic" style="color:${x.color};background:color-mix(in srgb, ${x.color} 16%, transparent)">${x.icon}</span>
      <span class="dr-main">
        <span class="dr-label">${esc(x.label)} <span class="cmp-n${few ? " few" : ""}">${shiftsTxt(x.prof.n)}${few ? " · vähän dataa" : ""}</span></span>
        <span class="bartrack dr-bar"><span class="barfill" style="width:${w}%;background:${x.color}"></span></span>
        ${urgMiniHtml(x.prof.calls)}
      </span>
      <span class="cmp-val">${metric.fmt(x.prof)}</span><span class="coderow-go">›</span>
    </button>`;
  }).join("");
  const cards = sorted.map((x) => compareCardHtml(x)).join("");
  return sectionHtml(title, `
    <div class="list compact">${bars}</div>
    <p class="muted small cmp-legend">Palkki: ${esc(metric.label)} · ohut värijana: kiireellisyysjakauma A–D</p>
    <div class="cmp-cards">${cards}</div>`, `${items.length}`);
}
function compareCardHtml(x) {
  const p = x.prof;
  const topCodes = groupCalls(p.calls, (c) => (c.code || "").toUpperCase()).slice(0, 5);
  const topTags = groupCalls(p.calls, (c) => c.tags || []).slice(0, 3);
  const topDest = groupCalls(p.transported, (c) => c.destination).slice(0, 3);
  const mini = (v, l, calls) => calls
    ? `<button type="button" class="cmp-kpi" ${drillAttr(`${x.label} – ${l}`, calls)}><b>${v}</b><span>${l}</span></button>`
    : `<div class="cmp-kpi"><b>${v}</b><span>${l}</span></div>`;
  return `<details class="cmp-card" style="--sc:${x.color}">
    <summary>
      <span class="cmp-ic" style="color:${x.color};background:color-mix(in srgb, ${x.color} 16%, transparent)">${x.icon}</span>
      <span class="cmp-head"><b>${esc(x.label)}</b><small>${[x.sub, `${shiftsTxt(p.n)} · ${p.hours} h · ${p.calls.length} ${p.calls.length === 1 ? "keikka" : "keikkaa"}`].filter(Boolean).map(esc).join(" · ")}</small></span>
    </summary>
    <div class="cmp-kpis">
      ${mini(p.perShift.toFixed(1), "keikkaa / vuoro", null)}
      ${mini(`${p.transportRate} %`, "kuljetettu", p.transported)}
      ${mini(`${p.abRate} %`, "A+B-tehtäviä", p.ab)}
      ${mini(`${p.xRate} %`, "X-koodilla", p.xCalls)}
      ${mini(p.tagsPerShift.toFixed(1), "toimenp. / vuoro", p.calls.filter((c) => (c.tags || []).length))}
      ${mini(p.n ? (p.hours / p.n).toFixed(0) + " h" : "–", "vuoron pituus", null)}
    </div>
    ${topCodes.length ? `<div class="cmp-sub">Yleisimmät tehtävät</div><div class="list compact">${topCodes.map(([code, cs]) => {
      const info = CODE_MAP.get(code);
      return drillRowHtml(info?.name || "Tuntematon koodi", cs, { code, color: info?.color || "var(--muted)", extra: urgMiniHtml(cs), title: `${x.label} – ${code}` });
    }).join("")}</div>` : ""}
    ${topDest.length ? `<div class="cmp-sub">Kuljetuskohteet</div><div class="list compact">${topDest.map(([d, cs]) => drillRowHtml(d, cs, { title: `${x.label} → ${d}` })).join("")}</div>` : ""}
    ${topTags.length ? `<div class="cmp-sub">Toimenpiteet</div><div class="list compact">${topTags.map(([tg, cs]) => drillRowHtml(tg, cs, { color: "#8b5cf6", title: `${x.label} – ${tg}` })).join("")}</div>` : ""}
  </details>`;
}

// --- Ajankohta ---
function statsTimeHtml(s) {
  return `
    ${sectionHtml("Aktiivisuuskartta", `<div class="card">${heatmapHtml(s)}</div>`, "viimeiset 15 viikkoa")}
    <h2 class="block-h">Aktiivisuus ajan myötä</h2>
    <div class="seg toggle-seg" id="act-toggle">
      <button type="button" data-m="day" class="${statsActivityMode === "day" ? "on" : ""}">Päivittäin</button>
      <button type="button" data-m="week" class="${statsActivityMode === "week" ? "on" : ""}">Viikoittain</button>
    </div>
    <div class="card chart-card">${activityChartHtml(s)}</div>
    ${sectionHtml("Keikat kellonajoittain", `<div class="card chart-card">
      ${hourHistHtml(s.hourHist, "var(--primary)")}
      ${s.untimedCalls ? `<p class="muted small">${s.untimedCalls} keikkaa ilman kellonaikaa ei näy tässä.</p>` : ""}
    </div>`)}
    ${sectionHtml("Vuorokaudenaika × kiireellisyys", `<p class="muted small">Mihin aikaan tulee minkä kiireellisyyden ja tyyppisiä tehtäviä.</p><div class="card">${daypartHtml(s.dayparts)}</div>`)}
    ${sectionHtml("Viikonpäivät", `<div class="card chart-card">${weekdayHtml(s.weekdayHist)}</div>`)}
    ${s.shiftTypeCount.night ? sectionHtml("Päivä- vs. yövuoro", `<div class="cmp-grid">${shiftTypeHtml(s)}</div>`) : ""}
  `;
}
function statsPeriodBarHtml() {
  const gran = `
    <div class="period-bar">
      <button type="button" class="period-chip ${statsGran === "all" ? "on" : ""}" data-g="all">Koko jakso</button>
      <button type="button" class="period-chip ${statsGran === "week" ? "on" : ""}" data-g="week">Viikoittain</button>
      <button type="button" class="period-chip ${statsGran === "day" ? "on" : ""}" data-g="day">Päivittäin</button>
    </div>`;
  let list = "";
  if (statsGran === "week") {
    const weeks = statsWeeks();
    list = `<div class="period-bar sub">${weeks.map((w) => `<button type="button" class="period-chip ${statsValue === w ? "on" : ""}" data-v="${w}">${weekChipLabel(w)}</button>`).join("")}</div>`;
  } else if (statsGran === "day") {
    const days = statsDays();
    list = `<div class="period-bar sub">${days.map((d) => `<button type="button" class="period-chip ${statsValue === d ? "on" : ""}" data-v="${d}">${dayLabel(d)}</button>`).join("")}</div>`;
  }
  return gran + list;
}
function statsPeriodNote() {
  if (statsGran === "week" && statsValue) return `<p class="muted period-note">Näytetään: <b>${weekChipLabel(statsValue)}</b> · ${weekDateRange(statsValue)}</p>`;
  if (statsGran === "day" && statsValue) return `<p class="muted period-note">Näytetään: <b>${formatDate(statsValue)}</b></p>`;
  return "";
}
function wireStatsPeriod() {
  app.querySelectorAll(".period-chip[data-g]").forEach((b) => {
    b.onclick = () => {
      statsGran = b.dataset.g;
      // Esivalitse uusin viikko/päivä kun granulariteetti vaihtuu
      statsValue = statsGran === "week" ? (statsWeeks()[0] || null)
        : statsGran === "day" ? (statsDays()[0] || null) : null;
      renderStats();
    };
  });
  app.querySelectorAll(".period-chip[data-v]").forEach((b) => {
    b.onclick = () => { statsValue = b.dataset.v; renderStats(); };
  });
  wireStatsSwipe();
}

// Mistä ja millä nopeudella seuraava jakso liukuu sisään. Asetetaan juuri
// ennen renderStatsia, luetaan heti uuden sisällön synnyttyä.
let statsSwipeEnter = null;

// Jakson vaihto pyyhkäisemällä. Pystysuunta jää selaimen vieritykselle
// (CSS: touch-action: pan-y), vaakasuunta on meidän. Vaakasuunnassa vierivien
// osien päältä aloitettu veto jätetään niille.
function wireStatsSwipe() {
  const box = app.querySelector(".stats-swipe");
  const body = app.querySelector(".swipe-body");
  if (!box || !body) return;
  const move = (v) => { body.style.transform = `translate3d(${v}px,0,0)`; };

  // Sisääntulo: uusi jakso jatkaa siitä mihin naapuri oli vedetty.
  if (statsSwipeEnter) {
    const { from, velocity } = statsSwipeEnter;
    statsSwipeEnter = null;
    if (!reduceMotion.matches) {
      move(from);
      spring({ from, to: 0, velocity, damping: 1, response: 0.36, onUpdate: move });
    }
  }

  const list = statsGran === "week" ? statsWeeks() : statsGran === "day" ? statsDays() : [];
  const idx = list.indexOf(statsValue);
  if (list.length < 2 || idx < 0) return;

  const width = () => box.getBoundingClientRect().width || window.innerWidth;
  let pid = null, x0 = 0, y0 = 0, dx = 0, axis = null, hist = [], anim = null;

  box.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    // Vaakasuunnassa vierivä sisältö saa pitää eleensä itsellään.
    if (e.target.closest(".colchart, .hourchart, .period-bar, input, select, textarea")) return;
    pid = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = 0; axis = null;
    hist = [{ x: e.clientX, t: performance.now() }];
    if (anim) { anim.stop(); anim = null; }
  });

  box.addEventListener("pointermove", (e) => {
    if (e.pointerId !== pid) return;
    const ddx = e.clientX - x0, ddy = e.clientY - y0;
    if (!axis) {
      // Kumpaa elettä ollaan tekemässä – päätetään vasta kun suunta on selvä.
      if (Math.abs(ddx) < 10 && Math.abs(ddy) < 10) return;
      axis = Math.abs(ddx) > Math.abs(ddy) ? "x" : "y";
      if (axis === "x") box.setPointerCapture(pid);
      else { pid = null; return; }
    }
    hist.push({ x: e.clientX, t: performance.now() });
    if (hist.length > 6) hist.shift();
    // Uusinta ennen ja vanhinta jälkeen ei ole mitään – reuna vastustaa.
    const atEdge = (ddx > 0 && idx === 0) || (ddx < 0 && idx === list.length - 1);
    dx = atEdge ? Math.sign(ddx) * rubberband(Math.abs(ddx), width()) : ddx;
    move(dx);
  });

  const end = (e) => {
    if (e.pointerId !== pid) return;
    pid = null;
    if (axis !== "x") return;
    const now = performance.now();
    const ref = hist.find((p) => now - p.t < 120) || hist[0];
    const vx = ref ? (e.clientX - ref.x) / Math.max((now - ref.t) / 1000, 0.001) : 0;
    const projected = dx + projectMomentum(vx);
    const dir = projected < 0 ? 1 : -1;          // vasemmalle = vanhempaan päin
    const next = idx + dir;
    if (Math.abs(projected) > width() * 0.25 && next >= 0 && next < list.length) {
      haptic("tap");
      // Naapuri on levyn verran sivussa nykyisestä kohdasta – sieltä se tulee.
      statsSwipeEnter = { from: dx + dir * width(), velocity: vx };
      statsValue = list[next];
      renderStats();
      return;
    }
    // Ei riittänyt: takaisin paikalleen sormen nopeus mukanaan.
    anim = spring({
      from: dx, to: 0, velocity: vx, damping: 0.9, response: 0.3,
      onUpdate: move, onRest: () => { anim = null; },
    });
  };
  box.addEventListener("pointerup", end);
  box.addEventListener("pointercancel", end);
}

// ---------- Saavutukset (motivoiva edistyminen, lasketaan suoraan datasta) ----------
function computeAchievements(s) {
  const calls = countedCalls();
  const shifts = countedShifts();
  const deck = getEkgDeck();
  const ekg = ekgMastered(deck);
  const reflections = calls.filter((c) => (c.reflection || "").trim()).length;
  const hasNight = shifts.some((x) => x.type === "night");
  const hasA = calls.some((c) => c.urgency === "A");
  const allUrg = ["A", "B", "C", "D"].every((u) => calls.some((c) => c.urgency === u));
  const hasX = calls.some((c) => (c.disposition || "").startsWith("X-"));
  const prog = (v, t) => ({ done: v >= t, value: Math.min(v, t), target: t });
  return [
    { icon: "🚑", title: "Ensimmäinen vuoro", desc: "Kirjaa ensimmäinen työvuoro", ...prog(s.shiftCount, 1) },
    { icon: "📟", title: "Ensimmäinen keikka", desc: "Kirjaa ensimmäinen tehtävä", ...prog(s.callCount, 1) },
    { icon: "🔟", title: "10 keikkaa", desc: "Kymmenen tehtävää kirjattu", ...prog(s.callCount, 10) },
    { icon: "💪", title: "50 keikkaa", desc: "Viisikymmentä tehtävää kirjattu", ...prog(s.callCount, 50) },
    { icon: "🏆", title: "100 keikkaa", desc: "Sata tehtävää kirjattu", ...prog(s.callCount, 100) },
    { icon: "⏱️", title: "100 tuntia", desc: "Sata tuntia kentällä", ...prog(Math.floor(s.hoursLogged), 100) },
    { icon: "🌙", title: "Yökyöpeli", desc: "Ensimmäinen yövuoro", ...prog(hasNight ? 1 : 0, 1) },
    { icon: "🚨", title: "Ensimmäinen A", desc: "Korkeimman kiireellisyyden tehtävä", ...prog(hasA ? 1 : 0, 1) },
    { icon: "🎯", title: "Koko kirjo", desc: "Kaikki hälytysasteet A–D kirjattu", ...prog(allUrg ? 4 : ["A", "B", "C", "D"].filter((u) => calls.some((c) => c.urgency === u)).length, 4) },
    { icon: "🏥", title: "Ensimmäinen kuljetus", desc: "Potilas kuljetettu jatkohoitoon", ...prog(s.transported ? 1 : 0, 1) },
    { icon: "📋", title: "10 eri koodia", desc: "Kymmenen eri tehtäväkoodia", ...prog(s.distinctCodes, 10) },
    { icon: "📚", title: "25 eri koodia", desc: "Laaja kokemus tehtävätyypeistä", ...prog(s.distinctCodes, 25) },
    { icon: "↩️", title: "X-tehtävä", desc: "Ensimmäinen ei-kuljetus (X-koodi)", ...prog(hasX ? 1 : 0, 1) },
    { icon: "✍️", title: "Reflektoija", desc: "10 keikkareflektiota kirjoitettu", ...prog(reflections, 10) },
    { icon: "📈", title: "Rytmit haltuun", desc: "5 EKG-rytmiä hallussa", ...prog(ekg, 5) },
    { icon: "🫀", title: "EKG-mestari", desc: `Kaikki ${deck.length} rytmiä hallussa`, ...prog(ekg, deck.length) },
  ];
}
function achievementsHtml(s) {
  const list = computeAchievements(s);
  const done = list.filter((a) => a.done).length;
  return `
    <h2 class="block-h">Saavutukset <span class="block-sub">${done}/${list.length}</span></h2>
    <div class="ach-grid">
      ${list.map((a) => `
        <div class="ach ${a.done ? "done" : ""}" title="${esc(a.desc)}">
          <span class="ach-ic">${a.icon}</span>
          <span class="ach-t">${esc(a.title)}</span>
          ${a.done ? `<span class="ach-check">✓</span>` : `<span class="ach-prog">${a.value}/${a.target}</span>`}
        </div>`).join("")}
    </div>`;
}

// ---------- Aktiivisuus-heatmap (viimeiset 15 viikkoa) ----------
function heatmapHtml(s) {
  const byDate = {};
  for (const d of s.dailySeries) byDate[d.date] = d.count;
  const now = new Date();
  // Aloita 14 viikkoa sitten maanantaista
  const start = new Date(now);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 14 * 7);
  const weeks = [];
  const cursor = new Date(start);
  const todayIso = localISO(now);
  let maxN = 1;
  for (let w = 0; w < 15; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const iso = localISO(cursor);
      const n = byDate[iso] || 0;
      if (n > maxN) maxN = n;
      days.push({ iso, n, future: iso > todayIso });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(days);
  }
  const level = (n) => (n === 0 ? 0 : Math.min(4, Math.ceil((n / maxN) * 4)));
  return `
    <div class="heatmap">
      ${weeks.map((days) => `<div class="hm-col">${days.map((d) =>
        `<span class="hm-cell l${d.future ? 0 : level(d.n)}${d.iso === todayIso ? " today" : ""}" title="${formatDate(d.iso)}: ${d.n} keikkaa"></span>`).join("")}</div>`).join("")}
    </div>
    <div class="hm-legend"><span>Vähemmän</span>${[0, 1, 2, 3, 4].map((l) => `<span class="hm-cell l${l}"></span>`).join("")}<span>Enemmän</span></div>`;
}

// Harjoittelujakson edistyminen
function internshipHtml(s) {
  const st = getSettings();
  const targetHours = Number(st.targetHours) || 0;
  const targetShifts = Number(st.targetShifts) || 0;
  const start = st.internshipStart, end = st.internshipEnd;
  if (!targetHours && !targetShifts && !start && !end) return "";

  const pct = (done, target) => (target > 0 ? Math.min(100, Math.round((done / target) * 100)) : 0);
  const bars = [];
  if (targetHours) bars.push({ lab: "Tunnit", done: s.hoursLogged, target: targetHours, unit: " h" });
  if (targetShifts) bars.push({ lab: "Vuorot", done: s.shiftCount, target: targetShifts, unit: "" });

  let dayInfo = "";
  if (start && end) {
    const t = new Date(today() + "T00:00:00");
    const sd = new Date(start + "T00:00:00");
    const ed = new Date(end + "T00:00:00");
    const dayMs = 86400000;
    const totalDays = Math.max(1, Math.round((ed - sd) / dayMs) + 1);
    const elapsed = Math.min(totalDays, Math.max(0, Math.round((t - sd) / dayMs) + 1));
    const left = Math.max(0, Math.round((ed - t) / dayMs));
    const phase = t < sd ? "alkaa pian" : t > ed ? "päättynyt" : `${left} pv jäljellä`;
    const dpct = Math.min(100, Math.round((elapsed / totalDays) * 100));
    dayInfo = `<div class="goal">
      <div class="goal-top"><span class="goal-name">Jakson aika</span><span class="goal-num">${formatDate(start)}–${formatDate(end)} · ${phase}</span></div>
      <div class="bartrack"><div class="barfill" style="width:${dpct}%;background:#6366f1"></div></div>
    </div>`;
  }

  const barRows = bars.map((b) => {
    const p = pct(b.done, b.target);
    const reached = b.done >= b.target;
    return `<div class="goal">
      <div class="goal-top"><span class="goal-name">${b.lab}</span><span class="goal-num ${reached ? "done" : ""}">${b.done}${b.unit} / ${b.target}${b.unit} · ${p} %</span></div>
      <div class="bartrack"><div class="barfill" style="width:${p}%"></div></div>
    </div>`;
  }).join("");

  return `<h2 class="block-h">Harjoittelujakso</h2><div class="goals">${barRows}${dayInfo}</div>`;
}

// Lyhyet havainnot ("insights") datasta.
function insightsHtml(s) {
  const items = [];
  if (s.peakHour != null) items.push(`Vilkkain kellonaika: <b>klo ${s.peakHour}–${(s.peakHour + 1) % 24}</b>`);
  if (s.busiestDaypart) items.push(`Vilkkain vuorokaudenaika: <b>${s.busiestDaypart.label} (${s.busiestDaypart.short})</b>`);
  if (s.peakWeekdayIdx != null) items.push(`Vilkkain viikonpäivä: <b>${WEEKDAYS[s.peakWeekdayIdx]}</b>`);
  const ds = s.shiftTypeCalls.day, ns = s.shiftTypeCalls.night;
  // Vertailu vain, jos jaksolla on molempia vuorotyyppejä – muuten "27 vs 0" on itsestäänselvyys.
  if (s.shiftTypeCount.day && s.shiftTypeCount.night) items.push(ns > ds ? `Yövuoroissa enemmän keikkoja (${ns} vs ${ds})` : ds > ns ? `Päivävuoroissa enemmän keikkoja (${ds} vs ${ns})` : `Päivä- ja yövuorot yhtä vilkkaita`);
  if (s.distinctCodes) items.push(`Eri tehtäväkoodeja: <b>${s.distinctCodes}</b>`);
  if (!items.length) return "";
  return `<div class="insights">${items.map((t) => `<div class="insight">${t}</div>`).join("")}</div>`;
}

// Päivä/viikko -pylväskaavio
function activityChartHtml(s) {
  if (statsActivityMode === "week") {
    const items = s.weeklySeries.map((w) => ({ label: w.label, value: w.count, sub: w.hours + " h" }));
    return columnsHtml(items, { color: "var(--primary)", emptyText: "Ei viikkodataa." });
  }
  const items = s.dailySeries.map((d) => ({ label: shortDate(d.date), value: d.count, sub: d.hours + " h" }));
  return columnsHtml(items, { color: "var(--primary)", emptyText: "Ei päivädataa." });
}

// Pystypylväät (HTML/CSS), arvo päällä ja otsikko alla.
function columnsHtml(items, { color, max, emptyText }) {
  if (!items || !items.length) return `<p class="muted">${esc(emptyText || "Ei dataa.")}</p>`;
  const mx = max || Math.max(1, ...items.map((i) => i.value));
  return `<div class="colchart" style="--cols:${items.length}">${items.map((i) => {
    const h = Math.round((i.value / mx) * 100);
    return `<div class="col" title="${esc(i.label)}: ${i.value}${i.sub ? " · " + esc(i.sub) : ""}">
      <div class="col-val">${i.value || ""}</div>
      <div class="col-track"><div class="col-bar" style="height:${Math.max(h, i.value ? 6 : 0)}%;background:${color}"></div></div>
      <div class="col-lab">${esc(i.label)}</div>
    </div>`;
  }).join("")}</div>`;
}

// 24 tunnin histogrammi
function hourHistHtml(hist, color) {
  const total = hist.reduce((a, b) => a + b, 0);
  if (!total) return `<p class="muted">Ei kellonaikatietoja vielä.</p>`;
  const mx = Math.max(1, ...hist);
  return `<div class="hourchart">${hist.map((v, h) => {
    const ht = Math.round((v / mx) * 100);
    return `<div class="hcol" title="klo ${h}:00–${h}:59 · ${v} keikkaa">
      <div class="hcol-track"><div class="hcol-bar" style="height:${Math.max(ht, v ? 8 : 0)}%;background:${color}"></div></div>
      <div class="hcol-lab">${h % 6 === 0 ? h : ""}</div>
    </div>`;
  }).join("")}</div>`;
}

// Viikonpäivät Ma–Su
function weekdayHtml(hist) {
  const total = hist.reduce((a, b) => a + b, 0);
  if (!total) return `<p class="muted">Ei dataa.</p>`;
  const items = hist.map((v, i) => ({ label: WEEKDAYS[i], value: v }));
  return columnsHtml(items, { color: "#6366f1" });
}

// Vuorokaudenaika × kiireellisyys + top-koodit
function daypartHtml(dayparts) {
  const maxTotal = Math.max(1, ...dayparts.map((d) => d.total));
  // Tyhjät vuorokaudenajat pois: päivävuoroissa yö on aina nolla eikä kerro mitään.
  const shown = dayparts.some((d) => d.total) ? dayparts.filter((d) => d.total) : dayparts;
  return shown.map((d) => {
    const segs = ["A", "B", "C", "D"].map((k) => d.urg[k] ? `<span class="seg-fill" style="flex:${d.urg[k]};background:${URGENCY[k].color}" title="${k}: ${d.urg[k]}"></span>` : "").join("");
    const width = Math.max(Math.round((d.total / maxTotal) * 100), d.total ? 8 : 3);
    const codes = d.topCodes && d.topCodes.length
      ? d.topCodes.map((c) => `<span class="dp-code"><b>${esc(c.code)}</b> ${esc(c.name)} <span class="muted">·${c.n}</span></span>`).join("")
      : `<span class="muted small">ei keikkoja tähän aikaan</span>`;
    return `<div class="daypart">
      <div class="dp-head"><span class="dp-name">${esc(d.label)} <span class="muted">${esc(d.short)}</span></span><span class="dp-total">${d.total}</span></div>
      <div class="dp-track"><div class="dp-bar" style="width:${width}%">${segs || `<span class="seg-fill" style="flex:1;background:var(--surface-2)"></span>`}</div></div>
      <div class="dp-codes">${codes}</div>
    </div>`;
  }).join("");
}

// Donitsikaavio (conic-gradient) + legenda
function donutHtml(segments, opts = {}) {
  const active = segments.filter((s) => s.value > 0);
  const total = active.reduce((s, x) => s + x.value, 0);
  if (!total) return `<p class="muted">Ei dataa.</p>`;
  let acc = 0;
  const stops = active.map((s) => {
    const a = (acc / total) * 360; acc += s.value; const b = (acc / total) * 360;
    return `${s.color} ${a.toFixed(2)}deg ${b.toFixed(2)}deg`;
  }).join(",");
  const legend = active.map((s) => `<div class="lg-item"><span class="lg-dot" style="background:${s.color}"></span><span class="lg-lab">${esc(s.label)}</span><b>${s.value}</b><span class="muted">${Math.round((s.value / total) * 100)} %</span></div>`).join("");
  return `<div class="donut-wrap">
    <div class="donut2" style="background:conic-gradient(${stops})"><div class="donut2-hole"><b>${esc(String(opts.center ?? total))}</b><span>${esc(opts.sub ?? "yht.")}</span></div></div>
    <div class="donut-legend">${legend}</div>
  </div>`;
}

// Päivä- vs yövuoro -vertailu
function shiftTypeHtml(s) {
  const cards = [
    { key: "day", title: "Päivä 9–21", icon: "☀️" },
    { key: "night", title: "Yö 21–9", icon: "🌙" },
  ];
  if (s.shiftTypeCount.custom) cards.push({ key: "custom", title: "Muu aika", icon: "⏱️" });
  return cards.map(({ key, title, icon }) => {
    const shifts = s.shiftTypeCount[key];
    const calls = s.shiftTypeCalls[key];
    const transp = s.shiftTypeTransported[key];
    const avg = shifts ? (calls / shifts).toFixed(1) : "0";
    const tRate = calls ? Math.round((transp / calls) * 100) : 0;
    const urg = s.shiftTypeUrg[key];
    const uTotal = ["A", "B", "C", "D"].reduce((a, k) => a + urg[k], 0);
    const mini = uTotal ? `<div class="mini-stack">${["A", "B", "C", "D"].map((k) => urg[k] ? `<span style="flex:${urg[k]};background:${URGENCY[k].color}" title="${k}: ${urg[k]}"></span>` : "").join("")}</div>` : "";
    return `<div class="cmp-card">
      <div class="cmp-title">${icon} ${esc(title)}</div>
      <div class="cmp-big">${calls}<span class="muted small"> keikkaa</span></div>
      <div class="cmp-rows">
        <div><span class="muted">Vuoroja</span><b>${shifts}</b></div>
        <div><span class="muted">Keikkaa / vuoro</span><b>${avg}</b></div>
        <div><span class="muted">Kuljetus</span><b>${tRate} %</b></div>
      </div>
      ${mini}
    </div>`;
  }).join("");
}

function shortDate(iso) {
  const [, m, d] = iso.split("-");
  return `${parseInt(d, 10)}.${parseInt(m, 10)}.`;
}

function kpi(value, label) {
  return `<div class="kpi"><div class="kpi-val">${esc(String(value))}</div><div class="kpi-lab">${esc(label)}</div></div>`;
}
// Ikäryhmien värit tilastoissa.
const AGE_COLORS = { lapsi: "#0ea5b7", aikuinen: "var(--primary)", iakas: "#8b5cf6" };

// Mitä ensihoidon tehtävätyyppejä ei ole vielä nähty koko jakson aikana.
// Logistiikkatehtävät (siirrot, varallaolo, aikatilaukset) eivät ole
// kliinistä oppimista, joten ne jätetään pois.
const UNSEEN_SKIP = new Set(["707", "790", "792", "793", "794"]);
function unseenHtml() {
  const calls = countedCalls();
  if (!calls.length) return "";
  const seen = new Set(calls.map((c) => (c.code || "").toUpperCase()));
  const eh = CODE_GROUPS.find((g) => g.id === "eh");
  const cats = eh.categories
    .map((cat) => ({ title: cat.title, codes: cat.codes.filter(([code]) => !UNSEEN_SKIP.has(code)) }))
    .filter((cat) => cat.codes.length);
  const total = cats.reduce((n, cat) => n + cat.codes.length, 0);
  const unseenCats = cats
    .map((cat) => ({ ...cat, codes: cat.codes.filter(([code]) => !seen.has(code)) }))
    .filter((cat) => cat.codes.length);
  const unseenCount = unseenCats.reduce((n, cat) => n + cat.codes.length, 0);
  const pct = Math.round(((total - unseenCount) / total) * 100);
  // Ikäryhmäaukko vain, jos ikäryhmiä ylipäätään kirjataan – muuten väite olisi väärä.
  const aged = calls.filter((c) => c.ageGroup);
  const ageGaps = aged.length >= 5 ? AGE_GROUPS.filter((a) => !aged.some((c) => c.ageGroup === a.id)) : [];
  return `<h2 class="block-h">Vielä näkemättä <span class="block-sub">${total - unseenCount}/${total} tehtävätyyppiä nähty</span></h2>
    <div class="card unseen-card">
      <div class="bartrack"><div class="barfill" style="width:${pct}%"></div></div>
      ${ageGaps.length ? `<p class="unseen-age">Ei vielä yhtään potilasta ryhmästä: <b>${ageGaps.map((a) => `${a.label.toLowerCase()} (${a.hint})`).join(", ")}</b></p>` : ""}
      ${unseenCount ? unseenCats.map((cat) => `
        <div class="un-cat">${esc(cat.title)}</div>
        <div class="qc-row">${cat.codes.map(([code, name]) => `<button type="button" class="qc-chip qc-default" data-unseen="${code}"><b>${code}</b> ${esc(name)}</button>`).join("")}</div>`).join("")
        : `<p class="unseen-age"><b>Kaikki ensihoidon tehtävätyypit nähty.</b></p>`}
      ${unseenCount ? `<p class="muted small" style="margin:10px 0 0">Napauta koodia nähdäksesi, mihin kannattaa varautua.</p>` : ""}
    </div>`;
}

function goalsSectionHtml(s) {
  const goals = getSettings().goals || [];
  if (!goals.length) return "";
  const rows = goals.map((g) => {
    const done = s.byTag[g.tag] || 0;
    const pct = Math.min(100, Math.round((done / g.target) * 100));
    const reached = done >= g.target;
    return `<div class="goal">
      <div class="goal-top"><span class="goal-name">${esc(g.tag)}</span><span class="goal-num ${reached ? "done" : ""}">${done} / ${g.target}</span></div>
      <div class="bartrack"><div class="barfill" style="width:${pct}%;background:${reached ? "var(--primary)" : "var(--primary)"}"></div></div>
    </div>`;
  }).join("");
  return `<h2 class="block-h">Osaamistavoitteet</h2><div class="goals">${rows}</div>`;
}
function bar(label, value, max, color) {
  const w = Math.round((value / max) * 100);
  return `<div class="barrow"><span class="barlab">${esc(label)}</span><div class="bartrack"><div class="barfill" style="width:${w}%;background:${color}"></div></div><span class="barval">${value}</span></div>`;
}
function leadColor(k) {
  return { Ensihoito: "#1f9d57", Pelastus: "#e0563b", Poliisi: "#2b6cd4" }[k] || "#888";
}

// ---------- Koodikirjasto ----------
// X-koodin alakoodit (tarkenteet) listana, esim. X-5 -> X-51, X-52.
function subcodesHtml(code, q) {
  const subs = X_SUBCODES[code];
  if (!subs) return "";
  const matched = q ? subs.filter(([c, n]) => c.toLowerCase().includes(q) || n.toLowerCase().includes(q)) : [];
  const show = matched.length ? matched : subs;
  return `<div class="subcodes">${show.map(([c, n]) =>
    `<div class="subcode"><span class="subcode-c">${esc(c)}</span><span class="subcode-n">${esc(n)}</span></div>`).join("")}</div>`;
}
let codeQuery = "";
const CODE_GROUP_DEFAULT_OPEN = new Set(["eh", "x"]);
const codeGroupOpen = {};
function renderCodes() {
  const q = codeQuery.toLowerCase();
  app.innerHTML = `
    <header class="page-head"><h1>Tehtäväkoodit</h1></header>
    <input type="search" id="cq" class="search" placeholder="Hae koodi tai tehtävä…" value="${esc(codeQuery)}">
    <a class="info-banner" href="${INFO_BASE}" target="_blank" rel="noopener">ⓘ Avaa koodien lisätiedot ensihoito-online.fi:ssä →</a>
    ${CODE_GROUPS.map((g) => {
      const cats = g.categories.map((cat) => {
        const codes = cat.codes.filter(([code, name]) => {
          if (!q) return true;
          if (code.toLowerCase().includes(q) || name.toLowerCase().includes(q) || cat.title.toLowerCase().includes(q)) return true;
          const subs = X_SUBCODES[code];
          return subs && subs.some(([c, n]) => c.toLowerCase().includes(q) || n.toLowerCase().includes(q));
        });
        if (!codes.length) return "";
        return `<div class="codecat"><h3>${esc(cat.title)}</h3>${codes.map(([code, name]) =>
          `<button type="button" class="coderow" data-code="${esc(code)}"><span class="code" style="--lc:${g.color}">${esc(code)}</span><span class="cname">${esc(name)}</span><span class="coderow-go">›</span></button>${subcodesHtml(code, q)}`).join("")}</div>`;
      }).join("");
      if (!cats) return "";
      // Ryhmät ovat avattavia, koska pelastuksen ja poliisin koodeja on satoja.
      // Haku avaa kaikki ryhmät, joista löytyy osumia.
      const total = g.categories.reduce((n, cat) => n + cat.codes.length, 0);
      const open = q ? true
        : g.id in codeGroupOpen ? codeGroupOpen[g.id]
        : CODE_GROUP_DEFAULT_OPEN.has(g.id);
      return `<details class="codegroup" data-group="${g.id}" ${open ? "open" : ""}>
        <summary class="grouphead" style="--lc:${g.color}"><span>${esc(g.label)}</span><span class="gh-count">${total}</span></summary>
        ${g.note ? `<p class="group-note">${esc(g.note)}</p>` : ""}
        ${cats}
      </details>`;
    }).join("")}
  `;
  // Avaus/sulku muistetaan istunnon ajan (haun aikana kaikki osumat näkyvät).
  app.querySelectorAll("details.codegroup").forEach((d) => {
    d.addEventListener("toggle", () => { if (!codeQuery) codeGroupOpen[d.dataset.group] = d.open; });
  });
  const cq = document.getElementById("cq");
  cq.oninput = frameThrottle(() => { codeQuery = cq.value; renderCodes(); restoreFocus("cq"); });
  app.querySelectorAll("[data-code]").forEach((el) => {
    el.onclick = () => openCodeInfo(el.dataset.code);
  });
}

// Koodikohtainen muistiinpano + virallinen lähde. Käyttäjän oma teksti, tallentuu laitteelle.
// Koodin tietonäkymä: virallinen linkki, tarkenteet ja hoidon ohje (vain luku).
function openCodeInfo(code) {
  const info = CODE_MAP.get(code);
  openModal(`${code}${info ? " · " + info.name : ""}`, `
    ${info ? `<p class="muted">${esc(info.lead)} · ${esc(info.category)}</p>` : ""}
    ${hasInfoPage(code) ? `<a class="info-link" href="${infoUrlForCode(code)}" target="_blank" rel="noopener">ⓘ Avaa virallinen lisätieto (ensihoito-online.fi)</a>` : ""}
    ${X_SUBCODES[code] ? `<div class="subcodes-block"><div class="subcodes-h">Tarkenteet (alakoodit)</div>${subcodesHtml(code, "")}</div>` : ""}
    ${guidanceHtml(code)}
  `);
}

// Yleisesti opetetut kliiniset muistilistat (ei Ensihoito-oppaasta kopioitua sisältöä).
const HUD = "./img/hud/";
const MEMORY_AIDS = [
  { t: "SAMPLE – esitiedot", items: [
    "S – Oireet (Symptoms)",
    "A – Allergiat",
    "M – Lääkitys (Medication) – huom. verenohennus, NSAID",
    "P – Perussairaudet (Past history)",
    "L – Viimeksi syöty/juotu (Last intake)",
    "E – Tapahtumat ennen oireita (Events)",
  ]},
  { t: "OPQRST – kipuanamneesi", items: [
    "O – Onset: milloin ja miten kipu alkoi? Äkillinen vai vähittäinen, mitä tehdessä?",
    "P – Provocation / Palliation: mikä pahentaa tai helpottaa? Rasitus, asento, hengitys, nitro?",
    "Q – Quality: millainen kipu on? Puristava, painava, terävä, polttava, repivä?",
    "R – Radiation: säteileekö? Käteen, kaulaan, leukaan, selkään, alavatsaan?",
    "S – Severity: voimakkuus asteikolla 0–10 (NRS) – kirjaa ja vertaa hoidon jälkeen",
    "T – Time: kauanko kestänyt, jatkuva vai aaltoileva, muuttunut ajassa?",
  ]},
  { t: "VOI IHME! – tajuttomuuden syyt", items: [
    "V – Vuoto kallon sisällä (SAV, subduraali-/epiduraalihematooma)",
    "O – O₂-puute: hypoksia (ilmatie-este, hengitysvajaus)",
    "I – Intoksikaatio: lääkkeet, alkoholi, huumeet, häkä",
    "I – Infektio: meningiitti, enkefaliitti, sepsis",
    "H – Hypoglykemia (mittaa aina!) – myös hyperglykemia/ketoasidoosi",
    "M – Matala verenpaine: sokki, rytmihäiriö",
    "E – Epilepsia: kohtaus tai sen jälkitila (postiktaali)",
    "! – Psykogeeninen / simulaatio – aina poissulkudiagnoosi",
  ]},
  { t: "MIDAS – tajuttomuuden syyt", items: [
    "M – Meningiitti (kuume, niskajäykkyys, petekiat)",
    "I – Intoksikaatio (lääkkeet, alkoholi, huumeet)",
    "D – Diabetes (hypo-/hyperglykemia – verensokeri aina)",
    "A – Anoksia (hapenpuute: hengitys- tai verenkiertoperäinen)",
    "S – Subduraalihematooma (trauma, iäkäs, antikoagulaatio – vamma voi olla päiviä vanha)",
  ]},
  { t: "4H + 4T – elvytyksen palautuvat syyt", items: [
    "H – Hypoksia: ilmatie ja ventilaatio kuntoon",
    "H – Hypovolemia: vuodon hallinta, nestehoito",
    "H – Hypo-/hyperkalemia ja muut metaboliset syyt",
    "H – Hypotermia: mittaa ydinlämpö, lämmitä ('ei kuollut ennen kuin lämmin ja kuollut')",
    "T – Tensiopneumotoraksi: neulatorakosenteesi hoito-ohjeen mukaan",
    "T – Tamponaatio (sydän)",
    "T – Tromboosi: keuhkoembolia tai sepelvaltimotukos",
    "T – Toksiinit: myrkytys, vasta-aineet hoito-ohjeen mukaan",
  ]},
  { t: "Elvytyslääkkeet kaskadissa – iskettävä rytmi (VF/pVT)", items: [
    "1. isku → 2 min painelua – ei vielä lääkkeitä, avaa suoniyhteys/i.o.",
    "2. isku → 2 min painelua – ei vielä lääkkeitä",
    "3. isku → ADRENALIINI 1 mg i.v./i.o. + AMIODARONI 300 mg",
    "4. isku → ei uusia lääkkeitä",
    "5. isku → ADRENALIINI 1 mg + AMIODARONI 150 mg (lisäannos)",
    "Jatko: adrenaliini 1 mg joka toisen 2 min jakson alussa (3–5 min välein)",
  ]},
  { t: "Elvytyslääkkeet kaskadissa – ei-iskettävä rytmi (ASY/PEA)", items: [
    "Heti kun suoniyhteys/i.o. on auki → ADRENALIINI 1 mg",
    "Jatko: adrenaliini 1 mg 3–5 min välein (joka toinen 2 min jakso)",
    "Etsi ja hoida palautuva syy (4H + 4T) koko ajan",
    "Erityistilanteet: magnesium 2 g (torsades) · lidokaiini 100 mg amiodaronin sijaan · kalsium (hyperK/hypoCa/Ca-salpaaja) · bikarbonaatti (hyperK/trisykliset) · liuotus KE-epäilyssä → elvytys 60–90 min · hypotermia < 30 °C ei lääkkeitä, 30–35 °C adrenaliiniväli 6–10 min · lapsi: adrenaliini 0,01 mg/kg, amiodaroni 5 mg/kg",
  ]},
  { t: "TEPO – selvitä omaisilta elvytyksen aikana", items: [
    "T – TOIMINTAKYKY:",
    "Onko omatoiminen päivittäistoiminnoissa (syöminen, peseytyminen, liikkuminen)?",
    "Liikkuuko kodin ulkopuolella?",
    "E – ENNAKKO-OIREET:",
    "Valittiko jotain juuri ennen elottomuutta?",
    "Viime päivinä rintakipua tai hengitysvaikeutta?",
    "Viime aikoina muutosta terveydentilassa?",
    "Kuukauden sisällä tehty toimenpiteitä?",
    "Lääkitysmuutos lähiaikoina?",
    "P – PERUSSAIRAUDET:",
    "Syöpäsairaus?",
    "Sydänsairaudet?",
    "Muistisairaus?",
    "Aiempi laskimotukos tai keuhkoveritulppa?",
    "Etenevä neurologinen sairaus?",
    "O – OMAISEN TUKEMINEN:",
    "Rohkaise omaista halutessaan katsomaan elvytystä.",
    "Kerro, mitä elvytyksen aikana tapahtuu.",
    "Kerro, mikä potilaan tila on.",
  ]},
  { t: "YLE – tutki ympäristö elvytyksen aikana", items: [
    "Y – YMPÄRISTÖ, TUTKI:",
    "Merkkejä alentuneesta toimintakyvystä (sairaalasänky, pyörätuoli, vaipat tms.)?",
    "Merkkejä vaikeasta perussairaudesta (happirikastin, insuliiniruiskut, hengityskone yöpöydällä tms.)?",
    "Myrkytykseen viittaavaa (tyhjiä lääkepakkauksia roskiksessa tms.)?",
    "L – LÄÄKKEET, ETSI:",
    "Lääkelista",
    "Lääkepakkaukset",
    "Dosetti",
    "Luontaistuotevalmisteet",
    "E – EPIKRIISIT, ETSI JA LUE:",
    "Kotihoidon kansio",
    "Reseptit",
    "Epikriisit ja muut sairaalatekstit",
    "Hoitotahto",
    "Mikäli löytyy hoidonrajaus (DNAR), ilmoita elvytyksen johtajalle VÄLITTÖMÄSTI!",
  ]},
  { t: "HOTT – traumaattisen sydänpysähdyksen hoidettavat syyt", items: [
    "H – Hypovolemia: vuoto kiinni (kiristysside, pakkaus, lantiovyö) ja volyymi",
    "O – Oxygenation: ilmatie auki, 100 % happi, ventilaatio",
    "T – Tension pneumothorax: pleuradekompressio ohjeen mukaan",
    "T – Tamponade: lääkäriyksikkö / torakotomiaosaaminen, jos indikaatio",
    "TCA:ssa hoidettavat syyt ennen painelua – painelu ei korjaa tyhjää sydäntä",
    "Aktiivihoito mielekkäintä, jos viimeisistä elonmerkeistä alle ~15 min",
  ]},
  { t: "MARCH – taktinen ensihoito (TECC)", items: [
    "M – Massive hemorrhage: kiristysside, haavan pakkaus, paineside",
    "A – Airway: asento, hengitystien avaus, imu, nieluputki/SGA",
    "R – Respiration: rintakehävamman peitto, paineilmarinnan epäily ja purku",
    "C – Circulation: i.v./i.o., TXA ja kalsium ohjeen mukaan, neste/verituotteet",
    "H – Hypothermia/Head: lämpötalous; aivovamman hapetus, ventilaatio ja paine",
    "Kuuma alue: vain uhan vähennys, evakuointi ja massiivivuoto · lämmin alue: MARCH · kylmä alue: monitorointi, kipu, kuljetus",
  ]},
  { t: "Kuoleman timantti – vuotopotilaan kierre", items: [
    "Hypotermia – heikentää hyytymistä → märät vaatteet pois, eristä alustasta, peittele heti, lämmitä nesteet",
    "Asidoosi – heikentää hyytymistä ja sydämen toimintaa",
    "Koagulopatia – lisää vuotoa (kristalloidit eivät korvaa hyytymistekijöitä)",
    "Hypokalsemia – heikentää hyytymistä ja verenkiertoa, etenkin verituotteiden kanssa",
    "Kaikki neljä pahentavat toisiaan – katkaise kierre heti alusta",
  ]},
  { t: "EKG-tulkinnan runko (sama järjestys joka kerta)", items: [
    "1. Laatu: häiriöt, elektrodit, väärä kytkentä?",
    "2. Taajuus: hidas – normaali – nopea",
    "3. Säännöllisyys: säännöllinen vai epäsäännöllinen?",
    "4. P-aallot: näkyvätkö, seuraako jokaista QRS?",
    "5. PQ-aika: pidentynyt (yli ~210 ms = I asteen AV-katkos)?",
    "6. QRS-leveys: kapea vai leveä (yli 120 ms = johtumishäiriö/kammioperäinen)?",
    "7. Akseli ja kompleksien suunnat",
    "8. ST-taso ja T-aallot: nousut, laskut, reciprokit, hyperakuutit T:t",
    "9. QT-aika (synkope, lääkkeet, elektrolyytit, torsades-riski)",
    "10. Vertaa vanhaan EKG:hen, jos saatavilla",
  ]},
  { t: "Nopea rytmiluokittelu (leveys × säännöllisyys)", items: [
    "Kapea + epäsäännöllinen → eteisvärinä (tai flutteri vaihtelevalla johtumisella)",
    "Kapea + säännöllinen → SVT tai eteislepatus 2:1 (~150/min – etsi sahalaitaa)",
    "Leveä + säännöllinen → kammiotakykardia kunnes toisin osoitettu",
    "Leveä + epäsäännöllinen → FA + haarakatkos/WPW tai polymorfinen VT – ei AV-solmukesalpaajia ilman varmuutta, konsultoi",
    "Epävakaa (hypotensio, tajunnan lasku, iskeeminen kipu, keuhkopöhö) → sähköinen hoito",
  ]},
  { t: "Rintakipu – tappavat ensin", items: [
    "Sydäninfarkti / OMI – EKG heti ja toistaen, lisäkytkennät",
    "Aortan dissekaatio – repivä kipu, puoliero paineissa, neurologinen oire",
    "Keuhkoembolia – pleuriittinen kipu, takykardia, hypoksia, tukosriskit",
    "Paineilmarinta – toispuoleiset hengitysäänet, äkillinen romahdus",
    "Tamponaatio – kapea pulssipaine, kaulalaskimopullotus, hiljaiset sydänäänet",
    "Sepsis / vaikea pneumonia – kuume, takypnea, sekavuus",
    "Ruokatorven repeämä – raju oksentelu ennen kipua",
  ]},
  { t: "APGAR – vastasyntyneen arvio (1 ja 5 min)", items: [
    "A – Appearance: ihon väri (sininen/kalpea 0 · raajat siniset 1 · kauttaaltaan punakka 2)",
    "P – Pulse: syke (ei 0 · alle 100 1 · yli 100 2)",
    "G – Grimace: ärtyvyysvaste stimulaatiolle (ei 0 · irvistys 1 · itku/yskä 2)",
    "A – Activity: lihasjäntevyys (veltto 0 · koukistelua 1 · aktiivinen 2)",
    "R – Respiration: hengitys (ei 0 · haukkova/hidas 1 · hyvä itku 2)",
    "Tulkinta: 7–10 hyvä · 4–6 tuen tarve · alle 4 välitön elvytystoimien tarve",
  ]},
  { t: "6 P – raajan akuutti iskemia", items: [
    "P – Pain: kova kipu, usein ensimmäinen oire",
    "P – Pallor: kalpeus, myöhemmin marmoroituminen",
    "P – Pulselessness: ääreispulssi puuttuu (vertaa toiseen raajaan)",
    "P – Paresthesia: tuntohäiriö, puutuminen",
    "P – Paralysis: heikkous/halvaus – myöhäinen ja vakava merkki",
    "P – Perishing cold: raaja kylmä – aikaikkunallinen hätätilanne",
  ]},
  { t: "SOCRATES – kipuanamneesi (laajempi)", img: HUD + "kipu-socrates.jpg", items: [
    "S – Sijainti: missä kipu on?",
    "O – Alku: äkillinen vai vähittäinen?",
    "C – Luonne: terävä, puristava, repivä?",
    "R – Säteily: mihin kipu heijastuu?",
    "A – Muut oireet: pahoinvointi, hengenahdistus?",
    "T – Aikajana: jatkuva vai aaltoileva?",
    "E – Helpottaa/pahentaa: liike, lepo, lääke?",
    "S – Voimakkuus: VAS 0–10",
  ]},
  { t: "BREATH – hengitysvaikeus", img: HUD + "hengitys-breath.jpg", items: [
    "B – Tausta (Background): COPD, sydänvika",
    "R – Alku (Resp onset): äkillinen vs. vähittäinen",
    "E – Pahentavat tekijät: rasitus, makuuasento",
    "A – Muut oireet: yskä, rintakipu, kuume",
    "T – Ajoitus: jatkuva, yöllinen",
    "H – Hoidot: inhalaattorit, happi, diureetit",
  ]},
  { t: "FAINT – pyörtyminen / synkopee", img: HUD + "tajuttomuus-faint.jpg", items: [
    "F – Piirteet (Features): kollapsin kulku",
    "A – Muut oireet (Associated symptoms)",
    "I – Vammat (Injuries from fall)",
    "N – Neurohistoria (Neuro history)",
    "T – Laukaisijat (Triggers)",
  ]},
  { t: "CAPTURED – kouristelu", img: HUD + "kouristelu-captured.jpg", items: [
    "C – Kohtauksen piirteet",
    "A – Edeltävä toiminta",
    "P – Sairaudet",
    "T – Ajoitus",
    "U – Virtsankarkailu",
    "R – Lääkkeet / huumeet",
    "E – Ensiaputoimet",
    "D – Silminnäkijöiden tiedot",
    "AINA: tarkista verensokeri kouristavalta!",
  ]},
  { t: "STROKE – aivoverenkiertohäiriö", img: HUD + "avh-stroke.jpg", items: [
    "S – Oireiden alku (Symptom onset)",
    "T – Heikkouden tyyppi: fokaalinen vs. yleinen",
    "R – Riskitekijät: eteisvärinä, verenpaine, diabetes",
    "O – Muut neuro-oireet: puhe, näköhäiriöt",
    "K – Tunnetut sairaudet",
    "E – Tutkimuslöydökset (FAST-testi)",
  ]},
  { t: "RACER – anafylaksia", img: HUD + "anafylaksia-racer.jpg", items: [
    "R – Reagoinnin nopeus: sekunteja/minuutteja = anafylaksia",
    "A – Ilmatiet: turvotus, käheys (hengenvaara!)",
    "C – Verenkierto: hypotensio, takykardia, synkopee",
    "E – Altistus: ruoka, lääke, hyönteisen pisto",
    "R – Hengitysoireet: vinkuna, hengenahdistus",
    "Vihje: anafylaksia voi esiintyä ilman iho-oireita.",
  ]},
  { t: "PAT / TICLS – lapsen arviointikolmio", img: HUD + "lapsi-pat.jpg", items: [
    "Arviointikolmio: ulkonäkö – hengitystyö – verenkierto",
    "T – Tone: veltto vai jäntevä?",
    "I – Interactiveness: reagoiko ympäristöön?",
    "C – Consolability: onko lohdutettavissa?",
    "L – Look/gaze: katsekontakti",
    "S – Speech/cry: heikko vai kimeä itku?",
    "Tee yleisvaikutelma ovelta ennen lapseen koskemista.",
  ]},
  { t: "Synnyttäjä kentällä: Kysy – Katso – Päätä – Valmistaudu", items: [
    "KYSY – raskausviikot · G/P ja aiemmat nopeat synnytykset/sektiot · supistusten tiheys ja kesto · ponnistuttaako · lapsivesi (aika + väri) · vuoto (määrä + laatu) · kivun luonne (jatkuva vai supistuksittainen) · sikiön liikkeet · tarjonta ja istukan paikka · päänsärky/näköhäiriöt/ylävatsakipu · trauma",
    "KATSO – yleisvointi ja sokin merkit · pystyykö puhumaan supistuksen aikana · kohdun pinkeys ja arkuus · housuihin/perineumille: pää, perä, raaja, napanuora, lapsivesi, veri · vastasyntyneen hengitys, syke, jäntevyys, lämpö",
    "PÄÄTÄ – syntyykö nyt? Jos kyllä → hoida turvallisessa paikassa kohteessa · jos ei → kuljetus vasemmassa kylkiasennossa · punainen lippu → ennakkoilmoitus ja herkästi lisäapu/konsultaatio",
    "VALMISTAUDU – äidin verenvuotoon · huonokuntoisen vastasyntyneen ventilointiin · ennenaikaisen lämpötalouteen · napanuorakomplikaatioon, perätilaan ja hartiadystokiaan",
  ]},
  { t: "PREGNANT – raskausajan arviointi", img: HUD + "raskaus-pregnant.jpg", items: [
    "P – Raskaushistoria (Gravida/Para, aiemmat sektiot)",
    "R – Nykyiset oireet: kipu, supistukset, vuoto",
    "E – Tapahtumat: vedenmeno, trauma, infektiot",
    "G – Raskausviikot, sikiön liikkeet",
    "N – Oireiden luonne: kivun sijainti, vuodon määrä ja väri",
    "A – Sairaudet: verenpaine, diabetes, lääkitykset",
    "N – Neuro/systeemiset: päänsärky, näköhäiriöt = pre-eklampsia?",
    "T – Ajoitus ja hoidot: milloin alkoi?",
  ]},
];

// ---------- Työkalut: muistilistat + laskurit + koodivisa ----------
function renderTools() {
  app.innerHTML = `
    <header class="page-head"><h1>Työkalut</h1></header>

    <section class="settings-block">
      <h2>Raportit</h2>
      <p class="muted">Yhteenvedot tulostettavaksi / PDF:ksi ohjaajalle.</p>
      <div class="btn-row">
        <a class="btn primary" href="#report">Jakson raportti →</a>
        <a class="btn" href="#weekreport">Viikkoraportti →</a>
        <a class="btn" href="#portfolio">CV-portfolio →</a>
      </div>
    </section>

    <section class="settings-block">
      <h2>EKG-kortit</h2>
      <p class="muted">Harjoittele rytmintunnistusta. Toistuva kertaus (Leitner) painottaa kortteja, jotka eivät vielä ole hallussa. Voit lisätä omia kortteja ja kuvia.</p>
      <a class="btn primary" href="#ekg">Avaa EKG-kortit →</a>
    </section>

    <section class="settings-block">
      <h2>Kliininen kenttäopas</h2>
      <p class="muted">Oirekohtaiset arviointimatriisit, anatomia ja punaiset liput visuaalisina kortteina. Yleistä, itse koostettua tietoa – noudata alueellista hoito-ohjetta.</p>
      <a class="btn primary" href="#fieldguide">Avaa kenttäopas →</a>
    </section>

    <section class="settings-block">
      <h2>Muistilistat</h2>
      <p class="muted">Yleiset kliiniset muistikehykset nopeaan kertaukseen. Avaa kortti nähdäksesi myös visuaalisen version.</p>
      <input type="search" id="aid-q" class="search" placeholder="Hae muistilistaa, esim. VOI IHME, adrenaliini, APGAR…">
      <div id="aid-list">
        ${MEMORY_AIDS.map((m) => `<details class="aid" data-hay="${esc((m.t + " " + m.items.join(" ")).toLowerCase())}"><summary>${esc(m.t)}</summary><ul>${m.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>${m.img ? `<img class="aid-img" src="${esc(m.img)}" alt="${esc(m.t)}" loading="lazy">` : ""}</details>`).join("")}
        <p class="muted center" id="aid-empty" style="display:none">Ei osumia.</p>
      </div>
    </section>

    <section class="settings-block">
      <h2>Hoito-ohjeet ja lisätieto</h2>
      <p class="muted">Viralliset, ajantasaiset hoito-ohjeet näistä lähteistä. <em>Ensihoito-opas (Duodecim)</em> on tekijänoikeudella suojattu, joten KenttäLog linkittää siihen eikä kopioi sisältöä.</p>
      <div class="btn-row">
        <a class="btn" href="https://www.oppiportti.fi/op/opk04598" target="_blank" rel="noopener">Ensihoito-opas (Oppiportti)</a>
        <a class="btn" href="https://www.ensihoito-online.fi/ensihoidon-tehtavakoodit/" target="_blank" rel="noopener">Ensihoito-online</a>
        <a class="btn" href="https://www.kaypahoito.fi/" target="_blank" rel="noopener">Käypä hoito</a>
      </div>
    </section>

    <section class="settings-block">
      <h2>GCS-laskuri</h2>
      <div class="row">
        <label>Silmät (E)
          <select id="gcs-e">
            <option value="4">4 – Avaa spontaanisti</option>
            <option value="3">3 – Avaa puheelle</option>
            <option value="2">2 – Avaa kivulle</option>
            <option value="1">1 – Ei avaa</option>
          </select>
        </label>
        <label>Puhe (V)
          <select id="gcs-v">
            <option value="5">5 – Orientoitunut</option>
            <option value="4">4 – Sekava puhe</option>
            <option value="3">3 – Irrallisia sanoja</option>
            <option value="2">2 – Ääntelyä</option>
            <option value="1">1 – Ei ääntä</option>
          </select>
        </label>
        <label>Liike (M)
          <select id="gcs-m">
            <option value="6">6 – Noudattaa kehotusta</option>
            <option value="5">5 – Paikantaa kivun</option>
            <option value="4">4 – Väistää kipua</option>
            <option value="3">3 – Koukistus (fleksio)</option>
            <option value="2">2 – Ojennus (ekstensio)</option>
            <option value="1">1 – Ei vastetta</option>
          </select>
        </label>
      </div>
      <div class="calc-out" id="gcs-out">GCS 15</div>
      <details class="aid gcs-info">
        <summary>Mitä pistemäärä tarkoittaa?</summary>
        <ul>
          <li><b>15</b> – täysin tajuissaan ja orientoitunut (normaali)</li>
          <li><b>13–14</b> – lievä tajunnanlasku (esim. lievä aivovamma)</li>
          <li><b>9–12</b> – keskivaikea tajunnanlasku; tiivis seuranta</li>
          <li><b>≤ 8</b> – vaikea tajuttomuus: ilmatie uhattuna → varmista hapetus ja harkitse ilmatien turvaamista</li>
          <li><b>3</b> – matalin mahdollinen pistemäärä (syvä tajuttomuus)</li>
        </ul>
        <p class="form-note">Kirjaa myös osapisteet (esim. GCS 10 = E3 V3 M4). Huomioi vireyttä alentavat tekijät: matala verensokeri, päihteet, hypoksia, jälkitila.</p>
      </details>
    </section>

    <section class="settings-block">
      <h2>Lapsen painoarvio</h2>
      <p class="muted">Karkea kenttämuisti, kun lapsen painoa ei tiedetä. Oikea paino (vanhemmalta, potilaalta, rannekkeesta tai punnitsemalla) voittaa aina arvion.</p>
      <div class="row">
        <label>Ikä (vuotta)<input type="number" id="pw-age" inputmode="decimal" placeholder="7"></label>
      </div>
      <div class="calc-out" id="pw-out">Syötä ikä</div>
      <details class="aid gcs-info">
        <summary>Muistisääntö ja taulukko</summary>
        <p class="form-note" style="margin-top:8px"><b>Parittomat vuodet + 5 kg.</b> Sormilla: ikä +2 v → paino +5 kg.</p>
        <ul>
          <li>1 v ≈ 10 kg</li>
          <li>3 v ≈ 15 kg</li>
          <li>5 v ≈ 20 kg</li>
          <li>7 v ≈ 25 kg</li>
          <li>9 v ≈ 30 kg</li>
          <li>11 v ≈ 35 kg</li>
          <li>13 v ≈ 40 kg</li>
          <li>15 v ≈ 45 kg</li>
        </ul>
        <p class="form-note">Kaava: paino ≈ 10 + 2,5 × (ikä − 1). APLS: 1–5 v = 2 × ikä + 8; 6–12 v = 3 × ikä + 7. Eri kaavoissa on pieniä eroja – tämä on vain karkea arvio.</p>
      </details>
    </section>

    <section class="settings-block">
      <h2>Annoslaskuri</h2>
      <div class="row">
        <label>Paino (kg)<input type="number" id="d-w" inputmode="decimal" placeholder="80"></label>
        <label>Annos (mg/kg)<input type="number" id="d-mgkg" inputmode="decimal" placeholder="0.1"></label>
        <label>Pitoisuus (mg/ml)<input type="number" id="d-conc" inputmode="decimal" placeholder="1"></label>
      </div>
      <div class="calc-out" id="d-out">Syötä arvot</div>
    </section>

    <section class="settings-block">
      <h2>NEWS2-laskuri</h2>
      <div class="news-grid">
        <label>Hengitystaajuus<input type="number" id="n-rr" inputmode="numeric" placeholder="/min"></label>
        <label>SpO₂ %<input type="number" id="n-spo2" inputmode="numeric" placeholder="%"></label>
        <label>Lisähappi<select id="n-o2"><option value="0">Ei</option><option value="2">Kyllä</option></select></label>
        <label>Systolinen RR<input type="number" id="n-sbp" inputmode="numeric" placeholder="mmHg"></label>
        <label>Pulssi<input type="number" id="n-hr" inputmode="numeric" placeholder="/min"></label>
        <label>Lämpö °C<input type="number" id="n-temp" inputmode="decimal" placeholder="°C"></label>
        <label>Tajunta<select id="n-acvpu"><option value="0">Hereillä (A)</option><option value="3">Poikkeava (CVPU)</option></select></label>
      </div>
      <div class="calc-out" id="n-out">Syötä arvot</div>
    </section>

    <section class="settings-block">
      <h2>Koodivisa</h2>
      <p class="muted">Harjoittele tehtäväkoodeja: valitse oikea tehtävä koodille.</p>
      <div id="quiz"></div>
    </section>
  `;
  setupCalculators();
  startQuiz();
  // Muistilistojen haku: suodata otsikon ja sisällön mukaan, avaa osumat
  const aidQ = document.getElementById("aid-q");
  aidQ.oninput = frameThrottle(() => {
    const q = aidQ.value.trim().toLowerCase();
    let hits = 0;
    document.querySelectorAll("#aid-list .aid").forEach((d) => {
      const hit = !q || d.dataset.hay.includes(q);
      d.style.display = hit ? "" : "none";
      if (hit) hits++;
      d.open = !!q && hit;
    });
    document.getElementById("aid-empty").style.display = hits ? "none" : "";
  });
}

function setupCalculators() {
  const gcsBand = (t) => {
    if (t >= 15) return "täysin tajuissaan";
    if (t >= 13) return "lievä tajunnanlasku";
    if (t >= 9) return "keskivaikea tajunnanlasku";
    return "vaikea – ilmatie uhattuna";
  };
  const gcs = () => {
    const e = +val("gcs-e"), v = +val("gcs-v"), m = +val("gcs-m");
    const t = e + v + m;
    document.getElementById("gcs-out").innerHTML = `GCS ${t} <small>(E${e} V${v} M${m})</small> – ${gcsBand(t)}`;
  };
  ["gcs-e", "gcs-v", "gcs-m"].forEach((id) => document.getElementById(id).onchange = gcs);
  gcs();

  const pweight = () => {
    const out = document.getElementById("pw-out");
    const age = parseFloat(val("pw-age"));
    if (isNaN(age) || age <= 0) { out.textContent = "Syötä ikä"; return; }
    if (age < 1) { out.innerHTML = `Vauva (alle 1 v): punnitse tai käytä imeväiskaavaa`; return; }
    const half = (n) => Math.round(n * 2) / 2;
    const field = half(10 + 2.5 * (age - 1));
    const apls = age <= 5 ? 2 * age + 8 : age <= 12 ? 3 * age + 7 : null;
    let txt = `≈ ${field} kg <small>(kenttämuisti)</small>`;
    if (apls) txt += ` · ${half(apls)} kg <small>(APLS)</small>`;
    else txt += ` <small>(yli 12 v: lähellä aikuista, arvioi yksilöllisesti)</small>`;
    out.innerHTML = txt;
  };
  document.getElementById("pw-age").oninput = pweight;

  const dose = () => {
    const w = parseFloat(val("d-w")), mgkg = parseFloat(val("d-mgkg")), conc = parseFloat(val("d-conc"));
    const out = document.getElementById("d-out");
    if (!w || !mgkg) { out.textContent = "Syötä arvot"; return; }
    const mg = w * mgkg;
    let txt = `${round(mg)} mg`;
    if (conc > 0) txt += ` = ${round(mg / conc)} ml`;
    out.textContent = txt;
  };
  ["d-w", "d-mgkg", "d-conc"].forEach((id) => document.getElementById(id).oninput = dose);

  const news = () => {
    const rr = parseFloat(val("n-rr")), spo2 = parseFloat(val("n-spo2")), sbp = parseFloat(val("n-sbp"));
    const hr = parseFloat(val("n-hr")), temp = parseFloat(val("n-temp"));
    const o2 = +val("n-o2"), acvpu = +val("n-acvpu");
    const out = document.getElementById("n-out");
    if ([rr, spo2, sbp, hr, temp].some((x) => isNaN(x))) { out.textContent = "Syötä kaikki arvot"; return; }
    let score = o2 + acvpu;
    score += rr <= 8 ? 3 : rr <= 11 ? 1 : rr <= 20 ? 0 : rr <= 24 ? 2 : 3;
    score += spo2 >= 96 ? 0 : spo2 >= 94 ? 1 : spo2 >= 92 ? 2 : 3;
    score += sbp <= 90 ? 3 : sbp <= 100 ? 2 : sbp <= 110 ? 1 : sbp <= 219 ? 0 : 3;
    score += hr <= 40 ? 3 : hr <= 50 ? 1 : hr <= 90 ? 0 : hr <= 110 ? 1 : hr <= 130 ? 2 : 3;
    score += temp <= 35 ? 3 : temp <= 36 ? 1 : temp <= 38 ? 0 : temp <= 39 ? 1 : 2;
    const risk = score >= 7 ? "korkea riski" : score >= 5 ? "keskisuuri riski" : "matala riski";
    out.textContent = `NEWS2 ${score} – ${risk}`;
  };
  ["n-rr", "n-spo2", "n-sbp", "n-hr", "n-temp"].forEach((id) => document.getElementById(id).oninput = news);
  ["n-o2", "n-acvpu"].forEach((id) => document.getElementById(id).onchange = news);
}

let quizScore = { ok: 0, total: 0 };
function startQuiz() {
  const correct = ALL_CODES[Math.floor(Math.random() * ALL_CODES.length)];
  const opts = [correct];
  while (opts.length < 4) {
    const r = ALL_CODES[Math.floor(Math.random() * ALL_CODES.length)];
    if (!opts.some((o) => o.code === r.code)) opts.push(r);
  }
  opts.sort(() => Math.random() - 0.5);
  const box = document.getElementById("quiz");
  if (!box) return;
  box.innerHTML = `
    <div class="quiz-q">Mikä tehtävä on koodilla <span class="code">${esc(correct.code)}</span>?</div>
    <div class="quiz-opts">
      ${opts.map((o) => `<button type="button" class="btn quiz-opt" data-code="${o.code}">${esc(o.name)}</button>`).join("")}
    </div>
    <div class="quiz-score">${quizScore.total ? `Oikein ${quizScore.ok}/${quizScore.total}` : ""}</div>
  `;
  box.querySelectorAll(".quiz-opt").forEach((b) => {
    b.onclick = () => {
      quizScore.total++;
      const right = b.dataset.code === correct.code;
      if (right) quizScore.ok++;
      haptic(right ? "ok" : "warn");
      box.querySelectorAll(".quiz-opt").forEach((x) => {
        x.disabled = true;
        if (x.dataset.code === correct.code) x.classList.add("right");
        else if (x === b) x.classList.add("wrong");
      });
      setTimeout(startQuiz, 850);
    };
  });
}

// ---------- Jakson raportti (tulostettava) ----------
function renderReport() {
  const shifts = countedShifts();
  const s = computeStats();
  const dates = shifts.map((x) => x.date).sort();
  const range = dates.length ? `${formatDate(dates[0])} – ${formatDate(dates[dates.length - 1])}` : "";
  const reflections = [];
  for (const sh of shifts) {
    for (const c of sh.calls || []) if (c.reflection) reflections.push({ date: sh.date, code: c.code, text: c.reflection });
    if (sh.notes) reflections.push({ date: sh.date, code: "", text: sh.notes, shift: true });
  }
  const goals = getSettings().goals || [];
  app.innerHTML = `
    <div class="no-print page-head">
      <a class="back" href="#tools">‹ Työkalut</a>
      <button class="btn primary" id="printBtn">🖨️ Tulosta / Tallenna PDF</button>
    </div>
    <article class="print-view">
      <div class="pv-head">
        <h1>KenttäLog – jakson raportti</h1>
        <div class="pv-meta">${range ? "Ajalta " + range + " · " : ""}${s.shiftCount} vuoroa · ${s.callCount} keikkaa · ${s.hoursLogged} h</div>
      </div>

      <div class="pv-stats">
        <span><b>${s.callCount}</b> keikkaa</span>
        <span><b>${s.transportRate}%</b> kuljetettu</span>
        <span>A:${s.byUrgency.A||0} B:${s.byUrgency.B||0} C:${s.byUrgency.C||0} D:${s.byUrgency.D||0}</span>
      </div>

      ${goals.length ? `<h2>Osaamistavoitteet</h2>
      <table class="pv-table"><thead><tr><th>Toimenpide</th><th>Tehty</th><th>Tavoite</th></tr></thead><tbody>
        ${goals.map((g) => `<tr><td>${esc(g.tag)}</td><td>${s.byTag[g.tag] || 0}</td><td>${g.target}</td></tr>`).join("")}
      </tbody></table>` : ""}

      <h2>Toimenpiteet ja tapaukset</h2>
      ${s.topTags.length ? `<table class="pv-table"><thead><tr><th>Toimenpide</th><th>Kpl</th></tr></thead><tbody>
        ${s.topTags.map(([t, n]) => `<tr><td>${esc(t)}</td><td>${n}</td></tr>`).join("")}
      </tbody></table>` : `<p class="muted">Ei merkintöjä.</p>`}

      <h2>Yleisimmät tehtäväkoodit</h2>
      ${s.topCodes.length ? `<table class="pv-table"><thead><tr><th>Koodi</th><th>Tehtävä</th><th>Kpl</th></tr></thead><tbody>
        ${s.topCodes.map((c) => `<tr><td>${esc(c.code)}</td><td>${esc(c.name)}</td><td>${c.n}</td></tr>`).join("")}
      </tbody></table>` : ""}

      ${reflections.length ? `<h2>Reflektiot ja oppimispäiväkirja</h2>
        ${reflections.map((r) => `<p class="pv-refl"><b>${formatDate(r.date)}${r.code ? " · " + esc(r.code) : (r.shift ? " · vuoro" : "")}:</b> ${esc(r.text)}</p>`).join("")}` : ""}

      <p class="pv-foot">Henkilökohtainen oppimispäiväkirja. Ei sisällä potilaan tunnistetietoja. Ei virallinen potilasasiakirja.</p>
    </article>
  `;
  document.getElementById("printBtn").onclick = () => window.print();
}

// ---------- Viikkoraportti ----------
let weekReportSel = null;
function isoWeekOf(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  if (isNaN(d)) return "?";
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dn = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - dn + 3);
  const ft = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  const fdn = (ft.getUTCDay() + 6) % 7;
  ft.setUTCDate(ft.getUTCDate() - fdn + 3);
  const wk = 1 + Math.round((t - ft) / (7 * 24 * 3600 * 1000));
  return `${t.getUTCFullYear()}-W${String(wk).padStart(2, "0")}`;
}
function weekDateRange(wk) {
  const m = wk.match(/^(\d{4})-W(\d+)$/);
  if (!m) return "";
  const year = +m[1], week = +m[2];
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4dn = (jan4.getUTCDay() + 6) % 7;
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - jan4dn + (week - 1) * 7);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  const fmt = (d) => `${d.getUTCDate()}.${d.getUTCMonth() + 1}.`;
  return `${fmt(monday)}–${fmt(sunday)}${year !== new Date().getFullYear() ? sunday.getUTCFullYear() : ""}`;
}
function renderWeekReport() {
  const shifts = countedShifts();
  const weeks = [...new Set(shifts.map((s) => isoWeekOf(s.date)))].sort().reverse();
  if (!weeks.length) {
    app.innerHTML = `<div class="no-print page-head"><a class="back" href="#tools">‹ Työkalut</a></div>
      <div class="empty"><div class="empty-icon">📅</div><h2>Ei vielä dataa</h2><p>Kirjaa vuoroja, niin viikkoraportti kertyy tähän.</p></div>`;
    return;
  }
  if (!weekReportSel || !weeks.includes(weekReportSel)) weekReportSel = weeks[0];
  const wk = weekReportSel;
  const wkShifts = shifts.filter((s) => isoWeekOf(s.date) === wk).sort((a, b) => (a.date < b.date ? -1 : 1));
  const calls = [];
  for (const s of wkShifts) for (const c of s.calls || []) calls.push({ ...c, shift: s });
  const hours = Math.round(wkShifts.reduce((sum, s) => sum + shiftHours(s), 0) * 10) / 10;
  const urg = { A: 0, B: 0, C: 0, D: 0 };
  const byCode = {}, byTag = {};
  let transported = 0;
  const reflections = [];
  for (const c of calls) {
    const eu = effectiveUrgency(c);
    if (urg[eu] != null) urg[eu]++;
    if (c.code) byCode[c.code] = (byCode[c.code] || 0) + 1;
    if (c.disposition === "Kuljetettu") transported++;
    for (const t of c.tags || []) byTag[t] = (byTag[t] || 0) + 1;
    if (c.reflection) reflections.push({ date: c.shift.date, code: c.code, text: c.reflection });
  }
  for (const s of wkShifts) if (s.notes) reflections.push({ date: s.date, code: "", text: s.notes, shift: true });
  reflections.sort((a, b) => (a.date < b.date ? -1 : 1));
  const topCodes = Object.entries(byCode).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const topTags = Object.entries(byTag).sort((a, b) => b[1] - a[1]);
  const tRate = calls.length ? Math.round((transported / calls.length) * 100) : 0;

  app.innerHTML = `
    <div class="no-print page-head">
      <a class="back" href="#tools">‹ Työkalut</a>
      <button class="btn primary" id="printBtn">🖨️ Tulosta / PDF</button>
    </div>
    <div class="no-print wr-pick">
      <label class="field">Viikko
        <select id="wr-sel">${weeks.map((w) => `<option value="${w}" ${w === wk ? "selected" : ""}>${weekLabel(w)} (${weekDateRange(w)})</option>`).join("")}</select>
      </label>
    </div>
    <article class="print-view">
      <div class="pv-head">
        <h1>KenttäLog – viikkoraportti</h1>
        <div class="pv-meta">${weekLabel(wk)} · ${weekDateRange(wk)} · ${wkShifts.length} vuoroa · ${calls.length} keikkaa · ${hours} h</div>
      </div>
      <div class="pv-stats">
        <span><b>${calls.length}</b> keikkaa</span>
        <span><b>${tRate}%</b> kuljetettu</span>
        <span>A:${urg.A} B:${urg.B} C:${urg.C} D:${urg.D}</span>
      </div>

      <h2>Vuorot</h2>
      <table class="pv-table"><thead><tr><th>Pvm</th><th>Tyyppi</th><th>Asema/yksikkö</th><th>Keikkaa</th></tr></thead><tbody>
        ${wkShifts.map((s) => `<tr><td>${formatDate(s.date)}</td><td>${esc(shiftTypeText(s))}</td><td>${esc([s.station, s.unit].filter(Boolean).join(" / "))}</td><td>${(s.calls || []).length}</td></tr>`).join("")}
      </tbody></table>

      ${topTags.length ? `<h2>Toimenpiteet ja tapaukset</h2>
      <table class="pv-table"><thead><tr><th>Toimenpide</th><th>Kpl</th></tr></thead><tbody>
        ${topTags.map(([t, n]) => `<tr><td>${esc(t)}</td><td>${n}</td></tr>`).join("")}
      </tbody></table>` : ""}

      ${topCodes.length ? `<h2>Tehtäväkoodit</h2>
      <table class="pv-table"><thead><tr><th>Koodi</th><th>Tehtävä</th><th>Kpl</th></tr></thead><tbody>
        ${topCodes.map(([code, n]) => `<tr><td>${esc(code)}</td><td>${esc(CODE_MAP.get(code)?.name || "")}</td><td>${n}</td></tr>`).join("")}
      </tbody></table>` : ""}

      ${reflections.length ? `<h2>Reflektiot ja oppimispäiväkirja</h2>
        ${reflections.map((r) => `<p class="pv-refl"><b>${formatDate(r.date)}${r.code ? " · " + esc(r.code) : (r.shift ? " · vuoro" : "")}:</b> ${esc(r.text)}</p>`).join("")}` : `<p class="muted">Ei reflektioita tältä viikolta.</p>`}

      <p class="pv-foot">Henkilökohtainen oppimispäiväkirja. Ei sisällä potilaan tunnistetietoja. Ei virallinen potilasasiakirja.</p>
    </article>
  `;
  document.getElementById("printBtn").onclick = () => window.print();
  document.getElementById("wr-sel").onchange = (e) => { weekReportSel = e.target.value; renderWeekReport(); };
}
function shiftTypeText(s) {
  if (s.type === "day") return "Päivä 9–21";
  if (s.type === "night") return "Yö 21–9";
  return `${s.startTime || ""}–${s.endTime || ""}`;
}

// ---------- Kliininen kenttäopas (visuaaliset oirekortit) ----------
// Kuvat ovat itse koostettuja, yleisluontoisia arviointikortteja (ei oppikirjasisältöä).
const FIELD_GUIDE = [
  { t: "Ensiarvio ja punaiset liput", cards: [
    ["ensiarvio.jpg", "Hengenvaarojen poissulku (ABCDE) & kliininen päättely (SOAP)"],
    ["master-red-flags.jpg", "Master red flag – yhteenveto henkeä uhkaavista löydöksistä"],
  ]},
  { t: "Kipu", cards: [
    ["kipu-socrates.jpg", "Kivun arviointi (SOCRATES) & esitiedot (AMPLE)"],
  ]},
  { t: "Rintakipu (704)", cards: [
    ["rintakipu-anatomia.jpg", "Rintakivun anatomia"],
    ["rintakipu-matriisi.jpg", "Rintakivun diagnostinen matriisi"],
  ]},
  { t: "Vatsakipu (781)", cards: [
    ["vatsakipu-anatomia.jpg", "Vatsakivun anatomia"],
    ["vatsakipu-matriisi.jpg", "Vatsakivun diagnostinen matriisi"],
  ]},
  { t: "Pää- ja selkäkipu (782/783)", cards: [
    ["paansarky.jpg", "Päänsäryn aikajana ja hälytysmerkit"],
    ["selkakipu.jpg", "Selkäkivun erotusdiagnostiikka"],
  ]},
  { t: "Hengitysvaikeus (703)", cards: [
    ["hengitys-breath.jpg", "Hengenahdistus (BREATH) & auskultaatiolöydökset"],
  ]},
  { t: "Tajuttomuus ja kouristelu (702/772)", cards: [
    ["tajuttomuus-faint.jpg", "Tajuttomuus ja lyhistyminen (FAINT)"],
    ["kouristelu-captured.jpg", "Kouristuskohtaukset (CAPTURED)"],
  ]},
  { t: "AVH ja anafylaksia (706/773)", cards: [
    ["avh-stroke.jpg", "Aivoverenkiertohäiriö (STROKE) & FAST"],
    ["anafylaksia-racer.jpg", "Anafylaksia ja allergiset reaktiot (RACER)"],
  ]},
  { t: "Lapsipotilas", cards: [
    ["lapsi-pat.jpg", "Lapsipotilaan arviointikolmio (PAT / TICLS)"],
    ["lapsi-hengitys.jpg", "Lasten hengitysvaikeus ja kuume"],
    ["lapsi-punaiset-liput.jpg", "Lapsipotilaan punaiset liput"],
  ]},
  { t: "Raskaus ja synnytys (791)", cards: [
    ["raskaus-pregnant.jpg", "Raskausajan arviointi (PREGNANT)"],
    ["obstetriset-hatatilanteet.jpg", "Obstetriset hätätilanteet"],
  ]},
];
function renderFieldGuide() {
  app.innerHTML = `
    <header class="page-head"><a class="back" href="#tools">‹ Työkalut</a><h1>Kliininen kenttäopas</h1></header>
    <p class="muted">Oirekohtaiset arviointimatriisit, anatomia ja punaiset liput. Yleistä, itse koostettua tietoa nopeaan kertaukseen – ei korvaa virallista hoito-ohjetta eikä sisällä lääkeannoksia. Napauta kuvaa suurentaaksesi.</p>
    ${FIELD_GUIDE.map((g) => `
      <details class="aid fg-group" open>
        <summary>${esc(g.t)}</summary>
        <div class="fg-cards">
          ${g.cards.map(([f, t]) => `<figure class="hud-fig"><img class="hud-img" src="${HUD_BASE}${f}" alt="${esc(t)}" loading="lazy" data-full="${HUD_BASE}${f}"><figcaption>${esc(t)}</figcaption></figure>`).join("")}
        </div>
      </details>`).join("")}
    <p class="form-note">Kuvat: itse koostettuja arviointikortteja. Lähteinä yleiset kansainväliset ensihoidon muistisäännöt ja avoimet lähteet.</p>
  `;
  app.querySelectorAll(".hud-img").forEach((img) => {
    img.onclick = () => openImageLightbox(img.dataset.full, img.alt);
  });
}
function openImageLightbox(src, alt) {
  const box = document.createElement("div");
  box.className = "lightbox";
  box.innerHTML = `<img src="${esc(src)}" alt="${esc(alt || "")}"><button class="lightbox-close" aria-label="Sulje">×</button>`;
  const close = () => { document.removeEventListener("keydown", onKey, true); box.remove(); };
  // capture-vaihe: Escape sulkee vain lightboxin, ei sen alla olevaa modaalia
  const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  box.onclick = close;
  document.addEventListener("keydown", onKey, true);
  document.body.appendChild(box);
}

// ---------- CV / Portfolio (tulostettava osaamisyhteenveto) ----------
function renderPortfolio() {
  const shifts = countedShifts();
  const allC = countedCalls();
  const s = computeStats();
  const settings = getSettings();
  const dates = shifts.map((x) => x.date).filter(Boolean).sort();
  const from = dates.length ? formatDate(dates[0]) : "–";
  const to = dates.length ? formatDate(dates[dates.length - 1]) : "–";
  const totalH = shifts.reduce((sum, x) => sum + shiftHours(x), 0);
  const urg = { A: 0, B: 0, C: 0, D: 0 };
  let transported = 0;
  const tagCount = {}, codeCount = {}, stationSet = new Set();
  for (const c of allC) {
    const eu = effectiveUrgency(c);
    if (urg[eu] != null) urg[eu]++;
    if (c.disposition === "Kuljetettu") transported++;
    for (const t of c.tags || []) tagCount[t] = (tagCount[t] || 0) + 1;
    if (c.code) codeCount[c.code] = (codeCount[c.code] || 0) + 1;
    if (c.shift?.station) stationSet.add(c.shift.station);
  }
  const topTags = Object.entries(tagCount).sort((a, b) => b[1] - a[1]);
  const topCodes = Object.entries(codeCount).sort((a, b) => b[1] - a[1]).slice(0, 15);
  const goals = settings.goals || [];
  const goalRows = goals.map((g) => {
    const done = tagCount[g.tag] || 0;
    return { tag: g.tag, target: g.target, done, pct: g.target ? Math.min(100, Math.round((done / g.target) * 100)) : 100 };
  });
  const ekgDeck = getEkgDeck();
  const ekgMast = ekgMastered(ekgDeck);

  app.innerHTML = `
    <div class="no-print page-head">
      <a class="back" href="#tools">‹ Työkalut</a>
      <button class="btn primary" id="printBtn">🖨️ Tulosta / PDF</button>
    </div>
    <article class="print-view">
      <div class="pv-head">
        <h1>KenttäLog – osaamisportfolio</h1>
        <div class="pv-meta">Kenttäharjoittelu ${from} – ${to}</div>
      </div>

      <h2>Yhteenveto</h2>
      <div class="pv-stats">
        <span><b>${shifts.length}</b> vuoroa</span>
        <span><b>${totalH}</b> tuntia</span>
        <span><b>${allC.length}</b> keikkaa</span>
        <span><b>${transported}</b> kuljetusta</span>
      </div>
      <div class="pv-stats">
        <span>A: ${urg.A}</span><span>B: ${urg.B}</span><span>C: ${urg.C}</span><span>D: ${urg.D}</span>
        <span>Asemia: ${stationSet.size}</span>
      </div>

      ${topTags.length ? `<h2>Toimenpiteet ja kliiniset kokemukset</h2>
      <table class="pv-table"><thead><tr><th>Toimenpide</th><th>Kertaa</th></tr></thead><tbody>
        ${topTags.map(([t, n]) => `<tr><td>${esc(t)}</td><td>${n}</td></tr>`).join("")}
      </tbody></table>` : ""}

      ${goalRows.length ? `<h2>Osaamistavoitteet</h2>
      <table class="pv-table"><thead><tr><th>Tavoite</th><th>Tehty</th><th>Tavoite</th><th>%</th></tr></thead><tbody>
        ${goalRows.map((g) => `<tr><td>${esc(g.tag)}</td><td>${g.done}</td><td>${g.target}</td><td>${g.pct}%</td></tr>`).join("")}
      </tbody></table>` : ""}

      ${topCodes.length ? `<h2>Yleisimmät tehtäväkoodit</h2>
      <table class="pv-table"><thead><tr><th>Koodi</th><th>Tehtävä</th><th>Kertaa</th></tr></thead><tbody>
        ${topCodes.map(([code, n]) => `<tr><td>${esc(code)}</td><td>${esc(CODE_MAP.get(code)?.name || "")}</td><td>${n}</td></tr>`).join("")}
      </tbody></table>` : ""}

      <h2>EKG-rytmintunnistus</h2>
      <p>Hallussa ${ekgMast}/${ekgDeck.length} rytmiä (Leitner-toisto).</p>

      ${stationSet.size ? `<h2>Harjoitteluasemat</h2><p>${[...stationSet].sort().map(esc).join(", ")}</p>` : ""}

      <p class="pv-foot">Luotu KenttäLog-sovelluksella. Henkilökohtainen osaamisyhteenveto kenttäharjoittelusta.</p>
    </article>
  `;
  document.getElementById("printBtn").onclick = () => window.print();
}

// ---------- EKG-kortit (rytmintunnistus, Leitner-toisto) ----------
// Yleistä, itse laadittua rytmintunnistustietoa (ei kopioitua sisältöä, ei kuvia).
const EKG_DECK = [
  { id: "ekg-sinus", q: "Sinusrytmi", a: "P-aalto ennen jokaista QRS:ää, säännöllinen, taajuus 60–100/min. Normaali perusrytmi." },
  { id: "ekg-brady", q: "Sinusbradykardia", a: "Sinusrytmi alle 60/min. Oireinen ja hidas → harkitse syytä ja hoitoa (esim. tahdistus) hoito-ohjeen mukaan." },
  { id: "ekg-tachy", q: "Sinustakykardia", a: "Sinusrytmi yli 100/min, P-aallot näkyvissä. Etsi taustasyy (kipu, kuume, hypovolemia, hypoksia)." },
  { id: "ekg-af", q: "Eteisvärinä (FA)", a: "Epäsäännöllisen epäsäännöllinen, ei selkeitä P-aaltoja. Nopea kammiovaste voi olla oireinen." },
  { id: "ekg-flutter", q: "Eteislepatus (flutter)", a: "Sahalaita-aallot (eteistaajuus n. 300/min), usein säännöllinen kammiovaste (esim. 2:1 → ~150/min)." },
  { id: "ekg-svt", q: "Supraventrikulaarinen takykardia (SVT)", a: "Kapea QRS, säännöllinen, nopea (usein >150/min), P-aaltoja vaikea erottaa. Epävakaa → kardioversio hoito-ohjeen mukaan." },
  { id: "ekg-vt", q: "Kammiotakykardia (VT)", a: "Leveä QRS, säännöllinen ja nopea. Suhtaudu kammioperäisenä; epävakaa → kardioversio, pulssiton → defibrillointi." },
  { id: "ekg-vf", q: "Kammiovärinä (VF)", a: "Kaoottinen, ei tunnistettavia QRS-komplekseja. Iskettävä rytmi → defibrillointi viiveettä + painelu." },
  { id: "ekg-asys", q: "Asystolia", a: "Ei sähköistä toimintaa (lähes suora viiva). EI iskettävä → painelu, adrenaliini ja syyn hoito." },
  { id: "ekg-pea", q: "PEA (sykkeetön rytmi)", a: "Monitorissa organisoitunut rytmi, mutta ei pulssia. EI iskettävä → painelu ja palautuvien syiden hoito." },
  { id: "ekg-av1", q: "I asteen AV-katkos", a: "PQ-aika pitkä (>200 ms), mutta jokainen P-aalto johtuu kammioihin. Yleensä hyvänlaatuinen." },
  { id: "ekg-av2a", q: "II asteen AV-katkos, Mobitz I (Wenckebach)", a: "PQ-aika pitenee lyönti lyönniltä, kunnes yksi QRS jää väliin. Usein hyvänlaatuinen." },
  { id: "ekg-av2b", q: "II asteen AV-katkos, Mobitz II", a: "Ajoittain P-aalto ei johdu, PQ-aika pysyy vakiona. Voi edetä täydelliseksi katkokseksi → seuraa tarkasti." },
  { id: "ekg-av3", q: "III asteen AV-katkos (täydellinen)", a: "P-aallot ja QRS-kompleksit täysin toisistaan riippumatta. Usein hidas ja oireinen → tahdistusvalmius." },
  { id: "ekg-stemi", q: "STEMI (ST-nousuinfarkti)", a: "ST-nousu vähintään kahdessa vierekkäisessä kytkennässä. Ennakkoilmoitus ja kuljetus PCI-valmiuteen." },
  { id: "ekg-ves", q: "Kammiolisälyönti (VES)", a: "Ennenaikainen leveä QRS ilman edeltävää P-aaltoa. Yksittäisinä usein vaaraton; tiheät/parittaiset huomioi." },
  { id: "ekg-pace", q: "Tahdistinrytmi", a: "Kapeat tahdistuspiikit ennen P-aaltoa ja/tai QRS:ää. Tunnista piikit ja arvioi tahdistuksen toimivuus." },
];
function getEkgProgress() { return getSettings().ekgProgress || {}; }
function getEkgDeck() {
  const custom = (getSettings().ekgCards || []).map((c) => ({ ...c, custom: true }));
  return [...EKG_DECK, ...custom];
}
function ekgMastered(deck) {
  const prog = getEkgProgress();
  return deck.filter((c) => (prog[c.id] || 0) >= 4).length;
}
let ekgState = null;
function startEkgSession(deck) {
  const prog = getEkgProgress();
  // Kiinteä satunnaisavain ennen lajittelua → johdonmukainen vertailu
  // (Math.random() suoraan komparaattorissa olisi määrittelemätön).
  const queue = deck.map((c) => ({ id: c.id, box: prog[c.id] || 0, r: Math.random() }))
    .sort((a, b) => (a.box - b.box) || (a.r - b.r))
    .map((x) => x.id);
  return { queue, idx: 0, flipped: false };
}
function renderEkg() {
  const deck = getEkgDeck();
  if (!deck.length) {
    app.innerHTML = `<div class="no-print page-head"><a class="back" href="#tools">‹ Työkalut</a></div>
      <div class="empty"><div class="empty-icon">📈</div><h2>Ei kortteja</h2></div>`;
    return;
  }
  if (!ekgState) ekgState = startEkgSession(deck);
  const total = ekgState.queue.length;
  const done = ekgState.idx >= total;
  const mastered = ekgMastered(deck);

  if (done) {
    app.innerHTML = `
      <header class="page-head"><a class="back" href="#tools">‹ Työkalut</a><h1>EKG-kortit</h1></header>
      <div class="ekg-summary card">
        <div class="empty-icon">✅</div>
        <h2>Kierros valmis!</h2>
        <p class="muted">Hallussa ${mastered}/${deck.length} korttia.</p>
        <button class="btn primary" id="ekg-restart">Aloita uusi kierros</button>
      </div>
      <button class="btn" id="ekg-add" style="margin-top:12px">+ Lisää oma kortti</button>
    `;
    document.getElementById("ekg-restart").onclick = () => { ekgState = startEkgSession(getEkgDeck()); renderEkg(); };
    document.getElementById("ekg-add").onclick = () => openEkgCardForm();
    return;
  }

  const card = deck.find((c) => c.id === ekgState.queue[ekgState.idx]);
  if (!card) {
    // Pakka muuttui kesken session (esim. varmuuskopion palautus) → uusi kierros
    ekgState = startEkgSession(deck);
    renderEkg();
    return;
  }
  const prog = getEkgProgress();
  const box = prog[card.id] || 0;
  const wave = ekgWaveSvg(card.id);
  app.innerHTML = `
    <header class="page-head"><a class="back" href="#tools">‹ Työkalut</a><h1>EKG-kortit</h1></header>
    <div class="ekg-top">
      <span class="muted">Kortti ${ekgState.idx + 1}/${total}</span>
      <span class="muted">Hallussa ${mastered}/${deck.length}</span>
    </div>
    <div class="bartrack ekg-bar"><div class="barfill" style="width:${Math.round((ekgState.idx / total) * 100)}%"></div></div>
    <button type="button" class="ekg-card ${ekgState.flipped ? "flipped" : ""}" id="ekg-flip">
      <div class="ekg-box">Taso ${box}/5</div>
      ${wave ? `<div class="ekg-wave">${wave}</div>` : (card.img ? `<img class="ekg-img" src="${esc(card.img)}" alt="">` : "")}
      ${wave
        ? (ekgState.flipped
            ? `<div class="ekg-q">${esc(card.q)}</div><div class="ekg-a">${esc(card.a || "")}</div>`
            : `<div class="ekg-q ekg-prompt">Mikä rytmi?</div><div class="ekg-hint">Napauta nähdäksesi vastauksen</div>`)
        : `<div class="ekg-q">${esc(card.q)}</div>${ekgState.flipped
            ? `<div class="ekg-a">${esc(card.a || "")}</div>`
            : `<div class="ekg-hint">Napauta nähdäksesi vastauksen</div>`}`}
    </button>
    ${ekgState.flipped ? `
      <div class="ekg-actions">
        <button class="btn ekg-no" id="ekg-no">En osannut</button>
        <button class="btn primary ekg-yes" id="ekg-yes">Osasin</button>
      </div>` : `
      <button class="btn primary ekg-show" id="ekg-show">Näytä vastaus</button>`}
    <div class="btn-row" style="margin-top:14px">
      <button class="btn" id="ekg-add">+ Oma kortti</button>
      ${card.custom ? `<button class="btn danger" id="ekg-del">Poista kortti</button>` : ""}
    </div>
  `;
  const flip = () => { ekgState.flipped = true; renderEkg(); };
  document.getElementById("ekg-flip").onclick = () => { ekgState.flipped = !ekgState.flipped; renderEkg(); };
  if (document.getElementById("ekg-show")) document.getElementById("ekg-show").onclick = flip;
  const answer = (known) => {
    const p = { ...getEkgProgress() };
    p[card.id] = known ? Math.min(5, (p[card.id] || 0) + 1) : 1;
    updateSettings({ ekgProgress: p });
    ekgState.idx++; ekgState.flipped = false;
    renderEkg();
  };
  if (document.getElementById("ekg-yes")) document.getElementById("ekg-yes").onclick = () => answer(true);
  if (document.getElementById("ekg-no")) document.getElementById("ekg-no").onclick = () => answer(false);
  document.getElementById("ekg-add").onclick = () => openEkgCardForm();
  if (document.getElementById("ekg-del")) document.getElementById("ekg-del").onclick = () => {
    if (!confirm("Poistetaanko tämä oma kortti?")) return;
    const cards = (getSettings().ekgCards || []).filter((c) => c.id !== card.id);
    updateSettings({ ekgCards: cards });
    ekgState = startEkgSession(getEkgDeck());
    renderEkg();
  };
}
function openEkgCardForm() {
  openModal("Uusi EKG-kortti", `
    <label>Etupuoli (kysymys / rytmin nimi)
      <input type="text" id="ekg-cq" placeholder="esim. Kammiotakykardia">
    </label>
    <label>Takapuoli (vastaus / tunnusmerkit)
      <textarea id="ekg-ca" rows="4" placeholder="Tunnusmerkit ja toiminta omin sanoin"></textarea>
    </label>
    <label>Kuvan osoite (valinnainen)
      <input type="text" id="ekg-cimg" placeholder="https://…/oma-rytmistrippi.png">
    </label>
    <p class="form-note">Tallentuu vain tähän laitteeseen. Voit liittää oman rytmikuvasi osoitteen.</p>
  `, {
    onSave: () => {
      const q = val("ekg-cq").trim();
      if (!q) { toast("Anna kortille etupuoli"); return; }
      const cards = [...(getSettings().ekgCards || [])];
      cards.push({ id: "user-" + Date.now().toString(36), q, a: val("ekg-ca").trim(), img: val("ekg-cimg").trim() });
      updateSettings({ ekgCards: cards });
      closeModal();
      ekgState = startEkgSession(getEkgDeck());
      renderEkg();
    },
  });
}

// ---------- Asetukset ----------
function renderSettings() {
  const st = getSettings();
  const defStation = st.defaultStation || "";
  app.innerHTML = `
    <header class="page-head">
      <div>
        <h1>Asetukset</h1>
        <p class="sub">Muutokset tallentuvat automaattisesti.</p>
      </div>
    </header>

    <section class="settings-block">
      <h2>Vuoron oletukset</h2>
      <p class="muted">Esitäytetään uuteen vuoroon ja etusivun <b>Aloita päivävuoro</b> -napille.</p>
      <label class="field">Oletusasema
        ${stationComboHtml("set-defstation", defStation)}
      </label>
      <label class="field">Oletusyksikkö
        ${unitComboHtml("set-defunit", st.defaultUnit, findStation(defStation)?.units)}
      </label>
      <label class="field">Oletustaso
        <select id="set-defht">
          <option value="1" ${st.defaultHt !== false ? "selected" : ""}>Hoitotaso (HT)</option>
          <option value="0" ${st.defaultHt === false ? "selected" : ""}>Perustaso (PT)</option>
        </select>
      </label>
    </section>

    <section class="settings-block">
      <h2>Teema</h2>
      <p class="muted">Valitse sovelluksen väriteema. Aseman väri näkyy korostuksena kaikissa teemoissa.</p>
      <div class="theme-grid">
        ${THEMES.map((t) => `
          <button type="button" class="theme-card ${(st.theme || "yo") === t.id ? "on" : ""}" data-theme="${t.id}" style="--tc-bg:${t.vars["--bg"]};--tc-surface:${t.vars["--surface"]};--tc-s2:${t.vars["--surface-2"]};--tc-text:${t.vars["--text"]};--tc-border:${t.vars["--border"]}">
            <span class="tc-prev"><span class="tc-dot d1"></span><span class="tc-dot d2"></span><span class="tc-dot d3"></span></span>
            <span class="tc-name">${esc(t.name)}</span>
            <span class="tc-desc">${esc(t.desc)}</span>
          </button>`).join("")}
      </div>
    </section>

    <section class="settings-block">
      <h2>Kuljetuskohteet</h2>
      <label class="field">Pikavalinnat
        <input type="text" id="set-qdest" value="${esc((st.quickDests || []).join(", "))}" placeholder="esim. Malmi, Meilahti, SeHo">
      </label>
      <p class="form-note">Isoina nappeina keikkalomakkeessa, pilkulla eroteltuna. Perään tulevat automaattisesti kohteet, joihin olet kuljettanut useimmin.</p>
      <label class="field">Kaikki kohteet
        <textarea id="set-dest" rows="3">${esc(st.destinations.join(", "))}</textarea>
      </label>
      <p class="form-note">Näkyvät ehdotuksina, kun kirjoitat kohteen itse.</p>
    </section>

    <section class="settings-block">
      <h2>Omat lisätagit</h2>
      <p class="muted">Sovelluksessa on jo ${PROCEDURES.length} sisäänrakennettua edistynyttä toimenpidettä (intubaatio, kardioversio, neulatorakosenteesi…). Lisää tähän vain omat ylimääräiset, pilkulla eroteltuna.</p>
      <textarea id="set-tags" rows="3" placeholder="esim. Oma toimenpide 1, Oma toimenpide 2">${esc(st.tags.join(", "))}</textarea>
    </section>

    <section class="settings-block">
      <h2>Harjoittelujakso</h2>
      <p class="muted">Aseta jakson kesto ja tavoitteet. Edistyminen näkyy Tilastot-välilehdellä.</p>
      <div class="row">
        <label class="field">Alkaa<input type="date" id="set-istart" value="${esc(st.internshipStart || "")}"></label>
        <label class="field">Päättyy<input type="date" id="set-iend" value="${esc(st.internshipEnd || "")}"></label>
      </div>
      <div class="row">
        <label class="field">Tavoitetunnit<input type="number" id="set-thours" inputmode="numeric" min="0" value="${st.targetHours || ""}" placeholder="esim. 300"></label>
        <label class="field">Tavoitevuorot<input type="number" id="set-tshifts" inputmode="numeric" min="0" value="${st.targetShifts || ""}" placeholder="esim. 20"></label>
      </div>
    </section>

    <section class="settings-block">
      <h2>Osaamistavoitteet</h2>
      <p class="muted">Yksi per rivi muodossa <b>Toimenpide : määrä</b>. Edistyminen näkyy Tilastot-välilehdellä. Esim. "Intubaatio : 5".</p>
      <textarea id="set-goals" rows="4" placeholder="Intubaatio : 5&#10;Kardioversio : 3&#10;Synnytys : 1">${esc((st.goals || []).map((g) => `${g.tag} : ${g.target}`).join("\n"))}</textarea>
    </section>

    <section class="settings-block">
      <h2>Varmuuskopio</h2>
      <p class="muted">Yksi tiedosto sisältää kaiken: vuorot, keikat, kuvat, EKG-edistyminen, muistiinpanot ja asetukset. Tiedot tallentuvat vain tähän selaimeen, joten ota varmuuskopio säännöllisesti.</p>
      <div class="btn-row">
        <button class="btn primary" id="expJson">⬆︎ Vie / jaa varmuuskopio</button>
        <button class="btn" id="impBtn">⬇︎ Palauta varmuuskopiosta</button>
        <input type="file" id="impFile" accept="application/json" hidden>
      </div>
    </section>

    <section class="settings-block">
      <h2>Monen laitteen käyttö (iCloud)</h2>
      <p class="muted">Sovellus tallentaa tiedot vain tälle laitteelle, eikä synkronoi automaattisesti. Voit silti pitää tiedot ajan tasalla useilla laitteilla iCloud Driven kautta:</p>
      <ol class="howto">
        <li><b>Vie / jaa varmuuskopio</b> → valitse <b>Tallenna Tiedostoihin → iCloud Drive</b> (tai AirDrop toiselle laitteelle).</li>
        <li>Avaa sovellus toisella laitteella (sama osoite) ja <b>Palauta varmuuskopiosta</b> → valitse sama tiedosto iCloud Drivesta.</li>
        <li>Toista aina kun haluat siirtää uusimmat kirjaukset. Tuore vienti korvaa vanhan tiedoston samalla nimellä, jos valitset niin.</li>
      </ol>
      <p class="form-note">Vinkki: lisää sovellus aloitusnäyttöön (Jaa → Lisää Koti-valikkoon) jokaisella laitteella, niin se toimii kuin natiivisovellus ja offline.</p>
    </section>

    <section class="settings-block">
      <h2>Sovelluksen versio</h2>
      <p class="muted">Tällä laitteella on käytössä versio <b>${APP_VERSION}</b>. Sovellus tarjoaa päivitystä automaattisesti, mutta kotivalikkoon lisätty sovellus voi pitää vanhaa versiota muistissa pitkään – hae päivitys tällä napilla.</p>
      <div class="btn-row">
        <button class="btn primary" id="chkUpdate">⟳ Tarkista päivitykset</button>
        <button class="btn" id="forceUpdate">⤓ Pakota uudelleenasennus</button>
      </div>
      <p class="form-note" id="updStatus"></p>
      <p class="form-note muted">Pakotus on iOS:n kotivalikkosovellusta varten: se tyhjentää välimuistin ja lataa kaikki tiedostot uudelleen, kun tavallinen päivitys ei pure. Vaatii verkkoyhteyden.</p>
      <p class="form-note muted">Kumpikaan ei koske kirjauksiisi: vuorot, keikat ja asetukset säilyvät.</p>
    </section>

    <section class="settings-block danger-block">
      <h2>Vaara-alue</h2>
      <button class="btn danger" id="wipe">Tyhjennä kaikki tiedot</button>
    </section>

    <p class="footnote">🔒 Tietosuoja: KenttäLog on henkilökohtainen oppimispäiväkirja. Älä koskaan kirjaa potilaan tunnistetietoja. Tiedot eivät poistu laitteeltasi.</p>
    <p class="footnote muted">KenttäLog ${APP_VERSION}</p>
  `;
  // Asema↔yksikkö-valitsin + teemavärin esikatselu aseman vaihtuessa
  wireStationUnit("set-defstation", "set-defunit", {
    onStationChange: (station) => {
      document.documentElement.style.setProperty("--primary", station?.color || DEFAULT_ACCENT);
    },
    onUnitChange: (unit) => {
      const lvl = unitLevel(unit);
      if (lvl !== null) document.getElementById("set-defht").value = lvl ? "1" : "0";
    },
  });
  document.getElementById("chkUpdate").onclick = (e) =>
    checkForUpdate(e.currentTarget, document.getElementById("updStatus"));
  document.getElementById("forceUpdate").onclick = (e) =>
    forceReinstall(e.currentTarget, document.getElementById("updStatus"));
  app.querySelectorAll(".theme-card").forEach((b) => {
    b.onclick = () => {
      updateSettings({ theme: b.dataset.theme });
      applyTheme(b.dataset.theme);
      app.querySelectorAll(".theme-card").forEach((x) => x.classList.toggle("on", x === b));
      toast("Teema vaihdettu");
    };
  });
  // Automaattinen tallennus: aiemmin yksi Tallenna-nappi sivun keskellä tallensi
  // myös ylempien osioiden muutokset, ja sen ohittaminen hukkasi ne hiljaa.
  // change laukeaa tekstikentistä vasta kun kentästä poistutaan, joten
  // kirjoittaminen ei tallenna jokaista merkkiä erikseen.
  const saveSettings = () => {
    updateSettings({
      destinations: splitList(val("set-dest")),
      quickDests: splitList(val("set-qdest")),
      tags: splitList(val("set-tags")),
      goals: parseGoals(val("set-goals")),
      internshipStart: val("set-istart"),
      internshipEnd: val("set-iend"),
      targetHours: Number(val("set-thours")) || 0,
      targetShifts: Number(val("set-tshifts")) || 0,
      defaultStation: readCombo("set-defstation"),
      defaultUnit: readCombo("set-defunit"),
      defaultHt: val("set-defht") === "1",
    });
    applyAccent();
    toast("Tallennettu");
  };
  const autosaveIds = ["set-qdest", "set-dest", "set-tags", "set-goals", "set-istart", "set-iend", "set-thours",
    "set-tshifts", "set-defstation", "set-defstation-custom", "set-defunit", "set-defunit-custom", "set-defht"];
  for (const id of autosaveIds) {
    const el = document.getElementById(id);
    if (el) el.addEventListener("change", saveSettings);
  }
  document.getElementById("expJson").onclick = () => {
    updateSettings({ lastBackup: today() });
    shareOrDownload(backupFilename(), exportJSON(), "application/json");
  };
  document.getElementById("impBtn").onclick = () => document.getElementById("impFile").click();
  document.getElementById("impFile").onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        importJSON(reader.result);
        applyAccent();
        toast("Varmuuskopio tuotu");
        location.hash = "#/";
        route();
      } catch (err) {
        alert("Tuonti epäonnistui: " + err.message);
      }
    };
    reader.readAsText(file);
  };
  document.getElementById("wipe").onclick = () => {
    if (confirm("Poistetaanko KAIKKI vuorot ja keikat pysyvästi? Tätä ei voi perua.")) {
      clearAll();
      location.hash = "#/";
      route();
    }
  };
}

// ---------- Liike: jousi, momentum, reunavastus ----------
// Ei animaatiokirjastoa: sovelluksen on toimittava offline ilman CDN:ää, ja
// tarvittava osuus on tämän kokoinen. Parametrit Applen mallin mukaan
// (vaimennus + vasteaika), ei massa/jäykkyys/vaimennus.
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function spring({ from, to, velocity = 0, damping = 1, response = 0.4, onUpdate, onRest }) {
  const k = (2 * Math.PI / response) ** 2;
  const c = 4 * Math.PI * damping / response;
  let x = from, v = velocity, prev = performance.now(), raf = 0, alive = true;
  const step = (now) => {
    let dt = Math.min((now - prev) / 1000, 0.064);
    prev = now;
    // Kiinteä alistep: iso dt (välilehti taustalla) hajottaisi integroinnin.
    while (dt > 0) {
      const h = Math.min(dt, 1 / 240);
      v += (-k * (x - to) - c * v) * h;
      x += v * h;
      dt -= h;
    }
    if (Math.abs(x - to) < 0.3 && Math.abs(v) < 15) {
      alive = false;
      onUpdate(to, 0);
      if (onRest) onRest();
      return;
    }
    onUpdate(x, v);
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return {
    stop() { alive = false; cancelAnimationFrame(raf); },
    get velocity() { return v; },
    get running() { return alive; },
  };
}

// Mihin heitto pysähtyisi, jos se saisi hidastua rauhassa (Applen projisointi).
function projectMomentum(velocity, decelerationRate = 0.998) {
  return (velocity / 1000) * decelerationRate / (1 - decelerationRate);
}

// Reunavastus: mitä kauemmas rajan yli vedetään, sitä vähemmän paneeli seuraa.
function rubberband(overshoot, dimension, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

// Haptinen palaute. Vain merkityksellisiin hetkiin: kun jokin loksahtaa
// paikalleen, onnistuu tai menee pieleen. Jos jokainen painallus värisisi,
// käyttäjä oppisi sivuuttamaan koko palautteen. Kutsutaan samassa framessa
// visuaalisen muutoksen kanssa – muuten aistit eivät osu yhteen.
// iOS-Safari ei tue Vibration APIa, joten tämä on hiljainen lisä, ei perusta.
const HAPTICS = { tap: 10, ok: [11, 45, 20], warn: [28, 55, 28] };
function haptic(kind) {
  const pattern = HAPTICS[kind];
  if (!pattern || reduceMotion.matches) return;
  try { navigator.vibrate && navigator.vibrate(pattern); } catch { /* estetty tai ei tuettu */ }
}

// ---------- Modaali ----------
function openModal(title, bodyHtml, { onSave, extra } = {}) {
  const wrap = document.createElement("div");
  wrap.className = "modal-wrap";
  wrap.innerHTML = `
    <div class="modal">
      <div class="sheet-grip" aria-hidden="true"></div>
      <div class="modal-head">
        <h2>${esc(title)}</h2>
        <button class="iconbtn" id="m-close">✕</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      <div class="modal-foot">
        ${extra ? `<button class="btn ${extra.danger ? "danger" : ""}" id="m-extra">${esc(extra.label)}</button>` : "<span></span>"}
        ${onSave ? `<button class="btn primary" id="m-save">Tallenna</button>` : `<button class="btn" id="m-save">Sulje</button>`}
      </div>
    </div>`;
  document.body.appendChild(wrap);
  document.body.classList.add("modal-open");
  wrap.querySelector("#m-close").onclick = closeModal;
  // Veto ei saa laueta taustaklikiksi sormen noustessa.
  wrap.onclick = (e) => { if (e.target === wrap && !wrap._dragged) closeModal(); };
  wrap.querySelector("#m-save").onclick = onSave || closeModal;
  if (extra) wrap.querySelector("#m-extra").onclick = extra.action;
  wrap._onKey = (e) => { if (e.key === "Escape") closeModal(); };
  document.addEventListener("keydown", wrap._onKey);
  wireSheet(wrap);
}

// Paneelin avaus, veto ja sulkeminen. Sama translateY koko ajan: veto jatkuu
// siitä mihin jousi ehti, ja jousi lähtee siitä mihin sormi jäi.
function wireSheet(wrap) {
  const sheet = wrap.querySelector(".modal");
  let y = 0, anim = null;
  const height = () => sheet.getBoundingClientRect().height || window.innerHeight;

  const paint = () => {
    const h = height();
    const p = h ? Math.min(Math.max(y / h, 0), 1) : 0;
    sheet.style.transform = `translate3d(0, ${y}px, 0)`;
    // Himmennys seuraa vetoa jatkuvasti; paneeli itse pysyy peittävänä.
    wrap.style.background = `rgba(0,0,0,${(0.55 * (1 - p)).toFixed(3)})`;
  };

  // Vähennetty liike koskee sovelluksen omaa liikettä, ei käyttäjän vetoa:
  // 1:1-seuranta on sormen liikettä, joten se jää päälle molemmissa tiloissa.
  const reduced = reduceMotion.matches;
  if (reduced) {
    wrap.style.opacity = "0";
    requestAnimationFrame(() => {
      wrap.style.transition = "opacity .18s ease";
      wrap.style.opacity = "1";
    });
    wrap._close = (done) => {
      wrap.style.transition = "opacity .18s ease";
      wrap.style.opacity = "0";
      setTimeout(done, 180);
    };
  } else {
    // Avaus: kriittisesti vaimennettu, ei ylitystä – avausta ei edeltänyt heitto.
    y = height() || window.innerHeight;
    paint();
    anim = spring({
      from: y, to: 0, damping: 1, response: 0.42,
      onUpdate: (v) => { y = v; paint(); },
      onRest: () => { anim = null; },
    });

    wrap._close = (done, v0 = 0) => {
      // Sulkeutuminen samaa reittiä kuin avaus, ja sormen nopeus jatkuu.
      const carried = anim && anim.running ? anim.velocity : v0;
      if (anim) anim.stop();
      anim = spring({
        from: y, to: height(), velocity: carried, damping: 1, response: 0.3,
        onUpdate: (v) => { y = v; paint(); },
        onRest: done,
      });
    };
  }

  // Veto vain kun paneeli on alareunassa kiinni; työpöydällä se on keskitetty.
  if (!window.matchMedia("(max-width: 579px)").matches) return;

  let startY = 0, startVal = 0, pid = null, hist = [];
  const onDown = (e) => {
    if (e.button) return;
    if (e.target.closest("button, a, input, select, textarea")) return;
    pid = e.pointerId;
    e.currentTarget.setPointerCapture(pid);
    if (anim) { anim.stop(); anim = null; }   // tartutaan kesken lennon
    startY = e.clientY;
    startVal = y;                             // kunnioita tartuntakohtaa
    hist = [{ y: e.clientY, t: performance.now() }];
    wrap._dragged = false;
    wrap.classList.add("dragging");
  };
  const onMove = (e) => {
    if (e.pointerId !== pid) return;
    const dy = e.clientY - startY;
    if (!wrap._dragged && Math.abs(dy) < 6) return;   // pieni kynnys ennen sitoutumista
    wrap._dragged = true;
    hist.push({ y: e.clientY, t: performance.now() });
    if (hist.length > 6) hist.shift();
    const raw = startVal + dy;
    y = raw >= 0 ? raw : -rubberband(-raw, height());  // ylöspäin vastustaa
    paint();
  };
  const onUp = (e) => {
    if (e.pointerId !== pid) return;
    pid = null;
    wrap.classList.remove("dragging");
    if (!wrap._dragged) return;
    const now = performance.now();
    const ref = hist.find((p) => now - p.t < 120) || hist[0];
    const vel = ref ? (e.clientY - ref.y) / Math.max((now - ref.t) / 1000, 0.001) : 0;
    // Päätös projisoidusta pysähtymiskohdasta, ei sormen irrotuskohdasta.
    if (y + projectMomentum(vel) > height() * 0.4) {
      wrap._flingVelocity = vel;
      haptic("tap");            // paneeli irtoaa – sama frame kuin päätös
      closeModal();
    } else if (reduced) {
      y = 0;
      paint();
    } else {
      // Takaisin paikalleen: heitto edelsi, joten pieni ylitys on luontevaa.
      anim = spring({
        from: y, to: 0, velocity: vel, damping: 0.86, response: 0.32,
        onUpdate: (v) => { y = v; paint(); },
        onRest: () => { anim = null; },
      });
    }
    setTimeout(() => { wrap._dragged = false; }, 0);
  };

  for (const el of [wrap.querySelector(".sheet-grip"), wrap.querySelector(".modal-head")]) {
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
  }
}

function closeModal() {
  // Sulkeutuvat paneelit jäävät hetkeksi DOMiin animaation ajaksi, joten ne
  // suodatetaan pois – muuten seuraava avaus laskisi ne mukaan.
  const live = document.querySelectorAll(".modal-wrap:not([data-closing])");
  if (live.length) {
    const w = live[live.length - 1];
    w.dataset.closing = "1";
    w.style.pointerEvents = "none";
    if (w._onKey) document.removeEventListener("keydown", w._onKey);
    const done = () => w.remove();
    if (w._close) w._close(done, w._flingVelocity || 0);
    else done();
  }
  if (!document.querySelectorAll(".modal-wrap:not([data-closing])").length) {
    document.body.classList.remove("modal-open");
  }
}

// ---------- Apufunktiot ----------
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}
function val(id) { return document.getElementById(id)?.value ?? ""; }
function localISO(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
function today() { return localISO(new Date()); }
function nowTime() { return new Date().toTimeString().slice(0, 5); }
function splitList(s) { return s.split(",").map((x) => x.trim()).filter(Boolean); }
function round(n) { return Math.round(n * 100) / 100; }
function parseGoals(text) {
  return (text || "").split("\n").map((line) => {
    const m = line.split(":");
    if (m.length < 2) return null;
    const tag = m[0].trim();
    const target = parseInt(m[1].trim(), 10);
    return tag && target > 0 ? { tag, target } : null;
  }).filter(Boolean);
}
function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  const days = ["su", "ma", "ti", "ke", "to", "pe", "la"];
  return `${days[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
}
function formatDateLong(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  const days = ["Sunnuntai", "Maanantai", "Tiistai", "Keskiviikko", "Torstai", "Perjantai", "Lauantai"];
  return `${days[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
}
// Hakukenttien suodatus tapahtuu paikallisesti muistissa – verkkoa ei odoteta,
// joten viive on pelkkää viivettä. Ajetaan ruudunpiirron tahdissa: tulos näkyy
// heti seuraavassa framessa, mutta nopea kirjoitus ei piirrä montaa kertaa
// samaan frameen.
function frameThrottle(fn) {
  let raf = 0;
  return (...a) => {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; fn(...a); });
  };
}
function restoreFocus(id) {
  const el = document.getElementById(id);
  if (el) { el.focus(); const v = el.value; el.value = ""; el.value = v; }
}
function download(name, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}
// Aikaleimattu tiedostonimi, jotta varmuuskopiot eivät vahingossa korvaudu.
function backupFilename() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `kenttalog-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
}
// Yritä natiivia jakoa (iOS: Tallenna Tiedostoihin / iCloud Drive, AirDrop);
// jos selain ei tue tiedostojen jakoa, lataa tiedosto tavalliseen tapaan.
async function shareOrDownload(name, content, type) {
  try {
    const file = new File([content], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "KenttäLog-varmuuskopio" });
      return;
    }
  } catch (e) {
    if (e && e.name === "AbortError") return; // käyttäjä perui jaon
    // muuten pudotaan latauksen kautta
  }
  download(name, content, type);
}
function toast(msg, opts = {}) {
  const t = document.createElement("div");
  t.className = "toast";
  if (opts.label && opts.action) {
    const span = document.createElement("span");
    span.textContent = msg;
    const b = document.createElement("button");
    b.className = "toast-act";
    b.textContent = opts.label;
    b.onclick = () => { t.remove(); opts.action(); };
    t.append(span, b);
  } else {
    t.textContent = msg;
  }
  document.body.appendChild(t);
  // Kaksi framea: ensimmäinen vahvistaa alkutilan, toinen käynnistää siirtymän.
  // Kiinteä 10 ms oli arvaus siitä, milloin selain on ehtinyt – tämä tietää sen.
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add("show")));
  const ms = opts.ms || 2000;
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 300); }, ms);
}

// ---------- Väriteemat ----------
// Käyttäjän valittava perusteema; aseman väri (--primary) säilyy aksenttina.
const THEMES = [
  { id: "yo", name: "Yövuoro", desc: "Tumma perusteema", scheme: "dark",
    vars: { "--bg": "#0a0e13", "--surface": "#141a22", "--surface-2": "#1b232d", "--elevated": "#202a35", "--text": "#eef2f6", "--muted": "#93a0ad", "--border": "#29333f" } },
  { id: "paiva", name: "Päivävuoro", desc: "Vaalea ja kliininen", scheme: "light",
    vars: { "--bg": "#eef1f5", "--surface": "#ffffff", "--surface-2": "#e5eaf0", "--elevated": "#ffffff", "--text": "#16202b", "--muted": "#5b6875", "--border": "#cfd7e0" } },
  { id: "monitori", name: "Monitori", desc: "Defibrillaattorin näyttö: musta ja vihertävä", scheme: "dark",
    vars: { "--bg": "#000502", "--surface": "#071108", "--surface-2": "#0d1c0f", "--elevated": "#122616", "--text": "#dcffe4", "--muted": "#6fa87b", "--border": "#1d3a24" } },
  { id: "hamara", name: "Aamuhämärä", desc: "Yövuoron viimeiset tunnit: indigo", scheme: "dark",
    vars: { "--bg": "#0d0a1c", "--surface": "#171233", "--surface-2": "#1f1842", "--elevated": "#262050", "--text": "#efeaff", "--muted": "#9d93c6", "--border": "#332a5e" } },
  { id: "hiillos", name: "Hiillos", desc: "Lämmin tumma, savusukellusta myöten", scheme: "dark",
    vars: { "--bg": "#140b07", "--surface": "#1f130c", "--surface-2": "#291a11", "--elevated": "#332015", "--text": "#ffefe2", "--muted": "#b79a89", "--border": "#412c1e" } },
  { id: "lomake", name: "Kenttälomake", desc: "Lämmin paperinvaalea", scheme: "light",
    vars: { "--bg": "#f3ecdd", "--surface": "#fffdf6", "--surface-2": "#ebe2cf", "--elevated": "#fffdf6", "--text": "#2a241a", "--muted": "#6f6654", "--border": "#d9cdb4" } },
];
function applyTheme(id) {
  const t = THEMES.find((x) => x.id === id) || THEMES[0];
  for (const [k, v] of Object.entries(t.vars)) document.documentElement.style.setProperty(k, v);
  document.documentElement.style.colorScheme = t.scheme;
}

// ---------- Asemateema ----------
function setAccentColor(color) {
  document.documentElement.style.setProperty("--primary", color);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", color);
}
function applyAccent() {
  const station = findStation(getSettings().defaultStation);
  setAccentColor(station?.color || DEFAULT_ACCENT);
  updateStationChip(station);
}
function applyShiftAccent(shift) {
  const station = findStation(shift.station);
  if (station) {
    setAccentColor(station.color);
    updateStationChip(station);
  }
}
function updateStationChip(station) {
  const chip = document.getElementById("stationChip");
  if (!chip) return;
  if (station) {
    chip.innerHTML = `<span class="sc-ic" style="color:${station.color}">${stationIcon(station, 15)}</span>${esc(station.name)} <span class="sc-code">${esc(station.code)}</span>`;
    chip.classList.add("set");
  } else {
    chip.innerHTML = `<span class="sc-ic">${stationIcon(null, 15)}</span>Valitse asema`;
    chip.classList.remove("set");
  }
}

// Oletusaseman ja -yksikön pikavaihto. Avataan yläpalkin asemasta ja
// etusivun pikaaloituksesta, jotta asemaa voi vaihtaa kahdella napautuksella
// – esim. kun harjoittelu siirtyy toiselle asemalle tai vuoro on lainassa.
function openStationPicker() {
  const draw = () => {
    const st = getSettings();
    const cur = findStation(st.defaultStation);
    const units = cur ? cur.units : [];
    return `
      <p class="muted">Uudet vuorot ja <b>Aloita päivävuoro</b> käyttävät tätä. Voit vaihtaa milloin vain; jo kirjatut vuorot eivät muutu.</p>
      <div class="st-pick">
        ${STATIONS.map((s) => `<button type="button" class="st-opt ${cur === s ? "on" : ""}" data-st="${esc(stationLabel(s))}" style="--stc:${s.color}">
          <span class="st-ic">${stationIcon(s, 18)}</span>
          <span class="st-text"><span class="st-name">${esc(s.name)} <span class="sc-code">${esc(s.code)}</span></span>${s.subtitle ? `<span class="st-sub">${esc(s.subtitle)}</span>` : ""}</span>
        </button>`).join("")}
      </div>
      ${units.length ? `<label>Yksikkö
        <div class="seg unit-seg" id="sp-units">
          ${units.map((u) => `<button type="button" data-u="${esc(u)}" class="${st.defaultUnit === u ? "on" : ""}">${esc(u)}${isDayUnit(u) ? "<small>päivä</small>" : ""}</button>`).join("")}
        </div>
      </label>` : ""}
      <button type="button" class="link-btn" id="sp-clear">Ei oletusasemaa</button>
      <p class="form-note">Oman, listasta puuttuvan aseman voi kirjoittaa Asetuksissa.</p>`;
  };
  openModal("Oletusasema", `<div id="sp-body">${draw()}</div>`);
  const body = document.getElementById("sp-body");
  const refresh = () => {
    applyAccent();
    route();                       // etusivun kortti ym. ajan tasalle modaalin alla
    body.innerHTML = draw();
    wire();
  };
  const wire = () => {
    body.querySelectorAll(".st-opt").forEach((b) => {
      b.onclick = () => {
        const st = getSettings();
        const station = findStation(b.dataset.st);
        // Yksikkö säilyy vain, jos se kuuluu valittuun asemaan.
        const unit = station && station.units.includes(st.defaultUnit) ? st.defaultUnit : "";
        updateSettings({ defaultStation: b.dataset.st, defaultUnit: unit });
        refresh();
      };
    });
    body.querySelectorAll("#sp-units button").forEach((b) => {
      b.onclick = () => {
        const lvl = unitLevel(b.dataset.u);
        updateSettings({ defaultUnit: b.dataset.u, ...(lvl !== null ? { defaultHt: lvl } : {}) });
        refresh();
      };
    });
    document.getElementById("sp-clear").onclick = () => {
      updateSettings({ defaultStation: "", defaultUnit: "" });
      refresh();
    };
  };
  wire();
}

// iOS: kun näppäimistö sulkeutuu, dokumentin vieritys voi jäädä siirtyneeksi ja
// kiinteät palkit leijumaan. Dokumentti ei sovelluskuoressa vieri koskaan, joten
// sen vierityksen voi aina palauttaa nollaan – mutta vasta kun mikään kenttä
// ei ole enää aktiivinen, ettei kirjoitettava kenttä jää näppäimistön alle.
function resetDocumentScroll() {
  const active = document.activeElement;
  if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
  if (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) {
    window.scrollTo(0, 0);
    document.body.scrollTop = 0;
  }
}
document.addEventListener("focusout", () => setTimeout(resetDocumentScroll, 120));
window.visualViewport?.addEventListener("resize", () => {
  if (window.visualViewport.height > window.innerHeight * 0.85) resetDocumentScroll();
});

// ---------- Käynnistys ----------
// Pakotetun uudelleenasennuksen kertakäyttöinen parametri on tehnyt tehtävänsä
// heti kun sivu on latautunut – siivotaan se pois osoiteriviltä.
if (location.search.includes("reinstall=")) {
  history.replaceState(null, "", location.pathname + location.hash);
}
document.querySelectorAll(".tabbar [data-icon]").forEach((el) => { el.innerHTML = TAB_ICONS[el.dataset.icon] || ""; });
document.getElementById("stationChip").onclick = (e) => { e.preventDefault(); openStationPicker(); };
// Kertakorjaus: HE1252 toimii Suutarilan sivuasemalla, mutta vanhat vuorot
// kirjattiin Malmille, kun asemalista vielä niin väitti. Ajetaan kerran
// (lippu asetuksissa), jottei myöhempi tietoinen Malmi + HE1252 -valinta muutu.
function migrateHE1252ToSuutarila() {
  const st = getSettings();
  if (st.migratedHE1252) return 0;
  const isOldMalmi = (station, unit) =>
    (unit || "").trim().toUpperCase() === "HE1252" && findStation(station)?.code === "AS.50";
  let moved = 0;
  for (const s of getShifts()) {
    if (isOldMalmi(s.station, s.unit)) {
      updateShift(s.id, { station: "Suutarila (AS.51)" });
      moved++;
    }
  }
  const patch = { migratedHE1252: true };
  if (isOldMalmi(st.defaultStation, st.defaultUnit)) patch.defaultStation = "Suutarila (AS.51)";
  updateSettings(patch);
  return moved;
}
const movedToSuutarila = migrateHE1252ToSuutarila();

applyTheme(getSettings().theme);
applyAccent();
window.addEventListener("hashchange", route);
route();
if (movedToSuutarila) toast(`${movedToSuutarila} HE1252-vuoroa siirretty Malmilta Suutarilaan`, { ms: 6000 });

// Service worker + päivitysbanneri: uusi versio ei enää vaadi hard-refreshiä,
// vaan sovellus tarjoaa "Päivitä"-napin kun uusi versio on ladattu taustalla.
// Rekisteröinti talteen, jotta asetusten "Tarkista päivitykset" pääsee siihen käsiksi.
let swReg = null;
if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("./sw.js");
      swReg = reg;
      const offerUpdate = (worker) => {
        showUpdateBanner(() => worker.postMessage("SKIP_WAITING"));
      };
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener("statechange", () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) offerUpdate(w);
        });
      });
      // Uudelleenlataus vain kun vanha versio vaihtuu uuteen. Ensiasennuksessa
      // clients.claim() laukaisee myös controllerchange-tapahtuman, mutta silloin
      // sivu on jo uusinta versiota eikä turha lataus saa keskeyttää käyttäjää.
      const hadController = !!navigator.serviceWorker.controller;
      let reloading = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (reloading || !hadController) return;
        reloading = true;
        location.reload();
      });
    } catch { /* offline tai estetty – sovellus toimii silti */ }
  });
}
// Asetuksista käynnistetty päivityshaku. Selain tarkistaa sw.js:n normaalisti vain
// silloin tällöin, joten kotivalikkoon lisätty sovellus voi jäädä vanhaan versioon.
async function checkForUpdate(btn, status) {
  const say = (msg) => { if (status) status.textContent = msg; };
  if (!("serviceWorker" in navigator)) {
    say("Selain ei tue automaattista päivitystä. Sulje sovellus kokonaan ja avaa se uudelleen.");
    return;
  }
  if (navigator.onLine === false) {
    say("Ei verkkoyhteyttä – yritä uudelleen kun olet verkossa.");
    return;
  }
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Tarkistetaan…";
  say("");
  try {
    const reg = swReg || (await navigator.serviceWorker.getRegistration());
    if (!reg) {
      say("Päivitystä ei voitu tarkistaa. Sulje sovellus ja avaa se uudelleen.");
      return;
    }
    await reg.update();
    const waiting = await waitForInstalled(reg);
    if (waiting) {
      btn.textContent = "Päivitetään…";
      say("Uusi versio ladattu – sovellus käynnistyy uudelleen hetken kuluttua.");
      // controllerchange-kuuntelija lataa sivun, kun uusi worker ottaa ohjat.
      waiting.postMessage("SKIP_WAITING");
      return;
    }
    say(`Käytössä on jo uusin versio (${APP_VERSION}).`);
  } catch {
    say("Päivityksen tarkistus epäonnistui. Yritä myöhemmin uudelleen.");
  } finally {
    if (btn.textContent !== "Päivitetään…") {
      btn.disabled = false;
      btn.textContent = label;
    }
  }
}

// reg.update() palaa jo ennen kuin uusi worker on ehtinyt asentua, joten odotetaan
// asennuksen valmistumista (enintään 15 s) ennen kuin todetaan "ei päivitystä".
function waitForInstalled(reg, timeoutMs = 15000) {
  if (reg.waiting) return Promise.resolve(reg.waiting);
  const w = reg.installing;
  if (!w) return Promise.resolve(null);
  return new Promise((resolve) => {
    const done = (v) => { clearTimeout(timer); resolve(v); };
    const timer = setTimeout(() => resolve(reg.waiting || null), timeoutMs);
    w.addEventListener("statechange", () => {
      if (w.state === "installed") done(reg.waiting || w);
      else if (w.state === "redundant") done(null);
    });
  });
}

// Pakotettu uudelleenasennus. iOS:n kotivalikkosovellus pitää vanhaa versiota
// sitkeästi: pelkkä registration.update() ei aina pure, koska myös selaimen oma
// HTTP-välimuisti palauttaa vanhan sw.js:n. Tämä purkaa koko asennuksen –
// service worker pois, välimuistit tyhjiksi – ja lataa sovelluksen uudelleen.
// localStorageen ei kosketa, joten kirjaukset säilyvät.
async function forceReinstall(btn, status) {
  const say = (msg) => { if (status) status.textContent = msg; };
  if (navigator.onLine === false) {
    // Ilman verkkoa tyhjennetty välimuisti jättäisi sovelluksen avautumattomaksi.
    say("Ei verkkoyhteyttä. Pakotettu uudelleenasennus lataa kaikki tiedostot uudelleen, joten se vaatii verkon.");
    return;
  }
  const ok = confirm(
    "Asennetaanko sovellus uudelleen?\n\n" +
    "Välimuisti tyhjennetään ja kaikki tiedostot ladataan uudelleen. " +
    "Kirjauksesi (vuorot, keikat, asetukset) säilyvät.\n\n" +
    "Vaatii verkkoyhteyden, äläkä sulje sovellusta latauksen aikana."
  );
  if (!ok) return;
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Asennetaan…";
  say("Poistetaan vanha asennus…");
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if (window.caches) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    say("Ladataan uusin versio…");
    // Kertakäyttöinen kyselyparametri ohittaa iOS:n oman HTTP-välimuistin,
    // joka muuten tarjoaisi saman vanhan tiedoston uudelleen.
    const base = location.href.split("#")[0].split("?")[0];
    location.replace(`${base}?reinstall=${Date.now()}${location.hash}`);
  } catch (e) {
    console.error("Uudelleenasennus epäonnistui", e);
    btn.disabled = false;
    btn.textContent = label;
    say("Uudelleenasennus epäonnistui. Sulje sovellus kokonaan ja avaa se uudelleen.");
  }
}

function showUpdateBanner(onUpdate) {
  if (document.querySelector(".update-banner")) return;
  const b = document.createElement("div");
  b.className = "update-banner";
  b.innerHTML = `<span>Uusi versio saatavilla</span><button class="btn-sm" id="ub-go">Päivitä</button><button class="ub-x" aria-label="Sulje">×</button>`;
  document.body.appendChild(b);
  b.querySelector("#ub-go").onclick = () => { b.querySelector("#ub-go").textContent = "Päivitetään…"; onUpdate(); };
  b.querySelector(".ub-x").onclick = () => b.remove();
}
