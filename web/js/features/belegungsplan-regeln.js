// Belegungsplan je Steg (Roadmap P70, seit P93 ab Stufe 4 mit der Leitstelle). Beschreibung: docs/hafenstadt.md.
// Zahlen: ECONOMY.belegungsplan. Oberfläche: features/belegungsplan.js (Baumenü, Reiter Hafen).
//
// Ab Stufe ECONOMY.belegungsplan.abStufe mit der Hafenleitstelle (Hafenbüro-Stufe office) legt der Spieler je
// Steg fest, wer dort liegt: alle (Grundwert), nur Segler, nur Motorboote, nur große Boote (L und XL) oder
// Dauerlieger (dort liegen keine Gäste). Es gilt für jeden Platz des Stegs, auch für Doppelboxen (P59),
// Päckchen und Fingerplätze, weil der Steg aus dem Platz kommt (sim.jettyOf).
//
// Wirkung in den Regeln (Hooks, kein Verbot):
// - 'score': Leitstelle, Büro-Vorschlag, "Einfahren lassen" und Selbst-Einfahren nehmen einen Platz an einem
//   Steg mit passendem Plan lieber (vorrang) und einen Steg mit fremdem Plan nur, wenn sonst nichts frei ist
//   (fremd). Der Spieler selbst darf jedes Boot überall hinlegen.
// - 'rating': Ein Gast an einem Steg, dessen Plan zu ihm passt (nicht "alle"), gibt anker mehr: Er liegt unter
//   Gleichgesinnten (Segler bei Seglern, große Yachten unter sich).
//
// Spielstand: state.modules.belegungsplan = { stege: { E: 'gross', A: 'segler', ... } } (nur Abweichungen von
// 'alle'). Fehlt der Eintrag, gilt überall 'alle'; alte Spielstände brauchen keine Umwandlung.
import * as sim from '../sim.js';
import { ECONOMY } from '../data/economy.js';
import { HAFEN } from '../data/harbor.js';

export const REGELN = ECONOMY.belegungsplan ?? null;

/** Pläne in der Reihenfolge, in der das Antippen sie durchgeht. */
export const PLAENE = [
  { id: 'alle', name: 'Alle', lang: 'Alle Boote' },
  { id: 'segler', name: 'Segler', lang: 'Nur Segelboote' },
  { id: 'motor', name: 'Motor', lang: 'Nur Motorboote' },
  { id: 'gross', name: 'L/XL', lang: 'Nur große Boote (L und XL)' },
  { id: 'dauer', name: 'Dauer', lang: 'Nur Dauerlieger, keine Gäste' },
];
const IDS = new Set(PLAENE.map((p) => p.id));

/** Speicherplatz im Spielstand (legt ihn an). */
export function planState(state) {
  state.modules ??= {};
  const m = state.modules.belegungsplan;
  if (!m || typeof m !== 'object' || typeof m.stege !== 'object' || m.stege === null) state.modules.belegungsplan = { stege: {} };
  return state.modules.belegungsplan;
}

/** Ist der Belegungsplan in diesem Spiel schon da? (Stufe und Hafenleitstelle) */
export function freigeschaltet(state) {
  if (!REGELN || !state) return false;
  return (state.stage ?? 1) >= REGELN.abStufe && (state.office ?? 0) >= REGELN.office;
}

/** Warum (noch) nicht: 'stufe' | 'leitstelle' | null */
export function sperre(state) {
  if (!REGELN) return 'stufe';
  if ((state?.stage ?? 1) < REGELN.abStufe) return 'stufe';
  if ((state?.office ?? 0) < REGELN.office) return 'leitstelle';
  return null;
}

/** Plan eines Stegs ('alle', wenn nichts gesetzt ist oder der Plan noch nicht gilt). */
export function planVon(state, steg) {
  if (!freigeschaltet(state)) return 'alle';
  const p = state.modules?.belegungsplan?.stege?.[steg];
  return IDS.has(p) ? p : 'alle';
}

/**
 * Stege, die einen Plan bekommen können: Stege der aktuellen Stufe mit Gastplätzen S bis XL (Boxen, Finger,
 * Stirn, Längsseits). Bojenfeld, feste Plätze und Pieren nur für XXL nicht. [{ steg, name, plaetze }] in der Reihenfolge von harbor.js.
 */
