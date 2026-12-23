// Hafen als Code (Roadmap P42, F41). Beschreibung: docs/hafencode.md.
//
// Ein Hafen wird zu einem kurzen Text, den man weitergeben kann, zum Beispiel
//   HM-0A4C-Q7XS-2M1B-ZK9E-D3RT-W5
// Darin stehen Startwert (seed), Revier, Küste mit ihrem Seed, Stegbild, Flagge, Ausbaustufe und auf Wunsch
// der Ausbau (Stege, Bojenfeld, Versorgung, Hafenbüro, Services) sowie die frei gesetzte Deko des
// Kreativmodus. Boote, Geld, Gäste und Ruf stehen nicht darin: Der Code beschreibt den Ort, nicht den Spielstand.
//
// Aufbau: "HM" + Crockford-Base32 (Ziffern und Großbuchstaben ohne I, L, O, U; Groß- und Kleinschreibung egal,
// O gilt als 0, I und L als 1). Die Bits: Version, Teile-Maske, Kopf, je Teil seine Felder, Prüfsumme (CRC-15).
// Listen (Stege, Versorgung, Services) tragen ihre Länge mit, damit spätere Einträge hinten angehängt werden
// können, ohne alte Codes ungültig zu machen. Darum stehen die Reihenfolgen hier fest und nicht aus den Regeln.
//
// Sicherheit (wie Audit C05): Ein Code ist fremde Eingabe. lesen() nimmt höchstens CODE_MAX Zeichen an, prüft
// jedes Zeichen, die Prüfsumme und jeden Wert gegen die Regeln (Küste im Revier, Stufe, Ausbau nur, was es in
// dieser Stufe geben kann, Wahlplätze nur einmal belegt). Der Text eines Codes wird nie als HTML gezeigt.
// Reine Daten und Regeln, ohne DOM, ohne Three.js, getestet in tests/hafencode.test.mjs.

import { RULES } from './rules.js';
import { ECONOMY } from './economy.js';
import { REVIERE } from './regions.js';
import { STEGBILDER } from './stegbilder.js';
import { SERVICES, WAHLPLAETZE } from './services.js';
import { FLAGGEN_MUSTER, FLAGGEN_FARBEN, FLAGGEN_ZEICHEN, flaggeSauber } from './hafenflagge.js';
import { FORMEN } from '../render/landschaft/formen.js';
import { regelnVon, regelnMaske, regelnAusMaske, regelnText } from './herausforderungen.js';

export const CODE_VERSION = 1;
/** Längster Code, den lesen() annimmt (mit Deko); längere Eingaben werden gar nicht erst angesehen. */
export const CODE_MAX = 1600;
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const PRUEF_BITS = 15;

// Feste Reihenfolgen (Version 1). Neue Einträge nur hinten anhängen, nie umsortieren oder löschen.
export const REVIERE_V1 = ['ostsee', 'nordsee'];
export const BAUTEN_V1 = ['a-haken', 'a-knick', 'b-steg', 'b-lang', 'b-tkopf', 'a-ausbau', 'c-steg', 'c-lang', 'c-tkopf',
  'c-knick', 'c-stich', 'd-lang', 'd-stirn', 'kai-lang', 'd-gabel', 'b-neu', 'yachtsteg', 'bojenfeld-1', 'bojenfeld-2',
  'e-lang', 'e-kopf'];
export const VERSORGUNG_V1 = ['wc', 'dusche', 'essen', 'diesel', 'wlan', 'waesche', 'absaugen', 'strom'];
export const SERVICES_V1 = ['bootsverleih', 'slip', 'raeucherei', 'fischhalle', 'baecker', 'hafencafe', 'grillplatz',
  'fahrradverleih', 'eisdiele', 'segelclub', 'mastenkran', 'ausruester', 'travellift', 'winterlager', 'segelmacher',
  'seenotretter', 'fahrgastanleger', 'museumshafen', 'barkasse', 'kreuzfahrtterminal', 'marineanleger', 'laeden',
  'faehre', 'werft', 'hafenbad', 'ausflugsfahrten', 'traditionswerft'];
