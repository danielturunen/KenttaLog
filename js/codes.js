// Ensihoidon tehtäväkoodit (lähde: EH-Info / ehinfo.fi)
// Ryhmitelty johtovastuun ja tehtäväluokan mukaan.

export const CODE_GROUPS = [
  {
    id: "eh",
    label: "Ensihoidon tehtäväluokat ja -koodit",
    lead: "Ensihoito",
    color: "#1f9d57",
    categories: [
      {
        title: "Peruselintoiminnan häiriö",
        codes: [
          ["700", "Eloton"],
          ["701", "Elvytys"],
          ["702", "Tajuttomuus"],
          ["703", "Hengitysvaikeus"],
          ["704", "Rintakipu"],
          ["705", "Rytmihäiriö"],
          ["706", "Aivoverenkiertohäiriö"],
          ["707", "Ensihoitopalveluun kuuluva hoitolaitossiirto"],
        ],
      },
      {
        title: "Hapenpuute",
        codes: [
          ["711", "Ilmatie-este"],
          ["713", "Hirttäytyminen, kuristuminen"],
          ["714", "Hukkuminen"],
        ],
      },
      {
        title: "Vamma (muu mekaaninen)",
        codes: [
          ["741", "Putoaminen"],
          ["744", "Haava"],
          ["745", "Kaatuminen"],
          ["746", "Isku"],
          ["747", "Puristuminen / muu vamma"],
        ],
      },
      {
        title: "Onnettomuus (ei mekaaninen)",
        codes: [
          ["751", "Kaasumyrkytys"],
          ["752", "Myrkytys"],
          ["753", "Sähköisku"],
          ["754", "Palovamma"],
          ["755", "Ylilämpöisyys"],
          ["756", "Paleltuminen, alilämpöisyys"],
        ],
      },
      {
        title: "Verenvuoto (ilman vammaa)",
        codes: [
          ["761", "Suusta"],
          ["762", "Gynekologinen / urologinen"],
          ["763", "Korva / nenä"],
          ["764", "Sääri / muu"],
        ],
      },
      {
        title: "Sairaus (liittyy löydös)",
        codes: [
          ["770", "Epäselvä sairauskohtaus"],
          ["771", "Sokeritasapainon häiriö"],
          ["772", "Kouristelu"],
          ["773", "Yliherkkyysreaktio"],
          ["774", "Muu sairastuminen"],
          ["775", "Oksentelu / ripuli / virtsavaiva"],
        ],
      },
      {
        title: "Sairaus (ilmenee oireena)",
        codes: [
          ["781", "Vatsakipu"],
          ["782", "Pää- / niskakipu"],
          ["783", "Selkä- / lonkkakipu"],
          ["784", "Raajakipu"],
          ["785", "Mielenterveysongelma"],
          ["786", "Vartalokipu"],
        ],
      },
      {
        title: "Sairaankuljetustehtävä",
        codes: [
          ["790", "Hälytys puhelun aikana"],
          ["791", "Synnytys"],
          ["792", "Varallaolo, valmiussiirto"],
          ["793", "Hoitolaitossiirto"],
          ["794", "Muu sairaankuljetus- / aikatilaustehtävä"],
          ["796", "Monipotilastilanne / suuronnettomuus"],
        ],
      },
    ],
  },
  {
    id: "x",
    label: "X-koodit (ei kuljetusta)",
    lead: "Ensihoito",
    color: "#8a8f98",
    categories: [
      {
        title: "X, ei kuljetusta",
        codes: [
          ["X-0", "Tehtävän suorittaminen estyy"],
          ["X-1", "Potilas kuollut"],
          ["X-2", "Terveydentila määritelty, ohjattu poliisin suojaan"],
          ["X-3", "Pyydetty kohteeseen muuta apua"],
          ["X-4", "Muu kuljetus"],
          ["X-5", "Terveydentila määritelty, ei tarvetta ensihoidolle"],
          ["X-6", "Potilas kieltäytyy"],
          ["X-7", "Potilasta ei löydy"],
          ["X-8", "Potilas hoidettu kohteessa"],
          ["X-9", "Tehtävän peruutus"],
        ],
      },
    ],
  },
  {
    id: "pel",
    label: "Pelastusjohtoiset tehtäväluokat ja -koodit",
    lead: "Pelastus",
    color: "#e0563b",
    // Lähteet: EH-Info (ehinfo.fi); ristiintarkistettu kahdesta hälytyskoodien
    // jäsennysprojektista (VPKApuri 2022, mepealert 2024). Mukana vain koodit,
    // joista lähteet ovat yhtä mieltä.
    categories: [
      {
        title: "Ilmoitinlaitehälytys",
        codes: [
          ["103", "Automaattinen palohälytys"],
          ["104", "Säteilyhälytys"],
          ["105", "Hissihälytys"],
          ["106", "Laitevika"],
          ["107", "Yhteysvika"],
          ["108", "Huolto"],
        ],
      },
      {
        title: "Tieliikenneonnettomuus",
        codes: [
          ["200", "Muu tai onnettomuuden uhka"],
          ["201", "Peltikolari, suistuminen"],
          ["202", "Pieni"],
          ["203", "Keskisuuri"],
          ["204", "Suuri"],
          ["205", "Eläin osallisena"],
          ["206", "Maan alla, pieni"],
          ["207", "Maan alla, keskisuuri"],
          ["208", "Maan alla, suuri"],
        ],
      },
      {
        title: "Raideliikenneonnettomuus",
        codes: [
          ["210", "Muu"],
          ["211", "Peltikolari"],
          ["212", "Pieni"],
          ["213", "Keskisuuri"],
          ["214", "Suuri"],
          ["215", "Eläin osallisena"],
          ["216", "Maan alla, pieni"],
          ["217", "Maan alla, keskisuuri"],
          ["218", "Maan alla, suuri"],
        ],
      },
      {
        title: "Vesiliikenneonnettomuus",
        codes: [
          ["220", "Muu"],
          ["221", "Pieni"],
          ["222", "Keskisuuri"],
          ["223", "Suuri"],
        ],
      },
      {
        title: "Ilma- ja maastoliikenne",
        codes: [
          ["231", "Ilmaliikenneonnettomuus: pieni"],
          ["232", "Ilmaliikenneonnettomuus: keskisuuri"],
          ["233", "Ilmaliikenneonnettomuus: suuri"],
          ["234", "Ilmaliikenneonnettomuuden vaara: pieni"],
          ["235", "Ilmaliikenneonnettomuuden vaara: keskisuuri"],
          ["236", "Ilmaliikenneonnettomuuden vaara: suuri"],
          ["271", "Maastoliikenneonnettomuus"],
        ],
      },
      {
        title: "Rakennuspalo",
        codes: [
          ["401", "Rakennuspalo: pieni"],
          ["402", "Rakennuspalo: keskisuuri"],
          ["403", "Rakennuspalo: suuri"],
          ["404", "Rakennuspalo maan alla: pieni"],
          ["405", "Rakennuspalo maan alla: keskisuuri"],
          ["406", "Rakennuspalo maan alla: suuri"],
        ],
      },
      {
        title: "Liikennevälinepalo",
        codes: [
          ["411", "Liikennevälinepalo: pieni"],
          ["412", "Liikennevälinepalo: keskisuuri"],
          ["413", "Liikennevälinepalo: suuri"],
          ["414", "Liikennevälinepalo maan alla: pieni"],
          ["415", "Liikennevälinepalo maan alla: keskisuuri"],
          ["416", "Liikennevälinepalo maan alla: suuri"],
        ],
      },
      {
        title: "Maastopalo",
        codes: [
          ["420", "Savuhavainto, tarkistustehtävä"],
          ["421", "Maastopalo: pieni"],
          ["422", "Maastopalo: keskisuuri"],
          ["423", "Maastopalo: suuri"],
          ["424", "Turvetuotantoaluepalo: pieni"],
          ["425", "Turvetuotantoaluepalo: keskisuuri"],
          ["426", "Turvetuotantoaluepalo: suuri"],
        ],
      },
      {
        title: "Muu tulipalo",
        codes: [
          ["431", "Tulipalo, muu: pieni"],
          ["432", "Tulipalo, muu: keskisuuri"],
          ["433", "Tulipalo, muu: suuri"],
          ["434", "Tulipalo, muu, maan alla: pieni"],
          ["435", "Tulipalo, muu, maan alla: keskisuuri"],
          ["436", "Tulipalo, muu, maan alla: suuri"],
        ],
      },
      {
        title: "Räjähdys, sortuma, vaarallinen aine",
        codes: [
          ["441", "Räjähdys tai sortuma: pieni"],
          ["442", "Räjähdys tai sortuma: keskisuuri"],
          ["443", "Räjähdys tai sortuma: suuri"],
          ["444", "Räjähdys- tai sortumavaara"],
          ["451", "Vaarallisen aineen onnettomuus: pieni"],
          ["452", "Vaarallisen aineen onnettomuus: keskisuuri"],
          ["453", "Vaarallisen aineen onnettomuus: suuri"],
          ["455", "Vaarallisen aineen onnettomuusvaara"],
        ],
      },
      {
        title: "Vahingontorjunta ja ympäristö",
        codes: [
          ["461", "Vahingontorjunta: pieni"],
          ["462", "Vahingontorjunta: keskisuuri"],
          ["463", "Vahingontorjunta: suuri"],
          ["471", "Öljyvahinko tai ympäristöonnettomuus maalla: pieni"],
          ["472", "Öljyvahinko tai ympäristöonnettomuus maalla: keskisuuri"],
          ["473", "Öljyvahinko tai ympäristöonnettomuus maalla: suuri"],
          ["474", "Öljyvahinko tai ympäristöonnettomuus vesistössä: pieni"],
          ["475", "Öljyvahinko tai ympäristöonnettomuus vesistössä: keskisuuri"],
          ["476", "Öljyvahinko tai ympäristöonnettomuus vesistössä: suuri"],
          ["477", "Öljyvahingon tai ympäristöonnettomuuden vaara"],
        ],
      },
      {
        title: "Ihmisen pelastaminen",
        codes: [
          ["480", "Ihmisen pelastaminen: muu"],
          ["481", "Etsintä"],
          ["482", "Avunanto"],
          ["483", "Ihmisen pelastaminen vedestä"],
          ["484", "Pintapelastus"],
          ["485", "Ihmisen pelastaminen maastosta"],
          ["486", "Ihmisen pelastaminen puristuksista"],
          ["487", "Ihmisen pelastaminen ylhäältä tai alhaalta"],
        ],
      },
      {
        title: "Muu onnettomuus",
        codes: [
          ["490", "Onnettomuustilanne maan päällä, epäselvä"],
          ["491", "Onnettomuus maan alla: pieni"],
          ["492", "Onnettomuus maan alla: keskisuuri"],
          ["493", "Onnettomuus maan alla: suuri"],
        ],
      },
      {
        title: "Avunanto ja eläintehtävät",
        codes: [
          ["550", "Avunanto: muu"],
          ["551", "Virka-apu toiselle viranomaiselle"],
          ["553", "Uhka- tai varuillaolotehtävä"],
          ["554", "Tarkistus- tai varmistustehtävä"],
          ["580", "Eläintehtävä: muu"],
          ["581", "Eläimen pelastaminen"],
        ],
      },
    ],
  },
  {
    id: "pol",
    label: "Poliisijohtoiset tehtäväkoodit",
    lead: "Poliisi",
    color: "#2b6cd4",
    categories: [
      {
        title: "Pahoinpitely, tappelu",
        codes: [
          ["031", "Ampuminen"],
          ["032", "Puukotus"],
          ["033", "Potkiminen, hakkaaminen"],
          ["034", "Tekotapa epäselvä"],
        ],
      },
    ],
  },
];

