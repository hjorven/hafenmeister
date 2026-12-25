// Stufe 0 "Ein Poller am Strand" (Paket P98, Welle 8, docs/stufe0.md): die Regeln ohne Browser.
//
// Ein neues Spiel an der Ostsee beginnt nicht mehr mit einem fertigen Steg, sondern am Strand: ein Poller,
// ein Ruderboot zum Verleihen, ein Bollerwagen mit Blechdose als Kasse. Geld kommt zuerst aus dem Verleih
// (Gast am Bollerwagen antippen, das Ruderboot dreht eine Runde, kommt zurück, Münze) und von Kanus, Kajaks
// und Jollen, die am Poller anlanden. Den Steg A legt der Spieler Planke für Planke, jede Box der alten
// Startsituation kauft er einzeln. Gastboote kommen erst, wenn eine Box steht, und nie mehr, als Boxen da
// sind. Sind alle Boxen gebaut und genug Gäste wieder abgereist, beginnt Stufe 1 genau so, wie früher jedes
// Spiel begann (Ziel von Stufe 0 statt Anfang, V27, V81).
//
// Technisch bleibt state.stage in Stufe 0 bei 1: alle Regeln, Bilder und Module der Stufe 1 gelten weiter
// (Wartebojen, Bootsarten, Gelände). Stufe 0 ist eine Schicht darüber: state.modules.anfang.an, die fehlenden
// Boxen über state.buildings['anfang:<Platz>'] (rules.berthWithout, wie eine Doppelbox ihre Einzelboxen
// ausblendet) und eigene Hooks. Alte Spielstände haben weder das eine noch das andere und laufen unverändert.
//
// Spielstand: state.modules.anfang = {
//   an, rng, planken, boxen: [Platz-ids], dinge: { id: true }, startTag, fertigTag,
//   verleih: { gast: null | { nr, seit, bis }, runden: [{ nr, boot, bis, preis }], naechster, nr },
//   strand: { boote: [{ nr, modell, poller, bis }], naechster, nr },
//   muenzen: [{ nr, betrag, quelle, seit, wo }],   wo: { art: 'verleih', boot } | { art: 'strand', poller }
// }
// Ereignisse (über game.sim.dispatch, also 'sim:<type>'):
//   anfangPlanke { planken, kosten }, built { id: 'anfang:<Platz>', platz, kosten } (die Box, wie jeder Bau),
//   anfangDing { id, kosten }, anfangVerleihGast { nr }, anfangVerleihWeg { nr }, anfangRunde { nr, boot },
//   anfangZurueck { nr, boot, muenze }, anfangKanu { nr, modell, poller }, anfangKanuWeg { nr, muenze },
//   anfangMuenze { nr, betrag, quelle, hand }, stageUp { stage: 1, anfang: true } (Ziel erreicht)
import * as sim from '../sim.js';
import { random } from '../random.js';
import { ECONOMY } from '../data/economy.js';

export const A = () => ECONOMY.anfang ?? null;
const PRAEFIX = 'anfang:';

/** Startboxen, die in Stufe 0 einzeln gekauft werden (die alte Startsituation, ECONOMY.start.plaetze). */
export const startBoxen = () => [...(ECONOMY.start?.plaetze ?? [])];

/** Läuft Stufe 0 gerade? */
export function aktiv(state) {
  return state?.modules?.anfang?.an === true;
}

/** War dieses Spiel einmal in Stufe 0 (auch nach dem Aufstieg)? */
export function warAnfang(state) {
  return !!state?.modules?.anfang;
}

/**
 * Macht einen frischen Spielstand zu Stufe 0. Nur für neue Spiele (save/index.js, bridge.js beim ersten Start).
 * Kreativmodus, Hafen-Code, Wochenhafen und Nordsee bleiben beim alten Start.
 */
/**
 * Beginnt ein neues Spiel in Stufe 0? Ja, außer mit ?stufe0=aus. Automatische Tests (navigator.webdriver)
 * und Werkzeuge (auch Node) starten wie früher mit dem fertigen Steg, außer mit ?stufe0=an (wie Einstieg und Überblick).
 */
export function stufe0Standard() {
  if (typeof location === 'undefined') return false;   // Node (Tests, Werkzeuge): alter Start, Stufe 0 nur ausdrücklich
  const q = new URLSearchParams(location.search).get('stufe0');
  if (q === 'aus') return false;
  if (q === 'an') return true;
  return globalThis.navigator?.webdriver !== true;
}

