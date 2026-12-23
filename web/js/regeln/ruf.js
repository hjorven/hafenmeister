// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Ruf und Bewertung: Bewertungen sammeln, Auszeichnung, Teile einer Bewertung (Wind, Preis, Wünsche).
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { RULES } from '../data/rules.js';
import { random } from '../random.js';
import { season } from './ankuenfte.js';
import { couldEverFit } from './liegeplaetze.js';
import { raftPenalty } from './paeckchen.js';
import { relocatePenalty } from './zuweisen.js';

// Ruf

/**
 * Bewertungen, aus denen der Ruf besteht (Roadmap P19 C2): alle der letzten rules.reputation.days Tage
 * (heute mitgezählt), mindestens aber die letzten minCount. state.ratingDays hält den Tag jeder
 * Bewertung, von hinten ausgerichtet; ältere Spielstände ohne Tage zählen nur zum Auffüllen.
 */
export function reputationRatings(state, rules = RULES) {
  const r = state.ratings || [];
  const tage = state.ratingDays || [];
  const { days = 0, minCount = r.length } = rules.reputation || {};
  if (!days) return r.slice(-minCount);
  const versatz = r.length - tage.length;
  const ab = (state.day ?? 1) - days + 1;
  let von = r.length;
  while (von > 0) {
    const tag = von - 1 >= versatz ? tage[von - 1 - versatz] : null;
    if (r.length - von >= minCount && !(tag != null && tag >= ab)) break;
    von--;
  }
  return r.slice(von);
}

/** Ruf als Zahl von 1 bis 5 (Schnitt der Bewertungen aus reputationRatings). */
export function reputation(state, rules = RULES) {
  const r = reputationRatings(state, rules);
  return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 3;
}

// boat: wer bewertet; echte Stammgäste (boat.stamm, features/stammgaeste.js) zählen rules.regular.reputationWeight-fach (P25 C8)
export function pushRating(state, ctx, value, boat = null) {
  const { window, min, max } = ctx.rules.reputation;
  // Tage von hinten ausrichten: ältere Bewertungen ohne Tag behalten keinen
  const tage = (state.ratingDays ||= []);
  if (tage.length > state.ratings.length) tage.splice(0, tage.length - state.ratings.length);
  const mal = boat?.stamm ? Math.max(1, Math.round(ctx.rules.regular?.reputationWeight ?? 1)) : 1;
  for (let i = 0; i < mal; i++) {
    state.ratings.push(Math.min(max, Math.max(min, value)));
    tage.push(state.day);
  }
  while (state.ratings.length > window) state.ratings.shift();
  while (tage.length > state.ratings.length) tage.shift();
}

/**
 * Auszeichnung des Hafens (P19 C5): { level, name, up, down, best, next } mit level 0 = keine.
 * up/down zählen die Abende in Folge über der nächsten bzw. unter der gehaltenen Stufe.
 */
export function award(state, rules = RULES) {
  const a = rules.award;
  const z = state.award || {};
  const level = a ? Math.min(z.level || 0, a.levels.length) : 0;
  return {
    level,
    name: level ? a.levels[level - 1].name : null,
    up: z.up || 0,
    down: z.down || 0,
    best: Math.max(z.best || 0, level),
    next: a && level < a.levels.length ? { level: level + 1, ...a.levels[level] } : null,
    days: a?.days ?? 0,
    hold: level ? a.levels[level - 1].from - (a.hold || 0) : null,
  };
}

