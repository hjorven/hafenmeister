// Saisonziele des Endlosspiels (P16, neu mit W2-25, docs/aufstieg.md Abschnitt "Endlosspiel").
//
// Wann: Das Endlosspiel beginnt, wenn nach dem Regionsabschluss kein Ausbau mehr wartet (heute Stufe 9).
// Vorher zeigt das Hafenziel den nächsten Ausbau, und es laufen keine unsichtbaren Saisonziele mit.
// Ein Spielstand, in dem das Endlosspiel schon in Stufe 6 bis 8 lief, legt es beim Laden still; Sterne
// und Bilanz bleiben und zählen weiter, sobald es wieder beginnt.
//
// Was: Jede Saison drei Ziele, die mit dem Hafen wachsen statt mit der Saisonnummer:
//   - Gäste in dieser Saison      Soll = Vorsaison mal (1 + plus), nie unter dem Hafenwert (Gastplätze)
//   - Ruf am Saisonende           Soll = Ruf der Vorsaison (auf 0,01 abgerundet), zwischen start und max
//   - eine Saisonkarte zur Wahl   drei von KARTEN, je mit eigenem Soll nach demselben Muster
// Weil das Soll aus dem eigenen Ergebnis der Vorsaison kommt, erfüllt sich kein Ziel von selbst: Wer
// besser spielt als im letzten Jahr, bekommt den Stern. Nach einer schwachen Saison ist die nächste leichter.
// Alle Zahlen zählen ab Saisonbeginn, auch die der Karten, die man nicht gewählt hat (für die Vorsaison).
//
// Belohnung in Tageswerten der Stufe (ECONOMY.endlos.tageswert), damit sie in Stufe 9 so viel bedeutet
// wie in Stufe 6. Rang nach Sternen wie bisher.
//
// Läuft ohne Browser (tests/aufstieg.test.mjs, tools/balance.mjs --langzeit).
// Spielstand: state.modules.aufstieg.endlos = { saison, jahr, wartet, anteil, start, ziele: [{ art, soll }],
//   karten: [ids], karte: id | null, zaehler: { ohneAbweisung }, vorsaison: { art: ist, ..., anteil } | null,
//   sterne, bilanz: [{ jahr, saison, erreicht, von, belohnung, karte }], beste: { art: ist } }
//   state.modules.aufstieg.geparkt = { sterne, bilanz, beste } | null   (Endlosspiel ruht, bis kein Ausbau mehr wartet)

import * as sim from '../sim.js';
import { ECONOMY } from '../data/economy.js';
import { stufenWert } from '../data/stufen-werte.js';

const E = () => ECONOMY.endlos || {};

/** Namen der Zielzeilen (Feier, Zielbrett). */
export const ZIEL_NAMEN = {
  gaeste: 'Gäste in dieser Saison',
  ruf: 'Ruf am Saisonende',
  grossschiffe: 'Kreuzfahrt- und Flottenbesuche',
  einnahmen: 'Einnahmen in dieser Saison',
  xl: 'Gäste der Größe XL',
  ohneAbweisung: 'Tage ohne abgewiesenen Gast',
};

/** Saisonkarten: Titel und ein Satz, was zählt. Zahlen in ECONOMY.endlos.karten. */
export const KARTEN = {
  xl: { titel: 'Traditionssegler-Sommer', text: 'Stirnplätze und lange Boxen für XL-Gäste freihalten.' },
  einnahmen: { titel: 'Gute Kasse', text: 'Preise, Läden und volle Stege zählen.' },
  grossschiffe: { titel: 'Große Pötte', text: 'Nur Kreuzfahrtschiffe und Flottenbesuche zählen.' },
  ohneAbweisung: { titel: 'Niemand bleibt draußen', text: 'Schnell einweisen, Reede und Bojen nutzen.' },
};

