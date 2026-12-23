// Spielregeln ohne Grafik: Ankunft, Passregel, Zuweisung, Kasse, Ruf, Ausbau.
// Kennt weder Three.js noch das DOM. Alle Funktionen ändern den übergebenen Spielstand
// und geben Ereignisse zurück, auf die Grafik, Ton und Oberfläche reagieren.
// Schnittstelle und Datenformate: docs/spielregeln.md
//
// Seit W2-02 (23.12.2026) liegen die Regeln in Teilen unter web/js/regeln/ (Dateiplan in
// docs/grundgeruest.md). Hier bleiben Kontext (createContext, Haken, Services), Zeit (tick, runDay)
// und der Zusammenbau: sim.js reicht alle Schnittstellen der Teile weiter, darum bleiben
// game.sim.* und `import * as sim from './sim.js'` gleich. Andere Module importieren nur sim.js.

import { RULES, rulesFromEconomy } from './data/rules.js';
import { shortStayStep, night } from './regeln/abreise.js';
import { markAtBuoy, patienceFrom, turnAway, selfEnter, startDay, arrive } from './regeln/ankuenfte.js';
import { syncDredge } from './regeln/baggern.js';
import { waitsForReservation, reservedBerthReady, dropReservation } from './regeln/funk-anmeldung.js';
import { startEvening } from './regeln/hafengeld.js';
import { range } from './regeln/hilfen.js';
import { grenzenVon, berthCleared } from './regeln/liegeplaetze.js';
import { raftBerths } from './regeln/paeckchen.js';
import { lateArrivalStep, eveningEnd } from './regeln/spaetankoemmling.js';
import { tripStep } from './regeln/tagestoern.js';
import { moor, officeAutomatic, autoAssign } from './regeln/zuweisen.js';

// ---------------------------------------------------------------------------
// Teile der Regeln (web/js/regeln/*.js, docs/grundgeruest.md): hier weitergereicht, damit
// game.sim.* und import * as sim aus sim.js gleich bleiben

export {
  berthMaxLength, berthDepth, naturalDepth, berthAvailable, availableBerths, whyNotFit, fits,
  isFree, holdLeaving, berthCleared, berthHas, hookWhyNotFit, holdsForHook, departTime,
  berthWishHits, fittingBerths, couldEverFit, berthState, berthStates,
} from './regeln/liegeplaetze.js';
export {
  DEFAULT_MODIFIERS, modifiers,
} from './regeln/modifikatoren.js';
export {
  reputationRatings, reputation, award, updateAward, reputationFactor, windRating, priceRating,
  ratingParts, rateBoat,
} from './regeln/ruf.js';
export {
  DREDGE_PREFIX, dredgeTarget, dredgeWouldHelp, waterLevel, dredgedJetties, syncDredge,
} from './regeln/baggern.js';
export {
  eligibleTypes, rollWishes, offerWishPool, offerWishMet, sizeBerthFactors, pickModel, rollBoat,
  dropStayWishes, shortStayCutoff, shortStayDocked, isShortStay, arrivalRate, seasonPart,
  seasonEffect, season, modelleImRevier, logbookSighting, boatOrigin, placeArrivals, preview,
  selfBerth, selfEnter, waitSpotCount, freeWaitSpot, settleWaiting, markInHarbor, markAtBuoy,
  patienceLeft, patienceRunning, patienceFrom, dismiss,
} from './regeln/ankuenfte.js';
export {
  eveningEnd, displayClock, lateArrivalBoat, lateArrivalPending, lateDocked,
} from './regeln/spaetankoemmling.js';
export {
  announcementsOpen, announcedBoats, reservedFor, reservableBerths, reserveBerth, releaseBerth,
  reservationBonus,
} from './regeln/funk-anmeldung.js';
export {
  jettyOf, flotillaTypes, flotillaMembers, flotillaIds, flotillaState, flotillaTargets,
  flotillaReservable, reserveFlotilla, releaseFlotilla,
} from './regeln/flottillen.js';
export {
  RAFT, isRaftBerth, raftInner, raftOuter, raftBlocked, raftWhyNot, raftTargets, raftPenalty,
} from './regeln/paeckchen.js';
export {
  assign, isSnug, berthWishesMet, wishBerths, besteWunschPlaetze, BESTE_GOLD, berthValue, autoEnter, officeProposals,
  officeProposal, setOfficeAuto, handAssignFor, handCollectFor, officeAutoFor, officeSpecialCase,
  officeAutomatic, autoAssign, holdBoat, relocatePenalty, canRelocate, relocateTargets,
  relocateGuest,
} from './regeln/zuweisen.js';
export {
  stationBoat, unstationBoat,
} from './regeln/tagestoern.js';
export {
  baseNightlyFee, nightlyFee, facilityCapacity, facilityLoad, walkShare, mooredBoats,
  waitingBoats, addIncome, collect, roundShare, collectOnRound, strokeTip, collectAll,
  reedeWartet, reedeFest, reedeBewertung,
} from './regeln/hafengeld.js';
export {
  QUELLEN, VERLAUF_TAGE, heute, tagesbericht,
} from './regeln/tagesabschluss.js';
export {
  spend, build, facilityUpgrade, upgradeFacility, upgradeOffice, regionStage, canAdvanceStage,
  regionGoal, addStageFerries, addBigVisit, applyTestStage, advanceStage, stageUpPreview,
  repairBerths, openJettyProjects, projectHasBerths, buildJettyProject,
} from './regeln/ausbau.js';