/** Abends: Auszeichnung nach dem Ruf fortschreiben (nur in der Saison). */
export function updateAward(state, ctx, events) {
  const a = ctx.rules.award;
  if (!a || season(state, ctx).winter) return;
  const z = (state.award ||= { level: 0, up: 0, down: 0, best: 0 });
  const rep = Math.round(reputation(state, ctx.rules) * 100) / 100;
  const next = a.levels[z.level];
  const cur = z.level ? a.levels[z.level - 1] : null;
  z.up = next && rep >= next.from ? (z.up || 0) + 1 : 0;
  z.down = cur && rep < cur.from - (a.hold || 0) ? (z.down || 0) + 1 : 0;
  if (next && z.up >= a.days) {
    z.level++;
    z.up = 0;
    z.down = 0;
    const neu = z.level > (z.best || 0);
    z.best = Math.max(z.best || 0, z.level);
    events.push({ type: 'awardUp', level: z.level, name: next.name, first: neu, reputation: rep });
  } else if (cur && z.down >= a.days) {
    z.level--;
    z.down = 0;
    z.up = 0;
    events.push({ type: 'awardDown', level: z.level, name: z.level ? a.levels[z.level - 1].name : null, lost: cur.name, reputation: rep });
  }
}

/** Faktor für die Zahl der Ankünfte: Ruf 1 ergibt 0,5, Ruf 3 ergibt 1, Ruf 5 ergibt 1,5. */
export function reputationFactor(rep, rules = RULES) {
  const lo = rules.arrivalFactorAtRep[1];
  const hi = rules.arrivalFactorAtRep[5];
  return lo + ((hi - lo) * (rep - 1)) / 4;
}

/**
 * Folge für einen Gast, der ohne Platz wieder fährt. Wegfahren aus Ungeduld und Abweisen von Hand
 * haben dieselbe Folge (Review Ü13, A8): mit der Wahrscheinlichkeit rules.turnAway.chance eine
 * schlechte Bewertung. Keine Bewertung gibt es, wenn das Boot gar nicht gewartet hat (alle Bojen
 * belegt) oder wenn es an keinen Platz des Hafens passt (dafür kann der Hafenmeister nichts).
 * @returns {boolean} ob eine Bewertung abgegeben wurde
 */
export function turnAwayRating(state, ctx, boat, why) {
  if (why === 'queueFull' || why === 'rebuild' || why === 'winter' || why === 'spaet' || !couldEverFit(state, ctx, boat)) return false;
  const ta = ctx.rules.turnAway;
  const rated = random(state) < ta.chance;
  if (rated) pushRating(state, ctx, ta.rating, boat);
  return rated;
}

/**
 * Wind (P34, features/wind.js setzt die Felder am Boot): boat.windLage 'offen' (bei Starkwind unruhig
 * gelegen) oder 'geschuetzt' (ruhig gelegen), boat.windRuecken (großes Boot musste mit Rückenwind
 * anlegen). Anker dazu, negativ = weniger (rules.wind).
 */
export function windRating(ctx, boat) {
  const w = ctx.rules.wind;
  if (!w || !boat) return 0;
  let n = 0;
  if (boat.windLage === 'offen') n -= w.exposed || 0;
  else if (boat.windLage === 'geschuetzt') n += w.sheltered || 0;
  if (boat.windRuecken) n -= w.tailwind || 0;
  return n;
}

/**
 * Preisstufe (P35, features/preisstufe-regeln.js setzt boat.preisstufe bei der Ankunft): faire Preise loben
 * die Gäste (rating), wer viel zahlt, erwartet viel (demand mal Anteil der unerfüllten Wünsche).
 */
export function priceRating(ctx, boat) {
  const l = ctx.rules.priceLevels?.levels?.[boat?.preisstufe];
  if (!l) return 0;
  let n = l.rating || 0;
  if (l.demand && boat.wishesTotal > 0) n -= l.demand * Math.max(0, 1 - (boat.wishesMet || 0) / boat.wishesTotal);
  return Math.round(n * 100) / 100;
}

