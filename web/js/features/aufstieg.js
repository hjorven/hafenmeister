// Aufstieg und Abschluss feiern, Endlosspiel mit Saisonzielen (Paket P16, docs/aufstieg.md).
//
// - Stufenaufstieg: Kamerafahrt über den Hafen, Titel der neuen Stufe, Zahlen der abgeschlossenen
//   Stufe (Tage, Gäste, Einnahmen, bester Tag, Ruf) und was neu ist (Plätze, Bootsgrößen, Bauten).
// - Abschluss der Region: größere Feier mit Titel "Hafenmeister der Ostsee", Zahlen der ganzen
//   Region, Chronik aller Stufen und "Weiterspielen".
// - Endlosspiel, sobald kein Ausbau mehr wartet (W2-25, heute ab Stufe 9): jede Saison drei Ziele, die mit
//   dem Hafen wachsen (Gäste, Ruf, eine Saisonkarte zur Wahl). Am Saisonende Bilanz mit Sternen, Belohnung
//   und Rang. Regeln in features/saisonziele-regeln.js.
//
// Die Regeln (ohne init) laufen ohne Browser: tests/aufstieg.test.mjs.
// Spielstand: state.modules.aufstieg = {
//   chronik: { [stufe]: { abTag, gaeste, einnahmen, besterTag, besterRuf } }   Stand bei Stufenbeginn
//   stufen: [{ stufe, abTag, bisTag, gaeste, einnahmen, besterTag, ruf }]        abgeschlossene Stufen
//   xl: abgereiste XL-Gäste insgesamt
//   endlos: null | { saison, jahr, wartet, anteil, start, ziele, karten, karte, zaehler, vorsaison, sterne, bilanz, beste }
//   geparkt: null | { saison, sterne, bilanz, beste }   Endlosspiel ruht, solange ein Ausbau wartet
// }
// Ereignisse (über game.sim.dispatch, also als 'sim:<type>'):
//   'seasonEnd' { jahr, saison, ziele: [{ art, soll, ist, ok }], sterne, belohnung, rang, neuerRang, karte, neueBeste }
//   'seasonStart' { jahr, saison, ziele, karten }
//   'seasonCard' { saison, karte, auto }   Saisonkarte vom Hafenbüro gewählt (auto) oder im Brett ('aufstieg:karte')
// Zahlen: ECONOMY.endlos (web/js/data/zahlen/endlos.js).

import * as sim from '../sim.js';
import { ECONOMY } from '../data/economy.js';
import { stufenName as kuestenStufenName } from '../data/kuestennamen.js';
import { SERVICES, SERVICE_BY_ID, WAHLPLAETZE } from '../data/services.js';
import { regelnBereit } from './regeln-bereit.js';
import { HAFEN } from '../data/harbor.js';
import { bildStufe } from '../data/stufen-grenzen.js';
import { pixelBild } from '../ui/pixel-symbole.js';
import {
  aufstiegState, ZIEL_NAMEN, KARTEN, pruefeEndlos, saisonStand, endlosNacht, waehleKarte, wahlBisTag, ruf2, endlosDran, sollFuer,
} from './saisonziele-regeln.js';

export {
  aufstiegState, ZIEL_NAMEN, KARTEN, starteEndlos, pruefeEndlos, saisonStand, werteSaison, rang, waehleKarte,
  kartenFuer, sollFuer, hafenwert, tageswert, ausbauWartet, endlosDran, ruf2,
} from './saisonziele-regeln.js';

export const REGION_NAMEN = { ostsee: 'Ostsee', nordsee: 'Nordsee' };

function stand(state) {
  return {
    abTag: state.day,
    gaeste: state.guests || 0,
    einnahmen: state.stats?.totalIncome || 0,
    besterTag: 0,
    besterRuf: sim.reputation(state),
    // Einnahmen, die am ersten Tag der Stufe schon vor dem Aufstieg kamen: gehören zur alten Stufe
    tagSchon: state.stats?.dayIncome || 0,
  };
}

/** Einnahmen des laufenden Tages, die in die Stufe c fallen. */
function heuteInStufe(state, c) {
  const heute = state.stats?.dayIncome || 0;
  return Math.max(0, heute - (c && c.abTag === state.day ? c.tagSchon || 0 : 0));
}

/**
 * Stand zu Beginn der aktuellen Stufe sicherstellen. Ein neues Spiel beginnt Stufe 1 an Tag 1
 * bei null; wird ein alter Spielstand geladen, zählt die Stufe ab dem Laden (abTag sagt es).
 */
export function sichereChronik(state) {
  const m = aufstiegState(state);
  if (!m.chronik[state.stage]) {
    m.chronik[state.stage] = state.stage === 1 && state.day === 1 && !state.guests
      ? { abTag: 1, gaeste: 0, einnahmen: 0, besterTag: 0, besterRuf: sim.reputation(state) }
      : stand(state);
  }
  return m.chronik[state.stage];
}

/** Abend für Abend: bester Tag und bester Ruf der laufenden Stufe. */
export function merkeTag(state) {
  const c = sichereChronik(state);
  c.besterTag = Math.max(c.besterTag || 0, heuteInStufe(state, c));
  c.besterRuf = Math.max(c.besterRuf || 0, sim.reputation(state));
}

/**
 * Stufe abgeschlossen (Hook 'stageUp'): Zahlen der alten Stufe festhalten, neue Stufe beginnt.
 * Gibt den Eintrag der abgeschlossenen Stufe zurück.
 */
export function stufeAbschliessen(state, from, to) {
  const m = aufstiegState(state);
  // Stufe 0 (P98) läuft in den Regeln als Stufe 1 mit Strand: ihre Zahlen stehen in der Chronik von Stufe 1
  const c = (from === 0 ? m.chronik[0] ?? m.chronik[1] : m.chronik[from])
    || (from <= 1 ? { abTag: 1, gaeste: 0, einnahmen: 0, besterTag: 0, besterRuf: 0 } : null);
  const eintrag = {
    stufe: from,
    abTag: c?.abTag ?? null,
    bisTag: state.day,
    gaeste: c ? (state.guests || 0) - c.gaeste : null,
    einnahmen: c ? (state.stats?.totalIncome || 0) - c.einnahmen : null,
    besterTag: Math.max(c?.besterTag || 0, heuteInStufe(state, c)),
    ruf: sim.reputation(state),
  };
  m.stufen = m.stufen.filter((s) => s.stufe !== from);
  m.stufen.push(eintrag);
  m.stufen.sort((a, b) => a.stufe - b.stufe);
  m.chronik[to] = stand(state);
  return eintrag;
}

// ---------------------------------------------------------------------------- Endlosspiel
// Regeln der Saisonziele in features/saisonziele-regeln.js (W2-25); hier nur weitergereicht.

/**
 * Nacht-Hook: XL-Gäste zählen, besten Tag merken, dann das Endlosspiel (Saisonziele, Karte, Wertung).
 */
export function nacht({ state, ctx, events }) {
  const m = aufstiegState(state);
  for (const ev of events) {
    if (ev.type !== 'departed' || ev.reason === 'rebuild') continue;
    if (ctx.typeById?.[ev.typeId]?.size === 'XL') m.xl++;
  }
  merkeTag(state);
  endlosNacht(state, ctx, events);
}

// ---------------------------------------------------------------------------- Was ist neu