export function aufstiegState(state) {
  state.modules ||= {};
  const m = (state.modules.aufstieg ||= {});
  m.chronik ||= {};
  m.stufen ||= [];
  m.xl ||= 0;
  if (m.endlos === undefined) m.endlos = null;
  return m;
}

/** Richtwert Einnahmen je Spieltag der Stufe (Belohnungen, Hafenprojekte, Hafenwert der Einnahmen). */
export function tageswert(stufe) {
  const t = E().tageswert || {};
  return stufenWert(t, stufe, t[1] ?? 0);
}

/** Wartet nach dem Regionsabschluss noch ein Ausbau (Stufe 7, 8, 9)? Dann ruht das Endlosspiel. */
export function ausbauWartet(state, ctx) {
  return !!sim.canAdvanceStage(state, ctx)?.goal;
}

/** Läuft das Endlosspiel (oder darf es beginnen)? Regionsabschluss und kein Ausbau mehr offen. */
export function endlosDran(state, ctx) {
  return !!state.regionDone && !ausbauWartet(state, ctx);
}

// ------------------------------------------------------------------ Zählen

function zahlenAb(state) {
  const m = aufstiegState(state);
  return {
    gaeste: state.guests || 0,
    einnahmen: state.stats?.totalIncome || 0,
    grossschiffe: state.bigVisits || 0,
    xl: m.xl || 0,
  };
}

/** Stand einer Zählart seit Saisonbeginn (ohne Ruf). */
function istVon(state, e, art) {
  if (art === 'ruf') return sim.reputation(state);
  if (art === 'ohneAbweisung') return e.zaehler?.ohneAbweisung || 0;
  return (zahlenAb(state)[art] ?? 0) - (e.start?.[art] || 0);
}

const ALLE = ['gaeste', 'ruf', 'xl', 'einnahmen', 'grossschiffe', 'ohneAbweisung'];

/** Ruf auf 0,01 abgerundet: so zeigt das Brett ihn an, und so wird er verglichen. */
export const ruf2 = (x) => Math.floor((Number(x) || 0) * 100 + 1e-6) / 100;

// ------------------------------------------------------------------ Soll

const rundAuf = (x, auf) => Math.max(auf, Math.ceil(x / auf) * auf);

function gastPlaetze(state, ctx, nurXL = false) {
  return sim.availableBerths(state, ctx).filter((b) => !b.reserved && b.kind !== 'boje' && (!nurXL || b.size === 'XL')).length;
}

/** Hafenwert einer Zielart: was ein gut geführter Hafen dieser Größe in einer ganzen Saison schafft. */
export function hafenwert(state, ctx, art) {
  const z = { ...(E().ziele || {}), ...(E().karten || {}) }[art] || {};
  const tage = ctx.rules.seasonDays;
  switch (art) {
    case 'gaeste': return gastPlaetze(state, ctx) * tage * (z.jePlatzTag ?? 0);
    case 'xl': return gastPlaetze(state, ctx, true) * tage * (z.jePlatzTag ?? 0);
    case 'einnahmen': return tageswert(state.stage) * (z.tage ?? tage);
    case 'ruf': return z.start ?? 4.5;
    default: return z.mindest ?? 0;
  }
}

/** Rundung je Zielart (Gäste auf 10, Geld auf 1.000, sonst ganze Zahlen). */
function runde(art, x) {
  if (art === 'gaeste') return rundAuf(x, 10);
  if (art === 'einnahmen') return Math.max(1000, Math.round(x / 1000) * 1000);
  if (art === 'xl') return rundAuf(x, 1);
  return Math.max(1, Math.ceil(x - 1e-9));
}

/**
 * Soll einer Zielart für die kommende Saison: Ergebnis der Vorsaison (auf eine ganze Saison gerechnet)
 * mal (1 + plus), nie unter dem Hafenwert; Zählziele anteilig bei spätem Beginn.
 */