/** Deko-Stücke des Kreativmodus (features/kreativ.js STUECKE). */
export const DEKO_V1 = ['baenke', 'baeume', 'kuebel', 'laternen', 'rettungsring', 'anker', 'fischkisten', 'tonne'];
export const DEKO_MAX = ECONOMY.kreativ?.maxStuecke ?? 150;

// Teile-Maske
const TEIL_AUSBAU = 1;
const TEIL_DEKO = 2;
const TEIL_REGELN = 4;      // Herausforderung (P42 F21, data/herausforderungen.js): Sonderregeln als Bitmaske
const TEIL_STRAND = 8;      // W2-33 (Welle 1 kreativ B3): Hafen begann in Stufe 0 am Strand (nur das Bit, keine Felder)
const TEILE_BEKANNT = TEIL_AUSBAU | TEIL_DEKO | TEIL_REGELN | TEIL_STRAND;

// Bitbreiten
const B = { version: 4, teile: 4, revier: 2, form: 4, gseed: 20, stegbild: 4, seed: 32, muster: 5, farbe: 4, zeichen: 5,
  stufe: 5, anzahl: 6, versorgung: 3, buero: 3, service: 3, regeln: 8, dekoAnzahl: 8, dekoArt: 4, dekoOrt: 13, dekoDreh: 4 };
const ORT_NULL = 2048;      // Deko: x und z in halben Metern ab -2048 m
const DREH_SCHRITTE = 16;

// ---------------------------------------------------------------------------
// Bits

class Schreiber {
  constructor() { this.bits = []; }
  zahl(v, n) {
    if (!Number.isInteger(v) || v < 0 || v >= 2 ** n) throw new Error(`Wert ${v} passt nicht in ${n} Bit`);
    for (let i = n - 1; i >= 0; i--) this.bits.push(Math.floor(v / 2 ** i) % 2);
  }
}

class Leser {
  constructor(bits) { this.bits = bits; this.pos = 0; }
  zahl(n) {
    if (this.pos + n > this.bits.length) throw new CodeFehler('kurz');
    let v = 0;
    for (let i = 0; i < n; i++) v = v * 2 + this.bits[this.pos++];
    return v;
  }
}

class CodeFehler extends Error {
  constructor(grund) { super(grund); this.grund = grund; }
}

/**
 * Prüfsumme über die Bits: CRC-15 (Polynom 0x4599 wie beim CAN-Bus). Erkennt jeden vertippten oder
 * vertauschten Nachbarbuchstaben sicher (Fehlerbündel bis 15 Bit), alles andere fast immer.
 */
function pruefsumme(bits) {
  let crc = 0;
  for (const b of bits) {
    const oben = ((crc >> 14) & 1) ^ b;
    crc = (crc << 1) & 0x7fff;
    if (oben) crc ^= 0x4599;
  }
  return crc;
}

// ---------------------------------------------------------------------------
// Regeln: was es gibt und ab welcher Stufe

const FACILITY = RULES.facilities;
const STEG_AB = Object.fromEntries((RULES.jettyProjects ?? []).map((p) => [p.id, p.stage]));
(ECONOMY.bojenfeld?.abschnitte ?? []).forEach((a, i) => { STEG_AB[`bojenfeld-${i + 1}`] = a.abStufe ?? 1; });
const SERVICE = Object.fromEntries(SERVICES.map((s) => [s.id, s]));

/** Die Teile, die die Regeln heute kennen; tests/hafencode.test.mjs prüft, dass jedes in den Listen oben steht. */
export function bekannteTeile() {
  return { bauten: Object.keys(STEG_AB), versorgung: Object.keys(FACILITY), services: SERVICES.map((s) => s.id) };
}

const stufeVonService = (id, n) => SERVICE[id]?.stufen[n - 1]?.abStufe ?? SERVICE[id]?.abStufe ?? 1;

