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
// - "Dauer" hält nur so viele Plätze frei, wie noch Dauerplätze erlaubt sind (W2-18, Welle 1 buero B1): höchstens
//   dauerlieger.hoechstAnteil aller Plätze, abzüglich der schon vermieteten (dauerPlaetze). Die übrigen Plätze
//   des Stegs bleiben Gastplätze wie bei "Alle". Neue Bewerber fragen zuerst für freie Plätze dort an.
// - XL-Plätze (Stirnplätze am Kopf von Steg E, Kai) nehmen S- und M-Boote nur als letzte Wahl (xlKopfHook, W2-18,
//   Welle 1 s7 C4), damit Königsyacht und Großyachten einen Platz finden. Gilt mit und ohne Belegungsplan.
// - 'rating': Ein Gast an einem Steg, dessen Plan zu ihm passt (nicht "alle"), gibt anker mehr: Er liegt unter
//   Gleichgesinnten (Segler bei Seglern, große Yachten unter sich).
//
// Spielstand: state.modules.belegungsplan = { stege: { E: 'gross', A: 'segler', ... } } (nur Abweichungen von
// 'alle'). Fehlt der Eintrag, gilt überall 'alle'; alte Spielstände brauchen keine Umwandlung.
import * as sim from '../sim.js';
import { ECONOMY } from '../data/economy.js';
import { HAFEN } from '../data/harbor.js';
import { hoechstZahl, anzahl as dauerAnzahl, istDauerplatz } from './dauerlieger.js';

export const REGELN = ECONOMY.belegungsplan ?? null;

/** Pläne in der Reihenfolge, in der das Antippen sie durchgeht. */
export const PLAENE = [
  { id: 'alle', name: 'Alle', lang: 'Alle Boote' },
  { id: 'segler', name: 'Segler', lang: 'Nur Segelboote' },
  { id: 'motor', name: 'Motor', lang: 'Nur Motorboote' },
  { id: 'gross', name: 'L/XL', lang: 'Nur große Boote (L und XL)' },
  { id: 'dauer', name: 'Dauer', lang: 'Für Dauerlieger, so viele Plätze wie erlaubt' },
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

// Plätze eines Stegs, die ein Plan betreffen kann (wie planbareStege), nach Nummer sortiert
function stegPlaetze(state, ctx, steg) {
  return sim.availableBerths(state, ctx)
    .filter((b) => b.kind !== 'boje' && b.kind !== 'anker' && !b.reserved && b.size !== 'XXL' && sim.jettyOf(b) === steg)
    .sort((a, b) => String(a.id).localeCompare(String(b.id), 'de', { numeric: true }));
}

const DAUER_MERK = new WeakMap();
/**
 * Plätze, die "Dauer"-Stege für Dauerlieger frei halten (Set der Platz-ids): alle schon vermieteten Dauerplätze an
 * diesen Stegen und dazu so viele weitere, wie noch Dauerplätze erlaubt sind (dauerlieger.hoechstZahl minus
 * vermietete, im ganzen Hafen). Reihenfolge: Stege wie im Baumenü, im Steg nach Platznummer. Fest, nicht nach
 * Belegung, damit die gehaltenen Plätze nicht springen. Je Spieltakt einmal gerechnet.
 */
export function dauerPlaetze(state, ctx) {
  if (!freigeschaltet(state)) return new Set();
  const stege = state.modules?.belegungsplan?.stege ?? {};
  const dauerStege = Object.keys(stege).filter((j) => stege[j] === 'dauer');
  if (!dauerStege.length) return new Set();
  const vermietet = dauerAnzahl(state);
  const schluessel = `${state.day}|${state.clock}|${state.stage}|${vermietet}|${dauerStege.join(',')}|${Object.keys(state.buildings || {}).length}`;
  const m = DAUER_MERK.get(state);
  if (m?.schluessel === schluessel) return m.plaetze;
  const plaetze = new Set();
  let rest = Math.max(0, hoechstZahl(state, ctx) - vermietet);
  const reihe = planbareStege(state, ctx).map((s) => s.steg).filter((j) => dauerStege.includes(j));
  for (const j of reihe) {
    for (const b of stegPlaetze(state, ctx, j)) {
      if (istDauerplatz(state, b.id)) plaetze.add(b.id);
      else if (rest > 0) { plaetze.add(b.id); rest--; }
    }
  }
  DAUER_MERK.set(state, { schluessel, plaetze });
  return plaetze;
}

/** Plan, der für diesen Platz gilt: Am "Dauer"-Steg nur für die gehaltenen Plätze 'dauer', sonst 'alle'. */
export function planFuerPlatz(state, ctx, berth) {
  const plan = planVon(state, sim.jettyOf(berth));
  if (plan === 'dauer' && !dauerPlaetze(state, ctx).has(berth.id)) return 'alle';
  return plan;
}

/**
 * Für das Baumenü: Wie viel hält ein "Dauer"-Steg frei? { plaetze, gehalten, vermietet, hoechst }
 * plaetze: Plätze am Steg, gehalten: davon für Dauerlieger frei gehalten (vermietete eingeschlossen),
 * vermietet: Dauerplätze an diesem Steg, hoechst: im ganzen Hafen erlaubte Dauerplätze.
 */
export function dauerStand(state, ctx, steg) {
  const liste = stegPlaetze(state, ctx, steg);
  const gehalten = dauerPlaetze(state, ctx);
  return {
    plaetze: liste.length,
    gehalten: liste.filter((b) => gehalten.has(b.id)).length,
    vermietet: liste.filter((b) => istDauerplatz(state, b.id)).length,
    hoechst: hoechstZahl(state, ctx),
  };
}

/** Hook 'score': passender Plan lieber, fremder Plan nur als letzte Wahl. */
export function scoreHook({ state, ctx, boat, berth }) {
  if (!REGELN || !berth || !boat || !freigeschaltet(state)) return 0;
  if (berth.kind === 'boje' || berth.kind === 'anker') return 0;
  const plan = planFuerPlatz(state, ctx, berth);
  if (plan === 'alle') return 0;
  return passt(plan, boat) ? REGELN.vorrang ?? 0 : -(REGELN.fremd ?? 0);
}

/**
 * Hook 'score': Ein XL-Platz nimmt ein S- oder M-Boot nur als letzte Wahl (W2-18, Welle 1 s7 C4). Der Spieler darf
 * weiter jedes Boot dorthin legen; Leitstelle, Vorschlag und Selbst-Einfahren nehmen ihn erst, wenn sonst nichts passt.
 */
export function xlKopfHook({ boat, berth }) {
  if (!REGELN || !berth || !boat || berth.size !== 'XL') return 0;
  if (boat.dauer || boat.stationed) return 0;
  return boat.size === 'S' || boat.size === 'M' ? -(REGELN.xlKlein ?? 0) : 0;
}

/** Hook 'rating': Gast unter Gleichgesinnten (Plan passt und ist nicht "alle"). */
export function ankerBonus(state, ctx, boat) {
  if (!REGELN || !boat || boat.dauer || boat.stationed || !freigeschaltet(state)) return 0;
  const berth = ctx.berthById?.[boat.berthId];
  if (!berth || berth.kind === 'boje' || berth.kind === 'anker') return 0;
  const plan = planFuerPlatz(state, ctx, berth);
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
    if (!passt(planFuerPlatz(state, ctx, berth), boat)) n++;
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
    addHook('score', xlKopfHook),
    addHook('rating', ({ ctx, boat }) => ankerBonus(holeState(), ctx, boat)),
  ];
  return () => ab.forEach((f) => f());
}