const GROESSE_TEXT = { S: 'kleine Boote (S)', M: 'mittlere Boote (M)', L: 'große Yachten (L)', XL: 'Traditionssegler und Großyachten (XL)', XXL: 'Großschiffe (XXL)' };
// Platzarten für "Neu im Hafen" (data/zahlen/platzarten.js kennt dieselben Arten): Einzahl, Mehrzahl
const ART_TEXT = {
  box: ['Box', 'Boxen'], finger: ['Fingersteg-Box', 'Fingersteg-Boxen'], stirn: ['Stirnplatz', 'Stirnplätze'], kai: ['Kaiplatz für XL', 'Kaiplätze für XL'],
  fischer: ['Fischerplatz', 'Fischerplätze'], pier: ['Kreuzfahrtpier', 'Kreuzfahrtpiers'], marine: ['Platz am Marineanleger', 'Plätze am Marineanleger'],
  seenotretter: ['Platz für den Seenotkreuzer', 'Plätze für Seenotkreuzer'], faehre: ['Fähranleger', 'Fähranleger'],
};
const artText = (art, n) => (ART_TEXT[art] ? ART_TEXT[art][n === 1 ? 0 : 1] : art);
const artListe = (l) => l.map((x) => (l.length === 1 && x.n === 1 ? artText(x.art, 1) : `${x.n} ${artText(x.art, x.n)}`)).join(', ');

// Die neue Regel einer Stufe: ein Satz, nur wenn die Spielzahlen sie zu dieser Stufe einschalten.
// ab(ctx) gibt die Stufe, ab der die Regel gilt (oder null). Höchstens zwei je Stufe (die ersten zählen).
const REGELN_NEU = [
  { id: 'selbst', ab: () => 1, nurVonNull: true, text: 'Ab jetzt baust du selbst: Stege, Versorgung und Dienste im Baumenü.' },
  { id: 'dauerlieger', ab: () => ECONOMY.dauerlieger?.abStufe, text: 'Dauerlieger fragen nach einem Platz für die ganze Saison: sichere Pacht, aber kein Gast und kein Ruf.' },
  { id: 'flottille', ab: () => ECONOMY.flottillen?.abStufe, text: 'Flottillen: Drei bis fünf Boote kommen zusammen und wollen an denselben Steg.' },
  { id: 'belegungsplan', ab: () => ECONOMY.belegungsplan?.abStufe, text: 'Belegungsplan: In der Leitstelle legst du je Steg fest, wer dort liegt (Baumenü, Reiter Hafen).' },
  { id: 'hafensignal', ab: () => ECONOMY.hafensignal?.abStufe, text: 'Hafensignal an der Einfahrt: Bei Rot warten Boote draußen auf der Reede, ohne Geduld zu verlieren. Ausfahrende haben Vorrang.' },
  { id: 'grossschiffe', ab: (ctx) => (ctx.rules.regionGoal?.bigVisits ? sim.regionStage(ctx) : null), text: 'Große Schiffe: Jeder Kreuzfahrt- und Flottenbesuch zählt für das letzte Ziel der Region.', kreativ: 'Große Schiffe: Kreuzfahrtschiffe und Flottenbesuche laufen ab jetzt ein.' },
  { id: 'wahl', ab: () => ersteWahlStufe(), text: 'Ab jetzt hat jede Stufe eine Wahl: Auf einen Platz passt nur eines. Wechseln geht erst im nächsten Winter.' },
  { id: 'faehre', ab: (ctx) => Number(Object.entries(ctx.rules.stageGoals || {}).find(([, g]) => g?.ferries > 0)?.[0]) || null, text: 'Die Inselfähre fährt nach Fahrplan. Jede Abfahrt zählt für das nächste Ziel.', kreativ: 'Die Inselfähre fährt nach Fahrplan.' },
];

// Stufe der ersten Wahl mit Wechsel im Winter (P93, WAHLPLAETZE mit winter)
function ersteWahlStufe() {
  let ab = null;
  for (const w of WAHLPLAETZE) {
    if (!w.winter) continue;
    for (const o of w.optionen) {
      const a = abStufeVon(o.id, o.stufe);
      if (Number.isFinite(a)) ab = ab == null ? a : Math.min(ab, a);
    }
  }
  return ab;
}

/** Neue Regeln der Stufe to (Sätze). Im Kreativmodus ohne Ziele (eigene Fassung, wo der Satz ein Ziel nennt). */
export function regelnNeu(ctx, from, to, kreativ = false) {
  return REGELN_NEU.filter((r) => (!r.nurVonNull || from === 0) && r.ab(ctx) === to).slice(0, 2).map((r) => (kreativ && r.kreativ) || r.text);
}

function abStufeVon(id, stufe) {
  const s = SERVICE_BY_ID[id];
  return s?.stufen?.[stufe - 1]?.abStufe ?? s?.abStufe ?? null;
}

/**
 * Was es in Stufe to neu zu bauen gibt, aus denselben Daten wie die Vorschau des Ausbaus im Baumenü
 * (Services mit abStufe, ohne Geschenke): neu = neue Bauten, mitDabei = kommt geschenkt mit dem Ausbau,
 * wahl = "A oder B (nur eines)" je Wahlplatz, ausbau = neue Ausbaustufen schon stehender Bauten.
 */
export function bautenInStufe(ctx, to) {
  const r = ctx.rules;
  const neu = [], mitDabei = [], ausbau = [];
  const wahlTeile = new Map();   // Wahlplatz-id -> Namen
  const wahlVon = (id, stufe) => WAHLPLAETZE.find((w) => w.optionen.some((o) => o.id === id && o.stufe === stufe));
  for (const s of SERVICES) {
    (s.stufen || []).forEach((st, i) => {
      if ((st.abStufe ?? s.abStufe) !== to) return;
      const name = i === 0 ? s.name : st.name;
      // Wahlplatz, dessen andere Seite in derselben Stufe kommt: "A oder B (nur eines)"
      const w = wahlVon(s.id, i + 1);
      const andere = w?.optionen.some((o) => o.id !== s.id && abStufeVon(o.id, o.stufe) === to);
      if (andere) { wahlTeile.set(w.id, [...(wahlTeile.get(w.id) || []), name]); return; }
      if (i > 0) ausbau.push(name);
      else if (s.geschenkt) mitDabei.push(name);
      else neu.push(name);
    });
  }
  for (const [key, f] of Object.entries(r.facilities || {})) {
    for (const [lvl, ab] of Object.entries(f.fromStage || {})) {
      if (ab !== to) continue;
      const name = f.names?.[lvl] || r.facilityNames?.[key] || key;
      (Number(lvl) <= 1 ? neu : ausbau).push(name);
    }
  }
  const buero = r.office;
  for (const [lvl, ab] of Object.entries(buero?.fromStage || {})) if (ab === to && buero.names?.[lvl]) ausbau.push(buero.names[lvl]);
  const wahl = [...wahlTeile.values()].map((l) => `${l.join(' oder ')} (nur eines)`);
  const einzig = (l) => [...new Set(l)];
  return { neu: einzig(neu), mitDabei: einzig(mitDabei), wahl, ausbau: einzig(ausbau) };
}

/** Neue Bootsarten der Stufe (keine seltenen Besucher, keine festen Boote, keine Großschiffe). */
export function bootsartenNeu(ctx, to) {
  return (ctx.types || [])
    .filter((t) => (t.fromStage ?? t.minStage) === to && !t.besucher && !t.stationed && t.size !== 'XXL')
    .map((t) => t.name);
}

/**
 * Plätze der Stufe ehrlich aufgeteilt: Gäste je Platzart, fest vergebene je Art, dazu (mit Spielstand)
 * umgebaute Plätze, die wegfallen, und Ersatzplätze an denselben Stegen.
 */
