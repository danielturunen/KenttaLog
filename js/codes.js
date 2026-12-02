// Hätäkeskuksen tehtäväkoodit. Ensihoito ja X-koodit: EH-Info (ehinfo.fi, verkkotunnus
// on sittemmin vaihtanut omistajaa). Pelastuksen ja poliisin lähteet ryhmien kohdalla.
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
    // Lähteet: Wikipedia "Luettelo hätäkeskuksen tehtäväluokista" (pelastus-
    // osio, lähteenä ensihoito-online.fi, luettu 26.5.2026; sivuversio
    // 27.11.2026), ristiintarkistettu hälytyskoodien jäsennysprojekteista
    // VPKApuri (2022) ja mepealert (2024). 491 vain VPKApurissa; 492–493
    // aiemmasta EH-Info-listasta.
    note: "Lähde: Hätäkeskuksen tehtäväluokat (ensihoito-online.fi 5/2026 Wikipedian kautta), ristiintarkistettu.",
    categories: [
      {
        title: "Valmius ja H-tehtävät",
        codes: [
          ["H351", "Asemavalmius"],
          ["H352", "Valmiussiirto"],
          ["H36", "Tiedoksianto pelastustoimelle (jos ei muuta sopivaa koodia)"],
          ["H371", "Palo- tai tähystyslento"],
        ],
      },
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
          ["205", "Eläin osallisena (ei henkilövahinkoja)"],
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
          ["420", "Savuhavainto, tarkastustehtävä"],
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
          ["456", "Ydinvoimalaitos: varautumistilanne"],
          ["457", "Ydinvoimalaitos: laitoshätätilanne"],
          ["458", "Ydinvoimalaitos: yleishätätilanne"],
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
          ["49", "Onnettomuustilanne: muu"],
          ["490", "Onnettomuustilanne maan päällä (epäselvä, koodi tarkentuu)"],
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
          ["552", "Avunanto: tarkistus tms. tehtävä"],
          ["553", "Uhka- tai varuillaolotehtävä"],
          ["554", "Tarkistus- tai varmistustehtävä"],
          ["580", "Eläintehtävä: muu"],
          ["581", "Eläimen pelastaminen"],
        ],
      },
      {
        title: "Poikkeusolot",
        codes: [
          ["901", "Pelastustoimi poikkeusoloissa"],
        ],
      },
    ],
  },
  {
    id: "pol",
    label: "Poliisijohtoiset tehtäväkoodit",
    lead: "Poliisi",
    color: "#2b6cd4",
    // Lähde: Wikipedia "Luettelo hätäkeskuksen tehtäväluokista", poliisiosio
    // (sivuversio 27.11.2026). Artikkeli on merkitty lähteettömäksi ja perustuu
    // vuoden 2004 luokitukseen (Arvola: 112 hätäkeskuslaitoksen tehtäväluokat),
    // joten ajantasaisuus on varmistamatta. Pois jätetty:
    //  - 20–23 ja 40–49 (onnettomuus- ja palokoodit): nykyinen pelastuksen
    //    luokitus on korvannut ne, ja osalla sama numero tarkoittaa eri asiaa.
    //  - 55x ja 580–581: samat kuin pelastuksen koodit.
    //  - 70–93: kuittauskoodit (tehtävän lopputulos, ei tehtävä); 70–73
    //    törmäisivät lisäksi ensihoidon koodeihin 700–714.
    note: "Lähde: Wikipedia, perustuu vuoden 2004 luokitukseen. Ajantasaisuutta ei ole voitu varmistaa.",
    categories: [
      {
        title: "Henkirikos",
        codes: [
          ["01", "Henkirikos (murha, tappo)"],
          ["012", "Joukkosurma"],
        ],
      },
      {
        title: "Ryöstö",
        codes: [
          ["021", "Ryöstö: henkilöön kohdistunut"],
          ["022", "Ryöstö: rahalaitos tai kuljetus"],
          ["023", "Ryöstö: liike, kioski tms."],
        ],
      },
      {
        title: "Pahoinpitely, tappelu",
        codes: [
          ["031", "Ampuminen"],
          ["032", "Puukotus"],
          ["033", "Potkiminen, hakkaaminen"],
          ["034", "Tekotapa epäselvä"],
        ],
      },
      {
        title: "Siveellisyysrikos",
        codes: [
          ["040", "Muu siveellisyysrikos"],
          ["041", "Itsensäpaljastaja"],
          ["042", "Lapsen seksuaalinen riisto"],
          ["043", "Aikuisen väkisinmakaaminen"],
        ],
      },
      {
        title: "Pommiuhkaus",
        codes: [
          ["050", "Pommiuhkaus: muu"],
          ["051", "Pommiuhkaus: julkinen laitos tai diplomaattisuojaa nauttiva"],
          ["052", "Pommiuhkaus: kulkuneuvo"],
        ],
      },
      {
        title: "Viranomainen uhattuna",
        codes: [
          ["06", "Viranomainen uhattuna"],
          ["066", "Viranomainen uhattuna: hätäkutsu Virve-radiolla"],
        ],
      },
      {
        title: "Huumerikos",
        codes: [
          ["07", "Huumerikos"],
        ],
      },
      {
        title: "Kaappaustilanne",
        codes: [
          ["080", "Kaappaustilanne: muu kaappaus"],
          ["081", "Kaappaustilanne: henkilön kaappaus"],
          ["082", "Kaappaustilanne: ilma-aluskaappaus"],
          ["083", "Kaappaustilanne: muun ajoneuvon kaappaus"],
        ],
      },
      {
        title: "Muu hengen ja terveyden suoja",
        codes: [
          ["09", "Muu hengen ja terveyden suojaan kohdistuva tehtävä"],
        ],
      },
      {
        title: "Hälytys hälytyslaitteesta",
        codes: [
          ["101", "Hälytys hälytyslaitteesta"],
          ["102", "Hälytyslaitteen huolto"],
        ],
      },
      {
        title: "Murto",
        codes: [
          ["110", "Murto: muu kohde"],
          ["111", "Murto: asuntomurto"],
          ["112", "Murto: kellarimurto"],
          ["113", "Murto: liike, toimisto, varasto, kioski tms."],
        ],
      },
      {
        title: "Varkaus, vahingonteko, petos",
        codes: [
          ["12", "Varkaus"],
          ["13", "Myymälävarkaus"],
          ["14", "Moottoriajoneuvovarkaus, luvaton käyttöönotto"],
          ["15", "Vahingonteko, ilkivalta"],
          ["16", "Petos"],
          ["19", "Muu omaisuuden suojaan kohdistuva tehtävä"],
        ],
      },
      {
        title: "Erehdyttäminen",
        codes: [
          ["170", "Erehdyttäminen: muu"],
          ["171", "Erehdyttäminen: viranomaisen erehdyttäminen"],
          ["172", "Erehdyttäminen: järjestysmiehen tms. erehdyttäminen"],
        ],
      },
      {
        title: "Liikennejuopumus ja liikenne",
        codes: [
          ["24", "Liikennejuopumus (rattijuoppo)"],
          ["241", "Liikennejuopumus, epäilty"],
          ["25", "Liikenteen ohjaus tai järjestely"],
          ["26", "Virheellinen pysäköinti"],
          ["29", "Muu liikenteestä johtuva tehtävä"],
          ["291", "Takaa-ajo"],
        ],
      },
      {
        title: "Maasto- ja vesiliikenne",
        codes: [
          ["272", "Maastoliikenne: muu maastotehtävä"],
          ["280", "Vesiliikenne: muu"],
          ["281", "Vesiliikenne: vaaran tai haitan aiheuttaminen"],
          ["282", "Vesiliikenne: vesikulkuneuvon häiritsevä käyttö"],
          ["283", "Vesiliikenne: vaarallinen esine"],
        ],
      },
      {
        title: "Sairaskohtaus (vanha luokitus)",
        codes: [
          ["300", "Muu sairaskohtaus"],
          ["301", "Verenvuoto suusta, nenästä tai korvasta"],
          ["302", "Verenvuoto emättimestä tai peräaukosta"],
          ["303", "Muu verenvuoto (esim. säärihaava)"],
          ["304", "Sokeritautiin liittyvä hidas tajunnantason aleneminen"],
          ["305", "Kouristelu ja/tai sen jälkeinen tajunnantason aleneminen"],
          ["306", "Mahakipu"],
          ["307", "Pää- tai niskakipu"],
          ["308", "Pahoinvointi, oksentelu, ripuli tms."],
          ["309", "Ohimennyt kohtaus, halvaus, pyörtyminen, heikentynyt yleistila tms."],
        ],
      },
      {
        title: "Tapaturma (vanha luokitus)",
        codes: [
          ["310", "Muu tapaturma tai onnettomuus"],
          ["311", "Putoaminen, iskeytyminen kovalle alustalle"],
          ["312", "Puristuksiin tai alle jääminen"],
          ["313", "Isku, kaatuminen, kieriminen, vääntyminen"],
          ["314", "Kaasumyrkytys"],
          ["315", "Muu myrkytys, lääkkeiden yliannostus"],
          ["316", "Palaminen, ylilämpöisyys tai paleltuma, alilämpöisyys"],
          ["317", "Säteilyn tai syövyttävän aineen aiheuttama palo- tai paleltumavamma"],
          ["318", "Sähköisku"],
          ["319", "Eläimen pisto tai purema"],
        ],
      },
      {
        title: "Hätätilapotilas (vanha luokitus)",
        codes: [
          ["320", "Muu hätätila"],
          ["321", "Elottomuus"],
          ["322", "Tajuttomuus"],
          ["323", "Rintakipu, hengitysvaikeus"],
          ["324", "Epäselvä sydänoire (esim. kivuton rytmihäiriö)"],
          ["325", "Ilmatie-este (esim. vieras esine, kurkun tulehdus)"],
          ["326", "Kuristuminen, hirttäytyminen"],
          ["327", "Hukkuminen"],
          ["328", "Yliherkkyysreaktio"],
          ["329", "Synnytys"],
        ],
      },
      {
        title: "Mielenterveys, päihteet, häiriökäyttäytyminen",
        codes: [
          ["33", "Mielisairas"],
          ["34", "Päihtynyt henkilö"],
          ["35", "Häiriökäyttäytyminen"],
        ],
      },
      {
        title: "Kotihälytys",
        codes: [
          ["360", "Kotihälytys: muu syy"],
          ["361", "Kotihälytys: perheväkivalta"],
          ["362", "Kotihälytys: päihtynyt häiriöksi"],
          ["363", "Kotihälytys: häiritsevä meteli tms."],
        ],
      },
      {
        title: "Kuollut henkilö",
        codes: [
          ["37", "Kuollut henkilö"],
        ],
      },
      {
        title: "Kadonnut tai hoidosta karannut henkilö",
        codes: [
          ["380", "Kadonnut tai karannut: muu syy"],
          ["381", "Kadonnut tai karannut: lapsi tai nuori"],
          ["382", "Kadonnut tai karannut: vanhus tai kehitysvammainen"],
          ["383", "Kadonnut tai karannut: otettu huostaan, muistamaton tms."],
          ["384", "Kadonnut tai karannut: luvatta poistunut"],
          ["386", "Kadonnut tai karannut: maastoon tai taajamaan eksynyt"],
        ],
      },
      {
        title: "Muu yksilön suojaan kohdistuva tehtävä",
        codes: [
          ["390", "Muu pelastustehtävä"],
          ["391", "Ihmisen pelastaminen vedestä"],
          ["392", "Ihmisen pelastaminen puristuksista"],
          ["393", "Ihmisen pelastaminen ylhäältä tai alhaalta"],
          ["394", "Epäselvä kiireellinen sairaankuljetus, sairaalasiirto"],
          ["395", "Kiireetön sairaankuljetuspyyntö, sairaalasiirto"],
          ["396", "Itsemurhayritys tai -uhka"],
          ["397", "Ilmoitus turvapuhelimesta"],
        ],
      },
      {
        title: "Kuljetustehtävä",
        codes: [
          ["500", "Kuljetustehtävä: muu"],
          ["501", "Kiinniotetun kuljetus"],
          ["502", "Vangin kuljetus"],
          ["503", "Oikeuteen vienti"],
          ["504", "Muu henkilökuljetus"],
          ["505", "Tavarakuljetus"],
        ],
      },
      {
        title: "Henkilöhaku, kotietsintä",
        codes: [
          ["510", "Muu haku, etsintä tms."],
          ["511", "Etsintäkuulutetun haku"],
          ["512", "Nouto kuulusteluun"],
          ["513", "Haasteen tiedoksianto"],
          ["514", "Kotietsintä"],
        ],
      },
      {
        title: "Vartiointi ja saattue",
        codes: [
          ["520", "Vartiointitehtävä: muu"],
          ["521", "Lähetystö- yms. vartiointipalvelu"],
          ["522", "Epäillyn sairaala- tms. vartiointitehtävä"],
          ["530", "Saattuetehtävä: muu turvaamistehtävä"],
          ["531", "Saattuetehtävä: vetotehtävä"],
          ["532", "Saattuetehtävä: reittimiehitys"],
        ],
      },
      {
        title: "Sosiaalitehtävä",
        codes: [
          ["540", "Muu sosiaalitehtävä"],
          ["541", "Perhekriisi: avioero, kasvatusriidat, väsymys perhetilanteeseen"],
          ["542", "Ihmissuhdevaikeudet: yksinäisyys, pelot, ahdistus, avuttomuus tms."],
          ["543", "Henkinen väkivalta"],
          ["544", "Riidat lasten huollosta ja tapaamisesta"],
          ["545", "Hoidon laiminlyönti, heitteillejättö"],
          ["546", "Lapsen tai nuoren erityisvaikeudet"],
          ["547", "Pakolaisuus, turvapaikan haku, äkillinen muutto"],
          ["548", "Asunnon puute: toimeenpantu häätö, yösijan puute"],
          ["549", "Toimeentulovaikeudet, kiireellinen avun tarve, nälkä"],
        ],
      },
      {
        title: "Koirapartio",
        codes: [
          ["560", "Koirapartio: muu etsintätehtävä"],
          ["561", "Koirapartio: kiinniotto"],
          ["562", "Koirapartio: huume-etsintä"],
          ["563", "Koirapartio: tepotehtävä"],
          ["564", "Koirapartio: jäljestys"],
          ["565", "Koirapartio: henkilöetsintä"],
          ["566", "Koirapartio: esine-etsintä"],
          ["567", "Koirapartio: kuolleen etsintä"],
          ["568", "Koirapartio: PR-toiminta"],
        ],
      },
      {
        title: "Yleisötilaisuus",
        codes: [
          ["570", "Yleisötilaisuus: muu"],
          ["571", "Yleisötilaisuus: huvitilaisuus"],
          ["572", "Yleisötilaisuus: urheilutilaisuus"],
          ["573", "Yleisötilaisuus: mielenosoitus"],
        ],
      },
      {
        title: "Eläintehtävä ja muu erityistehtävä",
        codes: [
          ["582", "Eläintehtävä: eläimen kiinniotto"],
          ["583", "Eläintehtävä: eläinrääkkäys"],
          ["590", "Muu erityistehtävä"],
          ["591", "Huoltotehtävä"],
        ],
      },
      {
        title: "Tutkinta",
        codes: [
          ["600", "Tutkinta: muu"],
          ["601", "Tekninen tutkinta"],
          ["602", "Väkivaltarikostutkinta"],
          ["603", "Omaisuusrikostutkinta"],
          ["604", "Huumerikostutkinta"],
          ["605", "Virka-apututkinta"],
        ],
      },
      {
        title: "Järjestyksen valvonta",
        codes: [
          ["610", "Järjestyksen valvonta: muutoin"],
          ["611", "Järjestyksen valvonta: autopartiossa"],
          ["612", "Järjestyksen valvonta: jalkaisin"],
          ["613", "Järjestyksen valvonta: ratsain"],
          ["614", "Järjestyksen valvonta: polkupyörällä"],
        ],
      },
      {
        title: "Liikennevalvonta",
        codes: [
          ["620", "Liikennevalvonta: muu"],
          ["621", "Liikennejuopumusvalvonta"],
          ["622", "Nopeusvalvonta"],
          ["623", "Ajotapavalvonta"],
          ["624", "Kunto, kuormitus, asiakirjat"],
          ["625", "Kevyen liikenteen valvonta"],
          ["626", "Liikennevalovalvonta"],
          ["627", "Risteysajo- ja suojatievalvonta"],
          ["628", "Liikennemerkkivalvonta"],
          ["629", "Turvalaitevalvonta (turvavyöt yms.)"],
        ],
      },
      {
        title: "Maahantulo- ja rajavalvonta",
        codes: [
          ["670", "Maahantulo- ja maastalähtövalvonta: muu ulkomaalaisvalvonta"],
          ["671", "Maahantulovalvonta: raja-alueella"],
          ["672", "Maahantulovalvonta: merialueella"],
          ["673", "Maahantulovalvonta: satama-alueella"],
          ["674", "Maahantulovalvonta: lentoasemalla"],
          ["68", "Rajavartiointi ja valvonta"],
        ],
      },
      {
        title: "Muu valvonta ja ennaltaehkäisevä toiminta",
        codes: [
          ["63", "Vesiliikennevalvonta"],
          ["64", "Maastoliikennevalvonta"],
          ["65", "Esittely-, neuvonta- tai koulutustilaisuus"],
          ["66", "Sidosryhmäyhteistyö"],
          ["690", "Muu valvonta ja ennaltaehkäisevä toiminta"],
          ["691", "Tauolla"],
          ["692", "Rikosilmoituksen teko"],
          ["693", "Kuulustelu"],
          ["694", "Tuomioistuimessa"],
          ["695", "Huollossa"],
          ["696", "Koulutuksessa"],
          ["697", "Sijaisuus"],
          ["698", "Osastolla tms."],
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