// ---------------------------------------------------------------------------
// Kontext: Daten einlesen und nachschlagbar machen

/**
 * Bündelt Bootsarten, Liegeplätze, Regeln und Erweiterungen. Wird einmal beim Start gebaut.
 * @param {{ boatTypes?: object[], berths?: object[], harbor?: object, rules?: object }} data
 *   berths: Liegeplätze im Format der Regeln, oder harbor: das Objekt HAFEN aus data/harbor.js
 */
export function createContext({ boatTypes = [], berths, harbor, rules = RULES } = {}) {
  const r = structuredClone(rules);
  // structuredClone liest Getter nur einmal aus. Die Namen der Ausbauten hängen aber an Revier und Küste
  // (data/kuestennamen.js, rules.js): ohne das hieß der Ausbau an der Nordsee "Dorfhafen am See" (Prüfwelle 29.11.)
  for (const [k, g] of Object.entries(rules?.stageGoals ?? {})) {
    const d = g && Object.getOwnPropertyDescriptor(g, 'name');
    if (d?.get && r.stageGoals?.[k]) Object.defineProperty(r.stageGoals[k], 'name', d);
  }
  const types = boatTypes.map(normalizeType);
  const list = (berths ?? (harbor ? berthsFromHarbor(harbor, r) : [])).map(normalizeBerth);
  return {
    rules: r,
    // Für die Liegelage (data/liegelage.js): Boote längsseits, die Platz vom Nachbarn brauchen
    harbor: harbor ?? null,
    types,
    typeById: Object.fromEntries(types.map((t) => [t.id, t])),
    berths: list,
    // Päckchenplätze (P27) stehen nur hier, nicht in berths: Listen, Schilder und Auslastung kennen sie nicht
    berthById: Object.fromEntries([...list, ...raftBerths(list, r)].map((b) => [b.id, b])),
    hooks: { modifiers: [], arrival: [], arrivals: [], evening: [], eveningTick: [], night: [], fit: [], stageUp: [], tick: [], rating: [], walk: [], score: [], relocate: [], berthHas: [], schoen: [], hold: [], departAt: [] },
  };
}