export function sollFuer(state, ctx, art, vorsaison = null, anteil = 1) {
  const z = { ...(E().ziele || {}), ...(E().karten || {}) }[art] || {};
  if (art === 'ruf') {
    const vor = vorsaison?.ruf != null ? ruf2(vorsaison.ruf) + (z.plus ?? 0) : null;
    return Math.round(Math.min(z.max ?? 5, Math.max(z.start ?? 4.5, vor ?? 0)) * 100) / 100;
  }
  // Eine angebrochene Vorsaison (Endlosspiel mitten in der Saison begonnen) taugt nicht als Maß: Abreisen und
  // Einnahmen der Tage davor fallen hinein. Dann gilt nur der Hafenwert.
  const voll = vorsaison && vorsaison[art] != null && (vorsaison.anteil ?? 1) >= 0.75 ? vorsaison[art] / (vorsaison.anteil || 1) : 0;
  let soll = Math.max(hafenwert(state, ctx, art), voll * (1 + (z.plus ?? 0)) + (z.dazu ?? 0));
  if (z.max != null) soll = Math.min(z.max, soll);
  return runde(art, soll * anteil);
}

/** Drei Saisonkarten zur Wahl: alle außer der Karte der Vorsaison, der Reihe nach je Saison verschoben. */
export function kartenFuer(saison, letzte = null) {
  const pool = Object.keys(E().karten || {}).filter((k) => KARTEN[k]);
  const ohne = pool.length > 3 && letzte ? pool.filter((k) => k !== letzte) : pool;
  const n = ohne.length;
  const ab = n ? (saison - 1) % n : 0;
  return [...ohne.slice(ab), ...ohne.slice(0, ab)].slice(0, 3);
}

function ziel(state, ctx, e, art) {
  return { art, soll: sollFuer(state, ctx, art, e.vorsaison, art === 'ruf' ? 1 : e.anteil) };
}

/** Ziele der laufenden Saison: Gäste, Ruf und die gewählte Karte (ohne Wahl nur die zwei festen). */
function zieleSetzen(state, ctx, e) {
  e.ziele = ['gaeste', 'ruf', ...(e.karte ? [e.karte] : [])].map((art) => ziel(state, ctx, e, art));
}

// ------------------------------------------------------------------ Ablauf

/** Rang zu einer Zahl Sterne. */
export function rang(sterne) {
  const liste = E().raenge || [{ sterne: 0, titel: 'Hafenmeister' }];
  let r = liste[0];
  for (const x of liste) if (sterne >= x.sterne) r = x;
  const i = liste.indexOf(r);
  return { titel: r.titel, naechster: liste[i + 1] || null };
}

function beginneSaison(state, ctx, e, anteil, events) {
  e.saison = (e.saison || 0) + 1;
  e.jahr = sim.season(state, ctx).year + (e.wartet ? 1 : 0);
  e.wartet = false;
  e.anteil = anteil;
  e.start = zahlenAb(state);
  e.zaehler = { ohneAbweisung: 0 };
  e.karten = kartenFuer(e.saison, e.bilanz?.at(-1)?.karte ?? null);
  e.karte = null;
  zieleSetzen(state, ctx, e);
  events?.push({ type: 'seasonStart', jahr: e.jahr, saison: e.saison, ziele: e.ziele.map((z) => ({ ...z })), karten: [...e.karten] });
}

/**
 * Endlosspiel beginnen (Regionsabschluss und kein Ausbau mehr offen). Mitten in der Saison gelten die
 * Zählziele anteilig; bleiben weniger als ECONOMY.endlos.mindestTage, beginnen sie mit der nächsten Saison.
 * Wartet noch ein Ausbau, passiert nichts (null).
 */
