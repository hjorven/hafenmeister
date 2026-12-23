// Tagesziele: morgens drei Karten (leicht, mittel, schwer), der Spieler nimmt eine. Platz 2 "Heute" des
// Zielbretts (ui/zielbrett.js, P92, docs/zielbrett.md). Das Wochenziel ist seit P92 kein eigenes Ziel mehr,
// sondern der Stern der Woche: fünf erfüllte Tagesziele in sieben Saisontagen (ECONOMY.tagesziele.woche).
// Beschreibung in docs/neue-features.md, Abschnitt 6. Zahlen in data/economy.js (ECONOMY.tagesziele).
//
// - Es zählen nur eigene Handlungen: Boote, die der Spieler selbst an einen Platz gelegt hat
//   ('moored' mit hand: true), und Münzen, die er selbst eingestrichen hat ('collected' mit hand: true).
//   Selbst eingefahrene Boote, das Hafenbüro, der Kassenautomat und der Rundgang zählen nicht.
// - Ziele, die gerade nicht machbar sind (zum Beispiel Zuweisen, wenn die Automatik alles übernimmt),
//   werden gar nicht erst angeboten. Was abends nicht geschafft ist, verfällt still.
// - Belohnungen gemischt: Geld, alle Gäste im Hafen bewerten einen halben Stern besser, ein seltener Gast
//   am nächsten Tag, ein Gutschein auf den nächsten Bau, ein Deko-Stück für den Hafen (features/ziel-deko.js).
//   Keine Belohnungsart zweimal am selben Morgen (W2-26).
// - Auch wenn das Hafenbüro alles einweist und kassiert, bleiben Handgriffe: Leinen annehmen (P48),
//   ein Boot passgenau umlegen (P33), einen Fotoauftrag erfüllen (P43). "Liegegeld einstreichen"
//   höchstens einmal am Tag (W2-26, Welle-1-Bericht ziele B2).
// - Stufe 0 (Strand) zahlt eigene kleine Beträge (ECONOMY.tagesziele.geld[0], W2-26, s01 F8).
// - Stern der Woche über sieben Saisontage, ruht im Winter.
// - Die Logik (ohne init) läuft ohne Browser (tests/tagesziele.test.mjs).
//
// Spielstand: state.modules.ziele = { version: 3, tag, karten: [ziel], gewaehlt, frisch: [bootId],
//   hand: { bootId: tag }, woche, gutschein, gast, deko: [dekoId], geschafft }
//   ziel = { art, schwere, soll, ist, erledigt, belohnung, extra }
//   woche = { ist (erfüllte Tagesziele), soll, tage (übrige Saisontage), erledigt, geld, deko }
//   Version 2 (Wochenziel mit eigener Aufgabe) wird beim Laden umgebaut: migriereZiele().
// Ereignisse: 'ziel:gewaehlt' { art, text }, 'ziel:erreicht' { art, text, belohnung, belohnungText },
//   'wochenziel:erreicht' { art, text, geld, deko }, 'ziel:seltenerGast' { boatId, name },
//   'ziel:gutschein' { betrag }, 'ziel:deko' { id, name }.

import * as sim from '../sim.js';
import { random, randomRange } from '../random.js';
import { ECONOMY } from '../data/economy.js';
import { heimathaefen } from '../data/bootsnamen.js';
import { regelnBereit } from './regeln-bereit.js';
import { stufenWert } from '../data/stufen-werte.js';
import { wunschKurz } from '../data/wuensche-texte.js';
import { wort } from '../core/geraet.js';
import { haptic } from '../ui/touch-view.js';
import { offen as fotoOffen } from './fotoauftraege-regeln.js';

export const ZAHLEN = ECONOMY.tagesziele;
export const SCHWEREN = ['leicht', 'mittel', 'schwer'];
const SCHWERE_NAME = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' };
const WUNSCH_NAME = new Proxy({}, { get: (_, k) => wunschKurz(k) });   // alle Wünsche, auch Angebote (P19)

/** Deko-Stücke für den Hafen, in der Reihenfolge, in der sie verdient werden. */
export const DEKO = [
  { id: 'kuebel', name: 'Blumenkübel' },
  { id: 'bank', name: 'Bank am Wasser' },
  { id: 'laterne', name: 'Hafenlaterne' },
  { id: 'rettungsring', name: 'Rettungsring' },
  { id: 'anker', name: 'Alter Anker' },
  { id: 'fischkisten', name: 'Fischkisten' },
  { id: 'tonne', name: 'Alte Tonne' },
  { id: 'wimpel', name: 'Wimpelmast' },
];

const runde5 = (x) => Math.max(5, Math.round(x / 5) * 5);
const istSegler = (ctx, typeId) => !!ctx.typeById[typeId]?.sail;
// Stufe 0 hat einen eigenen Eintrag (stufenWert liest Stufe 0 als Stufe 1)
const geldFuer = (state) => (state.stage === 0 && ZAHLEN.geld[0] != null ? ZAHLEN.geld[0] : stufenWert(ZAHLEN.geld, state.stage, ZAHLEN.geld[1]));
const Z = ZAHLEN.ziele;
const GROESSE_RANG = { S: 1, M: 2, L: 3, XL: 4, XXL: 5 };

/** Mittlere Nächte einer Bootsklasse (alle Nächte zahlen, beim Anlegen oder jeden Morgen). */
function naechte(ctx, size) {
  const n = ctx.rules.nightsBySize?.[size] ?? ctx.rules.nights ?? 1;
  return Array.isArray(n) ? (n[0] + n[1]) / 2 : n;
}

/** Menge für eine Schwere: Grundmenge mal Faktor, mindestens min, höchstens cap. */
function menge(basis, schwere, cap, min = 1) {
  const f = ZAHLEN.schwere[schwere].soll;
  return Math.max(min, Math.min(Math.round(basis * f), Math.max(min, Math.floor(cap))));
}

const leererStand = () => ({
  version: 3, tag: 0, karten: [], gewaehlt: null, frisch: [], hand: {}, woche: null,
  gutschein: null, gast: null, deko: [], geschafft: 0,
});

/**
 * Alte Spielstände umbauen (ohne Browser testbar). Version 2 hatte ein Wochenziel mit eigener Aufgabe
 * ({ art, soll, ist, tage, geld, deko }); daraus wird der Stern der Woche. Was schon verdient ist (Deko,
 * Gutschein, seltener Gast, geschaffte Tagesziele, die heutige Wahl) bleibt. Die laufende Woche beginnt
 * neu: die alte Aufgabe zählte andere Dinge, ein halber Stand wäre geraten. War sie schon geschafft,
 * läuft sie als geschaffte Woche zu Ende (die Belohnung ist schon gebucht). Version 1 (drei feste Ziele
 * in z.liste) und Unsinn starten leer.
 */
export function migriereZiele(alt) {
  if (!alt || typeof alt !== 'object') return leererStand();
  if (alt.version === 3) return alt;
  if (alt.version !== 2) return leererStand();
  const z = { ...leererStand(), ...alt, version: 3 };
  if (!Array.isArray(z.karten)) z.karten = [];
  if (!Array.isArray(z.frisch)) z.frisch = [];
  if (!Array.isArray(z.deko)) z.deko = [];
  if (!z.hand || typeof z.hand !== 'object') z.hand = {};
  const w = alt.woche;
  if (w && typeof w === 'object') {
    const tage = Number.isInteger(w.tage) && w.tage > 0 ? Math.min(w.tage, ZAHLEN.woche.tage) : 0;
    z.woche = w.erledigt && tage > 0
      ? { ist: ZAHLEN.woche.sterne, soll: ZAHLEN.woche.sterne, tage, erledigt: true, geld: Number(w.geld) || 0, deko: null }
      : null;   // neue Woche beim nächsten Tageswechsel (neueWoche)
    // Deko, die die alte Woche versprochen hatte, bleibt das nächste Stück in der Reihe (DEKO-Reihenfolge)
  } else {
    z.woche = null;
  }
  if (!z.woche) z.wocheNeu = true;
  return z;
}

export function zielState(state) {
  state.modules ||= {};
  let z = state.modules.ziele;
  if (!z || z.version !== 3) z = state.modules.ziele = migriereZiele(z);
  return z;
}