export function starteStufe0(state) {
  const a = A();
  if (!a || !state || state.stage !== 1 || state.day !== 1 || state.guests > 0) return false;
  if (state.modules?.kreativ?.an || state.region !== 'ostsee') return false;
  state.modules ||= {};
  state.modules.anfang = {
    an: true,
    rng: (state.seed ^ 0x5eed0) >>> 0,
    planken: 0,
    boxen: [],
    dinge: {},
    startTag: state.day,
    fertigTag: null,
    verleih: { gast: null, runden: [], naechster: a.verleih.erster, nr: 0 },
    strand: { boote: [], naechster: a.strand.erster, nr: 0 },
    muenzen: [],
  };
  for (const id of startBoxen()) state.buildings[PRAEFIX + id] = 1;
  state.money = 0;
  return true;
}

function m(state) {
  return state.modules.anfang;
}
const zufall = (state, [von, bis]) => von + random(m(state)) * (bis - von);

/** Planken, die bis einschließlich Box i (0 = erste) liegen müssen. */
export function plankenBis(i, state) {
  // Je Spiel aus der Steglänge (anfang.js setzt bedarf), sonst die Zahlen aus economy.js
  const p = state?.modules?.anfang?.bedarf || A().planken;
  let n = 0;
  for (let k = 0; k <= i && k < p.length; k++) n += p[k];
  return n;
}
export const plankenGesamt = (state) => plankenBis(startBoxen().length - 1, state);

/**
 * Planken je Box: die erste Box braucht so viele wie in economy.js (anfang.planken[0]), die weiteren so viele,
 * wie bei gleicher Plankenlänge in die Lücke passen (mindestens 1, höchstens 12).
 */
export function plankenBedarf(s0, sBox, vorgabe) {
  if (!sBox?.length || !(sBox[0] > s0)) return null;
  const L = (sBox[0] - s0) / vorgabe[0];
  return sBox.map((s, k) => k === 0 ? vorgabe[0] : Math.max(1, Math.min(12, Math.round((s - sBox[k - 1]) / L))));
}

/**
 * Wie weit der Steg nach n Planken reicht (Planeinheiten entlang der Linie): von der Uferkante s0 bis zur
 * Stelle, an der die jeweils nächste Box Platz hat (gleiche Rechnung wie render/stege.js für gebaute Boxen).
 */
export function stegReichweite(n, s0, sBox, plankenBis) {
  if (!(n > 0)) return 0;
  let von = 0, sVon = s0;
  for (let k = 0; k < sBox.length; k++) {
    const bis = plankenBis(k);
    if (n <= bis) return sVon + (sBox[k] - sVon) * (n - von) / Math.max(1, bis - von);
    von = bis; sVon = sBox[k];
  }
  return sBox[sBox.length - 1];
}

/** Was als Nächstes am Steg zu kaufen ist: { art: 'planke' | 'box', kosten, platz?, nr } oder null (Steg fertig). */
export function naechsterKauf(state) {
  if (!aktiv(state)) return null;
  const s = m(state);
  const boxen = startBoxen();
  const i = s.boxen.length;
  if (i >= boxen.length) return null;
  if (s.planken < plankenBis(i, state)) return { art: 'planke', kosten: A().planke, nr: s.planken + 1, fuer: boxen[i] };
  return { art: 'box', kosten: A().box, platz: boxen[i], nr: i + 1 };
}

/** Nächste Planke oder Box kaufen. */
export function kaufen(state) {
  const k = naechsterKauf(state);
  if (!k) return { ok: false, reason: 'fertig', events: [] };
  if (!sim.spend(state, k.kosten, 'bau')) return { ok: false, reason: 'money', kosten: k.kosten, events: [] };
  const s = m(state);
  if (k.art === 'planke') {
    s.planken++;
    return { ok: true, art: 'planke', events: [{ type: 'anfangPlanke', planken: s.planken, kosten: k.kosten }] };
  }
  s.boxen.push(k.platz);
  delete state.buildings[PRAEFIX + k.platz];
  // Der nächste Takt der Spielregeln bestellt einen Gast, wenn heute keiner mehr geplant ist (gastBestellen)
  s.gastFaellig = true;
  const events = [{ type: 'built', id: PRAEFIX + k.platz, level: 1, cost: k.kosten, platz: k.platz, anfang: true }];
  events.push(...gastHolen(state));
  return { ok: true, art: 'box', platz: k.platz, events };
}

/** Kleine Käufe (Rettungsring, zweites Ruderboot, zweiter Poller, Laterne) mit Zustand. */
export function dinge(state) {
  const s = aktiv(state) ? m(state) : null;
  return Object.entries(A()?.dinge ?? {}).map(([id, d]) => ({ id, kosten: d.kosten, gekauft: !!s?.dinge[id], geht: !!s && !s.dinge[id] && state.money >= d.kosten }));
}