export function starteEndlos(state, ctx) {
  const m = aufstiegState(state);
  if (m.endlos) return m.endlos;
  if (!endlosDran(state, ctx)) return null;
  const sea = sim.season(state, ctx);
  const tage = ctx.rules.seasonDays;
  const rest = sea.winter ? 0 : tage - sea.day + 1;
  const alt = m.geparkt || {};
  const e = { saison: alt.saison || 0, jahr: sea.year, wartet: false, anteil: 1, start: null, ziele: [], karten: [], karte: null,
    zaehler: { ohneAbweisung: 0 }, vorsaison: null, sterne: alt.sterne || 0, bilanz: alt.bilanz || [], beste: alt.beste || {} };
  m.endlos = e;
  m.geparkt = null;
  if (rest >= (E().mindestTage ?? 8)) beginneSaison(state, ctx, e, Math.min(1, rest / tage));
  else e.wartet = true;
  return e;
}

/**
 * Spielstand prüfen (Laden, Aufstieg, jede Nacht): Läuft das Endlosspiel, obwohl noch ein Ausbau wartet
 * (alte Spielstände aus Stufe 6 bis 8), ruht es; Sterne und Bilanz bleiben. Darf es beginnen, beginnt es.
 */
export function pruefeEndlos(state, ctx) {
  const m = aufstiegState(state);
  if (!state.regionDone) return m.endlos;
  if (ausbauWartet(state, ctx)) {
    if (m.endlos) {
      const e = m.endlos;
      m.geparkt = { saison: e.saison || 0, sterne: e.sterne || 0, bilanz: e.bilanz || [], beste: e.beste || {} };
      m.endlos = null;
    }
    return null;
  }
  return m.endlos || starteEndlos(state, ctx);
}

/** Saisonkarte wählen (bis ECONOMY.endlos.wahlBisTag, danach wählt das Hafenbüro die erste). */
export function waehleKarte(state, ctx, id) {
  const e = aufstiegState(state).endlos;
  if (!e || e.wartet || !e.start) return { ok: false, grund: 'keine' };
  if (e.karte) return { ok: false, grund: 'schon' };
  if (!e.karten?.includes(id)) return { ok: false, grund: 'unbekannt' };
  e.karte = id;
  zieleSetzen(state, ctx, e);
  return { ok: true, karte: id };
}

/** Bis zu welchem Saisontag die Karte noch frei wählbar ist. */
export const wahlBisTag = () => E().wahlBisTag ?? 3;

function istOk(z) {
  return z.art === 'ruf' ? ruf2(z.ist) >= z.soll - 1e-9 : z.ist >= z.soll;
}

/** Stand der laufenden Saisonziele: { aktiv, wartet, ziele: [{ art, soll, ist, ok }], tageRest, karten, karte, ... } */
export function saisonStand(state, ctx) {
  const m = aufstiegState(state);
  const e = m.endlos;
  if (!e) return { aktiv: false, ruht: !!m.geparkt };
  const sea = sim.season(state, ctx);
  const tage = ctx.rules.seasonDays;
  const winter = ctx.rules.winterDays || 0;
  const r = rang(e.sterne || 0);
  const basis = { aktiv: true, saison: e.saison, jahr: e.jahr, sterne: e.sterne || 0, rang: r.titel, naechsterRang: r.naechster, letzte: e.bilanz[e.bilanz.length - 1] || null, beste: e.beste || {} };
  if (e.wartet || !e.start) {
    const bis = tage + winter - sea.day + 1;
    // Vorschau: Soll der nächsten Saison aus dieser (Gäste und Ruf; die Karte wählt man dann)
    const vorschau = ['gaeste', 'ruf'].map((art) => ({ art, soll: sollFuer(state, ctx, art, e.vorsaison, 1) }));
    return { ...basis, wartet: true, ziele: [], tageBisStart: bis, winter: sea.winter, vorschau };
  }
  const ziele = e.ziele.map((z) => {
    const ist = istVon(state, e, z.art);
    return { ...z, ist, ok: istOk({ ...z, ist }) };
  });
  const tag = sea.winter ? tage : sea.day;
  return { ...basis, wartet: false, winter: sea.winter, ziele, tageRest: sea.winter ? 0 : tage - sea.day + 1,
    karten: [...(e.karten || [])], karte: e.karte || null, wahlOffen: !e.karte && tag <= wahlBisTag() };
}