/** Das gewählte Tagesziel oder null. */
export function gewaehlt(state) {
  const z = zielState(state);
  return z.gewaehlt != null ? z.karten[z.gewaehlt] ?? null : null;
}

// ---------------------------------------------------------------------------
// Was der Spieler heute selbst tun kann

/** Muss der Spieler Boote dieser Klasse selbst zuweisen? (Hafenbüro kann es übernehmen) */
function handZuweisen(state, ctx, size) {
  if (typeof sim.handAssignFor === 'function') return !!sim.handAssignFor(state, ctx, size);
  return state.office < (ctx.rules.office?.autoAssign ?? Infinity);
}

/** Streicht der Spieler das Liegegeld dieser Klasse selbst ein? (Kassenautomat kann es übernehmen) */
function handKassieren(state, ctx, size) {
  if (typeof sim.handCollectFor === 'function') return !!sim.handCollectFor(state, ctx, size);
  return state.office < (ctx.rules.office?.autoCollect ?? Infinity);
}

/** Was heute möglich ist, als Grundlage für Ziele (ohne Browser testbar). */
export function lage(state, ctx) {
  const mix = ctx.rules.sizeMix[state.stage] || { S: 1 };
  const summe = Object.values(mix).reduce((a, b) => a + b, 0) || 1;
  const rate = sim.arrivalRate(state, ctx);
  let anteilZuweisen = 0;
  let geld = 0;
  for (const [g, w] of Object.entries(mix)) {
    if (handZuweisen(state, ctx, g)) anteilZuweisen += w / summe;
    if (handKassieren(state, ctx, g)) geld += (w / summe) * (ctx.rules.baseFee?.[g] || 0) * naechte(ctx, g);
  }
  const arten = sim.eligibleTypes(state, ctx);
  const plaetze = sim.availableBerths(state, ctx);
  const strom = plaetze.some((b) => sim.berthHas(state, ctx, b, 'power'));
  const pool = ctx.rules.wishes?.[state.stage] || [];
  const wuensche = pool.filter((w) => {
    const prop = ctx.rules.berthWishes?.[w];
    if (prop) return plaetze.some((b) => sim.berthHas(state, ctx, b, prop));
    return sim.facilityCapacity(state, ctx, w) > 0;
  });
  const gross = stufenWert(ZAHLEN.grossAb, state.stage, null);
  // Geldziele nach dem, was wirklich hereinkam: höchstens der Schnitt der letzten Tage. Ohne
  // Verlauf (erster Tag, Spielstand ohne Statistik) nur ein Teil der Rechnung, nach einem
  // Aufstieg zählen die Tage der alten Stufe, damit "leicht" auch dann leicht bleibt.
  const K = Z.kassieren;
  const tage = (state.stats?.verlauf || []).slice(-(K.verlaufTage || 3)).filter((t) => t && t.einnahmen);
  let geldTag = rate * geld;
  if (tage.length) {
    // Liegegeld plus das, was ungezahlt davonfuhr: so viel hätte man einstreichen können
    const echt = tage.reduce((x, t) => x + (t.einnahmen.liegegeld || 0) + (t.weggefahrenSumme || 0), 0) / tage.length;
    // Untergrenze aus der Rechnung der Stufe: direkt nach einem Aufstieg nicht geschenkt
    geldTag = Math.min(geldTag, Math.max(echt, geldTag * (K.untergrenze ?? 0.25)));
  } else {
    geldTag *= K.ohneVerlauf ?? 0.5;
  }
  let foto = false;
  try { foto = fotoOffen(state).length > 0; } catch { foto = false; }
  return {
    boote: rate * anteilZuweisen,
    ankuenfte: rate,
    // Liegt ein Teil der Boote heute ohne den Spieler (Hafenbüro): dann lohnt Umlegen von Hand
    buero: anteilZuweisen < 1,
    foto,
    zuweisen: anteilZuweisen > 0 && rate > 0,
    kassieren: geld > 0 && rate > 0,
    geld: geldTag,
    segler: arten.some((t) => t.sail && handZuweisen(state, ctx, t.size)),
    strom,
    wuensche,
    pool,
    // Alle Wünsche der Stufe erfüllbar: dann kann jeder Gast 4 Anker oder mehr geben
    allesVersorgt: wuensche.length === pool.length,
    gross: gross && arten.some((t) => t.size === gross) && handZuweisen(state, ctx, gross) ? gross : null,
    stamm: (state.modules?.stamm?.liste?.length ?? 0) > 0,
    wenigePlaetze: plaetze.length <= Z.letzter.bisPlaetze,
  };
}

// ---------------------------------------------------------------------------
// Vorlagen der Tagesziele