/** Fehlergrund oder null: Passt dieser Ausbau zu dieser Hafenstufe? (Auch beim Erzeugen benutzt.) */
export function ausbauFehler(stufe, a) {
  for (const id of Object.keys(a.bauten)) {
    if (!(id in STEG_AB)) return 'ausbau';
    if (STEG_AB[id] > stufe) return 'ausbau';
  }
  for (const [id, n] of Object.entries(a.versorgung)) {
    const f = FACILITY[id];
    if (!f || !Number.isInteger(n) || n < 0 || (n > 0 && !(n in f.cost))) return 'ausbau';
    for (let k = 1; k <= n; k++) if ((f.fromStage?.[k] ?? 1) > stufe) return 'ausbau';
  }
  const off = RULES.office;
  if (!Number.isInteger(a.buero) || a.buero < 0 || (a.buero > 0 && !(a.buero in off.cost))) return 'ausbau';
  for (let k = 1; k <= a.buero; k++) if ((off.fromStage?.[k] ?? 1) > stufe) return 'ausbau';
  for (const [id, n] of Object.entries(a.services)) {
    const s = SERVICE[id];
    if (!s || !Number.isInteger(n) || n < 1 || n > s.stufen.length) return 'ausbau';
    for (let k = 1; k <= n; k++) {
      if (stufeVonService(id, k) > stufe) return 'ausbau';
      for (const b of s.stufen[k - 1].braucht ?? []) if ((a.services[b.id] ?? 0) < (b.stufe ?? 1)) return 'ausbau';
    }
  }
  // Wahlplätze (F3): höchstens eine Option erreicht ihre Stufe
  for (const w of WAHLPLAETZE) {
    if (w.optionen.filter((o) => (a.services[o.id] ?? 0) >= o.stufe).length > 1) return 'ausbau';
  }
  return null;
}

// ---------------------------------------------------------------------------
// Hafen -> Daten -> Code

const istObjekt = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Liest aus einem Spielstand, was in den Code gehört.
 * mitDeko: frei gesetzte Stücke des Kreativmodus mitnehmen (macht den Code länger).
 */
export function hafenAusStand(state, { mitDeko = false } = {}) {
  const m = istObjekt(state?.modules) ? state.modules : {};
  const revier = REVIERE_V1.includes(state?.region) ? state.region : 'ostsee';
  const formen = REVIERE[revier]?.kuesten ?? FORMEN.map((f) => f.nr);
  const form = Number.isInteger(m.gelaende?.nr) && formen.includes(m.gelaende.nr) ? m.gelaende.nr : formen[0];
  const gseed = Number.isInteger(m.gelaende?.seed) && m.gelaende.seed >= 1 && m.gelaende.seed < 2 ** B.gseed ? m.gelaende.seed : 1;
  const stegbild = Number.isInteger(m.stegbild?.nr) && m.stegbild.nr >= 0 && m.stegbild.nr <= STEGBILDER.varianten.length ? m.stegbild.nr : 0;
  const stufe = Math.max(1, Math.min(RULES.maxStage, Number.isInteger(state?.stage) ? state.stage : 1));
  const bauten = {};
  for (const id of BAUTEN_V1) if ((state?.buildings?.[id] ?? 0) > 0 && (STEG_AB[id] ?? 99) <= stufe) bauten[id] = 1;
  const versorgung = {};
  for (const id of VERSORGUNG_V1) {
    let n = Number.isInteger(state?.facilities?.[id]) ? state.facilities[id] : 0;
    while (n > 0 && (!(n in (FACILITY[id]?.cost ?? {})) || (FACILITY[id].fromStage?.[n] ?? 1) > stufe)) n--;
    if (n > 0) versorgung[id] = n;
  }
  let buero = Number.isInteger(state?.office) ? state.office : 0;
  while (buero > 0 && (!(buero in RULES.office.cost) || (RULES.office.fromStage?.[buero] ?? 1) > stufe)) buero--;
  const services = {};
  const gebaut = istObjekt(m.services?.gebaut) ? m.services.gebaut : {};
  for (const id of SERVICES_V1) {
    let n = Number.isInteger(gebaut[id]) ? Math.min(gebaut[id], SERVICE[id]?.stufen.length ?? 0) : 0;
    while (n > 0 && stufeVonService(id, n) > stufe) n--;
    if (n > 0) services[id] = n;
  }
  let ausbau = { bauten, versorgung, buero, services };
  // Sollte ein alter Stand etwas Unmögliches enthalten (Wahlplatz doppelt, Voraussetzung fehlt), bleiben
  // die Services weg; geht es dann immer noch nicht, nimmt der Code nur den Ort mit
  if (ausbauFehler(stufe, ausbau)) ausbau = { ...ausbau, services: {} };
  const hatAusbau = Object.keys(bauten).length || Object.keys(versorgung).length || buero > 0 || Object.keys(ausbau.services).length;
  const deko = mitDeko && Array.isArray(m.kreativ?.deko)
    ? m.kreativ.deko.filter((s) => s && DEKO_V1.includes(s.a) && Number.isFinite(s.x) && Number.isFinite(s.z)
      && Math.abs(s.x) < ORT_NULL - 1 && Math.abs(s.z) < ORT_NULL - 1).slice(0, DEKO_MAX)
      .map((s) => ({ a: s.a, x: Math.round(s.x * 2) / 2, z: Math.round(s.z * 2) / 2,
        d: Math.round((((Number.isFinite(s.d) ? s.d : 0) / (2 * Math.PI)) % 1 + 1) % 1 * DREH_SCHRITTE) % DREH_SCHRITTE * (2 * Math.PI / DREH_SCHRITTE) }))
    : [];
  return {
    version: CODE_VERSION,
    seed: (Number(state?.seed) >>> 0),
    revier, form, gseed, stegbild,
    flagge: flaggeSauber(state?.flagge, Number(state?.seed) || 0),
    stufe,
    ausbau: hatAusbau && !ausbauFehler(stufe, ausbau) ? ausbau : null,
    deko,
    regeln: regelnVon(state),
    // Begann der Hafen in Stufe 0 (P98)? Dann startet ein neues Spiel aus dem Code auch am Strand, sonst wären
    // die Boote nicht dieselben. Nur an der Ostsee und nicht im Kreativmodus.
    strand: revier === 'ostsee' && istObjekt(m.anfang) && !m.kreativ?.an,
  };
}

