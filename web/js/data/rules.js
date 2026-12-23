// Regeln des Spiels, gebaut aus den Spielzahlen in data/economy.js.
// Diese Datei enthält keine eigenen Zahlen: Jede Zahl, die die Spielregeln (sim.js) brauchen,
// steht in ECONOMY. Hier steht nur, wie aus ECONOMY die Regeln für sim.js werden, dazu ein paar
// feste Begriffe (Ruf geht von 1 bis 5 Anker, Wunsch "strom" erfüllt der Liegeplatz).
import { ECONOMY } from './economy.js';
import { ausbauName } from './kuestennamen.js';

// Feste Begriffe, keine Balancing-Zahlen
const ANKER_MIN = 1;
const ANKER_MAX = 5;

/**
 * Baut aus ECONOMY die Regeln für sim.js. Fehlt ein Wert in E, wirft die Funktion keinen
 * Fehler, sondern die Regel bleibt aus (zum Beispiel keine Warteplätze).
 */
export function rulesFromEconomy(E = ECONOMY) {
  const r = {};
  const z = E.zeit || {};
  r.dayLength = z.tagSekunden;
  r.eveningLength = z.abendSekunden;
  // Ankunftsfenster als Anteile des Tages (0 bis 1) und Schwerpunkt am Nachmittag (0 bis 1)
  r.arrivalFrom = z.ankunftVon ?? 0;
  r.arrivalWindow = z.ankunftBis ?? 1;
  r.departWindow = [z.abreiseVon ?? 0, z.abreiseBis ?? 0];
  r.firstArrivalAt = z.erstesBootNach ?? null;
  // Mindestabstand zwischen zwei Ankünften in Sekunden (kleiner, wenn sonst nicht alle in den Tag passen)
  r.arrivalMinGap = z.ankunftAbstand ?? 0;
  r.arrivalMaxGap = z.ankunftAbstandMax ?? r.arrivalMinGap;
  r.arrivalDenseGap = z.ankunftDichte ?? r.arrivalMinGap;
  r.seasonDays = z.saisonTage;
  r.winterDays = z.winterTage ?? 0;
  // Jahreszeiten (P20, G5): Saisontage je Jahreszeit und ihre Wirkung auf die Ankünfte
  r.seasonParts = Object.entries(z.jahreszeiten || {}).map(([id, [from, to]]) => ({ id, from, to }));
  r.seasonEffects = z.jahreszeitWirkung || {};

  // Hafengeld und Aufenthalt je Klasse
  r.baseFee = {};
  r.feePerMeter = {};
  r.nightsBySize = {};
  for (const [size, k] of Object.entries(E.klassen || {})) {
    r.baseFee[size] = k.grundpreis;
    if (k.proMeter) r.feePerMeter[size] = k.proMeter;
    r.nightsBySize[size] = k.naechte;
  }
  r.nights = [1, 1];   // nur für Bootsarten ohne Klasse in E.klassen
  // Kurzhalt (docs/bootsgeschichten.md 3.2): Anteil der Boote je Stufe ohne Nacht, Liegezeit als
  // Tagesanteil [min, max], Tagesliegegeld als Anteil vom Nachtpreis, spätestens um diesen Tagesanteil weg
  // Bootsgeschichten (web/js/geschichten/regeln.js): Zahlen je Anlass, unverändert durchgereicht
  r.stories = E.geschichten ?? null;
  const kh = E.kurzhalt;
  r.shortStay = kh ? { share: kh.anteil || {}, stay: kh.bleibt || [0.1, 0.3], fee: kh.preis ?? 0.5, latest: kh.spaetestens ?? 0.97, minVisible: kh.sichtbar ?? 0.06, sizes: kh.klassen || null } : null;
  r.wishBonus = E.wunschBonus ?? 0;
  r.sizeByBerths = E.platzMix ?? null;
  // Kassieren: Anteil beim Rundgang und nachts, Vorauszahlung, Trinkgeld für den langen Strich
  const ka = E.kassieren || {};
  r.roundShare = ka.rundgangAnteil ?? 0;
  r.uncollectedShare = r.roundShare;
  r.prepay = ka.vorausNaechte ?? 1;   // höchstens so viele Nächte beim Anlegen auf einmal
  r.strokeTip = ka.strichTrinkgeld
    ? { from: ka.strichTrinkgeld.abMuenzen, perCoin: ka.strichTrinkgeld.jeMuenze, max: ka.strichTrinkgeld.hoechstens }
    : null;
  r.underKeelClearance = E.passregel?.wasserUnterKiel ?? 0;
  // Baggern (P29): Zieltiefe je Größenklasse für ausgebaggerte Stege, nur diese Platzarten, ab dieser Stufe
  r.dredge = E.baggern ? { depth: { ...E.baggern.ziel }, kinds: [...(E.baggern.arten ?? [])], fromStage: E.baggern.abStufe ?? 1 } : null;

  // Wünsche
  const stages = (E.stufen || []).map((s) => s.stufe);
  r.wishes = {};
  r.wishSizes = {};
  r.motorOnlyWishes = [];
  for (const st of stages) {
    r.wishes[st] = Object.entries(E.wuensche || {}).filter(([, w]) => w.abStufe <= st).map(([k]) => k);
  }
  for (const [k, w] of Object.entries(E.wuensche || {})) {
    if (w.klassen) r.wishSizes[k] = w.klassen;
    if (w.nurMotor) r.motorOnlyWishes.push(k);
  }
  r.wishCountBySize = { ...(E.wunschAnzahl || {}) };
  r.wishCount = {};   // je Stufe, nur für Klassen ohne Eintrag in wunschAnzahl: keine Wünsche
  // Wunsch -> Eigenschaft des Liegeplatzes, die ihn erfüllt (statt eines Gebäudes)
  // Wünsche an Angebote an Land (P19 C3): erfüllt, wenn der Service gebaut ist (mods.offers)
  const aw = E.angebotWunsch || {};
  r.offerWishShare = { ...(aw.anteil || {}) };
  r.offerWishes = Object.fromEntries(Object.entries(aw.wuensche || {}).map(([k, w]) => [k,
    { service: w.service, minStage: w.abStufe ?? 1, sizes: w.klassen ?? null, sailOnly: !!w.nurSegel }]));
  r.berthWishes = Object.fromEntries(Object.entries(E.wuensche || {}).filter(([, w]) => w.durch === 'platz').map(([k, w]) => [k, w.eigenschaft ?? 'power']));
  // Wünsche nur für längere Aufenthalte (P31: Waschmaschine ab 3 Nächten)
  r.wishMinNights = Object.fromEntries(Object.entries(E.wuensche || {}).filter(([, w]) => w.abNaechte > 0).map(([k, w]) => [k, w.abNaechte]));

  // Liegeplätze: Platzarten, Strom an Stegen
  r.comfortBonus = 1;   // comfort eines Platzes ist direkt der Bonus in Ankern (platzarten.rufBonus)
  r.berthKinds = {};
  for (const [kind, p] of Object.entries(E.platzarten || {})) {
    const k = {};
    if (p.strom) k.power = true;
    if (p.rufBonus) k.comfort = p.rufBonus;
    if (p.gast === false) k.reserved = true;
    if (p.nurKlassen) k.sizes = [...p.nurKlassen];
    if (p.offen) k.exposed = true;
    r.berthKinds[kind] = k;
  }
  // Bojenfeld (P36): Muringbojen im See für kleine Boote, ohne Wunscherfüllung, billiger, offen, als letzte Wahl
  const bf = E.bojenfeld;
  if (bf) {
    r.berthKinds.boje = { ...(r.berthKinds.boje || {}), exposed: true, sizes: [...(bf.klassen || ['S', 'M'])], feeFactor: bf.liegegeld ?? 1 };
    r.buoyField = { from: bf.abStufe ?? 2, fee: bf.liegegeld ?? 1, sizes: [...(bf.klassen || ['S', 'M'])], lastChoice: bf.letzteWahl ?? 5000 };
  }
  r.berthJetties = Object.fromEntries(Object.keys(E.stromAnSteg || {}).filter((k) => E.stromAnSteg[k]).map((k) => [k, { power: true }]));
  // Strom an weiteren Stegen über ein Bauwerk (zum Beispiel Stromsäulen an Steg B)
  r.jettyPowerBuildings = {};
  for (const st of E.bauwerke?.strom?.stufen || []) for (const steg of st.stege || []) r.jettyPowerBuildings[steg] = 'strom';

  // Ruf und Bewertung
  const f = E.ruf || {};
  r.startMoney = E.start?.geld ?? 0;
  r.reputation = { window: f.hoechstens ?? f.fenster, days: f.tage ?? 0, minCount: f.mindestens ?? f.fenster, start: f.start, startSamples: f.startBewertungen ?? 0, min: ANKER_MIN, max: ANKER_MAX };
  // Stammgäste (P25, features/stammgaeste.js): Gewicht beim Ruf (C8) und Anker am Lieblingsplatz (H6)
  const sg = E.stammgaeste || {};
  r.regular = { reputationWeight: sg.rufGewicht ?? 1, favouriteBonus: sg.platzBonus ?? 0 };
  r.rating = { noWishes: f.ohneWunsch, min: ANKER_MIN, max: ANKER_MAX, noneMet: f.wunschNote?.keiner ?? ANKER_MIN, allMet: f.wunschNote?.alle ?? ANKER_MAX };
  r.arrivalFactorAtRep = { 1: f.ankunftBasis, 5: f.ankunftBasis + 4 * f.ankunftJeAnker };
  r.turnAway = { chance: f.abgewiesen?.chance ?? 0, rating: f.abgewiesen?.wertung ?? ANKER_MIN };
  r.specialGuestRatingBonus = f.sondergastBonus ?? 0;
  r.walk = f.wege ? { far: f.wege.weit, share: f.wege.anteil, wishes: [...f.wege.wuensche] } : null;
  r.award = f.auszeichnung
    ? { days: f.auszeichnung.tage, hold: f.auszeichnung.halten ?? 0, levels: f.auszeichnung.stufen.map((x) => ({ from: x.ab, name: x.name })) }
    : null;
  r.reputationDraw = f.lockt
    ? { bigFrom: f.lockt.grosseAb, big: { ...f.lockt.grosse }, rareFrom: f.lockt.seltenAb, rare: [...f.lockt.selten], rareWeight: f.lockt.seltenGewicht ?? 1 }
    : null;

  // Ausbaustufen
  r.arrivalsPerDay = {};
  r.sizeMix = {};
  r.stageGoals = {};
  r.regionGoal = null;
  // Abschluss der Region (P67): gilt in der Stufe verbund.abschlussStufe, ohne diesen Eintrag in der
  // Stufe, deren Ziel Besuche großer Schiffe verlangt, sonst in der letzten Stufe. Nicht mehr einfach
  // "letzte Stufe", damit spätere Stufen (7 bis 9, docs/ausbau-stufe-7-20.md) den Abschluss nicht verschieben.
  const regionEintrag = (E.stufen || []).filter((s) => s.ziel?.grossschiffBesuche != null);
  const regionStufe = E.verbund?.abschlussStufe ?? (regionEintrag.length ? Math.min(...regionEintrag.map((s) => s.stufe)) : null);
  for (const s of E.stufen || []) {
    r.arrivalsPerDay[s.stufe] = s.ankuenfte;
    r.sizeMix[s.stufe] = s.mix;
    if (s.stufe === regionStufe && s.ziel?.grossschiffBesuche != null) {
      r.regionGoal = { bigVisits: s.ziel.grossschiffBesuche, reputation: s.ziel.ruf, allBerths: !!s.ziel.allePlaetze };
    }
    if (s.ausbau) {
      // ferries (P72): so viele Abfahrten der Inselfähre in dieser Stufe (ziel.faehrfahrten, Stufe 8 Fährhafen)
      r.stageGoals[s.stufe] = { guests: s.ziel?.gaeste ?? 0, reputation: s.ziel?.ruf ?? 0, ferries: s.ziel?.faehrfahrten ?? 0, cost: s.ausbau.kosten, project: s.ausbau.id, get name() { return ausbauName(s); }, perStage: true };
    }
  }
  r.maxStage = stages.length ? Math.max(...stages) : 1;
  // Stufe, in der das Abschlussziel der Region gilt (heute 6 = maxStage); ab ihr zählen Besuche großer Schiffe
  r.regionStage = Math.min(r.maxStage, regionStufe ?? r.maxStage);

  // Liegeplätze und Projekte
  r.startBerths = [...(E.start?.plaetze || [])];
  r.berthProjects = {};
  r.jettyProjects = [];
  for (const p of E.stegprojekte || []) {
    r.berthProjects[p.id] = [...p.plaetze];
    r.jettyProjects.push({ id: p.id, name: p.name, stage: p.stufe, cost: p.kosten });
  }
  for (const s of E.stufen || []) if (s.ausbau) r.berthProjects[s.ausbau.id] = [...(s.ausbau.plaetze || [])];
  // Stufe 0 (P98, features/anfang-regeln.js): Die Startboxen fehlen, solange 'anfang:<Platz>' gebaut ist (wie eine
  // Doppelbox ihre Einzelboxen ausblendet). Nur neue Spiele setzen diese Einträge; alte Stände haben sie nie.
  r.berthWithout = Object.fromEntries((E.anfang ? r.startBerths : []).map((id) => [id, [`anfang:${id}`]]));

  // Versorgung (Bauwerke)
  r.facilities = {};
  r.facilityNames = {};
  for (const [key, b] of Object.entries(E.bauwerke || {})) {
    const fac = { levels: {}, cost: {}, fromStage: {}, names: {} };
    b.stufen.forEach((st, i) => {
      fac.levels[i + 1] = st.versorgt ?? 0;
      fac.cost[i + 1] = st.kosten;
      fac.fromStage[i + 1] = st.abStufe;
      fac.names[i + 1] = st.name;
    });
    r.facilities[key] = fac;
    r.facilityNames[key] = b.name;
  }
  // Besucher an Land (Fahrgastschiff, Kreuzfahrt) geben je Stufe von 'essen' so viel aus
  r.visitorSpend = E.besucher?.ausgabeJeKioskStufe ?? 0;

  // Stationierte Boote: Fischer zahlen eine feste Pacht, Dauerlieger einen Anteil ihres Gastpreises
  r.stationedFee = E.fischer?.pachtProTag ?? null;
  r.stationedFeeShare = E.dauerlieger?.anteilGastpreis ?? 0;
  // Dauerlieger (features/dauerlieger.js): alle Zahlen, über regeln(ctx) gelesen
  if (E.dauerlieger) r.dauer = { ...(r.dauer || {}), ...E.dauerlieger };

  // Warten vor dem Hafen
  const w = E.warten || {};
  r.queue = {
    spots: { ...(w.plaetze || {}) },
    patience: w.geduld,
    approachMax: w.anfahrtMax ?? 0,
    approachMaxView: w.anfahrtMaxAnsicht ?? w.anfahrtMax ?? 0,
    selfEnterAfter: w.selbstEinfahrenNach ?? null,
    rushViewFactor: w.andrangImBildFaktor ?? 1,
    overnight: !!w.ueberNacht,
    buoyFee: w.bojengeld ?? 0,   // Bojengeld über Nacht (P10)
  };
  // Passgenau zuweisen (P10)
  r.snug = E.passgenau ? { share: E.passgenau.hoechstensGroesser, rating: E.passgenau.ruf } : null;
  // Liegende Boote umlegen (P33): so oft ohne Folgen, danach je Mal weniger Anker
  r.relocate = E.umlegen ? { free: E.umlegen.freiMal, rating: E.umlegen.ruf } : null;
  // Päckchen (P27): längsseits an ein liegendes Boot, wenn keine Box frei ist
  const pk = E.paeckchen;
  r.raft = pk ? { from: pk.abStufe ?? 2, kinds: [...(pk.platzarten || [])], fee: pk.liegegeld ?? 1, rating: pk.ruf ?? 0, maxNights: pk.naechteHoechstens ?? 1, slack: pk.laengeMehr ?? 0 } : null;
  // Wind im Hafen (P34): Windlage der Plätze bei Starkwind, große Boote mit Rückenwind (features/wind.js)
  const wi = E.wind;
  r.wind = wi ? {
    strong: wi.stark, from: wi.abStufe ?? 1, exposed: wi.unruhig ?? 0, sheltered: wi.geschuetzt ?? 0,
    tailwind: wi.rueckenwind ?? 0, tailwindBelow: wi.rueckenwindAb ?? -0.5, headwindFrom: wi.gegenWindAb ?? 0.5,
    sizes: [...(wi.grosse || [])], score: { ...(wi.wahl || {}) },
  } : null;
  r.leaveMax = w.ausBoxMax ?? 0;
  r.previewCount = w.vorschau ?? 0;

  // Tagestörn
  const t = E.tagestoern;
  r.trips = t ? { chance: t.anteil, out: t.raus, back: t.zurueck } : null;
  const ff = E.fangfahrt;
  r.fishing = ff ? { chance: ff.anteil, out: ff.raus, back: ff.zurueck } : null;

  // Hafenbüro (docs/spielregeln.md, Punkt 3b). Fehlt eine Wirkung in den Stufen, gibt es sie nie;
  // nur der Knopf "Kassieren" ist dann von Anfang an da.
  const stufen = E.hafenbuero?.stufen || [];
  const hat = (k) => stufen.some((st) => st.schaltetFrei?.includes(k));
  const o = { collectAllButton: Infinity, autoCollect: Infinity, autoAssign: Infinity, preview: Infinity, announce: Infinity, propose: Infinity, extras: Infinity, eveningCollect: Infinity, eveningCollectSizes: [], autoCollectAt: {}, cost: {}, fromStage: {}, names: {} };
  stufen.forEach((st, i) => {
    o.cost[i + 1] = st.kosten;
    o.fromStage[i + 1] = st.abStufe;
    o.names[i + 1] = st.name;
    const frei = st.schaltetFrei || [];
    if (frei.includes('allesKassieren')) o.collectAllButton = i + 1;
    // sofortKassieren kann in mehreren Stufen stehen (Automat S/M, Leitstelle auch L, W2-18): autoCollect und
    // autoCollectSizes nennen die erste, autoCollectAt je Größe die Bürostufe, ab der sie von selbst kassiert wird.
    if (frei.includes('sofortKassieren')) {
      if (o.autoCollect === Infinity) {
        o.autoCollect = i + 1;
        if (st.klassen) o.autoCollectSizes = [...st.klassen];
      }
      for (const k of st.klassen ?? ['S', 'M', 'L', 'XL', 'XXL']) o.autoCollectAt[k] ??= i + 1;
    }
    if (frei.includes('automatik')) o.autoAssign = i + 1;
    if (frei.includes('abendKassieren')) { o.eveningCollect = i + 1; o.eveningCollectSizes = [...(st.abendKlassen ?? [])]; }
    if (frei.includes('vorschau')) o.preview = i + 1;
    if (frei.includes('anmeldung')) o.announce = i + 1;
    if (frei.includes('vorschlag')) o.propose = i + 1;
    if (frei.includes('nebenkosten')) o.extras = i + 1;
  });
  // Ohne eigene Stufe für sofortKassieren kassiert die Automatik mit, ohne Vorschlagsstufe schlägt sie vor
  if (!hat('sofortKassieren')) o.autoCollect = o.autoAssign;
  if (!hat('vorschlag')) o.propose = o.autoAssign;
  if (!hat('allesKassieren')) o.collectAllButton = 0;
  const sf = E.hafenbuero?.sonderfaelle;
  if (sf) {
    o.special = {
      kinds: sf.arten ?? [],
      sizes: sf.klassen ?? [],
      specialGuests: (sf.auch ?? []).includes('sondergast'),
      onlyBerth: (sf.auch ?? []).includes('einzigerPlatz'),
      flotilla: (sf.auch ?? []).includes('flottille'),
      selfEnterAfter: sf.selbstEinfahrenNach ?? null,
    };
  }
  const tg = E.hafenbuero?.trinkgeld;
  r.tip = tg ? { sizes: [...tg.klassen], share: tg.anteil } : null;
  r.officeExtrasShare = E.hafenbuero?.nebenkosten?.anteil ?? 0;
  r.handAssignBonus = E.hafenbuero?.vonHandBonus ?? 0;
  r.office = o;
  // Anmeldung per Funk (P28)
  const fa = E.funkAnmeldung;
  r.funk = fa ? { leadShare: fa.fruehestens, twoShare: fa.zweiAnteil, bonusShare: fa.bonusAnteil, rating: fa.ruf } : null;
  // Preisstufe (P35, features/preisstufe-regeln.js): Faktoren je Stufe, Anker auf die Bewertung
  const ps = E.preisstufe;
  r.priceLevels = ps ? {
    fromOffice: ps.abBuero ?? 1,
    start: ps.start ?? 'normal',
    levels: Object.fromEntries(Object.entries(ps.stufen || {}).map(([id, l]) => [id, {
      fee: l.liegegeld ?? 1, arrivals: l.ankuenfte ?? 1, sizes: { ...(l.klassen || {}) }, rating: l.ruf ?? 0, demand: l.anspruch ?? 0,
    }])),
  } : null;
  // Flottillen (P32)
  const fl = E.flottillen;
  r.flotilla = fl ? {
    fromStage: fl.abStufe, share: { ...fl.anteil }, from: fl.fruehestens, to: fl.spaetestens, gap: fl.abstand,
    together: fl.zusammen, apart: fl.getrennt,
  } : null;
  // Jugendtraining (P39, features/jugendtraining.js): Anker für Gäste, die der Gruppe zugesehen haben
  r.youth = E.jugendtraining ? { rating: E.jugendtraining.ruf } : null;
  // Havaristen (P37, features/havarie.js): Anker mehr auf die Bewertung eines eingeschleppten Boots
  r.havarie = E.havarie ? { rating: E.havarie.anker } : null;
  // Spätankömmling (P53, docs/spaetankoemmling.md): der letzte Übernachter kommt erst nachts
  const sp = E.spaetankoemmling;
  r.lateArrival = sp ? {
    fromDay: sp.abTag, share: sp.anteil, at: [...sp.ankunft], kinds: [...sp.arten], rest: sp.rest, holdMax: sp.haltMax, rating: sp.anker,
  } : null;
  return r;
}

/** Die Regeln mit den Zahlen aus data/economy.js. */
export const RULES = rulesFromEconomy(ECONOMY);