export function dingKaufen(state, id) {
  const d = A()?.dinge?.[id];
  if (!aktiv(state) || !d) return { ok: false, reason: 'unknown', events: [] };
  const s = m(state);
  if (s.dinge[id]) return { ok: false, reason: 'built', events: [] };
  if (!sim.spend(state, d.kosten, 'bau')) return { ok: false, reason: 'money', events: [] };
  s.dinge[id] = true;
  return { ok: true, events: [{ type: 'anfangDing', id, kosten: d.kosten }] };
}

export const ruderboote = (state) => (m(state)?.dinge?.ruderboot2 ? 2 : 1);
export const poller = (state) => (m(state)?.dinge?.poller2 ? 2 : 1);

/** Ruderboot, das gerade am Strand liegt (0 oder 1), oder null. */
export function freiesBoot(state) {
  const s = m(state);
  for (let b = 0; b < ruderboote(state); b++) if (!s.verleih.runden.some((r) => r.boot === b)) return b;
  return null;
}

/** Ziel der Stufe 0: alle Startboxen gebaut und ziel.gaeste Gäste abgereist. */
export function ziel(state) {
  const soll = startBoxen().length;
  const s = m(state);
  const boxen = s?.boxen.length ?? soll;
  const gaesteSoll = A()?.ziel?.gaeste ?? 0;
  const gaeste = Math.min(gaesteSoll, state.stageGuests ?? 0);
  return { boxen, boxenSoll: soll, gaeste, gaesteSoll, planken: s?.planken ?? 0, plankenSoll: plankenGesamt(state), fertig: boxen >= soll && gaeste >= gaesteSoll };
}

/** Stufe 0 abschließen: ab jetzt Stufe 1 wie früher am Spielbeginn (Gästeziel zählt neu). */
export function abschliessen(state) {
  if (!aktiv(state) || !ziel(state).fertig) return [];
  const s = m(state);
  const events = [];
  // Liegen gelassene Münzen kommen noch in die Dose, Ruderboote und Kanus gehen nach Hause
  for (const mu of [...s.muenzen]) events.push(...muenzeNehmen(state, mu.nr, { hand: false }));
  s.verleih = { gast: null, runden: [], naechster: null, nr: s.verleih.nr };
  s.strand = { boote: [], naechster: null, nr: s.strand.nr };
  for (const id of startBoxen()) delete state.buildings[PRAEFIX + id];
  s.an = false;
  s.fertigTag = state.day;
  state.stageGuests = 0;
  events.push({ type: 'stageUp', stage: 1, anfang: true });
  return events;
}

// ---------------------------------------------------------------- Münzen

function muenze(state, betrag, quelle, wo) {
  const s = m(state);
  const nr = (s.muenzNr = (s.muenzNr ?? 0) + 1);
  s.muenzen.push({ nr, betrag, quelle, seit: state.clock, wo });
  return nr;
}

/** Münze einstreichen (Tippen oder nach muenzeAuto Sekunden von selbst). */
export function muenzeNehmen(state, nr, { hand = true } = {}) {
  const s = m(state);
  const i = s?.muenzen.findIndex((x) => x.nr === nr) ?? -1;
  if (i < 0) return [];
  const [mu] = s.muenzen.splice(i, 1);
  sim.addIncome(state, mu.betrag, 'sonstiges', mu.quelle);
  return [{ type: 'anfangMuenze', nr, betrag: mu.betrag, quelle: mu.quelle, hand, wo: mu.wo }];
}

// ---------------------------------------------------------------- Verleih

/** Den wartenden Gast rudern lassen (Antippen am Bollerwagen). */
export function verleihen(state) {
  if (!aktiv(state)) return { ok: false, reason: 'aus', events: [] };
  const s = m(state);
  const g = s.verleih.gast;
  if (!g) return { ok: false, reason: 'keinGast', events: [] };
  const boot = freiesBoot(state);
  if (boot == null) return { ok: false, reason: 'keinBoot', events: [] };
  s.verleih.gast = null;
  s.verleih.runden.push({ nr: g.nr, boot, bis: state.clock + A().verleih.runde, preis: A().verleih.preis });
  return { ok: true, events: [{ type: 'anfangRunde', nr: g.nr, boot }] };
}

const verleihOffen = (state) => state.phase === 'day' || (state.phase === 'evening' && !!m(state).dinge.laterne);