/**
 * Erweiterung einhängen. Namen:
 *   modifiers  fn(state, ctx) -> Teil von DEFAULT_MODIFIERS, wird jeden Tag und bei jeder Ankunft gelesen
 *   rating     fn({ ctx, boat }) -> Anker, die zur Platzart (comfort) einer Bewertung dazukommen
 *              (zum Beispiel ein im Winter überholter Steg, features/winter.js)
 *   schoen     fn({ ctx, boat }) -> Anker für einen schönen Hafen (P60, features/verschoenern.js), eigener
 *              Teil der Bewertung (ratingParts().schoen, im Gästebuch "schöner Hafen")
 *   berthHas   fn({ state, ctx, berth, prop }) -> true, wenn ein Modul dem Platz diese Eigenschaft gibt
 *              (zum Beispiel 'water' an einem Steg mit Wasserhähnen, features/nachruesten.js, P31)
 *   walk       fn({ state, ctx, berth, wish }) -> Meter vom Platz zum nächsten Gebäude, das den
 *              Wunsch erfüllt, oder null (unbekannt). Weiter als rules.walk.far zählt der Wunsch nur
 *              zum Anteil rules.walk.share (P19 B9, features/wege.js kennt die Gebäude im Bild)
 *   arrival    fn({ state, ctx, boat }) darf das neue Boot ändern (zum Beispiel Wünsche)
 *   arrivals   fn({ state, ctx, list }) morgens, nachdem die Ankunftszeiten des Tages verteilt sind
 *              (darf Zeiten zwischen Booten tauschen, zum Beispiel gegen Wiederholung, Bootsgeschichten)
 *   evening    fn({ state, ctx, boats, addIncome, events }) am Abend nach dem Hafengeld
 *   night      fn({ state, ctx, events }) nach der Abreise, vor dem neuen Tag
 *   tick       fn({ state, ctx, events }) jede Spielsekunde tagsüber (zum Beispiel ein Dauerlieger,
 *              der am Nachmittag früher zurückkommt)
 *   score      fn({ state, ctx, boat, berth }) -> Zahl, kommt zur Platzwahl dazu (höher = lieber), zum Beispiel
 *              freigehaltene Regattaplätze für Segler (events/vorbereiten.js)
 *   fit        fn({ state, ctx, boat, berth }) -> Grund (Text) oder null; zusätzliche Passregel
 *              für freie Plätze (zum Beispiel Dauerplätze, deren Boot gerade draußen ist)
 *   hold       fn({ state, ctx, boat }) -> true, wenn ein ankommendes Boot gerade nicht einlaufen kann und
 *              darauf wartet (zum Beispiel auf die Flut, features/gezeiten-regeln.js). Sind alle Bojen
 *              belegt, geht es dann vor Anker, statt abzudrehen.
 *   departAt   fn({ state, ctx, boat, at, tag }) -> Spieluhr (Sekunden des Tages tag), ab der das Boot
 *              ablegen kann, oder nichts (= at). Nachts für die Abreise am nächsten Vormittag; für einen
 *              Kurzhalter mit at = jetzt (eine spätere Zeit hält ihn in der Box, zum Beispiel bis die Flut kommt)
 *   stageUp    fn({ state, ctx, from, to, gone, moves, findBerth, events }) nach einem Stufenausbau:
 *              gone = Plätze, die es in der neuen Stufe nicht mehr gibt, moves = umgezogene feste
 *              Boote [{ boatId, from, to }], findBerth(boot) sucht einen freien passenden Platz
 * Gibt eine Funktion zum Aushängen zurück.
 */
export function addHook(ctx, name, fn) {
  if (!ctx.hooks[name]) throw new Error(`Unbekannter Hook: ${name}`);
  ctx.hooks[name].push(fn);
  return () => {
    const i = ctx.hooks[name].indexOf(fn);
    if (i >= 0) ctx.hooks[name].splice(i, 1);
  };
}

/**
 * Neuer Service, dessen Wunsch Boote äußern können (für das Services-Modul).
 * def: { levels: {1: kapazität}, cost: {1: euro}, fromStage: {1: stufe}, wishFromStage?: stufe, berthProp?: 'water' }
 * Mit berthProp wird der Wunsch vom Liegeplatz erfüllt statt von einem Gebäude.
 */
export function addService(ctx, key, def) {
  const r = ctx.rules;
  if (def.berthProp) r.berthWishes[key] = def.berthProp;
  else r.facilities[key] = { levels: def.levels, cost: def.cost, fromStage: def.fromStage };
  if (def.wishFromStage) {
    for (const stage of Object.keys(r.wishes)) {
      if (Number(stage) >= def.wishFromStage && !r.wishes[stage].includes(key)) r.wishes[stage].push(key);
    }
  }
}

// Deutsche Feldnamen der Datendateien werden auf die englischen der Regeln abgebildet
const TYPE_ALIASES = {
  groesse: 'size', klasse: 'size', laenge: 'length', breite: 'beam', tiefgang: 'draft',
  abStufe: 'minStage', fromStage: 'minStage', modelle: 'models', gewicht: 'weight', preis: 'fee', naechte: 'nights',
  art: 'kind', tagesgaeste: 'dayVisitors', sondergast: 'special', stationiert: 'stationed',
  vonSee: 'fromSea', freischaltung: 'unlock',
};

function dealias(obj) {
  const out = { ...obj };
  for (const [de, en] of Object.entries(TYPE_ALIASES)) if (de in obj && !(en in obj)) out[en] = obj[de];
  if (obj.antrieb && !('motor' in obj)) out.motor = obj.antrieb === 'motor';
  return out;
}