/** Daten -> Code (mit Bindestrichen in Vierergruppen). Wirft bei Werten außerhalb der Grenzen. */
export function codeAus(h) {
  const w = new Schreiber();
  const regelBits = regelnMaske(h.regeln ?? []);
  const teile = (h.ausbau ? TEIL_AUSBAU : 0) | (h.deko?.length ? TEIL_DEKO : 0) | (regelBits ? TEIL_REGELN : 0)
    | (h.strand && h.revier === 'ostsee' ? TEIL_STRAND : 0);
  w.zahl(CODE_VERSION, B.version);
  w.zahl(teile, B.teile);
  w.zahl(REVIERE_V1.indexOf(h.revier), B.revier);
  w.zahl(h.form, B.form);
  w.zahl(h.gseed, B.gseed);
  w.zahl(h.stegbild, B.stegbild);
  w.zahl(h.seed >>> 0, B.seed);
  const f = flaggeSauber(h.flagge, h.seed);
  w.zahl(FLAGGEN_MUSTER.findIndex((x) => x.id === f.muster), B.muster);
  for (const id of f.farben) w.zahl(FLAGGEN_FARBEN.findIndex((x) => x.id === id), B.farbe);
  w.zahl(FLAGGEN_ZEICHEN.findIndex((x) => x.id === f.zeichen), B.zeichen);
  w.zahl(FLAGGEN_FARBEN.findIndex((x) => x.id === f.zeichenFarbe), B.farbe);
  w.zahl(h.stufe, B.stufe);
  if (h.ausbau) {
    const a = h.ausbau;
    const liste = (namen, wert, bits) => {
      let n = namen.length;
      while (n > 0 && !wert(namen[n - 1])) n--;   // Nullen am Ende weglassen
      w.zahl(n, B.anzahl);
      for (let i = 0; i < n; i++) w.zahl(wert(namen[i]), bits);
    };
    liste(BAUTEN_V1, (id) => (a.bauten[id] ? 1 : 0), 1);
    liste(VERSORGUNG_V1, (id) => a.versorgung[id] ?? 0, B.versorgung);
    w.zahl(a.buero, B.buero);
    liste(SERVICES_V1, (id) => a.services[id] ?? 0, B.service);
  }
  if (h.deko?.length) {
    w.zahl(h.deko.length, B.dekoAnzahl);
    for (const s of h.deko) {
      w.zahl(DEKO_V1.indexOf(s.a), B.dekoArt);
      w.zahl(Math.round((s.x + ORT_NULL) * 2), B.dekoOrt);
      w.zahl(Math.round((s.z + ORT_NULL) * 2), B.dekoOrt);
      w.zahl(Math.round(((s.d / (2 * Math.PI)) % 1 + 1) % 1 * DREH_SCHRITTE) % DREH_SCHRITTE, B.dekoDreh);
    }
  }
  if (regelBits) w.zahl(regelBits, B.regeln);
  w.zahl(pruefsumme(w.bits), PRUEF_BITS);
  while (w.bits.length % 5) w.bits.push(0);
  let text = '';
  for (let i = 0; i < w.bits.length; i += 5) {
    let v = 0;
    for (let j = 0; j < 5; j++) v = v * 2 + w.bits[i + j];
    text += ALPHABET[v];
  }
  return `HM-${text.match(/.{1,4}/g).join('-')}`;
}