function verleihSchritt(state, events) {
  const s = m(state);
  const v = s.verleih;
  // Runden kommen zurück: Münze am Ruderboot
  for (const r of [...v.runden]) {
    if (state.clock < r.bis) continue;
    v.runden.splice(v.runden.indexOf(r), 1);
    const nr = muenze(state, r.preis, 'verleih', { art: 'verleih', boot: r.boot });
    events.push({ type: 'anfangZurueck', nr: r.nr, boot: r.boot, muenze: nr });
    // Der nächste Gast kommt nicht sofort: kurz verschnaufen
    const f = s.dinge.rettungsring ? A().dinge.rettungsring.abstandFaktor : 1;
    v.naechster = Math.max(v.naechster, state.clock + zufall(state, A().verleih.abstand) * f);
  }
  // Wartender Gast geht wieder, wenn niemand kommt
  if (v.gast && state.clock >= v.gast.bis) {
    events.push({ type: 'anfangVerleihWeg', nr: v.gast.nr });
    v.gast = null;
    v.naechster = state.clock + zufall(state, A().verleih.abstand);
  }
  // Neuer Gast, wenn ein Ruderboot am Strand liegt
  if (!v.gast && verleihOffen(state) && state.clock >= v.naechster && freiesBoot(state) != null) {
    const nr = ++v.nr;
    v.gast = { nr, seit: state.clock, bis: state.clock + A().verleih.geduld };
    events.push({ type: 'anfangVerleihGast', nr });
    const f = s.dinge.rettungsring ? A().dinge.rettungsring.abstandFaktor : 1;
    v.naechster = state.clock + zufall(state, A().verleih.abstand) * f;
  }
}

// ---------------------------------------------------------------- Kanus, Kajaks und Jollen am Poller

function strandSchritt(state, events) {
  const s = m(state);
  const st = s.strand;
  for (const b of [...st.boote]) {
    if (state.clock < b.bis) continue;
    st.boote.splice(st.boote.indexOf(b), 1);
    const nr = muenze(state, A().strand.geld, 'strand', { art: 'strand', poller: b.poller });
    events.push({ type: 'anfangKanuWeg', nr: b.nr, poller: b.poller, muenze: nr });
  }
  if (state.phase !== 'day' || state.clock < st.naechster) return;
  st.naechster = state.clock + zufall(state, A().strand.abstand);
  const belegt = new Set(st.boote.map((b) => b.poller));
  let p = null;
  for (let k = 0; k < poller(state); k++) if (!belegt.has(k)) { p = k; break; }
  if (p == null) return;
  const liste = A().strand.modelle;
  const modell = liste[Math.floor(random(s) * liste.length)];
  const nr = ++st.nr;
  st.boote.push({ nr, modell, poller: p, bis: state.clock + zufall(state, A().strand.bleibt) });
  events.push({ type: 'anfangKanu', nr, modell, poller: p });
}

// ---------------------------------------------------------------- Gastboote nur mit Box

/**
 * Boxen, die gerade nicht frei sind, plus Boote, die noch auf eine warten (an der Boje). Eine Box zählt auch als
 * belegt, solange ihr Gast noch ablegt (state.leaving, sim.isFree): departBoat löscht den abreisenden Gast schon aus
 * state.boats, die Box wird aber erst frei, wenn das Boot heraus ist (W2-19, Welle 1 s01 F3). Sonst kam am Morgen
 * ein Boot zu viel herein und fuhr nach einer Weile wieder weg.
 */
export function gaesteDa(state) {
  const s = m(state);
  const inBoxen = (s?.boxen ?? []).filter((id) => !sim.isFree(state, id)).length;
  const imBoxen = new Set(s?.boxen ?? []);
  let sonst = 0;
  for (const b of Object.values(state.boats)) {
    if (b.stationed) continue;
    if (b.status === 'waiting') sonst++;
    else if (b.status === 'moored' && !imBoxen.has(b.berthId)) sonst++;
  }
  return inBoxen + sonst;
}

/** Holt das nächste Boot des Tages nach vorn, wenn eine Box frei ist (Box gekauft, Gast abgereist). */
function gastHolen(state) {
  const s = m(state);
  if (state.phase !== 'day' || gaesteDa(state) >= s.boxen.length) return [];
  const naechstes = state.upcoming[0];
  const bald = state.clock + (A().gastboote?.vorZiehen ?? 6);
  if (naechstes && naechstes.arriveAt > bald) naechstes.arriveAt = bald;
  return [];
}