// Litistetty hakurakenne: koodi -> { code, name, group, lead, category, color }
export const CODE_MAP = (() => {
  const map = new Map();
  for (const g of CODE_GROUPS) {
    for (const c of g.categories) {
      for (const [code, name] of c.codes) {
        map.set(code, {
          code,
          name,
          group: g.label,
          groupId: g.id,
          lead: g.lead,
          category: c.title,
          color: g.color,
        });
      }
    }
  }
  return map;
})();

export const ALL_CODES = [...CODE_MAP.values()];

export function lookupCode(code) {
  return CODE_MAP.get(code) || null;
}

// Hälytysasteet
export const URGENCY = {
  A: { label: "A", desc: "Korkein riski – välitön hengenvaara", color: "#d6332e" },
  B: { label: "B", desc: "Todennäköisesti korkeariskinen", color: "#e07a1f" },
  C: { label: "C", desc: "Peruselintoiminnot vakaat, tarkistettava", color: "#e0b21f" },
  D: { label: "D", desc: "Kiireetön", color: "#2f9e44" },
};

// X-koodien tarkenteet (alakoodit). Lähde: EH-Info (ehinfo.fi).
export const X_SUBCODES = {
  "X-0": [
    ["X-01", "Tekninen este"],
    ["X-02", "Sääeste"],
    ["X-03", "Ei helikopteria käytettävissä"],
    ["X-04", "Ei soveltuvaa laskupaikkaa helikopterille"],
    ["X-05", "Tehtävä maayksikölle"],
    ["X-06", "Lentohenkilöstön työajan ylitys"],
  ],
  "X-1": [
    ["X-11", "Potilas menehtynyt, ei aktiivisia hoitotoimia"],
    ["X-12", "Potilas menehtynyt hoitotoimista huolimatta"],
  ],
  "X-2": [
    ["X-21", "Terveydentila määritetty, ohjattu poliisin suojaan"],
  ],
  "X-3": [
    ["X-31", "Pyydetty kohteeseen muuta apua"],
  ],
  "X-4": [
    ["X-41", "Kuljetus toisella ensihoitoyksiköllä"],
    ["X-42", "Kuljetus toisella ensihoitoyksiköllä, ensihoitaja tai kenttäjohtaja saattaa"],
    ["X-43", "Kuljetus toisella ensihoitoyksiköllä, ensihoitolääkäri saattaa"],
    ["X-44", "Ohjataan jatkohoitoon muulla kyydillä"],
    ["X-45", "Hoidon tarpeen arviointi tehty etänä, ohjataan hoitoon muulla kyydillä"],
  ],
  "X-5": [
    ["X-51", "Ei tarvetta, terveydentila määritetty"],
    ["X-52", "Etäyhteydellä tehdyn hoidontarpeen arvion perusteella ei tarvetta ensihoitoon tai hoitotoimenpiteisiin"],
  ],
  "X-6": [
    ["X-61", "Potilas kieltäytyi hoitotoimista ja kuljetuksesta"],
    ["X-62", "Potilas kieltäytyi kuljetuksesta"],
  ],
  "X-7": [
    ["X-71", "Ei potilasta tai potilasta ei löydy"],
  ],
  "X-8": [
    ["X-81", "Potilas hoidettu kohteessa pysyväisohjeeseen tai lääkärin konsultaatioon perustuen"],
    ["X-82", "Potilas hoidettu kohteessa"],
  ],
  "X-9": [
    ["X-91", "Tehtävän peruutus hätäkeskuksen antaman lisätiedon perusteella"],
    ["X-92", "Tehtävän peruutus muun lisätiedon perusteella"],
    ["X-93", "Tehtävän peruutus kohteessa olevan yksikön toimesta"],
    ["X-94", "Tehtävän peruutus ensihoidon kenttäjohdon / tilannekeskuksen toimesta"],
    ["X-95", "Ei lääkäriyksikön tarvetta"],
    ["X-96", "Tehtävä ohjattu paremmin soveltuvalle lääkäriyksikölle"],
    ["X-97", "Tehtävän peruutus sijainnin vuoksi"],
  ],
};