/** Saisonende (Abend des letzten Saisontags): Ziele werten, Sterne und Belohnung geben. */
export function werteSaison(state, ctx, events = []) {
  const m = aufstiegState(state);
  const e = m.endlos;
  if (!e || e.wartet || !e.start) return null;
  if (!e.karte && e.karten?.length) waehleKarte(state, ctx, e.karten[0]);
  const st = saisonStand(state, ctx);
  const erreicht = st.ziele.filter((z) => z.ok).length;
  const b = E().belohnung || {};
  const tw = tageswert(state.stage);
  const geld = (x) => Math.round((x || 0) * tw / 100) * 100;
  const belohnung = erreicht * geld(b.jeZiel) + (erreicht === st.ziele.length && erreicht > 0 ? geld(b.alleZiele) : 0);
  const vorher = rang(e.sterne || 0).titel;
  e.sterne = (e.sterne || 0) + erreicht;
  const nachher = rang(e.sterne).titel;
  // Ergebnis aller Zählarten merken: daraus wird das Soll der nächsten Saison (auch für nicht gewählte Karten).
  // Vor der Belohnung, sonst stünde sie in den Einnahmen der Saison.
  const vor = { anteil: e.anteil || 1 };
  for (const art of ALLE) vor[art] = art === 'ruf' ? ruf2(sim.reputation(state)) : istVon(state, e, art);
  // Über addIncome, damit die Belohnung im Tagesabschluss als eigene Zeile steht (docs/tagesabschluss.md)
  if (belohnung) sim.addIncome(state, belohnung, 'saisonziele');
  // Bestwerte (nur ganze Saisons), für "neuer Bestwert" in der Feier
  const beste = (e.beste ||= {});
  const neueBeste = [];
  if ((e.anteil || 1) >= 1) {
    for (const z of st.ziele) {
      if (beste[z.art] == null || z.ist > beste[z.art]) { if (beste[z.art] != null) neueBeste.push(z.art); beste[z.art] = z.art === 'ruf' ? ruf2(z.ist) : z.ist; }
    }
  }
  const eintrag = {
    type: 'seasonEnd', jahr: e.jahr, saison: e.saison, ziele: st.ziele, erreicht, sterne: e.sterne,
    belohnung, rang: nachher, neuerRang: nachher !== vorher ? nachher : null, karte: e.karte, neueBeste,
  };
  e.bilanz.push({ jahr: e.jahr, saison: e.saison, erreicht, von: st.ziele.length, belohnung, karte: e.karte });
  if (e.bilanz.length > 50) e.bilanz.shift();
  e.vorsaison = vor;
  e.start = null;
  e.ziele = [];
  e.karte = null;
  e.wartet = true;
  events.push(eintrag);
  return eintrag;
}

/**
 * Nacht-Hook des Endlosspiels: Tage ohne Abweisung zählen, am Wahltag die Karte festlegen, am letzten
 * Saisontag werten, am letzten Wintertag die nächste Saison beginnen.
 */
export function endlosNacht(state, ctx, events) {
  const e = pruefeEndlos(state, ctx);
  if (!e) return;
  const sea = sim.season(state, ctx);
  const tage = ctx.rules.seasonDays;
  const letzterTag = tage + (ctx.rules.winterDays || 0);
  if (!e.wartet && e.start && !sea.winter) {
    if (!(state.stats?.turnedAwayToday > 0)) e.zaehler.ohneAbweisung = (e.zaehler.ohneAbweisung || 0) + 1;
    if (!e.karte && sea.day >= wahlBisTag() && e.karten?.length) {
      waehleKarte(state, ctx, e.karten[0]);
      events.push({ type: 'seasonCard', saison: e.saison, karte: e.karte, auto: true });
    }
  }
  if (sea.day === tage) werteSaison(state, ctx, events);
  if (sea.day === letzterTag && e.wartet) beginneSaison(state, ctx, e, 1, events);
}