// zaehlt({ e, boot, ziel, state, ctx, z }) liefert, um wie viel das Ziel wächst.
export const VORLAGEN = {
  einweisen: {
    schweren: ['leicht', 'mittel', 'schwer'],
    machbar: (h) => h.zuweisen && h.boote >= Z.einweisen.abBooten,
    soll: (h, s) => menge(Math.max(Z.einweisen.min, h.boote * Z.einweisen.basisAnteil), s, h.boote * Z.einweisen.maxAnteil, Z.einweisen.min),
    zaehlt: ({ e }) => (e.type === 'moored' && e.hand ? 1 : 0),
    text: (z) => `${z.soll} Boote von Hand einweisen`,
  },
  passgenau: {
    abStufe: 2,
    schweren: ['leicht', 'mittel', 'schwer'],
    machbar: (h) => h.zuweisen && h.boote >= Z.passgenau.abBooten,
    soll: (h, s) => menge(Z.passgenau.basis, s, h.boote * Z.passgenau.maxAnteil),
    zaehlt: ({ e, boot, ctx }) => (e.type === 'moored' && e.hand && passgenau(ctx, boot, e) ? 1 : 0),
    text: (z) => (z.soll === 1 ? 'Ein Boot passgenau einweisen' : `${z.soll} Boote passgenau einweisen`),
    hinweis: 'Die Box ist höchstens ein Fünftel länger als das Boot.',
  },
  wunsch: {
    schweren: ['leicht', 'mittel', 'schwer'],
    machbar: (h) => h.zuweisen && h.wuensche.length > 0 && h.boote >= Z.wunsch.abBooten,
    extra: (h, s, state) => {
      const w = h.wuensche[Math.floor(random(state) * h.wuensche.length)];
      return { wunsch: w, segler: s === 'schwer' && h.segler && w !== 'diesel' };
    },
    soll: (h, s) => menge(Z.wunsch.basis, s, h.boote * Z.wunsch.maxAnteil),
    zaehlt: ({ e, boot, ziel, z, ctx }) => {
      if (e.type !== 'feeReady' || !boot || !z.frisch.includes(boot.id)) return 0;
      if (ziel.extra.segler && !istSegler(ctx, boot.typeId)) return 0;
      const met = Array.isArray(e.wishesMet) ? e.wishesMet : [];
      return met.includes(ziel.extra.wunsch) ? 1 : 0;
    },
    text: (z) => {
      const wer = z.extra.segler ? (z.soll === 1 ? 'Einen Segler' : `${z.soll} Segler`) : z.soll === 1 ? 'Einen Gast' : `${z.soll} Gäste`;
      return `${wer} mit Wunsch ${WUNSCH_NAME[z.extra.wunsch] ?? z.extra.wunsch} versorgen`;
    },
    hinweis: 'Von Hand an einen Platz legen, an dem der Wunsch erfüllt wird.',
  },
  seglerStrom: {
    schweren: ['mittel', 'schwer'],
    machbar: (h) => h.zuweisen && h.segler && h.strom && h.boote >= Z.seglerStrom.abBooten,
    soll: (h, s) => menge(Z.seglerStrom.basis, s, h.boote * Z.seglerStrom.maxAnteil),
    zaehlt: ({ e, boot, ctx, state }) => {
      if (e.type !== 'moored' || !e.hand || !boot || !istSegler(ctx, boot.typeId)) return 0;
      const berth = ctx.berthById[e.berthId];
      return berth && sim.berthHas(state, ctx, berth, 'power') ? 1 : 0;
    },
    text: (z) => `${z.soll} Segelboote an Plätze mit Strom legen`,
  },
  rundum: {
    abStufe: 2,
    schweren: ['mittel', 'schwer'],
    machbar: (h) => h.zuweisen && h.wuensche.length >= Z.rundum.mindestWuensche && h.boote >= Z.rundum.abBooten,
    soll: (h, s) => (s === 'schwer' ? 2 : 1),
    zaehlt: ({ e, boot, z }) => {
      if (e.type !== 'feeReady' || !boot || !z.frisch.includes(boot.id)) return 0;
      const met = Array.isArray(e.wishesMet) ? e.wishesMet.length : e.wishesMet;
      return boot.wishes.length >= Z.rundum.mindestWuensche && met === boot.wishes.length ? 1 : 0;
    },
    text: (z) => (z.soll === 1 ? 'Einem Gast alle Wünsche erfüllen' : `${z.soll} Gästen alle Wünsche erfüllen`),
    hinweis: 'Gäste mit mindestens zwei Wünschen, von Hand eingewiesen.',
  },
  gross: {
    abStufe: 3,
    schweren: ['mittel', 'schwer'],
    machbar: (h) => !!h.gross,
    extra: (h) => ({ groesse: h.gross }),
    soll: (h, s) => (s === 'schwer' ? 2 : 1),
    zaehlt: ({ e, boot, ziel }) => (e.type === 'moored' && e.hand && boot?.size === ziel.extra.groesse ? 1 : 0),
    text: (z) => (z.soll === 1 ? `Ein ${z.extra.groesse}-Schiff einweisen` : `${z.soll} ${z.extra.groesse}-Schiffe einweisen`),
  },
  stammgast: {
    schweren: ['leicht', 'mittel'],
    machbar: (h) => h.zuweisen && h.stamm,
    soll: () => 1,
    zaehlt: ({ e, boot }) => (e.type === 'moored' && e.hand && (boot?.besuche ?? 1) > 1 ? 1 : 0),
    text: () => 'Einen Stammgast von Hand einweisen',
  },
  letzter: {
    schweren: ['schwer'],
    machbar: (h) => h.zuweisen && h.wenigePlaetze,
    soll: () => 1,
    zaehlt: ({ e, state, ctx }) => {
      if (e.type !== 'moored' || !e.hand) return 0;
      const frei = sim.availableBerths(state, ctx).filter((b) => sim.isFree(state, b.id) && !b.reserved);
      return frei.length ? 0 : 1;
    },
    text: () => 'Den letzten freien Platz selbst belegen',
  },
  leinen: {
    schweren: ['leicht', 'mittel', 'schwer'],
    machbar: (h) => !!ECONOMY.leinen && h.ankuenfte >= Z.leinen.abBooten,
    soll: (h, s) => menge(Z.leinen.basis, s, h.ankuenfte * Z.leinen.maxAnteil, Z.leinen.min),
    zaehlt: ({ e }) => (e.type === 'leine' ? 1 : 0),
    text: (z) => `${z.soll} Booten die Leinen annehmen`,
    hinweis: 'Das Tau-Symbol am Platz antippen, wenn ein Gast anlegt (bis Tempo 3x).',
  },
  umlegen: {
    abStufe: 2,
    schweren: ['leicht', 'mittel', 'schwer'],
    machbar: (h) => h.buero && h.ankuenfte >= Z.umlegen.abBooten,
    soll: (h, s) => ({ leicht: 1, mittel: 2, schwer: 3 })[s],
    zaehlt: ({ e }) => (e.type === 'relocated' && e.grund === 'hand' && e.passgenau ? 1 : 0),
    text: (z) => (z.soll === 1 ? 'Ein Boot passgenau umlegen' : `${z.soll} Boote passgenau umlegen`),
    hinweis: 'Ein liegendes Boot in eine Box ziehen, die höchstens ein Fünftel länger ist.',
  },
  foto: {
    schweren: ['leicht', 'mittel'],
    machbar: (h) => h.foto,
    soll: () => 1,
    zaehlt: ({ e }) => (e.type === 'postkarte' ? 1 : 0),
    text: () => 'Einen Fotoauftrag erfüllen',
    hinweis: 'Im Fotomodus das Motiv des Auftrags ins Bild nehmen.',
  },
  kassieren: {
    einmal: true,   // höchstens eine Karte am Tag (mit voller Automatik sonst dreimal dieselbe)
    schweren: ['leicht', 'mittel', 'schwer'],
    machbar: (h) => h.kassieren && h.geld >= 5,
    soll: (h, s) => Math.min(runde5(h.geld * Z.kassieren.anteil * ZAHLEN.schwere[s].soll), runde5(h.geld * Z.kassieren.maxAnteil)),
    zaehlt: ({ e }) => (e.type === 'collected' && e.hand ? e.amount || 0 : 0),
    text: (z) => `${z.soll} € Liegegeld selbst einstreichen`,
    get hinweis() { return wort('Münzen antippen oder mit einem Strich einsammeln.', 'Münzen anklicken oder mit gedrückter Maustaste darüberfahren.'); },
  },
};

/** Box höchstens ein Fünftel länger als das Boot (P10 liefert e.passgenau, sonst selbst rechnen). */
export function passgenau(ctx, boot, e) {
  if (e.passgenau != null) return !!e.passgenau;
  const berth = ctx.berthById[e.berthId];
  return !!(boot && berth && berth.maxLength <= boot.length * Z.passgenau.spielraum);
}

/** Kurzer Text für Karte und Tafel. */
export function text(ziel) {
  const v = VORLAGEN[ziel.art];
  return v ? v.text(ziel) : ziel.art;
}

export function hinweis(ziel) {
  return VORLAGEN[ziel.art]?.hinweis ?? '';
}

/** "5 Tagesziele in einer Woche" (Stern der Woche). */
export function wocheText(w) {
  return `${w?.soll ?? ZAHLEN.woche.sterne} Tagesziele in einer Woche`;
}

// ---------------------------------------------------------------------------
// Belohnungen

/** Bootsarten, die als seltener Gast kommen können: die seltensten, die heute in den Hafen passen. */
export function selteneArten(state, ctx) {
  const mix = ctx.rules.sizeMix[state.stage] || {};
  const arten = sim.eligibleTypes(state, ctx).filter((t) => !t.noWishes && !t.role && t.special !== 'sondergast' && t.size !== 'S');
  // Nur aus den zwei größten Klassen, die heute kommen können, dort die seltensten
  const raenge = [...new Set(arten.map((t) => GROESSE_RANG[t.size] ?? 0))].sort((a, b) => b - a).slice(0, 2);
  return arten
    .filter((t) => raenge.includes(GROESSE_RANG[t.size] ?? 0))
    .map((t) => ({ t, w: (t.weight ?? 1) * (mix[t.size] ?? 0) }))
    .sort((a, b) => (!!b.t.special) - (!!a.t.special) || a.w - b.w || String(a.t.id).localeCompare(String(b.t.id)))
    .slice(0, 3)
    .map((x) => x.t);
}

function belohnungFuer(state, ctx, schwere, z, schonVergeben) {
  const geld = geldFuer(state);
  const g = { art: 'geld', wert: Math.round(geld * ZAHLEN.schwere[schwere].geld) };
  if (schwere === 'leicht') return g;
  const moeglich = [g];
  if (schwere === 'mittel') {
    if (!schonVergeben.has('anker')) moeglich.push({ art: 'anker', wert: ZAHLEN.halberAnker });
    if (!z.gutschein && !schonVergeben.has('gutschein')) {
      moeglich.push({ art: 'gutschein', prozent: ZAHLEN.gutschein.prozent, hoechstens: geld * ZAHLEN.gutschein.hoechstens });
    }
  } else {
    const selten = selteneArten(state, ctx);
    if (selten.length && !z.gast && !schonVergeben.has('gast')) {
      const t = selten[Math.floor(random(state) * selten.length)];
      moeglich.push({ art: 'gast', typeId: t.id, name: t.name });
    }
    const deko = DEKO.find((d) => !z.deko.includes(d.id) && d.id !== z.woche?.deko);
    if (deko && !schonVergeben.has('deko')) moeglich.push({ art: 'deko', id: deko.id, name: deko.name });
    if (!schonVergeben.has('anker')) moeglich.push({ art: 'anker', wert: ZAHLEN.halberAnker });
  }
  return moeglich[Math.floor(random(state) * moeglich.length)];
}