export function plaetzeInStufe(ctx, from, to, state = null) {
  const r = ctx.rules;
  const ausbau = r.stageGoals?.[from];
  const ids = ausbau?.project ? r.berthProjects?.[ausbau.project] || [] : [];
  const gast = new Map(), fest = new Map();
  for (const id of ids) {
    const b = ctx.berthById?.[id];
    if (!b) continue;
    const m = b.reserved ? fest : gast;
    m.set(b.kind, (m.get(b.kind) || 0) + 1);
  }
  let weg = 0, ersatz = 0;
  if (state) {
    const vorher = { ...state, stage: from }, nachher = { ...state, stage: to };
    const inS = (b, s) => (b.stages ? b.stages.includes(s) : b.stage <= s);
    for (const b of ctx.berths || []) {
      if (inS(b, from) && !inS(b, to) && sim.berthAvailable(vorher, b)) weg++;
      if (!inS(b, from) && inS(b, to) && !ids.includes(b.id) && sim.berthAvailable(nachher, b)) ersatz++;
    }
  }
  return { gast: [...gast].map(([art, n]) => ({ art, n })), fest: [...fest].map(([art, n]) => ({ art, n })), weg, ersatz };
}

function plaetzeText(p) {
  const teile = [];
  const nGast = p.gast.reduce((s, x) => s + x.n, 0);
  const nFest = p.fest.reduce((s, x) => s + x.n, 0);
  if (nGast) teile.push(`${nGast === 1 ? 'Ein neuer Platz' : `${nGast} neue Plätze`} für Gäste (${artListe(p.gast)})`);
  if (nFest) {
    teile.push(nGast ? `dazu fest vergeben: ${artListe(p.fest)}` : `${nFest === 1 ? 'Ein neuer Platz' : `${nFest} neue Plätze`}, fest vergeben: ${artListe(p.fest)}`);
  }
  const out = teile.length ? [`${teile.join('; ')}.`] : [];
  if (p.weg) out.push(p.ersatz >= p.weg
    ? `${p.weg} ${p.weg === 1 ? 'Platz wird' : 'Plätze werden'} umgebaut, dafür ${p.ersatz === 1 ? 'kommt ein neuer' : `kommen ${p.ersatz} neue`} an denselben Stegen.`
    : `${p.weg} ${p.weg === 1 ? 'Platz fällt' : 'Plätze fallen'} beim Umbau weg${p.ersatz ? `, ${p.ersatz} neue kommen an denselben Stegen dazu` : ''}.`);
  return out;
}

/**
 * Was die neue Stufe bringt, aus den Spielzahlen abgeleitet (keine Versprechen, nur was es gibt).
 * state (optional): für umgebaute Plätze. Ergebnis: { regeln, boote, plaetze, stege, bauen }.
 */
export function neuDaten(ctx, from, to, state = null, kreativ = state?.modules?.kreativ?.an === true) {
  const r = ctx.rules;
  const boote = [];
  // Von Stufe 0 kamen schon kleine Boote an den Strand: keine "neuen" Größen
  const vorher = from === 0 ? ['S'] : Object.keys(r.sizeMix?.[from] || {});
  const arten = from === 0 ? [] : bootsartenNeu(ctx, to);
  const neuGr = Object.keys(r.sizeMix?.[to] || {}).filter((g) => !vorher.includes(g));
  const typ = (name) => ctx.types?.find((t) => t.name === name);
  const genannt = new Set();
  for (const g of neuGr) {
    const text = `Ab jetzt kommen ${GROESSE_TEXT[g] || g}`;
    const bsp = arten.filter((a) => typ(a)?.size === g);
    bsp.forEach((a) => genannt.add(a));
    // Beispiele nur, wenn der Text die Arten nicht schon nennt (XL: "Traditionssegler und Großyachten")
    const mehr = bsp.some((a) => text.includes(a)) ? [] : bsp.slice(0, 2);
    boote.push(mehr.length ? `${text}, zum Beispiel ${mehr.join(' und ')}` : text);
  }
  const andere = arten.filter((a) => !genannt.has(a));
  if (andere.length) boote.push(`Neu unter den Gästen: ${andere.slice(0, 2).join(' und ')}${andere.length > 2 ? ' und mehr' : ''}`);
  const plaetze = plaetzeText(plaetzeInStufe(ctx, from, to, state));
  const stege = (r.jettyProjects || []).filter((p) => p.stage === to);
  const bauen = bautenInStufe(ctx, to);
  return {
    regeln: regelnNeu(ctx, from, to, kreativ),
    boote,
    plaetze,
    stege: stege.length ? (stege.length === 1 ? 'Ein neues Stegprojekt im Baumenü' : `${stege.length} neue Stegprojekte im Baumenü`) : null,
    bauen: [
      bauen.neu.length ? `Neu zu bauen: ${kurzListe(bauen.neu, 4)}` : null,
      bauen.mitDabei.length ? `Mit dabei: ${bauen.mitDabei.join(', ')}, ab dem ersten Tag in Betrieb` : null,
      ...bauen.wahl.map((w) => `Wahl: ${w}`),
      bauen.ausbau.length ? `Ausbauen: ${kurzListe(bauen.ausbau, 3)}` : null,
    ].filter(Boolean),
  };
}

/** Was die neue Stufe bringt, als Liste von Sätzen in der Reihenfolge der Feier. */
export function neuInStufe(ctx, from, to, state = null) {
  const d = neuDaten(ctx, from, to, state);
  return [...d.regeln, ...d.boote, ...d.plaetze, d.stege, ...d.bauen].filter(Boolean);
}

function kurzListe(liste, n) {
  if (liste.length <= n) return liste.join(', ');
  return `${liste.slice(0, n).join(', ')} und ${liste.length - n} mehr`;
}

// ============================================================================ Oberfläche