/** Code eines Spielstands (kurz: ohne Deko). */
export const codeVonStand = (state, opts) => codeAus(hafenAusStand(state, opts));

// ---------------------------------------------------------------------------
// Code -> Daten

/** Texte zu den Gründen, warum ein Code nicht geht (für die Oberfläche). */
export const GRUND_TEXT = {
  leer: 'Gib einen Hafen-Code ein. Er beginnt mit HM.',
  lang: 'Das ist zu lang für einen Hafen-Code.',
  form: 'Das ist kein Hafen-Code. Er beginnt mit HM, danach kommen Ziffern und Buchstaben.',
  zeichen: 'Im Code steht ein Zeichen, das es in Hafen-Codes nicht gibt. Tippfehler?',
  kurz: 'Der Code ist unvollständig. Fehlt am Ende etwas?',
  pruefsumme: 'Der Code stimmt nicht. Vermutlich ein Tippfehler, bitte noch einmal vergleichen.',
  neuer: 'Dieser Code stammt aus einer neueren Version des Spiels (dann hilft Neuladen der Seite) oder hat einen Tippfehler.',
  wert: 'Der Code enthält Werte, die es im Spiel nicht gibt.',
  ausbau: 'Der Ausbau im Code passt nicht zu seiner Ausbaustufe.',
};