export function belohnungText(b) {
  if (!b) return '';
  switch (b.art) {
    case 'geld': return `${b.wert} €`;
    case 'anker': return 'Alle Gäste im Hafen bewerten ½ Stern besser';
    case 'gutschein': return `Gutschein: ${b.prozent} % zurück beim nächsten Bau`;
    case 'gast': return `Seltener Gast morgen: ${b.name}`;
    case 'deko': return `Für den Hafen: ${b.name}`;
    default: return '';
  }
}

/** Kurzform für die Wahlkarten (schmale Spalten am Handy). */
export function belohnungKurz(b) {
  if (!b) return '';
  switch (b.art) {
    case 'geld': return `${b.wert} €`;
    case 'anker': return '+½ Stern von allen Gästen';
    case 'gutschein': return `${b.prozent} % Bau-Gutschein`;
    case 'gast': return `Seltener Gast: ${b.name}`;
    case 'deko': return `Deko: ${b.name}`;
    default: return '';
  }
}

/**
 * Belohnung gutschreiben. Gibt den Geldbetrag zurück, den der Aufrufer bucht (sim.addIncome).
 * Alles andere ändert den Spielstand direkt.
 */
export function gibBelohnung(state, ctx, b) {
  const z = zielState(state);
  switch (b?.art) {
    case 'geld': return b.wert;
    case 'anker':
      // Wie Strafpunkte, nur andersherum: jeder liegende Gast bewertet bei der Abreise besser
      for (const boot of sim.mooredBoats(state)) if (!boot.stationed) boot.penalty = (boot.penalty || 0) - b.wert;
      return 0;
    case 'gutschein':
      z.gutschein = { prozent: b.prozent, hoechstens: b.hoechstens };
      return 0;
    case 'gast':
      z.gast = { typeId: b.typeId, name: b.name, ab: state.day + 1 };
      return 0;
    case 'deko':
      if (!z.deko.includes(b.id)) z.deko.push(b.id);
      return 0;
    default: return 0;
  }
}

/** Gutschein beim nächsten Bau einlösen. Gibt den Betrag zurück, den es zurückgibt (0 ohne Gutschein). */
export function loeseGutschein(state, kosten) {
  const z = zielState(state);
  if (!z.gutschein || !(kosten > 0)) return 0;
  const betrag = Math.min(z.gutschein.hoechstens, Math.round((kosten * z.gutschein.prozent) / 100));
  z.gutschein = null;
  return betrag;
}

/**
 * Hook 'arrival': Am Tag nach der Belohnung wird ein ankommendes Boot zum seltenen Gast.
 * Stammgäste bleiben, wer sie sind; dann ist das nächste Boot dran.
 */
export function seltenerGastHook({ state, ctx, boat }) {
  const z = zielState(state);
  if (!z.gast || state.day < z.gast.ab || boat.stationed || boat.stammId) return;
  if (!machSelten(state, ctx, boat, z.gast.typeId)) {
    // Passt heute nicht (anderer Hafen, andere Stufe): eine andere seltene Art versuchen
    const andere = selteneArten(state, ctx).find((t) => machSelten(state, ctx, boat, t.id));
    if (!andere) return;
  }
  z.gast = null;
}