export function planbareStege(state, ctx) {
  const stufe = state.stage ?? 1;
  const zahl = new Map();
  for (const b of sim.availableBerths(state, ctx)) {
    // Bojen, fest vergebene Plätze (Seenotkreuzer, Marine, Fischer) und Pieren nur für XXL bekommen keinen Plan
    if (b.kind === 'boje' || b.kind === 'anker' || b.reserved || b.size === 'XXL') continue;
    const j = sim.jettyOf(b);
    zahl.set(j, (zahl.get(j) || 0) + 1);
  }
  const namen = HAFEN.stege || {};
  const reihe = (HAFEN.stufen?.[stufe]?.stege || []).map((l) => l.steg).filter((s, i, a) => a.indexOf(s) === i);
  for (const j of zahl.keys()) if (!reihe.includes(j)) reihe.push(j);
  return reihe.filter((j) => zahl.get(j) > 0).map((j) => ({ steg: j, name: namen[j] ?? `Steg ${j}`, plaetze: zahl.get(j) }));
}

/** Plan setzen. { ok, grund? } */
export function setzePlan(state, ctx, steg, plan) {
  const g = sperre(state);
  if (g) return { ok: false, grund: g };
  if (!IDS.has(plan)) return { ok: false, grund: 'plan' };
  if (!planbareStege(state, ctx).some((s) => s.steg === steg)) return { ok: false, grund: 'steg' };
  const m = planState(state);
  if (plan === 'alle') delete m.stege[steg];
  else m.stege[steg] = plan;
  return { ok: true };
}

/** Nächster Plan beim Antippen. */
export function naechsterPlan(plan) {
  const i = PLAENE.findIndex((p) => p.id === plan);
  return PLAENE[(i + 1) % PLAENE.length].id;
}

/** Passt das Boot zum Plan? 'alle' passt immer; 'dauer' nur für Dauerlieger. */
export function passt(plan, boat) {
  if (!boat || plan === 'alle') return true;
  if (plan === 'dauer') return !!(boat.dauer || boat.stationed);
  if (boat.dauer || boat.stationed) return true;   // ein Dauerlieger behält seinen Platz, egal welcher Plan
  if (plan === 'segler') return !boat.motor;
  if (plan === 'motor') return !!boat.motor;
  if (plan === 'gross') return boat.size === 'L' || boat.size === 'XL';
  return true;
}

/** Hook 'score': passender Plan lieber, fremder Plan nur als letzte Wahl. */
export function scoreHook({ state, boat, berth }) {
  if (!REGELN || !berth || !boat || !freigeschaltet(state)) return 0;
  if (berth.kind === 'boje' || berth.kind === 'anker') return 0;
  const plan = planVon(state, sim.jettyOf(berth));
  if (plan === 'alle') return 0;
  return passt(plan, boat) ? REGELN.vorrang ?? 0 : -(REGELN.fremd ?? 0);
}

/** Hook 'rating': Gast unter Gleichgesinnten (Plan passt und ist nicht "alle"). */
export function ankerBonus(state, ctx, boat) {
  if (!REGELN || !boat || boat.dauer || boat.stationed || !freigeschaltet(state)) return 0;
  const berth = ctx.berthById?.[boat.berthId];
  if (!berth || berth.kind === 'boje' || berth.kind === 'anker') return 0;
  const plan = planVon(state, sim.jettyOf(berth));
  return plan !== 'alle' && plan !== 'dauer' && passt(plan, boat) ? REGELN.anker ?? 0 : 0;
}

/** Wie viele Gäste liegen gerade an Stegen mit fremdem Plan? (Hinweis im Baumenü) */
export function fremdLiegend(state, ctx) {
  if (!freigeschaltet(state)) return 0;
  let n = 0;
  for (const [id, boatId] of Object.entries(state.berths || {})) {
    const berth = ctx.berthById[id];
    const boat = state.boats[boatId];
    if (!berth || !boat || berth.kind === 'boje' || berth.kind === 'anker') continue;
    if (!passt(planVon(state, sim.jettyOf(berth)), boat)) n++;
  }
  return n;
}

/**
 * Wer hat heute eingewiesen? { spieler, leitstelle, selbst, statt } aus state.stats.heute.zuweisung (sim.js moor).
 * statt: so oft hat die Leitstelle einen Wunsch nicht erfüllt, obwohl ein anderer freier Platz ihn erfüllt hätte.
 */
export function zuweisungHeute(state) {
  const h = state?.stats?.heute;
  const z = h && h.tag === state.day ? h.zuweisung : null;
  return { spieler: z?.spieler || 0, leitstelle: z?.leitstelle || 0, selbst: z?.selbst || 0, statt: z?.statt || 0 };
}

/**
 * Hooks einhängen. addHook(name, fn) wie game.sim.addHook; holeState() liefert den aktuellen Spielstand
 * (die Bewertung bekommt nur ctx und Boot).
 */
export function haengeEin(addHook, holeState) {
  const ab = [
    addHook('score', scoreHook),
    addHook('rating', ({ ctx, boat }) => ankerBonus(holeState(), ctx, boat)),
  ];
  return () => ab.forEach((f) => f());
}