const euro = (n) => `${Math.round(n).toLocaleString('de-DE')} €`;
const ganz = (n) => Math.round(n).toLocaleString('de-DE');
const num1 = (n) => (Math.round(n * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function el(tag, attrs = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kinder.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
}

// Ruf mit zwei Stellen, abgerundet wie beim Vergleich (4,49 bleibt 4,49 und wird nicht 4,5)
const ruf2Text = (n) => ruf2(n).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "ist von soll" mit dem echten Wert, auch wenn er über dem Soll liegt (Übererfüllung sichtbar). */
export function zielText(z) {
  switch (z.art) {
    case 'ruf': return `${ruf2Text(Math.min(z.ist, 5))} von ${ruf2Text(z.soll)}`;
    case 'einnahmen': return `${euro(z.ist)} von ${euro(z.soll)}`;
    default: return `${ganz(z.ist)} von ${ganz(z.soll)}`;
  }
}

/** Soll in Worten (Vorschau im Winter, Kartenwahl). */
export function sollText(z) {
  switch (z.art) {
    case 'gaeste': return `${ganz(z.soll)} Gäste`;
    case 'ruf': return `Ruf ${ruf2Text(z.soll)} am Saisonende`;
    case 'grossschiffe': return `${ganz(z.soll)} Kreuzfahrt- und Flottenbesuche`;
    case 'einnahmen': return `${euro(z.soll)} einnehmen`;
    case 'xl': return `${ganz(z.soll)} Gäste der Größe XL`;
    case 'ohneAbweisung': return `${ganz(z.soll)} Tage ohne abgewiesenen Gast`;
    default: return String(z.soll);
  }
}

// Kamerafahrt: kreist langsam um den Hafen, solange die Feier offen ist, und fährt danach zurück.
// Mittelpunkt und Ausschnitt kommen aus den Liegeplätzen der Stufe (mit Großschiffpiers), eingepasst in den
// freien Teil über der Karte (quer: links daneben), damit die Fahrt Hafen und Schiffe zeigt, nicht Felder.
// Steuert nur die öffentlichen Felder des Kamera-Rigs (target, viewWidth, yaw, pitch) wie ui/bauen/.
function kamerafahrt(game, { dauer = 7, drehung = 0.7, zoom = 0.85 } = {}, { rechteck = null, frei = null } = {}) {
  const rig = game.camera;
  if (!rig?.target) return { ende() {} };
  const ruhig = game.ruhig?.() ?? (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const hatPitch = typeof rig.pitch === 'number';
  const pose = () => ({ x: rig.target.x, z: rig.target.z, w: rig.viewWidth, yaw: rig.yaw || 0, pitch: hatPitch ? rig.pitch : null });
  const setze = (p) => {
    rig.target.x = p.x; rig.target.z = p.z; rig.viewWidth = p.w; rig.yaw = p.yaw;
    if (hatPitch && p.pitch != null) rig.pitch = p.pitch;
    rig._clamp?.();
    rig._apply?.();
  };
  rig.stop?.();
  const alt = pose();
  let heim = alt;
  try {
    if (rechteck && frei && typeof rig._passeEin === 'function') {
      rig.yaw = 0;
      if (hatPitch) rig.pitch = rig.pitchStandard ?? rig.pitch;
      rig._passeEin(rechteck, frei);
    } else {
      // Ohne Plätze: Startansicht, in den Teil über der Karte geschoben
      rig.reset();
      const w = rig.screenW || innerWidth, h = rig.screenH || innerHeight;
      if (h <= 500 && w > h) rig.panBy?.(-w * 0.22, 0);
      else rig.panBy?.(0, -h * 0.24);
    }
    heim = pose();
  } catch { /* alte Pose bleibt Ziel */ }
  setze(alt);
  if (ruhig) {
    setze(heim);
    return { ende() { setze(alt); } };
  }
  const deg = Math.PI / 180;
  const ziel = { ...heim };
  if (hatPitch) ziel.pitch = Math.max(rig.pitchMin?.(ziel.w) ?? 30 * deg, Math.min(heim.pitch ?? 38 * deg, 52 * deg), 38 * deg);
  // kürzester Weg zur Drehung der Startansicht
  const zwei = 2 * Math.PI;
  ziel.yaw = alt.yaw + ((((heim.yaw - alt.yaw) % zwei) + zwei + Math.PI) % zwei - Math.PI);
  const sanft = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const mische = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, w: a.w + (b.w - a.w) * t, yaw: a.yaw + (b.yaw - a.yaw) * t, pitch: a.pitch == null ? null : a.pitch + (b.pitch - a.pitch) * t });
  let t0 = performance.now();
  let modus = 'hin';
  let laeuft = true;
  let rueck = null;
  const anfahrt = 1.6;
  const frame = (jetzt) => {
    if (!laeuft) return;
    const t = (jetzt - t0) / 1000;
    if (modus === 'hin') {
      const k = Math.min(1, t / anfahrt);
      setze(mische(alt, ziel, sanft(k)));
      if (k >= 1) { modus = 'kreisen'; t0 = jetzt; }
    } else if (modus === 'kreisen') {
      // in der eigentlichen Fahrt dreht und zoomt die Kamera, danach treibt sie ganz langsam weiter
      const k = Math.min(1, t / dauer);
      const drift = Math.max(0, t - dauer) * 0.03;
      setze({ ...ziel, yaw: ziel.yaw + drehung * sanft(k) + drift, w: ziel.w * (1 + (zoom - 1) * sanft(k)) });
    } else if (modus === 'zurueck') {
      const k = Math.min(1, t / 1.2);
      setze(mische(rueck, alt, sanft(k)));
      if (k >= 1) { laeuft = false; return; }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // Greift der Spieler selbst zur Kamera, hört die Fahrt auf und er behält seine Ansicht
  const abbruch = () => { if (modus !== 'zurueck') { laeuft = false; } };
  game.canvas?.addEventListener('pointerdown', abbruch, { once: true });
  game.canvas?.addEventListener('wheel', abbruch, { once: true, passive: true });
  return {
    ende() {
      game.canvas?.removeEventListener('pointerdown', abbruch);
      game.canvas?.removeEventListener('wheel', abbruch);
      if (!laeuft) return;
      rueck = pose();
      modus = 'zurueck';
      t0 = performance.now();
    },
  };
}

function wimpelKette(anzahl = 18) {
  const farben = ['#ee6454', '#f2c14e', '#23897d', '#fffaf0', '#2e4560'];
  const kette = el('div', { class: 'hm-feier-wimpel', 'aria-hidden': 'true' });
  for (let i = 0; i < anzahl; i++) {
    kette.append(el('i', { style: `--f:${farben[i % farben.length]};--i:${i}` }));
  }
  return kette;
}

function feuerwerk(anzahl = 5) {
  const box = el('div', { class: 'hm-feier-feuerwerk', 'aria-hidden': 'true' });
  const farben = ['#f2c14e', '#ee6454', '#3fae9f', '#fffaf0'];
  for (let i = 0; i < anzahl; i++) {
    const b = el('span', { class: 'hm-funke', style: `--x:${10 + ((i * 37) % 80)}%;--y:${12 + ((i * 23) % 30)}%;--f:${farben[i % farben.length]};--d:${(i * 0.7).toFixed(1)}s` });
    for (let k = 0; k < 8; k++) b.append(el('i', { style: `--k:${k}` }));
    box.append(b);
  }
  return box;
}

/** Name einer Stufe; Stufe 0 heißt nach ihrem Start am Strand (P98). */
export function stufenName(n, region) {
  return n === 0 ? 'Ein Poller am Strand' : kuestenStufenName(n, region);
}

/** Satz unter dem Titel der Regionsfeier: von der Startstufe bis jetzt (W2-27, Stufe 0 statt Badesteg). */
export function regionUnter(state, kreativ = false) {
  if (kreativ) return 'Im Kreativmodus gebaut. Weiter ausbauen und gestalten geht jederzeit.';
  const m = aufstiegState(state);
  const start = m.stufen.some((x) => x.stufe === 0) || state.modules?.anfang?.fertigTag != null ? 0
    : Math.min(1, ...m.stufen.map((x) => x.stufe));
  const tage = `${ganz(state.day)} ${state.day === 1 ? 'Tag' : 'Tagen'}`;
  return `Von „${stufenName(start, state.region)}“ bis „${stufenName(state.stage, state.region)}“ in ${tage}.`;
}

export async function init(game) {
  if (typeof document === 'undefined') return null;
  await regelnBereit(game);
  if (!document.getElementById('hm-aufstieg-css')) {
    const link = document.createElement('link');
    link.id = 'hm-aufstieg-css';
    link.rel = 'stylesheet';
    link.href = new URL('../../css/aufstieg.css', import.meta.url).href;
    document.head.append(link);
  }

  const st = () => game.sim.state;
  const ctx = () => game.sim.ctx;
  const kreativ = () => st()?.modules?.kreativ?.an === true;

  // Regeln einhängen
  game.sim.addHook('night', nacht);
  game.sim.addHook('stageUp', ({ state, from, to }) => {
    const e = stufeAbschliessen(state, from, to);
    letzterAbschluss = { eintrag: e, from, to };
  });
  let letzterAbschluss = null;
  sichereChronik(st());
  // Endlosspiel nur, wenn kein Ausbau mehr wartet; alte Spielstände mit Saisonzielen in Stufe 6 bis 8 ruhen (W2-25)
  pruefeEndlos(st(), ctx());
  // Neuer oder anderer Spielstand ohne Neuladen der Seite (game.sim.newGame meldet sim:change mit reason 'load').
  // Ein Wechsel über das Spielstand-Menü lädt die Seite neu, dann beginnt alles von vorn.
  const neuerStand = () => { sichereChronik(st()); pruefeEndlos(st(), ctx()); };
  // Letzter Ausbau fertig (Stufe 9): Saisonziele gleich zeigen, nicht erst in der Nacht (vorher stand kurz "Geschafft")
  game.on('sim:stageUp', () => {
    const vorher = aufstiegState(st()).endlos;
    if (!vorher && pruefeEndlos(st(), ctx())) game.emit('sim:seasonStart', { type: 'seasonStart', ...saisonStand(st(), ctx()) });
  });
  game.on('sim:change', (e) => { if (e?.reason === 'load') neuerStand(); });

  // ------------------------------------------------------------------ Feier-Fenster
  const schicht = el('div', { id: 'hm-feier', class: 'hm-feier', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'hm-feier-titel' });
  document.body.append(schicht);
  const warteschlange = [];
  let offen = null;
  let schliesse = null;
  // Anderer Spielstand geladen: offene Feier gehört zum alten Stand
  const standWeg = () => { warteschlange.length = 0; schliesse?.(); };
  game.on('sim:change', (e) => { if (e?.reason === 'load') standWeg(); });

  // Offene Feiern im Spielstand (W2-27): erst "Weiter" trägt sie aus. Wer die Seite in der Feier schließt
  // (am iPhone räumt Safari Tabs selbst auf), sieht sie beim nächsten Start wieder.
  const offeneListe = () => {
    const m = aufstiegState(st());
    if (!Array.isArray(m.offen)) m.offen = [];
    return m.offen;
  };
  const merke = (f) => { if (f) offeneListe().push(f); return f; };
  const austragen = (f) => {
    const l = offeneListe();
    const i = l.indexOf(f);
    if (i >= 0) l.splice(i, 1);
  };

  // Plätze der Stufe als Rechteck (Weltmeter) für die Kamerafahrt, mit etwas Rand. Aus den Hafendaten, damit
  // auch die Bauplätze der neuen Stegprojekte im Bild sind (dort entsteht das Neue). Mindestens 110 m breit.
  function hafenRechteck() {
    const U = HAFEN.einheiten?.meterProEinheit ?? 0.62;
    const k = String(bildStufe(st()?.stage ?? 1));
    const pts = HAFEN.plaetze.filter((p) => p.lage?.[k]).map((p) => ({ x: p.lage[k][0] * U, z: -p.lage[k][1] * U }));
    if (pts.length < 2) return null;
    const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
    const rand = 14;
    const r = { minX: Math.min(...xs) - rand, maxX: Math.max(...xs) + rand, minZ: Math.min(...zs) - rand, maxZ: Math.max(...zs) + rand };
    const mitte = (r.minX + r.maxX) / 2, breit = Math.max(110, r.maxX - r.minX);
    return { ...r, minX: mitte - breit / 2, maxX: mitte + breit / 2 };
  }
  // Freier Teil des Bildschirms neben der Karte (Bildschirmpixel)
  function freiNeben(karte) {
    const W = game.camera?.screenW || innerWidth, H = game.camera?.screenH || innerHeight;
    const r = karte?.getBoundingClientRect?.();
    if (!r || !r.height) return { left: 0, right: W, top: 0, bottom: H * 0.5 };
    const quer = H <= 500 && W > H;
    if (quer) return { left: 8, right: Math.max(60, r.left - 8), top: 8, bottom: H - 8 };
    return { left: 8, right: W - 8, top: 30, bottom: Math.max(80, r.top - 8) };
  }

  // Nebel und Wetterschleier treten während der Feier zurück (Kamera zeigt den Hafen, nicht grau)
  const schleier = () => game.scene?.getObjectByName?.('wetter-effekte');
  game.onTick?.(() => { if (offen && game.camera && game.camera.nebel) game.camera.nebel = 0; });

  // Weiter-Hinweis: Schatten unten, solange der Inhalt mehr hat, als zu sehen ist
  function scrollHinweis(inhalt) {
    const pruefe = () => {
      const mehr = inhalt.scrollHeight - inhalt.clientHeight > 4 && inhalt.scrollTop + inhalt.clientHeight < inhalt.scrollHeight - 4;
      inhalt.classList.toggle('mehr', mehr);
    };
    inhalt.addEventListener('scroll', pruefe, { passive: true });
    requestAnimationFrame(() => requestAnimationFrame(pruefe));
    setTimeout(pruefe, 600);
    return pruefe;
  }

  function zeige(feier) {
    if (offen) { warteschlange.push(feier); return; }
    offen = feier;
    zahlNr = 0;
    game.bauen?.offen && game.bauen.schliessen?.();
    game.emit('ui:cancel');
    const warPause = !!game.paused;
    if (!warPause) game.setPaused?.(true);
    document.body.classList.add('hm-feier-an');
    const s0 = schleier();
    s0?.layers?.disable?.(0);
    const seiten = (feier.seiten || [{ inhalt: feier.inhalt }]).filter((x) => x && (x.inhalt || []).some(Boolean));
    let seite = 0;
    const knopf = el('button', { type: 'button', class: 'hm-px hm-knopf hm-primaer hm-feier-weiter' });
    // Kopf und Knopf bleiben immer sichtbar, nur der Inhalt dazwischen scrollt (Handy quer)
    const inhalt = el('div', { class: 'hm-feier-inhalt' });
    const punkte = seiten.length > 1 ? el('div', { class: 'hm-feier-punkte', 'aria-hidden': 'true' }, seiten.map(() => el('i'))) : null;
    const karte = el('div', { class: `hm-px hm-feier-karte ${feier.art}` },
      el('div', { class: 'hm-feier-kopfteil' },
        el('p', { class: 'hm-feier-ober' }, feier.ober),
        el('h2', { id: 'hm-feier-titel', class: 'hm-feier-titel' }, feier.titel),
        feier.unter ? el('p', { class: 'hm-feier-unter' }, feier.unter) : null),
      inhalt);
    // "Hafen ansehen": Karte klein machen, damit man die Kamerafahrt in Ruhe sieht
    const ansehen = feier.fahrt ? el('button', { type: 'button', class: 'hm-px hm-knopf hm-feier-ansehen', 'aria-pressed': 'false' }, 'Hafen ansehen') : null;
    ansehen?.addEventListener('click', () => {
      const klein = !karte.classList.contains('klein');
      karte.classList.toggle('klein', klein);
      ansehen.setAttribute('aria-pressed', String(klein));
      ansehen.textContent = klein ? 'Karte zeigen' : 'Hafen ansehen';
    });
    karte.append(el('div', { class: 'hm-feier-fuss' }, punkte, ansehen, knopf));
    let pruefe = () => {};
    const zeigeSeite = (n) => {
      seite = n;
      const x = seiten[n] || { inhalt: [] };
      inhalt.replaceChildren(...(x.inhalt || []).filter(Boolean));
      inhalt.scrollTop = 0;
      karte.dataset.seite = String(n);
      karte.classList.toggle('bild-seite', !!x.bild);
      const letzte = n >= seiten.length - 1;
      knopf.textContent = letzte ? (feier.knopf || 'Weiter') : (x.knopf || 'Weiter');
      punkte?.querySelectorAll('i').forEach((p, i) => p.classList.toggle('an', i === n));
      pruefe = scrollHinweis(inhalt);
    };
    zeigeSeite(0);
    schicht.replaceChildren(...[
      feier.art !== 'saison' ? wimpelKette() : null,
      feier.art === 'region' ? feuerwerk(6) : null,
      karte].filter(Boolean));
    schicht.dataset.art = feier.art;
    schicht.hidden = false;
    // Kamerafahrt erst jetzt: der freie Teil neben der Karte steht fest
    letzteFahrt = feier.fahrt ? { rechteck: hafenRechteck(), frei: freiNeben(karte) } : null;
    const fahrt = feier.fahrt ? kamerafahrt(game, feier.fahrt, letzteFahrt) : null;
    game.emit('feier:auf', { art: feier.art });
    const zu = () => {
      if (offen !== feier) return;
      document.removeEventListener('keydown', taste, true);
      schicht.classList.add('zu');
      fahrt?.ende();
      austragen(feier.merken);
      setTimeout(() => {
        schicht.hidden = true;
        schicht.classList.remove('zu');
        schicht.replaceChildren();
        document.body.classList.remove('hm-feier-an');
        schleier()?.layers?.enable?.(0);
        offen = null;
        schliesse = null;
        if (!warPause) game.setPaused?.(false);
        game.emit('feier:zu', { art: feier.art });
        feier.danach?.();
        if (warteschlange.length) zeige(warteschlange.shift());
      }, 260);
    };
    const weiter = () => {
      if (seite < seiten.length - 1) { zeigeSeite(seite + 1); game.audio?.sfx?.('klick'); setTimeout(() => knopf.focus({ preventScroll: true }), 30); return; }
      zu();
    };
    const taste = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zu(); return; }
      if ((e.key === 'Enter' || e.key === ' ') && document.activeElement !== ansehen && !(document.activeElement instanceof HTMLInputElement)) {
        e.preventDefault(); e.stopPropagation(); weiter();
      }
    };
    schliesse = zu;
    feier.weg = zu;
    knopf.addEventListener('click', weiter);
    document.addEventListener('keydown', taste, true);
    addEventListener('resize', () => pruefe(), { passive: true });
    setTimeout(() => knopf.focus({ preventScroll: true }), 50);
  }

  let letzteFahrt = null;   // für Tests: Rechteck und freier Teil der letzten Kamerafahrt
  let zahlNr = 0;
  function zahl(name, wert) {
    return el('div', { class: 'hm-feier-zahl', style: `--n:${zahlNr++ % 8}` }, el('b', {}, wert), el('span', {}, name));
  }

  const name = (n) => stufenName(n, st()?.region);

  function naechstesZiel(to) {
    if (kreativ()) return null;
    const r = ctx().rules;
    const g = r.stageGoals?.[to];
    // In der Abschlussstufe der Region zählt zuerst deren Ziel (P67), auch wenn die Daten danach weitere Stufen kennen
    if (g && !(r.regionGoal && to === sim.regionStage(ctx()))) {
      const teile = [];
      if (g.guests) teile.push(`${ganz(g.guests)} Gäste in dieser Stufe`);
      if (g.ferries) teile.push(`${ganz(g.ferries)} Abfahrten der Inselfähre`);
      if (g.reputation) teile.push(`Ruf ${num1(g.reputation)}`);
      return `Nächstes Ziel: ${teile.join(', ')}, dann ${g.name} für ${euro(g.cost)}.`;
    }
    const rg = r.regionGoal;
    if (rg && to === sim.regionStage(ctx())) {
      const teile = [];
      if (rg.bigVisits) teile.push(`${rg.bigVisits} Besuche großer Schiffe`);
      if (rg.reputation) teile.push(`Ruf ${num1(rg.reputation)}`);
      if (rg.allBerths) teile.push('alle Plätze gebaut');
      return `Letztes Ziel der Region: ${teile.join(', ')}.`;
    }
    // Letzter Ausbau (W2-25, I9): ab jetzt Saisonziele und Hafenprojekte statt eines weiteren Ausbaus
    if (endlosDran(st(), ctx())) return 'Letzte Ausbaustufe erreicht. Ab jetzt wächst dein Hafen mit Saisonzielen (oben links) und Hafenprojekten im Baumenü.';
    return null;
  }

  // Vorher-Nachher als eigene erste Seite (groß, mit Schieber), wenn es ein Bild vom Anfang gibt
  function bildSeite(stufe) {
    const v = game.momente?.vorherNachher?.({ stufe }) ?? null;
    return v ? { bild: true, inhalt: [v], knopf: 'Was ist neu?' } : null;
  }

  function regelKasten(regeln) {
    if (!regeln.length) return null;
    return el('div', { class: 'hm-feier-regel' },
      el('i', { class: 'hm-feier-regel-symbol', 'aria-hidden': 'true' }, pixelBild('hinweis', 16)),
      el('div', {}, el('p', { class: 'hm-feier-kopf' }, regeln.length === 1 ? 'Neue Regel' : 'Neue Regeln'), ...regeln.map((t) => el('p', {}, t))));
  }

  // Stufenaufstieg
  function feierStufe({ stage, from, eintrag: e, merken = null }) {
    const d = neuDaten(ctx(), from, stage, st());
    const ziel = naechstesZiel(stage);
    const neu = [...d.boote, ...d.plaetze, d.stege, ...d.bauen].filter(Boolean);
    const tage = e && e.abTag != null ? e.bisTag - e.abTag + 1 : null;
    const rueck = e && !kreativ() ? [
      tage != null ? `${ganz(tage)} ${tage === 1 ? 'Tag' : 'Tage'}` : null,
      e.gaeste != null ? `${ganz(e.gaeste)} Gäste` : null,
      e.einnahmen != null ? euro(e.einnahmen) : null,
      e.besterTag ? `bester Tag ${euro(e.besterTag)}` : null,
      `Ruf ${num1(e.ruf)}`,
    ].filter(Boolean) : null;
    const info = {
      inhalt: [
        regelKasten(d.regeln),
        ziel ? el('p', { class: 'hm-feier-ziel hm-feier-ziel-gross' }, ziel) : null,
        kreativ() ? el('p', { class: 'hm-feier-ziel' }, 'Weiter ausbauen geht jederzeit im Baumenü.') : null,
        neu.length ? el('div', { class: 'hm-feier-neu' }, el('p', { class: 'hm-feier-kopf' }, 'Neu im Hafen'), el('ul', {}, neu.map((t) => el('li', {}, t)))) : null,
        rueck ? el('p', { class: 'hm-feier-rueck' },
          el('span', { class: 'hm-feier-rueck-kopf' }, `So lief ${name(from)}${e.abTag != null ? ` (Tag ${ganz(e.abTag)} bis ${ganz(e.bisTag)})` : ''}: `),
          rueck.join(' · ')) : null,
      ],
    };
    zeige({
      art: 'stufe',
      ober: `Stufe ${stage} erreicht`,
      titel: name(stage),
      seiten: [bildSeite(stage), info],
      knopf: 'Weiter',
      fahrt: { dauer: 7, drehung: 0.6, zoom: 0.92 },
      merken,
    });
  }
  game.on('sim:stageUp', (ev) => {
    const stage = ev?.stage;
    const s = st();
    let ab = letzterAbschluss && letzterAbschluss.to === stage ? letzterAbschluss : null;
    letzterAbschluss = null;
    // Stufe 0 zu 1 (P98) ist nur ein Ereignis, kein Hook: Zahlen des Strands hier festhalten, Stufe 1 beginnt neu
    if (!ab && ev?.anfang && !ev.vorschau) ab = { eintrag: stufeAbschliessen(s, 0, 1), from: 0, to: 1 };
    const from = ab?.from ?? stage - 1;
    const e = ab?.eintrag ?? (ev?.vorschau ? aufstiegState(s).stufen.find((x) => x.stufe === from) : null);
    const merken = ev?.vorschau ? null : merke({ art: 'stufe', stufe: stage, from });
    feierStufe({ stage, from, eintrag: e, merken });
  });

  // Abschluss der Region
  function feierRegion({ vorschau = false, merken = null } = {}) {
    const s = st();
    if (!vorschau) pruefeEndlos(s, ctx());
    merkeTag(s);
    const m = aufstiegState(s);
    const region = REGION_NAMEN[s.region] || 'Ostsee';
    const logbuch = Object.values(s.logbook || {}).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0);
    const plaetze = sim.availableBerths(s, ctx()).length;
    const zahlen = kreativ() ? el('div', { class: 'hm-feier-zahlen' },
      zahl('Liegeplätze', ganz(plaetze)),
      logbuch ? zahl('Bootsmodelle', ganz(logbuch)) : null,
    ) : el('div', { class: 'hm-feier-zahlen' },
      zahl('Spieltage', ganz(s.day)),
      zahl('Gäste', ganz(s.guests || 0)),
      zahl('Einnahmen', euro(s.stats?.totalIncome || 0)),
      zahl('Große Schiffe', ganz(s.bigVisits || 0)),
      zahl('Liegeplätze', ganz(plaetze)),
      zahl('Ruf', num1(sim.reputation(s))),
      logbuch ? zahl('Bootsmodelle', ganz(logbuch)) : null,
    );
    const chronik = m.stufen.length && !kreativ() ? el('div', { class: 'hm-feier-chronik' },
      el('p', { class: 'hm-feier-kopf' }, 'Chronik'),
      el('ol', {}, [...m.stufen, { stufe: s.stage, abTag: m.chronik[s.stage]?.abTag, bisTag: s.day, gaeste: (s.guests || 0) - (m.chronik[s.stage]?.gaeste ?? 0) }].map((x) =>
        el('li', {},
          el('span', { class: 'hm-feier-stufe' }, `${x.stufe}. ${name(x.stufe)}`),
          el('span', { class: 'hm-feier-wert' }, x.abTag != null ? `Tag ${ganz(x.abTag)}` : ''),
          el('span', { class: 'hm-feier-wert' }, x.gaeste != null ? `${ganz(x.gaeste)} Gäste` : ''))))) : null;
    const endlos = saisonStand(s, ctx());
    // Saisonziele erst, wenn kein Ausbau mehr wartet (W2-25): vorher sagt die Feier, wann sie kommen
    const weiter = kreativ() ? 'Weiter ausbauen geht jederzeit im Baumenü.' : !endlos.aktiv
      ? `Der Hafen läuft weiter. Saisonziele mit Sternen und Rang beginnen, wenn dein Hafen ganz ausgebaut ist (Stufe ${ctx().rules.maxStage}). Bis dahin zeigt das Hafenziel oben links den nächsten Ausbau.`
      : endlos.wartet
        ? 'Der Hafen läuft weiter. Mit der nächsten Saison beginnen die Saisonziele: Erreichte Ziele bringen Sterne, Geld und einen höheren Rang.'
        : `Der Hafen läuft weiter. Ab jetzt gibt es jede Saison neue Saisonziele (oben links unter "Saison ${endlos.saison}"). Erreichte Ziele bringen Sterne, Geld und einen höheren Rang.`;
    const projekte = kreativ() ? null : game.hafenprojekte?.feierText?.() ?? null;
    // Nach der Regionsfeier wartet noch ein Ausbau (Stufe 7 Hafenstadt, P70): er steht vor den Saisonzielen
    const nach = ctx().rules.stageGoals?.[s.stage];
    const ausbauText = nach?.project
      ? `Neu im Baumenü: ${nach.name}${kreativ() ? '' : ` für ${euro(nach.cost)}${nach.reputation ? ` (ab Ruf ${num1(nach.reputation)})` : ''}`}. Er macht deinen Hafen zur ${name(s.stage + 1)}.`
      : null;
    // Das zweite Meer (P57): nach der Ostsee wartet die Nordsee mit Ebbe, Flut und Watt (s6 B3, I5)
    const nordsee = (s.region ?? 'ostsee') === 'ostsee' && !kreativ() && !s.testmodus;
    const nordseeKnopf = nordsee && game.spielstand?.neuesSpiel
      ? el('button', { type: 'button', class: 'hm-px hm-knopf hm-feier-nordsee', onclick: () => nordseeGruenden() }, 'Hafen an der Nordsee gründen')
      : null;
    const nordseeKasten = nordsee ? el('div', { class: 'hm-feier-regel hm-feier-nordsee-kasten' },
      el('i', { class: 'hm-feier-regel-symbol', 'aria-hidden': 'true' }, pixelBild('welle', 16)),
      el('div', {},
        el('p', { class: 'hm-feier-kopf' }, 'Die Nordsee wartet'),
        el('p', {}, 'Ein zweiter Hafen mit Ebbe, Flut und Watt. Dein Ruf an der Ostsee bringt Startgeld mit, dieser Hafen bleibt gespeichert.'),
        nordseeKnopf)) : null;
    zeige({
      art: 'region',
      ober: `${name(s.stage)} fertig ausgebaut`,
      titel: `Hafenmeister der ${region}`,
      unter: regionUnter(s, kreativ()),
      seiten: [bildSeite(s.stage), {
        inhalt: [nordseeKasten, zahlen,
          ausbauText ? el('p', { class: 'hm-feier-ziel' }, ausbauText) : null,
          projekte ? el('p', { class: 'hm-feier-ziel' }, projekte) : null,
          el('p', { class: 'hm-feier-ziel' }, weiter), chronik],
      }],
      knopf: 'Weiterspielen',
      fahrt: { dauer: 12, drehung: 1.6, zoom: 0.85 },
      merken,
    });
  }
  // Neues Spiel an der Nordsee: Feier zu, Fenster "Neues Spiel" auf, Nordsee auf der Seekarte gewählt
  function nordseeGruenden() {
    offen?.weg?.();
    setTimeout(() => {
      game.spielstand?.neuesSpiel?.();
      let n = 0;
      const waehle = () => {
        const r = document.querySelector('.hm-sp-revier[data-revier="nordsee"]:not(.zu)');
        if (r) { r.dispatchEvent(new MouseEvent('click', { bubbles: true })); return; }
        if (++n < 20) setTimeout(waehle, 100);
      };
      setTimeout(waehle, 100);
    }, 320);
  }
  game.on('sim:regionDone', (ev) => {
    feierRegion({ vorschau: !!ev?.vorschau, merken: ev?.vorschau ? null : merke({ art: 'region' }) });
  });

  // Saisonende im Endlosspiel
  function feierSaison(ev, merken = null) {
    const liste = el('ul', { class: 'hm-feier-ziele' }, ev.ziele.map((z) =>
      el('li', { class: z.ok ? 'ok' : 'nein' },
        el('i', { class: 'hm-feier-haken', 'aria-hidden': 'true' }, pixelBild(z.ok ? 'haken' : 'zu', 12)),
        el('span', {}, ZIEL_NAMEN[z.art] || z.art),
        el('span', { class: 'hm-feier-wert' }, zielText(z)),
        el('span', { class: 'hm-leise' }, z.ok ? (ev.neueBeste?.includes(z.art) ? 'Bestwert' : 'erreicht') : 'nicht erreicht'))));
    const neu = saisonStand(st(), ctx());
    zeige({
      art: 'saison',
      ober: `Saison ${ev.saison} vorbei${ev.karte && KARTEN[ev.karte] ? ` · ${KARTEN[ev.karte].titel}` : ''}`,
      titel: ev.neuerRang ? `Neuer Rang: ${ev.neuerRang}` : `${ev.erreicht} von ${ev.ziele.length} Zielen`,
      unter: ev.belohnung ? `Belohnung: ${euro(ev.belohnung)} · ${ev.erreicht === 1 ? 'ein Stern' : `${ev.erreicht} Sterne`} dazu, ${ev.sterne} insgesamt` : `Keine Sterne dazu, ${ev.sterne} insgesamt`,
      inhalt: [
        liste,
        el('p', { class: 'hm-feier-ziel' }, `Rang: ${ev.rang}.${neu.naechsterRang ? ` Nächster Rang "${neu.naechsterRang.titel}" ab ${neu.naechsterRang.sterne} Sternen.` : ''} Die neuen Ziele wachsen mit diesem Ergebnis.`),
      ],
      knopf: 'Weiter',
      fahrt: null,
      merken,
    });
  }
  game.on('sim:seasonEnd', (ev) => {
    const { type, ...daten } = ev || {};
    feierSaison(ev, ev?.vorschau ? null : merke({ art: 'saison', ev: JSON.parse(JSON.stringify(daten)) }));
  });

  // Nach dem Laden: noch offene Feiern zeigen, sobald der Überblick vorbei ist (ohne Wirkung auf die Regeln)
  function nachholen() {
    const l = offeneListe();
    if (!l.length) return;
    let n = 0;
    const versuch = () => {
      if (offen) return;
      const body = document.body.classList;
      if ((body.contains('hm-ueberblick') || game.einstieg?.aktiv) && n++ < 120) { setTimeout(versuch, 500); return; }
      for (const f of [...l]) {
        if (f.art === 'stufe' && f.stufe === st().stage) feierStufe({ stage: f.stufe, from: f.from, eintrag: aufstiegState(st()).stufen.find((x) => x.stufe === f.from), merken: f });
        else if (f.art === 'region' && st().regionDone) feierRegion({ vorschau: true, merken: f });
        else if (f.art === 'saison' && f.ev) feierSaison(f.ev, f);
        else austragen(f);
      }
    };
    setTimeout(versuch, 1200);
  }
  nachholen();
  game.on('sim:change', (e) => { if (e?.reason === 'load') setTimeout(nachholen, 0); });

  // ------------------------------------------------------------------ Ziel-Schild (#hm-ziel)
  // ui/oberflaeche.js fragt game.aufstieg.zielDaten(), sobald das Endlosspiel läuft.
  function zielDaten() {
    const s = saisonStand(st(), ctx());
    if (!s.aktiv) return null;
    const kopfRang = `Rang ${s.rang}, ${s.sterne} ${s.sterne === 1 ? 'Stern' : 'Sterne'}`;
    if (s.wartet) {
      // Winter (C3, I7): Ergebnis der letzten Saison mit Namen, dazu die Ziele der nächsten als Vorschau
      const l = s.letzte;
      const bis = `${s.tageBisStart} ${s.tageBisStart === 1 ? 'Tag' : 'Tagen'}`;
      return {
        titel: l ? `Saison ${l.saison}` : 'Saisonziele',
        kopf: l ? `Saison ${l.saison} vorbei: ${l.erreicht} von ${l.von} Zielen. ${kopfRang}.` : `Die Saisonziele beginnen mit der nächsten Saison. ${kopfRang}.`,
        zeilen: [
          { name: s.winter ? 'Nächste Saison' : 'Erste Saison', text: `in ${bis}`, ohneBalken: true },
          ...(s.vorschau || []).map((z) => ({ name: 'Dann', text: sollText(z), ohneBalken: true })),
          { name: 'Dazu', text: 'eine Saisonkarte zur Wahl', ohneBalken: true },
        ],
        fertig: false, aktion: null,
        zahl: l ? `${l.erreicht}/${l.von}` : '–',
        zahlText: l ? `Saison ${l.saison}: ${l.erreicht} von ${l.von} Zielen erreicht, nächste Saison in ${bis}` : `Saisonziele ab der nächsten Saison, in ${bis}`,
      };
    }
    const karte = s.karte && KARTEN[s.karte];
    const zeilen = s.ziele.map((z) => ({ name: ZIEL_NAMEN[z.art] || z.art, ist: z.art === 'ruf' ? ruf2(z.ist) : Math.min(z.ist, z.soll), soll: z.soll, text: zielText(z), ok: z.ok }));
    const wahl = s.wahlOffen ? {
      titel: `Saisonkarte wählen (bis Saisontag ${wahlBisTag()})`,
      karten: s.karten.map((id) => ({
        id, titel: KARTEN[id]?.titel ?? id, text: KARTEN[id]?.text ?? '',
        soll: sollText({ art: id, soll: game.aufstieg?.sollKarte?.(id) ?? 0 }),
        tun: () => karteWaehlen(id),
      })),
    } : null;
    const alle = s.ziele.length >= 3 && s.ziele.every((z) => z.ok);
    return {
      titel: `Saison ${s.saison}`,
      kopf: `${karte ? `${karte.titel}. ` : ''}Noch ${s.tageRest} ${s.tageRest === 1 ? 'Tag' : 'Tage'} in dieser Saison. ${kopfRang}.`,
      zeilen, wahl,
      fertig: alle, aktion: null,
      zahl: wahl ? 'Karte' : alle ? 'alle' : undefined,
      zahlText: wahl ? 'Saisonkarte wählen' : undefined,
    };
  }

  function karteWaehlen(id) {
    const r = waehleKarte(st(), ctx(), id);
    if (r.ok) {
      game.audio?.sfx?.('klick');
      game.emit('aufstieg:karte', { karte: id });
      game.emit('sim:change', { reason: 'saisonkarte' });
    }
    return r;
  }

  const api = {
    zielDaten,
    saisonStand: () => saisonStand(st(), ctx()),
    get offen() { return !!offen; },
    get fahrt() { return letzteFahrt; },
    // zum Ausprobieren: game.aufstieg.zeigeStufe(3), game.aufstieg.zeigeRegion()
    zeigeStufe: (n) => game.emit('sim:stageUp', { type: 'stageUp', stage: n ?? st().stage, vorschau: true }),
    zeigeRegion: () => game.emit('sim:regionDone', { type: 'regionDone', region: st().region, day: st().day, vorschau: true }),
    sollTexte: (ziele) => ziele.map(sollText),
    // Saisonkarten (W2-25): Soll einer Karte für die laufende Saison, Karte wählen
    sollKarte: (id) => { const e = aufstiegState(st()).endlos; return e ? sollFuer(st(), ctx(), id, e.vorsaison, e.anteil) : 0; },
    waehleKarte: karteWaehlen,
  };
  game.aufstieg = api;
  return api;
}

export default init;