/** Säubert die Eingabe: Leerraum, Bindestriche und Punkte weg, Großbuchstaben, O -> 0, I/L -> 1. */
export function codeNormal(text) {
  return String(text ?? '').slice(0, CODE_MAX * 2).toUpperCase().replace(/[\s\-_.·]/gu, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

/**
 * Liest einen Code. Rückgabe { ok: true, hafen } oder { ok: false, grund, text }.
 * Auch eine ganze Spiel-Adresse mit ?code=... wird angenommen.
 */
export function codeLesen(eingabe) {
  try {
    return { ok: true, hafen: lesen(eingabe) };
  } catch (err) {
    const grund = err instanceof CodeFehler ? err.grund : 'form';
    return { ok: false, grund, text: GRUND_TEXT[grund] ?? GRUND_TEXT.form };
  }
}

function lesen(eingabe) {
  if (typeof eingabe !== 'string') throw new CodeFehler('leer');
  let roh = eingabe.trim();
  if (!roh) throw new CodeFehler('leer');
  if (roh.length > CODE_MAX * 2) throw new CodeFehler('lang');
  // Ganze Adresse (Link zum Teilen): nur der Wert von code=
  const ausLink = /[?&#]code=([^&#\s]*)/i.exec(roh);
  if (ausLink) { try { roh = decodeURIComponent(ausLink[1]); } catch { throw new CodeFehler('zeichen'); } }
  const t = codeNormal(roh);
  if (!t.startsWith('HM')) throw new CodeFehler('form');
  const kern = t.slice(2);
  if (kern.length > CODE_MAX) throw new CodeFehler('lang');
  if (kern.length < 4) throw new CodeFehler('kurz');
  const bits = [];
  for (const z of kern) {
    const v = ALPHABET.indexOf(z);
    if (v < 0) throw new CodeFehler('zeichen');
    for (let j = 4; j >= 0; j--) bits.push((v >> j) & 1);
  }
  const r = new Leser(bits);
  const version = r.zahl(B.version);
  if (version > CODE_VERSION) throw new CodeFehler('neuer');
  if (version < 1) throw new CodeFehler('pruefsumme');
  const teile = r.zahl(B.teile);
  const revierNr = r.zahl(B.revier);
  const form = r.zahl(B.form);
  const gseed = r.zahl(B.gseed);
  const stegbild = r.zahl(B.stegbild);
  const seed = r.zahl(B.seed);
  const muster = r.zahl(B.muster);
  const farben = [r.zahl(B.farbe), r.zahl(B.farbe), r.zahl(B.farbe)];
  const zeichen = r.zahl(B.zeichen);
  const zeichenFarbe = r.zahl(B.farbe);
  const stufe = r.zahl(B.stufe);
  let ausbau = null;
  const liste = (namen, bits) => {
    const n = r.zahl(B.anzahl);
    const werte = [];
    for (let i = 0; i < n; i++) werte.push(r.zahl(bits));
    return werte;
  };
  if (teile & TEIL_AUSBAU) {
    const bautenW = liste(BAUTEN_V1, 1);
    const versorgungW = liste(VERSORGUNG_V1, B.versorgung);
    const buero = r.zahl(B.buero);
    const servicesW = liste(SERVICES_V1, B.service);
    ausbau = { bautenW, versorgungW, buero, servicesW };
  }
  let dekoRoh = [];
  if (teile & TEIL_DEKO) {
    const n = r.zahl(B.dekoAnzahl);
    for (let i = 0; i < n; i++) dekoRoh.push([r.zahl(B.dekoArt), r.zahl(B.dekoOrt), r.zahl(B.dekoOrt), r.zahl(B.dekoDreh)]);
  }
  const regelBits = teile & TEIL_REGELN ? r.zahl(B.regeln) : 0;
  // Prüfsumme über alles davor, danach nur Füllbits (Nullen, weniger als ein Zeichen)
  const vorher = bits.slice(0, r.pos);
  const summe = r.zahl(PRUEF_BITS);
  if (summe !== pruefsumme(vorher)) throw new CodeFehler('pruefsumme');
  const rest = bits.slice(r.pos);
  if (rest.length >= 5 || rest.some((b) => b)) throw new CodeFehler('pruefsumme');
  // Ab hier ist der Code unverändert so erzeugt worden; trotzdem jeden Wert gegen die Regeln prüfen
  // (ein präparierter Code kann eine gültige Prüfsumme haben).
  if (teile & ~TEILE_BEKANNT) throw new CodeFehler('neuer');
  const revier = REVIERE_V1[revierNr];
  if (!revier || !REVIERE[revier]) throw new CodeFehler('wert');
  const formen = REVIERE[revier].kuesten ?? FORMEN.map((f) => f.nr);
  if (!formen.includes(form)) throw new CodeFehler('wert');
  if (gseed < 1) throw new CodeFehler('wert');
  if (stegbild > STEGBILDER.varianten.length) throw new CodeFehler('wert');
  if (stufe < 1 || stufe > RULES.maxStage) throw new CodeFehler('wert');
  const fm = FLAGGEN_MUSTER[muster], fz = FLAGGEN_ZEICHEN[zeichen], fzf = FLAGGEN_FARBEN[zeichenFarbe];
  if (!fm || !fz || !fzf || farben.some((i) => !FLAGGEN_FARBEN[i])) throw new CodeFehler('wert');
  const flagge = { muster: fm.id, farben: farben.map((i) => FLAGGEN_FARBEN[i].id), zeichen: fz.id, zeichenFarbe: fzf.id };
  let a = null;
  if (ausbau) {
    // Längere Listen als heute bekannt: aus einer neueren Version
    if (ausbau.bautenW.length > BAUTEN_V1.length || ausbau.versorgungW.length > VERSORGUNG_V1.length
      || ausbau.servicesW.length > SERVICES_V1.length) throw new CodeFehler('neuer');
    a = { bauten: {}, versorgung: {}, buero: ausbau.buero, services: {} };
    ausbau.bautenW.forEach((v, i) => { if (v) a.bauten[BAUTEN_V1[i]] = 1; });
    ausbau.versorgungW.forEach((v, i) => { if (v) a.versorgung[VERSORGUNG_V1[i]] = v; });
    ausbau.servicesW.forEach((v, i) => { if (v) a.services[SERVICES_V1[i]] = v; });
    if (ausbauFehler(stufe, a)) throw new CodeFehler('ausbau');
  }
  if (dekoRoh.length > DEKO_MAX) throw new CodeFehler('wert');
  const deko = dekoRoh.map(([art, x, z, d]) => {
    if (!DEKO_V1[art]) throw new CodeFehler('wert');
    return { a: DEKO_V1[art], x: x / 2 - ORT_NULL, z: z / 2 - ORT_NULL, d: Math.round(d * (2 * Math.PI / DREH_SCHRITTE) * 1000) / 1000 };
  });
  const regeln = regelnAusMaske(regelBits);
  if (!regeln) throw new CodeFehler('neuer');
  if (teile & TEIL_REGELN && !regeln.length) throw new CodeFehler('wert');
  const strand = !!(teile & TEIL_STRAND);
  if (strand && revier !== 'ostsee') throw new CodeFehler('wert');
  return { version, seed, revier, form, gseed, stegbild, flagge, stufe, ausbau: a, deko, regeln, strand };
}

// ---------------------------------------------------------------------------
// Code -> Spielstand

/**
 * Überträgt Ort und Welt eines Codes auf einen frisch angelegten Spielstand (state.js createState).
 * Seed, Küste, Stegbild und Flagge. Revier und Ausbau setzt der Aufrufer (save/index.js), weil
 * dafür Freischaltung (Nordsee) und Kreativmodus gelten.
 */
export function weltSetzen(state, h) {
  state.seed = h.seed >>> 0;
  state.rng = state.seed;
  state.flagge = flaggeSauber(h.flagge, state.seed);
  state.modules ||= {};
  state.modules.stegbild = { nr: h.stegbild };
  state.modules.gelaende = { nr: h.form, seed: h.gseed };
  return state;
}

/**
 * Ausbau aus dem Code genau so setzen (Ansicht im Kreativmodus, nach kreativStart). Stege und Bojenfeld,
 * die der Code kennt, stehen danach genau wie im Code; Stufenprojekte (Dorfhafen, Marina ...) folgen aus der Stufe.
 */
export function ausbauSetzen(state, h) {
  const a = h.ausbau;
  if (a) {
    for (const id of BAUTEN_V1) { if (a.bauten[id]) state.buildings[id] = 1; else delete state.buildings[id]; }
    for (const id of VERSORGUNG_V1) if (id in state.facilities) state.facilities[id] = a.versorgung[id] ?? 0;
    state.office = a.buero;
    state.modules ||= {};
    state.modules.services = { gebaut: { ...a.services }, besuche: {}, summe: {} };
  }
  if (h.deko?.length && state.modules?.kreativ) state.modules.kreativ.deko = h.deko.map((s) => ({ ...s }));
  return state;
}

/** Kurze Beschreibung eines gelesenen Codes für die Oberfläche (reiner Text). */
export function codeBeschreibung(h, { kuesteName, stufenName } = {}) {
  const teile = [];
  teile.push(h.revier === 'nordsee' ? 'Nordsee' : 'Ostsee');
  const fn = FORMEN.find((f) => f.nr === h.form)?.name;
  teile.push(kuesteName?.(h.form) ?? fn ?? `Küste ${h.form}`);
  teile.push(h.stegbild ? `Stegbild ${h.stegbild}` : 'Grundbild');
  const stufe = `Stufe ${h.stufe}${stufenName ? ` ${stufenName(h.stufe, h.revier)}` : ''}`;
  const extra = [];
  if (h.ausbau) {
    const n = Object.keys(h.ausbau.bauten).length + Object.keys(h.ausbau.services).length;
    if (n) extra.push(`${n} ${n === 1 ? 'Bauwerk' : 'Bauwerke'}`);
  }
  if (h.deko.length) extra.push(`${h.deko.length} Deko-${h.deko.length === 1 ? 'Stück' : 'Stücke'}`);
  if (h.strand) extra.push('Start am Strand');
  const hf = h.regeln?.length ? ` · Herausforderung: ${regelnText(h.regeln)}` : '';
  return `${teile.join(' · ')} · ${stufe}${extra.length ? ` · ${extra.join(', ')}` : ''}${hf}`;
}