// Tarkenne (esim. "X-41") -> kuvaus.
export const X_SUB_MAP = (() => {
  const m = new Map();
  for (const subs of Object.values(X_SUBCODES)) for (const [code, name] of subs) m.set(code, name);
  return m;
})();

// Edistyneet / huomionarvoiset toimenpiteet ja tilanteet, joita voi merkitä keikkaan.
// EI perusasioita (EKG, i.v.-yhteys, monitorointi, vitaalit, auskultaatio, happihoito).
// Lähteet: ensihoito-online.fi, ehinfo.fi, Duodecim (ks. README).
export const PROCEDURES = [
  // Ilmatie & hengitys
  "Maskiventilaatio",
  "Intubaatio",
  "Supraglottinen ilmatie (i-gel)",
  "Krikotyreotomia (hätäilmatie)",
  "Neulatorakosenteesi",
  "CPAP",
  "NIV (non-invasiivinen ventilaatio)",
  // Verenkierto & elvytys
  "Elvytys",
  "Mekaaninen paineluelvytin (LUCAS)",
  "Kardioversio",
  "Transkutaaninen tahdistus",
  "Luuydinyhteys (i.o.)",
  "Vasoaktiivinen lääkeinfuusio",
  "Elvytyksen lopetus / kuolleen toteaminen",
  // Trauma
  "PTT-trauma",
  "Kiristysside (tourniquet)",
  "Painepakkaus / hemostaattinen sidos",
  "Lantion tukivyö",
  "Vetolasta",
  "Murtuman / nivelen reponointi",
  // Lääkkeellinen & muu
  "Lääkeavusteinen rauhoittaminen",
  "Liuotushoito (trombolyysi)",
  "Hätäverensiirto",
  // Operatiivinen
  "Synnytys",
  "Monipotilastilanne",
  "Hätäsiirto",
];