function machSelten(state, ctx, boat, typeId) {
  const type = ctx.typeById[typeId];
  if (!type || type.minStage > state.stage) return false;
  const modelle = (type.models || []).filter((m) => (m.minStage ?? type.minStage) <= state.stage);
  for (let versuch = 0; versuch < 8; versuch++) {
    const model = modelle.length ? modelle[Math.floor(random(state) * modelle.length)] : null;
    const mass = (k) => (model && model[k] != null ? model[k] : Array.isArray(type[k]) ? randomRange(state, ...type[k]) : boat[k]);
    const neu = { size: type.size, length: mass('length'), beam: mass('beam'), draft: mass('draft'), stationed: false };
    if (!sim.couldEverFit(state, ctx, neu)) continue;
    const r = ctx.rules;
    const wuensche = type.noWishes ? [] : boat.wishes.filter(
      (w) => (type.motor || !(r.motorOnlyWishes || []).includes(w)) && (!r.wishSizes?.[w] || r.wishSizes[w].includes(type.size)),
    );
    Object.assign(boat, neu, {
      typeId: type.id, modelId: model ? model.id : null, name: model ? model.name : type.name, kind: type.kind,
      motor: type.motor, special: type.special, dayVisitors: type.dayVisitors, wishes: wuensche, selten: true,
    });
    if (boat.bootsname) {
      const haefen = heimathaefen(state.region, type.size);
      if (haefen?.length) boat.heimathafen = haefen[Math.floor(random(state) * haefen.length)];
    }
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Karten, Wahl, Woche

/** Drei Karten für den aktuellen Tag (leicht, mittel, schwer). Im Winter keine, in Stufe 1 erst ab Tag ZAHLEN.abTag. */
export function neueKarten(state, ctx) {
  const z = zielState(state);
  z.tag = state.day;
  z.karten = [];
  z.gewaehlt = null;
  z.frisch = [];
  if (sim.season(state, ctx).winter) return z.karten;
  // P95 (V02): Am Anfang zuerst nur Hafen und Boote. In Stufe 1 gibt es die Kartenwahl erst ab Tag ZAHLEN.abTag;
  // ohne Karten beginnt auch der Stern der Woche erst dann (neueWoche), und das Schild "Heute" bleibt weg.
  if (state.stage <= 1 && state.day < (ZAHLEN.abTag ?? 1)) return z.karten;
  const h = lage(state, ctx);
  const benutzt = new Set();
  const vergeben = new Set();
  for (const schwere of SCHWEREN) {
    const passend = Object.entries(VORLAGEN)
      .filter(([, v]) => (v.abStufe ?? 1) <= state.stage && v.schweren.includes(schwere) && v.machbar(h))
      .map(([k]) => k);
    if (!passend.length) continue;
    const frei = passend.filter((k) => !benutzt.has(k));
    // Notfalls eine Art zweimal, aber nie eine, die nur einmal am Tag gehen soll (Liegegeld einstreichen)
    const auswahl = frei.length ? frei : passend.filter((k) => !VORLAGEN[k].einmal);
    if (!auswahl.length) continue;
    const art = auswahl[Math.floor(random(state) * auswahl.length)];
    benutzt.add(art);
    const v = VORLAGEN[art];
    const ziel = { art, schwere, soll: 0, ist: 0, erledigt: false };
    if (v.extra) ziel.extra = v.extra(h, schwere, state);
    ziel.soll = v.soll(h, schwere);
    ziel.belohnung = belohnungFuer(state, ctx, schwere, z, vergeben);
    vergeben.add(ziel.belohnung.art);
    z.karten.push(ziel);
  }
  return z.karten;
}

/** Spieler nimmt eine Karte. Nur einmal am Tag. */
export function waehle(state, index) {
  const z = zielState(state);
  if (z.gewaehlt != null || !z.karten[index]) return false;
  z.gewaehlt = index;
  return true;
}

/**
 * Neue Woche für den Stern: soll Tagesziele in ZAHLEN.woche.tage Saisontagen. Nur, wenn es heute
 * Tageskarten gibt (sonst wäre der Stern nicht zu schaffen: Winter, Hafen ohne eigene Handgriffe).
 */
export function neueWoche(state, ctx) {
  const z = zielState(state);
  z.woche = null;
  delete z.wocheNeu;
  if (sim.season(state, ctx).winter) return null;
  if (!z.karten.length) return null;
  const deko = DEKO.find((d) => !z.deko.includes(d.id));
  z.woche = {
    ist: 0, soll: ZAHLEN.woche.sterne, tage: ZAHLEN.woche.tage, erledigt: false,
    geld: geldFuer(state) * ZAHLEN.woche.geld, deko: deko ? deko.id : null,
  };
  return z.woche;
}

/**
 * Neuer Tag: Tageskarten neu, Wochenziel weiterzählen (nur Saisontage). Gibt true zurück,
 * wenn sich etwas geändert hat.
 */
export function tageswechsel(state, ctx) {
  const z = zielState(state);
  if (z.tag === state.day) {
    // Umgebauter alter Spielstand (migriereZiele): die Woche beginnt gleich, nicht erst morgen
    if (z.wocheNeu && !z.woche) return !!neueWoche(state, ctx);
    return false;
  }
  const vorherSaison = z.tag > 0 && z.tag < state.day && !sim.season({ ...state, day: z.tag }, ctx).winter;
  if (z.woche && vorherSaison) z.woche.tage -= Math.min(state.day - z.tag, z.woche.tage);
  if (z.woche && z.woche.tage <= 0) z.woche = null;
  // Abgereiste Boote aus der Liste der von Hand eingewiesenen nehmen
  for (const id of Object.keys(z.hand)) if (!state.boats[id]) delete z.hand[id];
  neueKarten(state, ctx);
  if (!z.woche) neueWoche(state, ctx);
  return true;
}

/**
 * Ein Ereignis der Regeln auswerten (die Objekte aus sim.js, z. B. { type: 'moored', boatId, berthId, hand }).
 * Gibt zurück, was gerade erreicht wurde: { tag: ziel | null, woche: woche | null }.
 * Die Belohnung bucht der Aufrufer (gibBelohnung).
 */
export function werteAus(state, ctx, e) {
  const z = zielState(state);
  const boot = e.boatId != null ? state.boats[e.boatId] : null;
  if (e.type === 'moored' && e.hand) {
    z.hand[e.boatId] = state.day;
    if (!z.frisch.includes(e.boatId)) z.frisch.push(e.boatId);
  }
  const info = { e, boot, state, ctx, z };
  const out = { tag: null, woche: null };
  const ziel = z.tag === state.day ? gewaehlt(state) : null;
  if (ziel && !ziel.erledigt) {
    const plus = VORLAGEN[ziel.art]?.zaehlt({ ...info, ziel }) || 0;
    if (plus) {
      ziel.ist = Math.min(ziel.soll, ziel.ist + plus);
      if (ziel.ist >= ziel.soll) { ziel.erledigt = true; z.geschafft = (z.geschafft || 0) + 1; out.tag = ziel; }
    }
  }
  // Stern der Woche: jedes geschaffte Tagesziel ist ein Stern
  const w = z.woche;
  if (out.tag && w && !w.erledigt && !sim.season(state, ctx).winter) {
    w.ist = Math.min(w.soll, w.ist + 1);
    if (w.ist >= w.soll) { w.erledigt = true; out.woche = w; }
  }
  // Die Münze beim Anlegen gehört zum frisch eingewiesenen Boot, danach zählt es nicht mehr als frisch
  if (e.type === 'feeReady' && boot) z.frisch = z.frisch.filter((id) => id !== boot.id);
  if (e.type === 'departed') delete z.hand[e.boatId];
  return out;
}

/** Wochenziel gutschreiben: Geld zurückgeben, Deko eintragen. */
export function gibWochenBelohnung(state, w) {
  const z = zielState(state);
  // Schon auf anderem Weg verdient (alter Spielstand): das nächste freie Stück
  if (w.deko && z.deko.includes(w.deko)) w.deko = DEKO.find((d) => !z.deko.includes(d.id))?.id ?? null;
  if (w.deko) z.deko.push(w.deko);
  return w.geld || 0;
}

// ---------------------------------------------------------------------------
// Im Browser: Knopf "Tagesziel" links unter dem Wetter, aufklappbar mit Karten und Wochenziel.
// Die Pixel-Oberfläche (ui/oberflaeche.js) stellt .hm-tafel in die linke Spalte und gibt
// Knopf und Liste ihren Rahmen; hier nur der Inhalt.

const CSS = `
.hm-tafel { position: absolute; left: calc(12px + env(safe-area-inset-left, 0px)); z-index: 5;
  top: var(--hm-tafel-top, 64px); font: 600 14px system-ui, sans-serif; color: #283648; }
.hm-tafel > button { min-height: 44px; padding: 0 14px; border: 0; border-radius: 22px; cursor: pointer;
  background: rgba(255,252,246,.92); color: #283648; font: inherit; box-shadow: 0 2px 8px rgba(0,0,0,.12); }
.hm-tafel ul { list-style: none; margin: 6px 0 0; padding: 8px 12px; border-radius: 12px; max-width: 300px;
  background: rgba(255,252,246,.95); box-shadow: 0 2px 8px rgba(0,0,0,.12); }
.hm-tafel li { padding: 4px 0; }
.hm-tafel .tz-kopf { font-weight: 600; }
.hm-tafel .tz-klein { display: block; font-weight: 400; font-size: max(13px, .86em); opacity: .75; margin-top: 2px; }
.hm-tafel .tz-schwere.schwer { color: #b3472f; opacity: 1; }
.hm-tafel .tz-schwere.mittel { color: #8a6a12; opacity: 1; }
.hm-tafel .tz-text { font-weight: 600; }
.hm-tafel .tz-schwere { font-size: max(11px, .78em); letter-spacing: .04em; text-transform: uppercase; opacity: .7; }
.hm-tafel .tz-lohn { font-weight: 400; font-size: .88em; color: #2d6f80; }
/* Kartenwahl: drei Karten nebeneinander, jede Karte ist ein Knopf (Tipp nimmt das Ziel) */
.hm-tafel > ul.tz-wahl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px;
  box-sizing: border-box; width: min(470px, calc(100vw - 24px)); max-width: none; padding: 6px; }
.hm-tafel > ul.tz-wahl > li { grid-column: 1 / -1; }
.hm-tafel > ul.tz-wahl > li.tz-karte { grid-column: auto; display: flex; padding: 0; border-top: 0; }
.hm-tafel .tz-nehmen { display: flex; flex-direction: column; align-items: stretch; gap: 2px; width: 100%; min-width: 0;
  min-height: 0; margin: 0; padding: 6px 6px 6px; border: 0; border-radius: 6px; background: #fff; color: inherit;
  text-align: left; cursor: pointer; font: inherit; font-weight: 400; line-height: 1.2; }
.hm-tafel .tz-nehmen .tz-text { flex: 1 1 auto; overflow-wrap: anywhere; hyphens: auto; hyphenate-limit-chars: 8 4 4; }   /* kein "Es-sen" (Zusammenspiel 2) */
.hm-tafel .tz-nehmen-wort { margin-top: 4px; padding: 3px 0; text-align: center; background: #23897d; color: #fff; font-weight: 600; }
.hm-tafel .tz-woche-kurz { display: flex; gap: 8px; align-items: baseline; }
.hm-tafel .tz-woche-kurz > .tz-woche-text { flex: 1 1 auto; min-width: 0; }
.hm-tafel .tz-woche-kurz { margin: 0; }
.hm-tafel .tz-woche-kurz .tz-stand { order: 2; flex: none; font-variant-numeric: tabular-nums; }
/* Stern der Woche (Zielbrett, P92): je erfülltes Tagesziel ein goldener Pixelstern */
.hm-tafel .tz-sterne { display: inline-flex; gap: 1px; flex: none; align-items: center; vertical-align: middle; }
.hm-tafel .tz-sterne > i { display: block; width: 12px; height: 12px; background: rgba(36,54,74,.4);
  -webkit-mask: var(--px-stern) center / contain no-repeat; mask: var(--px-stern) center / contain no-repeat; }
.hm-tafel .tz-sterne > i.an { background: #e8a317; }
.hm-tafel .tz-stern-kurz { display: inline-flex; align-items: center; gap: 2px; flex: none; font-size: .9em; font-variant-numeric: tabular-nums; }
.hm-tafel .tz-stern-kurz > i { display: block; width: 14px; height: 14px; background: rgba(36,54,74,.4);
  -webkit-mask: var(--px-stern) center / contain no-repeat; mask: var(--px-stern) center / contain no-repeat; }
.hm-tafel .tz-stern-kurz > i.an, .hm-tafel > button.tz-woche-voll .tz-stern-kurz > i { background: #e8a317; }
.hm-tafel > button[aria-expanded="true"] .tz-stern-kurz > i:not(.an) { background: rgba(255,250,240,.5); }
.hm-tafel .tz-ziel .tz-stand { float: right; font-variant-numeric: tabular-nums; opacity: .8; margin-left: 8px; }
.hm-tafel li.erledigt .tz-text { color: #3f8f55; }
.hm-tafel .tz-balken { height: 6px; margin-top: 4px; background: rgba(36,54,74,.12); }
.hm-tafel .tz-balken > i { display: block; height: 100%; background: #f2c14e; }
.hm-tafel li.erledigt .tz-balken > i { background: #3f8f55; }
.hm-tafel .tz-notiz { margin: 4px 0 0; padding: 6px 10px; max-width: 280px; background: #f2c14e; color: #283648;
  font-weight: 600; font-size: .92em; pointer-events: none; }
.hm-tafel.jubel > button { animation: hm-tafel-jubel .8s ease-out; }
@keyframes hm-tafel-jubel { 0% { transform: scale(1); } 30% { transform: scale(1.15); background: #f2c14e; } 100% { transform: scale(1); } }
.hm-neu #hm-seite .hm-tafel li.tz-klein { padding: 3px 0; margin: 0; }
.hm-neu .hm-tafel .tz-notiz { border-image-source: var(--rahmen-gold); background: none; padding: 6px 10px; }
.hm-neu .hm-tafel .tz-balken { height: calc(var(--hm-px, 2px) * 3); background: var(--hm-mulde); box-shadow: inset 0 0 0 var(--hm-px, 2px) rgba(36,54,74,.3); }
.hm-neu .hm-tafel .tz-balken > i { background: var(--hm-gold); }
.hm-neu .hm-tafel li.erledigt .tz-balken > i, .hm-neu .hm-tafel li.erledigt .tz-text { background: none; color: var(--hm-meer); }
.hm-neu .hm-tafel li.erledigt .tz-balken > i { background: var(--hm-meer); }
.hm-neu .hm-tafel .tz-notiz { font-family: var(--hm-pixel); }
.hm-neu #hm-seite .hm-tafel > ul.tz-wahl { padding: 6px; font-size: calc(var(--hm-s) - 1px);
  width: min(470px, calc(100vw - 2 * var(--hm-rand) - var(--hm-safe-left) - var(--hm-safe-right))); max-height: none; overflow: visible; }
.hm-neu #hm-seite .hm-tafel > ul.tz-wahl > li { border-top: 0; }
.hm-neu #hm-seite .hm-tafel > ul.tz-wahl > li.tz-klein { padding: 0 2px 2px; }
.hm-neu .hm-tafel .tz-nehmen.hm-knopf { min-height: 0; padding: 6px 7px 7px; font-size: inherit; font-weight: 400; line-height: 1.2;
  border-image-source: var(--rahmen-papier); color: var(--hm-tinte); }
.hm-neu .hm-tafel .tz-nehmen.hm-knopf:hover { border-image-source: var(--rahmen-gold); }
.hm-neu .hm-tafel .tz-nehmen .tz-text { font-weight: 600; }
.hm-neu .hm-tafel .tz-nehmen .tz-lohn { color: var(--hm-meer); }
.hm-neu .hm-tafel .tz-nehmen-wort { background: none; border-style: solid; border-color: transparent; border-width: var(--hm-rahmen-breite);
  border-image: var(--rahmen-meer) 3 3 4 3 fill / var(--hm-rahmen-breite) stretch; padding: 1px 0 2px; }
.hm-neu .hm-tafel > button.tz-neu { border-image-source: var(--rahmen-gold); }
.hm-tafel > button.tz-neu, .hm-neu #hm-seite .hm-tafel > button.tz-neu { position: relative; }
.hm-tafel .tz-kurz { display: none; }
/* Handy hochkant (P95): das Schild "Heute" ist kurz, damit Hafenziel, Heute und Auftrag in eine Zeile passen */
@media (max-width: 599px) and (orientation: portrait) {
  .hm-neu .hm-tafel .tz-lang, .hm-neu .hm-tafel .tz-heute-wort { display: none; }
  .hm-neu .hm-tafel .tz-kurz { display: inline; }
}
/* Neue Karten liegen bereit: kleiner Pixelpunkt blinkt am Schild, bis die Wahl offen war */
.hm-tafel > button.tz-neu::after { content: ''; position: absolute; top: -4px; right: -4px; width: 10px; height: 10px;
  background: #ee6454; box-shadow: 0 0 0 2px #fffaf0; animation: hm-tz-punkt 1s steps(2) infinite; }
.hm-tafel > button.tz-neu[aria-expanded="true"]::after { display: none; }
@keyframes hm-tz-punkt { 50% { opacity: .25; } }
@media (prefers-reduced-motion: reduce) { .hm-tafel > button.tz-neu::after { animation: none; } }
@media (prefers-reduced-motion: reduce) { .hm-tafel.jubel > button { animation: none; } }
body.hm.foto .hm-tafel { display: none; }
/* Solange die Wahl offen ist, wartet der Bau-Tipp "Als Nächstes" (sonst läge die Wahl darüber) */
.hm-neu:has(.hm-tafel > ul.tz-wahl:not([hidden])) #bau-tipp { visibility: hidden; }
/* Abends hat der Tagesabschluss Vorrang: die Tafel tritt zurück, bis er zu ist */
body.ta-offen .hm-tafel { visibility: hidden; }
/* Handy: Kopfzeile weg (der Einstieg erklärt sie). Die anderen Schilder bleiben an ihrem Platz und treten
   nur blass zurück (ui/zielbrett.js, W2-26), damit ein zweiter Tipp auf "Wählen" die Wahl wieder schließt. */
@media (max-width: 599px), (max-height: 499px) {
  .hm-neu #hm-seite .hm-tafel > ul.tz-wahl > li.tz-kopf-kurz { display: none; }
}
/* Handy hochkant: Wochenziel in einer Zeile (voller Text im Titel und in der Tafel nach der Wahl) */
@media (max-width: 599px) {
  .hm-neu #hm-seite .hm-tafel > ul.tz-wahl > li.tz-woche-kurz > .tz-woche-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hm-neu #hm-seite .hm-tafel > ul.tz-wahl { gap: 4px; padding: 4px; }
  .hm-neu .hm-tafel .tz-nehmen.hm-knopf { padding: 4px 6px 5px; }
  .hm-neu .hm-tafel .tz-nehmen-wort { margin-top: 2px; padding: 0 0 1px; font-size: calc(var(--hm-s) - 2px); }
}
/* Handy quer: Kartenwahl als Blatt rechts neben der linken Spalte,
   die Zeitsteuerung unten links bleibt frei und sichtbar */
@media (max-height: 499px) and (orientation: landscape) {
  .hm-neu #hm-seite .hm-tafel > ul.tz-wahl {
    position: fixed; z-index: 16; width: auto; max-width: 560px;
    left: calc(var(--hm-links) + min(280px, 40vw) + 8px);
    right: calc(var(--hm-rand) + var(--hm-safe-right) + var(--hm-bauen) + 16px);   /* Bauen unten rechts bleibt frei */
    top: calc(var(--hm-oben) + var(--hm-knopf) + 8px);
    max-height: calc(100dvh - var(--hm-oben) - var(--hm-knopf) - var(--hm-bauen) - var(--hm-safe-bottom) - 28px);
    align-content: start;
  }
  .hm-neu #hm-seite .hm-tafel > ul.tz-wahl > li.tz-kopf-kurz { display: none; }
  .hm-neu:has(#hm-seite .hm-tafel > ul.tz-wahl:not([hidden])) #hm-zeit { visibility: visible; }
}
`;

function el(tag, attrs = {}, ...kinder) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kinder) if (k != null) n.append(k);
  return n;
}