function normalizeType(raw) {
  const t = dealias(raw);
  if (!t.id || !t.size) throw new Error(`Bootsart ohne id oder size: ${JSON.stringify(raw)}`);
  const minStage = t.minStage ?? 1;
  return {
    motor: false,
    special: false,
    dayVisitors: 0,
    stationed: false,
    noWishes: false,
    kind: null,
    unlock: null, // Boot kommt nur, wenn ein Modul diese Freischaltung meldet (zum Beispiel 'kreuzfahrt')
    fromSea: minStage >= 3, // kommt über die Ostsee, bei Sturm nicht
    ...t,
    // Gästeprofil aus data/boats (Roadmap P19): arrivalWeight geht vor dem alten weight
    weight: t.arrivalWeight ?? t.weight ?? 1,
    minStage,
    length: range(t.length),
    beam: range(t.beam),
    draft: range(t.draft),
    models: (t.models ?? []).map(dealias),
  };
}

function normalizeBerth(b) {
  return { comfort: 0, power: false, exposed: false, reserved: false, stage: 1, ...b };
}

/**
 * Liegeplätze aus data/harbor.js (HAFEN.plaetze) in das Format der Regeln bringen.
 * Strom, Komfort, Sturmlage und Sperren hängen an der Platzart (rules.berthKinds).
 * Bauprojekte, die Plätze freischalten: rules.berthProjects = { projektId: ['D01', ...] }.
 */
export function berthsFromHarbor(harbor, rules = RULES) {
  const requires = {};
  for (const [project, ids] of Object.entries(rules.berthProjects || {})) for (const id of ids) requires[id] = project;
  return harbor.plaetze.map((p) => {
    const kind = rules.berthKinds[p.art] || {};
    const steg = rules.berthJetties?.[p.steg] || {};
    const depth = Object.fromEntries(Object.entries(p.tiefe).map(([k, v]) => [Number(k), v]));
    return {
      id: p.id,
      kind: p.art,
      jetty: p.steg,
      size: p.klasse,
      // Bojenfeld (P36): Stufen nach den Regeln, auch wenn die Lage im Gelände noch nicht feststeht
      stages: [...(p.stufenRegel ?? p.stufen)],
      stage: Math.min(...(p.stufenRegel ?? p.stufen)),
      maxLength: p.maxLaenge,
      maxBeam: p.maxBreite,
      depth,
      ...grenzenVon(harbor, p),
      ...kind,
      ...steg,
      ...(requires[p.id] ? { requires: requires[p.id] } : p.requires ? { requires: p.requires } : {}),
      ...(p.ohne || rules.berthWithout?.[p.id] ? { ohne: [...(p.ohne ?? []), ...(rules.berthWithout?.[p.id] ?? [])] } : {}),
      ...(p.doppel ? { doppel: [...p.doppel] } : {}),
    };
  });
}

// ---------------------------------------------------------------------------
// Zeit

/** Wartende Boote: Ankunft an der Boje, Geduld (nur tagsüber), Einfahren von selbst oder durchs Hafenbüro. */
function queueStep(state, ctx, events, countPatience) {
  const { queue } = ctx.rules;
  for (const id of [...state.queue]) {
    const b = state.boats[id];
    if (!b) continue; // mit der Flottille weitergefahren
    // Alte Spielstände kennen atBuoy nicht: dann gilt die Wartezeit ab Ankunft
    if (b.atBuoy === undefined) {
      b.atBuoy = true;
      b.atBuoySince = b.waitingSince;
    }
    // Mit 3D-Ansicht meldet sie die Boje ('boot:an-boje'), die Anfahrt von See dauert dort Minuten:
    // die Geduld laeuft erst ab sichtbarer Boje. Ohne Ansicht (Tests, Balancing) gilt approachMax.
    const anfahrt = ctx.ansichtMeldetBoje?.() ? (queue.approachMaxView ?? queue.approachMax) : queue.approachMax;
    if (!b.atBuoy && state.clock - b.waitingSince >= (anfahrt ?? 0)) {
      events.push(...markAtBuoy(state, ctx, id).events);
    }
    // Wer eine frei gehaltene Box hat, wartet auf sie (sie wird gerade noch abgelegt) und fährt nicht weg
    if (countPatience && b.atBuoy && state.clock - patienceFrom(state, ctx, b) > queue.patience && !waitsForReservation(state, ctx, b)) turnAway(state, ctx, b, events, 'patience');
  }
  // Angemeldete Boote an der Boje: in die frei gehaltene Box, sobald sie frei ist (P28)
  for (const id of [...state.queue]) {
    const b = state.boats[id];
    const res = b && !b.held ? reservedBerthReady(state, ctx, b) : null;
    if (res) moor(state, ctx, b, res, events);
  }
  // Hafenbüro mit Automatik: wartende Standardfälle bekommen ihren Platz, sobald einer frei wird.
  // Sonderfälle bleiben beim Spieler und fahren erst nach office.special.selfEnterAfter selbst ein.
  if (state.queue.length && officeAutomatic(state, ctx)) events.push(...autoAssign(state, ctx, { standardOnly: true }));
  // Wie im echten Hafen: Wer kurz an der Boje gewartet hat, sucht sich selbst eine freie Box
  if (state.queue.length) events.push(...selfEnter(state, ctx));
}