export function ratingParts(ctx, boat, ratingBonus = 0) {
  const r = ctx.rules;
  const lo = r.rating.noneMet ?? r.rating.min;
  const hi = r.rating.allMet ?? r.rating.max;
  const base = !boat.wishesTotal ? r.rating.noWishes : lo + ((hi - lo) * boat.wishesMet) / boat.wishesTotal;
  const berth = ctx.berthById[boat.berthId];
  let pflege = 0;
  for (const fn of ctx.hooks?.rating || []) {
    try { pflege += Number(fn({ ctx, boat })) || 0; } catch (err) { console.error('Fehler in Bewertungs-Hook', err); }
  }
  const comfort = (berth?.comfort || 0) * r.comfortBonus + pflege;
  const special = boat.special ? r.specialGuestRatingBonus : 0;
  const snug = boat.snug && r.snug ? r.snug.rating : 0;     // Päckchen/eng liegen
  const byHand = boat.byHand ? r.handAssignBonus ?? 0 : 0;  // von Hand zugewiesen (P10)
  const funk = boat.funk?.kept ? r.funk?.rating ?? 0 : 0;   // angemeldet, Box frei gehalten (P28)
  // Flottille (P32): alle an einem Steg oder aufgeteilt
  const flotte = boat.flotte?.zusammen === true ? r.flotilla?.together ?? 0 : boat.flotte?.zusammen === false ? -(r.flotilla?.apart ?? 0) : 0;
  const penalty = boat.penalty || 0;
  const moved = relocatePenalty(ctx, boat);                   // zu oft umgelegt (P33)
  const raft = raftPenalty(ctx, boat);                        // im Päckchen gelegen (P27)
  // Stammgast wieder an seinem Lieblingsplatz (P25, plan 9a "Ruf am alten Platz")
  const stammPlatz = boat.lieblingsplatz != null && boat.berthId === boat.lieblingsplatz ? r.regular?.favouriteBonus ?? 0 : 0;
  const wind = windRating(ctx, boat);                         // Windlage bei Starkwind (P34)
  const jugend = boat.jugend ? r.youth?.rating ?? 0 : 0;      // dem Jugendtraining zugesehen (P39)
  const preis = priceRating(ctx, boat);                       // Preisstufe (P35)
  const havarie = boat.havarie ? r.havarie?.rating ?? 0 : 0;  // in Not eingeschleppt (P37)
  const spaet = boat.spaetDank ? r.lateArrival?.rating ?? 0 : 0; // nachts noch aufgenommen (P53)
  // Schöner Hafen (P60): Bänke, Kübel, Bäume, Laternen, Anstrich (features/verschoenern.js, Hook 'schoen')
  let schoen = 0;
  for (const fn of ctx.hooks?.schoen || []) {
    try { schoen += Number(fn({ ctx, boat })) || 0; } catch (err) { console.error('Fehler im Hook schoen', err); }
  }
  const raw = base + comfort + special + snug + byHand + funk + flotte + stammPlatz + jugend + havarie + spaet + schoen + ratingBonus - penalty - moved - raft + wind + preis;
  const value = Math.round(Math.min(r.rating.max, Math.max(r.rating.min, raw)) * 10) / 10;
  return {
    value, base, comfort, special, snug, byHand, funk, flotte, stammPlatz, jugend, havarie, spaet, schoen, bonus: ratingBonus, penalty, moved, umgelegt: boat.umgelegt || 0, paeckchen: raft,
    wind, windLage: boat.windLage ?? null, windRuecken: !!boat.windRuecken,
    aufGrund: boat.aufGrund != null,                           // bei Niedrigwasser im Schlick gelegen (P29, Abzug über Hook 'rating')
    natur: !!boat.natur,                                       // einen Abend an der geschützten Naturecke (P52, Bonus über Hook 'rating')
    preis, preisstufe: boat.preisstufe ?? null,
    wishes: [...(boat.wishes || [])], wishesMet: boat.wishesMet || 0, wishesTotal: boat.wishesTotal || 0, missed: { ...(boat.missed || {}) },
    far: { ...(boat.far || {}) },
  };
}

/** Bewertung eines abreisenden Gastes (1 bis 5). */
export function rateBoat(ctx, boat, ratingBonus = 0) {
  return ratingParts(ctx, boat, ratingBonus).value;
}