/**
 * Jede neue Box bringt heute noch einen Gast (W2-20, Welle 1 einstieg A1): sim.startDay plant die Ankünfte am
 * Morgen nach den Boxen, die dann stehen. In Stufe 0 gibt es morgens oft noch keine, state.upcoming bleibt leer, und
 * das erste Gastboot kam erst am nächsten Morgen (74 bis 307 s nach der ersten Box). Ist nach einem Boxkauf
 * heute niemand mehr geplant und noch Zeit im Ankunftsfenster, würfelt diese Regel ein Boot wie startDay
 * (Spielzufall des Zustands, rollBoat) und lässt es in gastboote.vorZiehen Sekunden einlaufen. Nach dem
 * Ankunftsfenster oder abends kommt der Gast wie bisher am nächsten Morgen.
 */
function gastBestellen(state, ctx) {
  const s = m(state);
  if (!s.gastFaellig) return;
  delete s.gastFaellig;
  if (state.phase !== 'day' || !ctx?.rules) return;
  if (gaesteDa(state) >= s.boxen.length || state.upcoming.length) return;
  const r = ctx.rules;
  const ende = r.dayLength * (r.arrivalWindow ?? 1);
  const ab = state.clock + (A().gastboote?.vorZiehen ?? 6);
  if (ab > ende) return;
  const boot = sim.rollBoat(state, ctx);
  if (!boot) return;
  boot.id = state.nextId++;
  boot.arriveAt = ab;
  boot.origin = sim.boatOrigin(state, state.day * 7 + s.boxen.length);
  state.upcoming.push(boot);
}

/**
 * Gastboote nur, solange Boxen frei sind: Wer jetzt einlaufen würde und keine Box mehr hätte, kommt heute
 * nicht (er taucht nie auf, kein Ruf-Abzug, kein Abgewiesen). Läuft jede Spielsekunde vor der Ankunft.
 */
function gastSperre(state) {
  const s = m(state);
  const frei = s.boxen.length - gaesteDa(state);
  let kommen = 0;
  state.upcoming = state.upcoming.filter((b) => {
    if (b.arriveAt > state.clock + 1.01) return true;
    if (kommen < frei) { kommen++; return true; }
    return false;
  });
}

// ---------------------------------------------------------------- Hooks

/** Regeln der Stufe 0 an die Spielregeln hängen. addHook(name, fn) wie game.sim.addHook. */
export function haengeEin(addHook) {
  addHook('tick', ({ state, ctx, events }) => {
    if (!aktiv(state)) return;
    gastBestellen(state, ctx);
    gastSperre(state);
    verleihSchritt(state, events);
    strandSchritt(state, events);
    autoMuenzen(state, events);
    if (ziel(state).fertig) events.push(...abschliessen(state));
  });
  // In Stufe 0 gibt es kein Baumenü: Gäste wünschen sich nichts, was man nicht bauen kann (W2-19, s01 F16).
  // Verbraucht keinen Zufall, ändert nur die Wünsche des neuen Boots.
  addHook('arrival', ({ state, boat }) => {
    if (!aktiv(state) || !boat?.wishes?.length) return;
    boat.wishes = [];
  });
  addHook('eveningTick', ({ state, ctx, events }) => {
    if (!aktiv(state)) return;
    gastBestellen(state, ctx);   // abends verfällt die Bestellung, der Gast kommt am Morgen
    verleihSchritt(state, events);
    strandSchritt(state, events);
    autoMuenzen(state, events);
    if (ziel(state).fertig) events.push(...abschliessen(state));
  });
  addHook('night', ({ state, events }) => {
    if (!aktiv(state)) return;
    const s = m(state);
    // Nachts kommt alles zurück: offene Runden zahlen, Kanus fahren, liegende Münzen landen in der Dose
    for (const r of s.verleih.runden) muenze(state, r.preis, 'verleih', { art: 'verleih', boot: r.boot });
    s.verleih.runden = [];
    if (s.verleih.gast) events.push({ type: 'anfangVerleihWeg', nr: s.verleih.gast.nr });
    s.verleih.gast = null;
    for (const b of s.strand.boote) muenze(state, A().strand.geld, 'strand', { art: 'strand', poller: b.poller });
    s.strand.boote = [];
    for (const mu of [...s.muenzen]) events.push(...muenzeNehmen(state, mu.nr, { hand: false }));
    s.verleih.naechster = A().verleih.erster;
    s.strand.naechster = A().strand.erster;
    if (ziel(state).fertig) events.push(...abschliessen(state));
  });
}

function autoMuenzen(state, events) {
  const s = m(state);
  const nach = A().muenzeAuto ?? 20;
  for (const mu of [...s.muenzen]) if (state.clock - mu.seit >= nach) events.push(...muenzeNehmen(state, mu.nr, { hand: false }));
}