/**
 * Lässt dt Sekunden Spielzeit vergehen. Vorspulen ist einfach ein größeres dt.
 * Große Sprünge werden in Schritten von höchstens 1 s gerechnet, damit nichts übersprungen wird.
 * @returns {object[]} Ereignisse in zeitlicher Reihenfolge
 */
export function tick(state, ctx, dt) {
  const events = [];
  syncDredge(state, ctx);
  if (state.scheduledDay !== state.day) startDay(state, ctx, events);
  const { dayLength, eveningLength, queue } = ctx.rules;
  let rest = Math.max(0, dt);
  while (rest > 0) {
    const step = Math.min(rest, 1);
    rest -= step;
    state.clock += step;
    for (const [berthId, l] of Object.entries(state.leaving || {})) {
      if (l.off === false) {
        // Abreise am Vormittag: erst zur geplanten Zeit ablegen (oder sofort, falls die Box schon neu vergeben ist)
        if (state.clock < l.at && !state.berths[berthId]) continue;
        l.off = true;
        events.push({ type: 'castOff', boatId: l.boatId, berthId });
      }
      l.elapsed += step;
      l.total = (l.total ?? 0) + step;
      if (l.elapsed >= (ctx.rules.leaveMax ?? 0)) events.push(...berthCleared(state, ctx, { berthId }).events);
    }
    if (state.phase === 'day') {
      while (state.upcoming.length && state.upcoming[0].arriveAt <= state.clock) {
        arrive(state, ctx, state.upcoming.shift(), events);
      }
      queueStep(state, ctx, events, true);
      tripStep(state, ctx, events);
      shortStayStep(state, ctx, events);
      for (const fn of ctx.hooks.tick) fn({ state, ctx, events });
      if (state.clock >= dayLength) {
        // wer heute nicht mehr eingelaufen ist, kommt nicht (außer dem Spätankömmling, P53)
        const spaet = [];
        for (const b of state.upcoming) {
          if (b.spaet === state.day) spaet.push(b);
          else dropReservation(b, events, 'evening');
        }
        state.upcoming = spaet;
        startEvening(state, ctx, events);
      }
    } else {
      lateArrivalStep(state, ctx, events, step);
      if (state.clock >= dayLength + eveningLength + (state.nachtHalt || 0)) {
        night(state, ctx, events);
      } else {
        // Abends läuft keine Geduld ab, aber wer noch an der Boje liegt, kann weiter einfahren
        if (queue.overnight) queueStep(state, ctx, events, false);
        shortStayStep(state, ctx, events);
        for (const fn of ctx.hooks.eveningTick) fn({ state, ctx, events });
      }
    }
  }
  return events;
}

/** Spult bis zum nächsten Morgen vor (für Simulationen und Balancing). */
export function runDay(state, ctx) {
  // Die Ereignisse des Tagesbeginns (fest liegende Boote, Logbuch) gehören dazu
  const start = state.scheduledDay !== state.day ? tick(state, ctx, 0) : [];
  const events = [...start];
  // Spätankömmling (P53): Hält die Nacht an, kommt der Morgen später
  const day = state.day;
  for (let i = 0; i < 100 && state.day === day; i++) events.push(...tick(state, ctx, Math.max(0.001, eveningEnd(state, ctx) - state.clock)));
  return events;
}

// ---------------------------------------------------------------------------
// Zahlen aus data/economy.js (Balancing-Thread) in das Format der Regeln bringen

// Regeln aus den Spielzahlen: data/rules.js (rulesFromEconomy), hier weitergereicht.
export { rulesFromEconomy };