function balken(ist, soll) {
  const b = el('div', { class: 'tz-balken', 'aria-hidden': 'true' });
  const i = document.createElement('i');
  i.style.width = `${Math.round(Math.min(1, soll ? ist / soll : 0) * 100)}%`;
  b.append(i);
  return b;
}

const stand = (z) => (z.art === 'kassieren' ? `${z.ist}/${z.soll} €` : `${z.ist}/${z.soll}`);

/** Sterne der Woche als kleine Pixelsterne (gold = erfüllt), für die Tafel. */
function sterne(w, klasse = 'tz-sterne') {
  const n = el('span', { class: klasse, 'aria-hidden': 'true' });
  for (let i = 0; i < w.soll; i++) n.append(el('i', { class: i < w.ist ? 'an' : '' }));
  return n;
}

/** Kurzform am Schild: ein Stern und "2/5", damit das Schild schmal bleibt (Handy quer). */
function sternKurz(w) {
  return el('span', { class: 'tz-stern-kurz', 'aria-hidden': 'true' }, el('i', { class: w.ist > 0 ? 'an' : '' }), el('span', { text: `${w.ist}/${w.soll}` }));
}

export async function init(game) {
  const api = await regelnBereit(game);
  const st = () => api.state;
  api.addHook('arrival', seltenerGastHook);

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const tafel = el('div', { class: 'hm-tafel' });
  const knopf = el('button', { type: 'button', 'aria-expanded': 'false' });
  const liste = el('ul', { hidden: true });
  const notiz = el('p', { class: 'tz-notiz hm-px', role: 'status', hidden: true });
  tafel.append(knopf, liste, notiz);
  (document.getElementById('game') || document.body).appendChild(tafel);

  // Ohne Pixel-Oberfläche: unter die obere Leiste und unter den Wetter-Knopf
  function lageAlt() {
    if (tafel.closest('#hm-seite')) return;
    let unten = document.getElementById('hud-top')?.getBoundingClientRect().bottom ?? 56;
    const wetter = document.getElementById('weather-chip');
    if (wetter && !wetter.hidden) {
      const r = wetter.getBoundingClientRect();
      if (r.width && r.left < 320 && r.top < unten + 60) unten = Math.max(unten, r.bottom);
    }
    tafel.style.setProperty('--hm-tafel-top', `${Math.round(unten + 8)}px`);
  }
  game.on('resize', lageAlt);
  window.addEventListener('resize', lageAlt);
  lageAlt();
  setTimeout(lageAlt, 500);

  // Tagesabschluss (P15) offen? Dann wartet die Kartenwahl, bis er zu ist.
  const abschlussOffen = () => document.body.classList.contains('ta-offen') || !!game.tagesabschluss?.beschaeftigt?.();
  function auf(offen) {
    if (offen && abschlussOffen()) game.tagesabschluss?.schliesse?.();
    liste.hidden = !offen;
    knopf.setAttribute('aria-expanded', String(offen));
    if (offen) zeichne();
    passeHoehe();
  }
  // Die offene Tafel endet über Zeitsteuerung, Kassieren und Bauen, statt sie zu verdecken
  function passeHoehe() {
    if (liste.hidden) return;
    liste.style.maxHeight = '';
    const r = liste.getBoundingClientRect();
    if (!r.width) return;
    let unten = window.innerHeight - 8;
    for (const id of ['hm-zeit', 'btn-collect', 'btn-build']) {
      const n = document.getElementById(id);
      const q = n?.getBoundingClientRect();
      if (!q || !q.width || n.hidden || getComputedStyle(n).visibility === 'hidden') continue;
      if (q.right <= r.left || q.left >= r.right || q.top <= r.top) continue;
      unten = Math.min(unten, q.top - 8);
    }
    liste.style.maxHeight = `${Math.max(120, Math.floor(unten - r.top))}px`;
  }
  window.addEventListener('resize', () => requestAnimationFrame(passeHoehe));
  knopf.addEventListener('click', () => auf(liste.hidden));
  // Antippen der Karte klappt die Tafel wieder zu, damit sie keine Bojen verdeckt
  game.on('tap', () => auf(false));

  let notizTimer = 0;
  let aufgeschoben = null;
  function melde(textInhalt) {
    if (abschlussOffen()) { aufgeschoben = textInhalt; return; }
    notiz.textContent = textInhalt;
    notiz.hidden = false;
    clearTimeout(notizTimer);
    notizTimer = setTimeout(() => { notiz.hidden = true; }, 4500);
  }
  function jubel() {
    tafel.classList.remove('jubel'); void tafel.offsetWidth; tafel.classList.add('jubel');
    haptic([20, 40, 20]);
  }

  // Die ganze Karte ist der Knopf: ein Tipp nimmt das Ziel. Kurze Belohnung auf der Karte,
  // der volle Text steht im Titel und in der Ansage.
  function karteLi(ziel, i) {
    const lang = belohnungText(ziel.belohnung);
    const li = el('li', { class: 'tz-karte' },
      el('button', {
        type: 'button', class: `tz-nehmen hm-knopf ${ziel.schwere}`, title: lang,
        'aria-label': `Nehmen: ${text(ziel)}. ${SCHWERE_NAME[ziel.schwere]}, Belohnung: ${lang}`,
        onclick: (ev) => { ev.stopPropagation(); nimm(i); },
      },
      el('span', { class: `tz-schwere ${ziel.schwere}`, text: SCHWERE_NAME[ziel.schwere] }),
      el('span', { class: 'tz-text', text: text(ziel) }),
      el('span', { class: 'tz-lohn', text: belohnungKurz(ziel.belohnung) }),
      el('span', { class: 'tz-nehmen-wort', 'aria-hidden': 'true', text: 'Nehmen' })),
    );
    return li;
  }

  function zeichne() {
    const z = zielState(st());
    const ziel = gewaehlt(st());
    const winter = sim.season(st(), api.ctx).winter;
    const etwas = z.karten.length || z.woche;
    // Kein totes Element: ohne Karten und ohne Wochenziel keine Tafel
    tafel.hidden = !etwas;
    if (!etwas) return;

    // Schild: "Heute" mit Stand des Tagesziels, dahinter die Sterne der Woche (Zielbrett Platz 2)
    const w = z.woche;
    const wocheLabel = w ? ` Woche: ${w.ist} von ${w.soll} Sternen.` : '';
    const zahl = (t) => el('span', { class: 'hm-chip-zahl' }, t);
    knopf.classList.toggle('tz-neu', !ziel && z.karten.length > 0);
    if (!ziel && z.karten.length) {
      // Beim Wählen ohne Sterne: das Schild ist schon lang, die Wahl zeigt die Woche
      // Handy hochkant (P95): nur "Wählen" neben dem Symbol, das ganze Wort steht im aria-label
      knopf.replaceChildren(el('span', { class: 'hm-chip-text tz-lang', text: 'Tagesziel wählen' }), el('span', { class: 'hm-chip-text tz-kurz', text: 'Wählen' }));
      knopf.setAttribute('aria-label', `Tagesziel wählen: drei Karten liegen bereit.${wocheLabel}`);
    } else if (ziel) {
      knopf.replaceChildren(...[el('span', { class: 'hm-chip-text tz-heute-wort', text: 'Heute' }), zahl(ziel.erledigt ? 'geschafft' : stand(ziel)), w ? sternKurz(w) : null].filter(Boolean));
      knopf.setAttribute('aria-label', `Tagesziel: ${text(ziel)}, ${ziel.erledigt ? 'geschafft' : `${ziel.ist} von ${ziel.soll}`}.${wocheLabel}`);
    } else {
      knopf.replaceChildren(...[el('span', { class: 'hm-chip-text', text: winter ? 'Tagesziel ruht' : 'Heute' }), w ? sternKurz(w) : null].filter(Boolean));
      knopf.setAttribute('aria-label', `${winter ? 'Tagesziele ruhen im Winter.' : 'Heute kein Tagesziel.'}${wocheLabel}`);
    }
    knopf.classList.toggle('tz-woche-voll', !!w?.erledigt);
    if (liste.hidden) return;

    const zeilen = [];
    const waehlen = !ziel && z.karten.length > 0;
    if (waehlen) {
      // Kompakt, damit am Handy alles ohne Scrollen passt: Kopf, Wochenziel in einer Zeile, drei Karten
      zeilen.push(el('li', { class: 'tz-klein tz-kopf-kurz', text: 'Nimm ein Ziel. Es zählt nur, was du selbst tust.' }));
      if (z.woche) {
        zeilen.push(el('li', { class: 'tz-klein tz-woche-kurz', title: `Stern der Woche: ${wocheText(z.woche)}` },
          sterne(z.woche, 'tz-sterne tz-stand'),
          el('span', { class: 'tz-woche-text', text: `Woche: ${z.woche.ist} von ${z.woche.soll} Tageszielen` })));
      }
      z.karten.forEach((k, i) => zeilen.push(karteLi(k, i)));
      liste.classList.add('tz-wahl');
      liste.replaceChildren(...zeilen);
      passeHoehe();
      return;
    }
    liste.classList.remove('tz-wahl');
    if (ziel) {
      const h = hinweis(ziel);
      zeilen.push(el('li', { class: `tz-ziel${ziel.erledigt ? ' erledigt' : ''}` },
        el('span', { class: 'tz-stand', text: ziel.erledigt ? 'geschafft' : stand(ziel) }),
        el('span', { class: 'tz-text', text: text(ziel) }),
        el('span', { class: 'tz-klein', text: `${SCHWERE_NAME[ziel.schwere]}. Belohnung: ${belohnungText(ziel.belohnung)}` }),
        h ? el('span', { class: 'tz-klein', text: h }) : null,
        balken(ziel.ist, ziel.soll)));
    }
    if (z.woche) {
      const w = z.woche;
      const deko = w.deko ? DEKO.find((d) => d.id === w.deko) : null;
      const rest = winter ? 'ruht im Winter' : w.erledigt ? 'geschafft' : w.tage === 1 ? 'letzter Tag' : `noch ${w.tage} Tage`;
      zeilen.push(el('li', { class: `tz-ziel tz-woche${w.erledigt ? ' erledigt' : ''}` },
        sterne(w, 'tz-sterne tz-stand'),
        el('span', { class: 'tz-text', text: `Stern der Woche` }),
        el('span', { class: 'tz-klein', text: `${wocheText(w)}, ${rest}. Belohnung: ${w.geld} €${deko ? ` und ${deko.name}` : ''}` })));
    }
    const extras = [];
    if (z.gutschein) extras.push(`Gutschein: ${z.gutschein.prozent} % zurück beim nächsten Bau (bis ${z.gutschein.hoechstens} €)`);
    if (z.gast) extras.push(`Seltener Gast unterwegs: ${z.gast.name}`);
    if (z.deko.length) extras.push(`Deko im Hafen: ${z.deko.length} von ${DEKO.length}`);
    if (extras.length) zeilen.push(el('li', { class: 'tz-klein' }, ...extras.map((t) => el('span', { class: 'tz-klein', text: t }))));
    liste.replaceChildren(...zeilen);
    passeHoehe();
  }

  function nimm(i) {
    if (!waehle(st(), i)) return;
    const ziel = gewaehlt(st());
    game.emit('sound', 'auswahl');
    game.emit('ziel:gewaehlt', { art: ziel.art, text: text(ziel), schwere: ziel.schwere });
    zeichne();
    game.emit('sim:change', { reason: 'ziel' });
  }

  // mitWoche: der Stern der Woche wird mit diesem Tagesziel voll. Dann eine gemeinsame Notiz, in der die
  // Belohnung des Tagesziels nicht untergeht (W2-26, ziele C2), und nur ein Klang.
  function belohne(ziel, mitWoche = false) {
    const b = ziel.belohnung;
    const geld = gibBelohnung(st(), api.ctx, b);
    if (geld > 0) api.addIncome(geld, 'tagesziele');
    if (b.art === 'deko') game.emit('ziel:deko', { id: b.id, name: b.name });
    if (!mitWoche) game.emit('sound', 'fertig');
    game.emit('ziel:erreicht', { art: ziel.art, text: text(ziel), belohnung: b, belohnungText: belohnungText(b) });
    const w = zielState(st()).woche;
    if (!mitWoche) {
      melde(`Tagesziel geschafft: ${belohnungText(b)}${w && !w.erledigt ? ` · Woche ${w.ist} von ${w.soll}` : ''}`);
      jubel();
    }
    return belohnungKurz(b);
  }

  function belohneWoche(w, tagLohn = '') {
    const geld = gibWochenBelohnung(st(), w);
    if (geld > 0) api.addIncome(geld, 'tagesziele', 'woche');
    const deko = w.deko ? DEKO.find((d) => d.id === w.deko) : null;
    if (deko) game.emit('ziel:deko', { id: deko.id, name: deko.name });
    // Ein schöner, aber kein großer Moment: der Klang eines Erfolgs, nicht der des Aufstiegs (ton C2)
    game.emit('sound', 'erfolg');
    game.emit('wochenziel:erreicht', { art: 'sterne', text: wocheText(w), geld: w.geld, deko: w.deko });
    const lohn = `${w.geld} €${deko ? ` und ${deko.name}` : ''}`;
    melde(tagLohn ? `Tagesziel ${tagLohn} · Stern der Woche ${lohn}` : `Stern der Woche: ${lohn}`);
    jubel();
  }

  // Morgens: erst der Tagesabschluss, dann die Kartenwahl (einmal pro Tag von selbst)
  let wahlWartet = false;
  // Jorven 14.11.: Die Wahl klappt nicht mehr von selbst auf (verdeckte zu viel). Morgens hüpft nur das
  // Schild "Tagesziel wählen" mit blinkendem Punkt (tz-neu); die Karten kommen erst auf Tipp.
  function morgenWahl() {
    wahlWartet = false;
    if (gewaehlt(st()) || !zielState(st()).karten.length) return;
    zeichne();
    jubel();
  }
  function nachAbschluss() {
    if (aufgeschoben) { const t = aufgeschoben; aufgeschoben = null; melde(t); }
    if (wahlWartet) morgenWahl();
  }
  game.on('tagesabschluss:fertig', nachAbschluss);
  // Abends klappt die Tafel zu: eine offen gelassene Wahl liegt sonst morgens über dem Abschluss
  let abendGewesen = false;   // von selbst nur nach einem echten Abend, nicht beim Laden oder neuen Spiel
  game.on('sim:dayEnd', () => { abendGewesen = true; auf(false); });
  game.on('tagesabschluss:zu', () => setTimeout(() => { if (!abschlussOffen()) nachAbschluss(); }, 0));

  function pruefeTag() {
    if (tageswechsel(st(), api.ctx)) zeichne();
  }
  let wahlTag = 0;
  function neuerMorgen() {
    pruefeTag();
    const z = zielState(st());
    if (!abendGewesen || wahlTag === st().day || z.tag !== st().day || !z.karten.length || gewaehlt(st())) return;
    abendGewesen = false;
    wahlTag = st().day;
    wahlWartet = true;
    if (!abschlussOffen()) morgenWahl();
  }

  function werte(e) {
    pruefeTag();
    const r = werteAus(st(), api.ctx, e);
    const tagLohn = r.tag ? belohne(r.tag, !!r.woche) : '';
    if (r.woche) belohneWoche(r.woche, tagLohn);
    if (r.tag || r.woche || gewaehlt(st()) || zielState(st()).woche) zeichne();
  }
  for (const typ of ['moored', 'feeReady', 'collected', 'departed', 'relocated']) game.on(`sim:${typ}`, werte);
  // Handgriffe, die auch mit voller Büro-Automatik bleiben (W2-26): Leinen annehmen, Fotoauftrag erfüllen
  game.on('leinen:angenommen', (e) => werte({ type: 'leine', platz: e?.platz }));
  game.on('postkarte:neu', (e) => werte({ type: 'postkarte', motiv: e?.motiv }));
  // Seltener Gast läuft ein
  game.on('sim:arrived', (e) => {
    const b = st().boats[e.boatId];
    if (!b?.selten) return;
    melde(`Seltener Gast läuft ein: ${b.name}`);
    game.emit('ziel:seltenerGast', { boatId: b.id, name: b.name });
    zeichne();
  });
  // Gutschein beim nächsten Bau (Stege, Versorgung, Hafenbüro, Services)
  function gebaut(kosten) {
    const betrag = loeseGutschein(st(), kosten);
    if (!betrag) return;
    api.addIncome(betrag, 'tagesziele', 'gutschein');
    game.emit('ziel:gutschein', { betrag });
    melde(`Gutschein eingelöst: ${betrag} € zurück`);
    zeichne();
  }
  game.on('sim:built', (e) => gebaut(e?.cost));
  game.on('services:gebaut', (e) => gebaut(e?.kosten));

  game.on('sim:dayStart', neuerMorgen);
  game.on('sim:change', (e) => { if (e?.reason !== 'ziel') { pruefeTag(); zeichne(); } });
  pruefeTag();
  zeichne();

  game.tagesziele = {
    zustand: () => zielState(st()),
    karten: () => zielState(st()).karten,
    gewaehlt: () => gewaehlt(st()),
    woche: () => zielState(st()).woche,
    waehle: nimm,
    oeffnen: () => auf(true),
    text, wocheText, belohnungText,
    // Alte Schnittstelle: die gewählte Karte als Liste (für Anzeigen, die drei Ziele erwarten)
    liste: () => (gewaehlt(st()) ? [gewaehlt(st())] : []),
  };

  // Deko-Stücke im Hafen (eigenes Modul mit Three.js, hier nur nachgeladen)
  import('./ziel-deko.js').then((m) => m.init(game)).catch((err) => console.error('Deko für Tagesziele', err));
}
