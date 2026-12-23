// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Ankünfte: Boote erzeugen, Tagesbeginn, Ankunftszeiten, Ankunft an der Boje, Geduld, Wegschicken, selbst Einfahren.
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { stufenWert } from '../data/stufen-werte.js';
import { random, randomInt, randomRange, randomWeighted, randomPick } from '../random.js';
import { guestInfo, abreiseAmMorgen } from './abreise.js';
import { dredgeWouldHelp } from './baggern.js';
import { planFlotilla, expandFlotilla, flotillaMayEnter, flotillaMembers, breakFlotilla, flotillaGoesOn } from './flottillen.js';
import { hash01, announce, waitsForReservation, dropReservation, reservedBerthReady } from './funk-anmeldung.js';
import { mooredBoats, chargeFee, waitingBoats } from './hafengeld.js';
import { range } from './hilfen.js';
import { couldEverFit, availableBerths, fits, isFree, hookWhyNotFit, berthWishHits, hookScore, holdsForHook, fittingBerths } from './liegeplaetze.js';
import { modifiers } from './modifikatoren.js';
import { reputation, reputationFactor, turnAwayRating } from './ruf.js';
import { planLateArrival } from './spaetankoemmling.js';
import { heute } from './tagesabschluss.js';
import { stationBoat, unstationBoat, planTrips } from './tagestoern.js';
import { officeAutomatic, officeSpecialCase, moor, officeAutoFor, wartendeAufBox, leitstelleMoor } from './zuweisen.js';

// Boote erzeugen

function smallestOf(type) {
  return { size: type.size, length: type.length[0], beam: type.beam[0], draft: type.draft[0], stationed: false };
}

/** Bootsarten, die heute kommen können: Stufe erreicht, freigeschaltet, passen in den Hafen. */
export function eligibleTypes(state, ctx, mods = modifiers(state, ctx)) {
  return ctx.types.filter(
    (t) =>
      !t.stationed &&
      t.minStage <= state.stage &&
      (!t.unlock || mods.unlock[t.unlock]) &&
      (mods.seaArrivals || !t.fromSea) &&
      (mods.motorGuests !== false || !t.motor) &&
      couldEverFit(state, ctx, smallestOf(t)),
  );
}

// rnd: eigene Zahlenfolge (Flottillen, Havaristen, ohne Spielzufall); ohne Angabe der Spielzufall
export function rollWishes(state, ctx, type, rnd = null) {
  const zufall = rnd ?? (() => random(state));
  const { rules } = ctx;
  if (type.noWishes) return [];
  // Wünsche der Stufe, die diese Bootsart haben kann (type.wishes aus data/boats, Roadmap P19 B7)
  const eigene = Array.isArray(type.wishes) ? type.wishes : null;
  const pool = (rules.wishes[state.stage] || []).filter(
    (w) => (type.motor || !rules.motorOnlyWishes.includes(w)) && (!rules.wishSizes?.[w] || rules.wishSizes[w].includes(type.size))
      && (!eigene || eigene.includes(w)),
  );
  const [lo, hi] = rules.wishCountBySize?.[type.size] || rules.wishCount[state.stage] || [0, 0];
  const n = Math.min(pool.length, rnd ? lo + Math.floor(zufall() * (hi - lo + 1)) : randomInt(state, lo, hi));
  const left = [...pool];
  const out = [];
  for (let i = 0; i < n; i++) out.push(left.splice(Math.floor(zufall() * left.length), 1)[0]);
  // Dazu manchmal ein Wunsch an ein Angebot an Land (rules.offerWishes, P19 C3)
  const angebote = offerWishPool(state, ctx, type);
  if (angebote.length && zufall() < stufenWert(rules.offerWishShare, state.stage)) {
    out.push(angebote[Math.floor(zufall() * angebote.length)]);
  }
  return out;
}

/** Wünsche an Angebote, die diese Bootsart in dieser Stufe haben kann. */
export function offerWishPool(state, ctx, type) {
  const o = ctx.rules.offerWishes || {};
  return Object.keys(o).filter((k) => o[k].minStage <= state.stage && (!o[k].sizes || o[k].sizes.includes(type.size))
    && (!o[k].sailOnly || type.sail));
}

/** Ist ein Wunsch an ein Angebot erfüllt? Der Service muss gebaut sein (mods.offers aus den Services). */
export function offerWishMet(ctx, wish, mods) {
  const o = ctx.rules.offerWishes?.[wish];
  return !!o && !!mods?.offers?.[o.service];
}

export function makeBoat(fields) {
  return {
    id: 0, typeId: null, modelId: null, name: '', size: 'S', kind: null,
    length: 0, beam: 0, draft: 0, motor: false, special: false, dayVisitors: 0, stationed: false,
    wishes: [], nights: 1, status: 'expected', arriveAt: 0, waitingSince: null, waitSpot: null, atBuoy: false, atBuoySince: null, berthId: null,
    wishesMet: 0, wishesTotal: 0, pendingFee: 0, paid: false, feeDay: null, penalty: 0,
    ...fields,
  };
}

/**
 * Größenmischung nach Plätzen (A10, ECONOMY.platzMix): Faktor je Größe, wie gut der Hafen gerade Platz
 * für diese Größe hat. Gezählt werden gebaute Plätze, an die die kleinste Bootsart der Größe passt,
 * verglichen mit dem Bedarf (Ankünfte am Tag × Anteil × mittlere Nächte, mal extra[Größe] für Zuschläge
 * wie Ruf oder Winterarbeiten). Höchstens 1.
 */
export function sizeBerthFactors(state, ctx, types = eligibleTypes(state, ctx), extra = {}) {
  const pm = ctx.rules.sizeByBerths;
  const out = {};
  if (!pm) return out;
  const mix = ctx.rules.sizeMix[state.stage] || {};
  const n = ctx.rules.arrivalsPerDay[state.stage] || 0;
  const plaetze = availableBerths(state, ctx).filter((b) => !b.reserved);
  for (const [size, w] of Object.entries(mix)) {
    const proben = types.filter((t) => t.size === size).map(smallestOf);
    if (!proben.length) continue;
    const probe = proben.reduce((a, b) => (b.length < a.length ? b : a));
    const anzahl = plaetze.filter((b) => fits(probe, b, ctx.rules, state.stage)).length;
    const [nMin, nMax] = range(ctx.rules.nightsBySize?.[size] ?? ctx.rules.nights);
    // Kurzhalter belegen eine Box nur einen Tagesanteil (docs/bootsgeschichten.md 3.2)
    const sh = ctx.rules.shortStay;
    const kurz = sh && (!sh.sizes || sh.sizes.includes(size)) ? stufenWert(sh.share, state.stage) : 0;
    const naechte = (1 - kurz) * (nMin + nMax) / 2 + (kurz ? kurz * (sh.stay[0] + sh.stay[1]) / 2 : 0);
    const bedarf = n * w * (extra[size] ?? 1) * naechte;
    out[size] = bedarf > 0 ? Math.max(pm.mindestens, Math.min(1, (anzahl * pm.auslastung) / bedarf)) : 1;
  }
  return out;
}

/**
 * Wählt ein Modell. Ab gutem Ruf (rules.reputationDraw.rareFrom) kommen die seltenen Modelle (Liebhaberstücke)
 * mit dem Gewicht rareWeight statt 1 (P104, V80: sie fehlten sonst oft bis zum Regionsabschluss). Verbraucht
 * genau einen Zufallswert wie randomPick; ohne seltene Modelle in der Liste ist das Ergebnis dasselbe.
 */
export function pickModel(state, models, selten = null, rareWeight = 1) {
  if (!selten || !(rareWeight > 1) || !models.some((m) => selten.has(m.id))) return randomPick(state, models);
  const i = randomWeighted(state, Object.fromEntries(models.map((m, k) => [k, selten.has(m.id) ? rareWeight : 1])));
  return models[Number(i)] ?? models[0];
}

/** Würfelt ein Boot für die aktuelle Ausbaustufe aus. Gibt null zurück, wenn keine Bootsart passt. */
export function rollBoat(state, ctx, mods = modifiers(state, ctx)) {
  const types = eligibleTypes(state, ctx, mods);
  if (!types.length) return null;
  const mix = ctx.rules.sizeMix[state.stage] || {};
  // Guter Ruf lockt große Boote und seltene Modelle (rules.reputationDraw, P19 C6)
  const draw = ctx.rules.reputationDraw;
  const rep = draw ? reputation(state, ctx.rules) : 0;
  const gross = draw && rep >= draw.bigFrom ? draw.big : {};
  const selten = draw ? new Set(draw.rare) : new Set();
  const seltenErlaubt = draw && rep >= draw.rareFrom;
  const sizeWeights = {};
  // Nur so viele Boote einer Größe, wie der Hafen Plätze für sie hat (A10)
  const platz = sizeBerthFactors(state, ctx, types, Object.fromEntries(Object.keys(mix).map((k) => [k, (mods.sizeFactor[k] ?? 1) * (gross[k] ?? 1)])));
  for (const [size, w] of Object.entries(mix)) {
    if (types.some((t) => t.size === size)) sizeWeights[size] = w * (mods.sizeFactor[size] ?? 1) * (gross[size] ?? 1) * (platz[size] ?? 1);
  }
  let boat = null;
  // Bis zu 8 Versuche, Maße zu würfeln, die an einen Platz des Hafens passen
  for (let attempt = 0; attempt < 8; attempt++) {
    const size = randomWeighted(state, sizeWeights) ?? randomPick(state, types).size;
    const ofSize = types.filter((t) => t.size === size);
    const typeWeights = Object.fromEntries(
      ofSize.map((t) => [t.id, t.weight * (mods.kindFactor[t.kind] ?? 1) * (mods.kindFactor[t.id] ?? 1)]),
    );
    const type = ctx.typeById[randomWeighted(state, typeWeights) ?? ofSize[0].id];
    const models = type.models.filter((m) => (m.minStage ?? type.minStage) <= state.stage && (seltenErlaubt || !selten.has(m.id)));
    const model = models.length ? pickModel(state, models, seltenErlaubt ? selten : null, draw?.rareWeight) : null;
    const dim = (key) => (model && model[key] != null ? model[key] : randomRange(state, ...type[key]));
    const [nMin, nMax] = range(type.nights ?? ctx.rules.nightsBySize?.[type.size] ?? ctx.rules.nights);
    boat = makeBoat({
      typeId: type.id,
      modelId: model ? model.id : null,
      name: model ? model.name : type.name,
      size: type.size,
      kind: type.kind,
      length: dim('length'),
      beam: dim('beam'),
      draft: dim('draft'),
      motor: type.motor,
      special: type.special,
      dayVisitors: type.dayVisitors,
      wishes: rollWishes(state, ctx, type),
      nights: randomInt(state, nMin, nMax),
    });
    if (couldEverFit(state, ctx, boat)) break;
  }
  if (boat) rollShortStay(state, ctx, boat);
  if (boat) dropStayWishes(ctx, boat);
  for (const fn of ctx.hooks.arrival) fn({ state, ctx, boat });
  return boat;
}

/**
 * Wünsche nur für längere Aufenthalte (rules.wishMinNights, P31: Waschmaschine ab 3 Nächten): Wer kürzer
 * bleibt, verliert den Wunsch wieder. Ändert nur boat.wishes, verbraucht keinen Zufall.
 */
export function dropStayWishes(ctx, boat) {
  const min = ctx.rules.wishMinNights;
  if (!min || !boat?.wishes?.length) return;
  boat.wishes = boat.wishes.filter((w) => !(min[w] > 0) || (boat.nights || 0) >= min[w]);
}

/**
 * Kurzhalt (docs/bootsgeschichten.md 3.2): Ein Teil der Boote legt nur kurz an und am selben Tag
 * wieder ab. boat.nights = 0, boat.stay = Liegezeit als Tagesanteil. Module (Bootsgeschichten) können
 * das im Hook 'arrival' überschreiben. Würfelt nur, wenn rules.shortStay gesetzt ist.
 */
function rollShortStay(state, ctx, boat) {
  const sh = ctx.rules.shortStay;
  if (!sh || boat.special || boat.stationed) return;
  if (sh.sizes && !sh.sizes.includes(boat.size)) return;
  const share = stufenWert(sh.share, state.stage);
  if (!(share > 0) || random(state) >= share) return;
  boat.nights = 0;
  boat.stay = Math.round((sh.stay[0] + random(state) * (sh.stay[1] - sh.stay[0])) * 1000) / 1000;
}

/** Ab dieser Spielzeit fährt kein Kurzhalter mehr ein (Tagesanteil 'spaetestens'). */
export function shortStayCutoff(ctx) {
  return ctx.rules.dayLength * (ctx.rules.shortStay?.latest ?? 0.97);
}

/**
 * Die Ansicht meldet: Kurzhalter ist sichtbar fest. Erst jetzt läuft seine Liegezeit, mindestens
 * shortStay.minVisible (Tagesanteil), damit man ihn liegen sieht und die Münze einsammeln kann.
 */
export function shortStayDocked(state, ctx, boatId) {
  const boat = state.boats[boatId];
  if (!boat || !boat.wartetFest || boat.status !== 'moored' || !isShortStay(boat)) return false;
  const { dayLength, eveningLength } = ctx.rules;
  const sh = ctx.rules.shortStay || {};
  delete boat.wartetFest;
  const min = (sh.minVisible ?? 0.06) * dayLength;
  const want = state.clock + Math.max(min, (boat.stay ?? 0.2) * dayLength);
  const latest = state.phase === 'day' ? Math.max(shortStayCutoff(ctx), state.clock + min) : dayLength + eveningLength - 2;
  boat.leaveClock = Math.round(Math.max(state.clock + 5, Math.min(want, latest)) * 10) / 10;
  return true;
}

/**
 * Kurzhalter, die erst nach 'spätestens' ankämen, tauschen die Ankunftszeit mit einem früheren
 * Übernachter (die Zeiten selbst bleiben, also keine Wellen). Ohne Tauschpartner kommen sie heute nicht.
 */
function lateShortStays(state, ctx, list) {
  if (!ctx.rules.shortStay) return;
  const cut = shortStayCutoff(ctx) - (ctx.rules.shortStay.stay?.[0] ?? 0.1) * ctx.rules.dayLength;
  const spaet = list.filter((b) => isShortStay(b) && b.arriveAt > cut);
  if (!spaet.length) return;
  // Flottillen (P32) tauschen nicht: ihr Konvoi bleibt zusammen
  const frueh = list.filter((b) => !isShortStay(b) && b.arriveAt <= cut && !b.funk && !b.flotte && !b.stationed).sort((a, b) => b.arriveAt - a.arriveAt);
  for (const b of spaet) {
    const t = frueh.shift();
    if (t) [b.arriveAt, t.arriveAt] = [t.arriveAt, b.arriveAt];
    else list.splice(list.indexOf(b), 1);
  }
  list.sort((a, b) => a.arriveAt - b.arriveAt);
}

/** Ist das Boot ein Kurzhalter (legt am selben Tag wieder ab)? */
export function isShortStay(boat) {
  return !!boat && !boat.stationed && boat.nights === 0;
}

/** Erwartete Ankünfte pro Tag bei aktuellem Ruf und aktuellen Modifikatoren. */
export function arrivalRate(state, ctx, mods = modifiers(state, ctx)) {
  const base = ctx.rules.arrivalsPerDay[state.stage] || 0;
  return base * reputationFactor(reputation(state), ctx.rules) * mods.arrivalFactor;
}

/** Jahreszeit eines Tages: 'fruehling', 'sommer', 'herbst' oder 'winter' (rules.seasonParts, P20 G5). */
export function seasonPart(state, ctx) {
  const s = season(state, ctx);
  if (s.winter) return 'winter';
  return ctx.rules.seasonParts?.find((p) => s.day >= p.from && s.day <= p.to)?.id ?? 'sommer';
}

/** Wirkung der Jahreszeit auf die Ankünfte (rules.seasonEffects), als Modifikator oder null. */
export function seasonEffect(state, ctx) {
  const e = ctx.rules.seasonEffects?.[seasonPart(state, ctx)];
  if (!e) return null;
  const { wind, ...mods } = e;
  return mods;
}

/** Jahreslauf: Jahr (ab 1), Tag in der Saison (ab 1) und ob gerade Winter ist. */
export function season(state, ctx) {
  const { seasonDays, winterDays } = ctx.rules;
  const len = seasonDays + winterDays;
  const i = (state.day - 1) % len;
  return { year: Math.floor((state.day - 1) / len) + 1, day: i + 1, winter: i >= seasonDays };
}

/** Modelle einer Bootsart, die es im Revier des Hafens gibt (P89: Krabbenkutter nur an der Nordsee). */
export function modelleImRevier(type, state) {
  const r = state?.region === 'nordsee' ? 'nordsee' : 'ostsee';
  return (type?.models || []).filter((m) => !m.revier || m.revier === r);
}

/**
 * Fest vergebene Plätze (Fischer) bekommen ihr Boot, sobald es den Platz gibt. Welcher Kutter: zuerst
 * einer, der noch nicht im Logbuch steht (in der Reihenfolge der Bootsdaten), sonst der erste, der passt.
 * So kommen über die Stufen und Jahre alle Fischkutter einmal in den Hafen. Modelle des eigenen Reviers
 * (Krabbenkutter an der Nordsee, P89) kommen vor allen anderen, wie im echten Krabbenhafen.
 */
function fillReservedBerths(state, ctx, events) {
  for (const berth of availableBerths(state, ctx)) {
    if (!berth.reserved || !isFree(state, berth.id)) continue;
    const type = ctx.types.find((t) => t.stationed && t.kind === berth.kind && t.minStage <= state.stage);
    if (!type) continue;
    const seen = state.logbook?.[type.id] || [];
    const models = modelleImRevier(type, state).filter((m) => (m.fromStage ?? 1) <= state.stage);
    const neu = (m) => !seen.includes(m.id);
    const eigene = models.filter((m) => m.revier);
    const andere = models.filter((m) => !m.revier);
    const order = [...eigene.filter(neu), ...eigene.filter((m) => !neu(m)), ...andere.filter(neu), ...andere.filter((m) => !neu(m))];
    let r = { ok: false, events: [] };
    for (const m of order) { r = stationBoat(state, ctx, type.id, berth.id, m.id); if (r.ok) break; }
    if (!r.ok) r = stationBoat(state, ctx, type.id, berth.id);
    if (r.ok) events.push(...r.events);
  }
}

/** Neue Saison: Die Fischer wechseln (andere Kutter kommen), danach füllt fillReservedBerths die Plätze neu. */
function rotateStationed(state, ctx, events) {
  for (const boat of Object.values(state.boats)) {
    if (!boat?.stationed || !ctx.berthById[boat.berthId]?.reserved) continue;
    const type = ctx.typeById[boat.typeId];
    if (!type || !modelleImRevier(type, state).some((m) => m.id !== boat.modelId && (m.fromStage ?? 1) <= state.stage)) continue;
    events.push(...unstationBoat(state, ctx, boat.id).events);
  }
}

/**
 * Ein Schiff wurde gesehen, ohne über moor() anzulegen (Besuch eines großen Schiffs an seinem Anleger,
 * vorbeifahrendes Großschiff, Seenotkreuzer an der Station). Trägt es ins Logbuch ein wie beim Anlegen.
 */
export function logbookSighting(state, ctx, typeId, modelId = null) {
  if (!ctx.typeById[typeId]) return [];
  if (modelId && !ctx.typeById[typeId].models?.some((m) => m.id === modelId)) return [];
  const seen = (state.logbook[typeId] ||= []);
  const key = modelId ?? typeId;
  if (seen.includes(key)) return [];
  seen.push(key);
  return [{ type: 'logbookNew', typeId, modelId, gesichtet: true }];
}

export function startDay(state, ctx, events) {
  {
    const sea0 = season(state, ctx);
    if (sea0.day === 1 && sea0.year > 1) rotateStationed(state, ctx, events);
  }
  fillReservedBerths(state, ctx, events);
  const mods = modifiers(state, ctx);
  const sea = season(state, ctx);
  if (sea.winter && sea.day === ctx.rules.seasonDays + 1) saisonSchluss(state, ctx, mods, events);
  // Modifikatoren für Boote, die schon liegen (zum Beispiel Sturm)
  // Saisonschluss (W2-31): Gäste bleiben nie über den Winter. Wer heute noch liegt, bleibt höchstens bis zur
  // letzten Saisonnacht und legt am ersten Wintermorgen ab; was trotzdem noch liegt (zum Beispiel nach einer
  // Reparatur in der Werft), rechnet am ersten Wintermorgen ab und legt ab.
  const rest = saisonRest(state, ctx, sea);
  for (const boat of mooredBoats(state)) {
    if (boat.stationed) continue;
    if (mods.extraNights) boat.nights += mods.extraNights;
    if (rest != null && boat.nights > rest) boat.nights = rest;
    let delta = mods.satisfaction.all;
    if (ctx.berthById[boat.berthId]?.exposed) delta += mods.satisfaction.outer;
    if (delta) boat.penalty -= delta;
  }
  // Morgenrunde: Die Versorgung zählt neu, wer noch bleibt, zahlt die nächste Nacht.
  state.served = {};
  for (const boat of mooredBoats(state)) {
    if (!boat.stationed) chargeFee(state, ctx, boat, mods, events);
  }
  // Winter: keine Gäste. Wer über Nacht an einer Boje gewartet hat (rules.queue.overnight), fährt weiter,
  // sonst fährt er mitten im Winter in eine Box (Feature-Test 14.11., Pulk am Kartenrand).
  if (sea.winter) for (const id of [...state.queue]) if (state.boats[id]) turnAway(state, ctx, state.boats[id], events, 'winter');
  planTrips(state, ctx, mods, sea.winter);
  const rate = sea.winter ? 0 : arrivalRate(state, ctx, mods);
  // Ankünfte über den ganzen Tag: zwischen arrivalFrom und arrivalWindow (Anteile des Tages).
  const from = ctx.rules.dayLength * (ctx.rules.arrivalFrom ?? 0);
  const window = ctx.rules.dayLength * ctx.rules.arrivalWindow - from;
  // Nie mehr Boote, als mit dem dichtesten mittleren Abstand in das Fenster passen (auch an Regatta- und
  // Festtagen): keine Wellen und kein Fließband, wer nicht mehr passt, kommt an diesem Tag nicht.
  const dense = ctx.rules.arrivalDenseGap || ctx.rules.arrivalMinGap || 0;
  const maxN = dense > 0 ? Math.max(1, Math.floor(window / dense)) : Infinity;
  const n = Math.min(maxN, Math.floor(rate) + (random(state) < rate - Math.floor(rate) ? 1 : 0));
  const list = [];
  // Flottille (P32): ersetzt so viele Boote des Tages, wie sie Boote hat (nie mehr als ins Fenster passen)
  // Sturm (W2-31, mods.seaArrivals false): keine Flottille, sie käme als Ganzes von See
  const flotte = state.day > 1 && mods.seaArrivals !== false ? planFlotilla(state, ctx, mods, sea.winter) : null;
  const normal = flotte ? Math.max(0, Math.min(n, maxN - flotte.length) - flotte.length) : n;
  for (let i = 0; i < normal; i++) {
    const boat = rollBoat(state, ctx, mods);
    if (!boat) break;
    boat.id = state.nextId++;
    list.push(boat);
  }
  if (flotte) {
    for (const b of flotte) b.id = state.nextId++;
    for (const b of flotte) b.flotte.id = flotte[0].id;
    // Module sehen die Boote der Flottille wie jedes neue Boot (Bootsname, Geschichte ...); was die
    // Gruppe ausmacht (Art, Maße, Wünsche, Nächte), bleibt danach gleich
    for (const b of flotte) {
      const fest = { typeId: b.typeId, modelId: b.modelId, name: b.name, size: b.size, kind: b.kind, length: b.length, beam: b.beam, draft: b.draft, motor: b.motor, wishes: [...b.wishes], nights: b.nights, flotte: b.flotte };
      for (const fn of ctx.hooks.arrival) fn({ state, ctx, boat: b });
      Object.assign(b, fest);
      for (const k of ['stay', 'arrivalWish', 'tripPlan', 'stammId', 'story']) delete b[k];
      if (b.besuche > 1) b.besuche = 1;
    }
  }
  // Die Flottille nimmt im Tageslauf einen Platz ein (ihr erstes Boot); die übrigen folgen nach den
  // Modulen im Konvoi, alle Späteren rücken um die Länge des Konvois nach hinten (expandFlotilla)
  const konvoi = flotte ? (flotte.length - 1) * ctx.rules.flotilla.gap : 0;
  const end = from + window - konvoi;
  sortByArrivalWish(state, ctx, list);
  if (flotte) list.splice(Math.min(list.length, Math.round(list.length * (ctx.rules.flotilla.from + hash01(state, 22) * (ctx.rules.flotilla.to - ctx.rules.flotilla.from)))), 0, flotte[0]);
  // Erster Tag eines neuen Spiels: Das erste Boot kommt gleich, damit niemand auf leeres Wasser schaut.
  const first = ctx.rules.firstArrivalAt;
  if (state.day === 1 && first != null) {
    if (!list.length && !sea.winter) {
      const boat = rollBoat(state, ctx, mods);
      if (boat) { boat.id = state.nextId++; list.push(boat); }
    }
    if (list.length) list[0].arriveAt = first;
    // Ruhiger Start: Die übrigen Boote des ersten Tags kommen frühestens fünf Mindestabstände nach dem
    // ersten, damit man das erste in Ruhe zuweisen kann.
    const calm = first + 5 * (ctx.rules.arrivalMinGap || 0);
    placeArrivals(list.slice(1), Math.min(calm, end), end, ctx.rules, () => random(state));
  } else {
    placeArrivals(list, from, end, ctx.rules, () => random(state));
    if (flotte) expandFlotilla(state, ctx, list, flotte);
  }
  // Erst späte Kurzhalter tauschen, dann die Module (Geschichten entzerren die Tagesabschnitte auf den
  // endgültigen Zeiten); ein zweiter Durchgang fängt Kurzhalter, die ein Modul spät gelegt hat.
  lateShortStays(state, ctx, list);
  for (const fn of ctx.hooks.arrivals) fn({ state, ctx, list });
  lateShortStays(state, ctx, list);
  // Flottille: alle bleiben gleich lange (die längste Nacht zählt, zum Beispiel wegen eines Dienstes)
  if (flotte) {
    const nights = Math.max(1, ...flotte.map((b) => b.nights || 1));
    for (const b of flotte) { b.nights = nights; delete b.stay; }
  }
  // Saisonschluss (W2-31): wer heute ankommt, bleibt höchstens bis zur letzten Saisonnacht
  if (rest != null) for (const b of list) if (!b.stationed && b.nights > rest) b.nights = rest;
  // Spätankömmling (P53): der letzte Übernachter des Tages kommt an manchen Abenden erst nach Sonnenuntergang
  // (nicht im Sturm: dann sucht niemand nachts den Hafen)
  if (mods.seaArrivals !== false) planLateArrival(state, ctx, list, sea);
  // Herkunft in der Reihenfolge der Ankunft, damit zwei Boote hintereinander nie aus derselben Ecke kommen
  list.forEach((boat, i) => { boat.origin = boatOrigin(state, state.day * 7 + i); });
  // Eine Flottille kommt aus derselben Richtung (Konvoi)
  const spitze = list.find((b) => b.flotte);
  if (spitze) for (const b of list) if (b.flotte) b.origin = spitze.origin;
  state.upcoming = list;
  state.scheduledDay = state.day;
  events.push({ type: 'dayStart', day: state.day, stage: state.stage, expected: list.length, winter: sea.winter, year: sea.year });
  if (!sea.winter) announce(state, ctx, events);
}

/**
 * Nächte bis zum Saisonschluss (W2-31): heute mitgezählt, also 1 am letzten Saisontag. Im Winter und ohne
 * Saisonlänge null (keine Grenze).
 */
export function saisonRest(state, ctx, sea = season(state, ctx)) {
  const n = ctx.rules.seasonDays;
  if (sea.winter || !(n > 0)) return null;
  return Math.max(1, n - sea.day + 1);
}

/**
 * Erster Wintermorgen (W2-31): Gäste, die noch in einer Box liegen, rechnen ab und legen am Vormittag ab, wie
 * nach ihrer letzten Nacht. Dauerlieger und Fischer (stationed) bleiben im Winterlager.
 */
function saisonSchluss(state, ctx, mods, events) {
  for (const boat of mooredBoats(state)) {
    if (boat.stationed) continue;
    events.push(...abreiseAmMorgen(state, ctx, boat, mods));
  }
}

/**
 * Tagesrhythmus nach Anlass (docs/bootsgeschichten.md 3.3): Die Zeitpunkte würfelt placeArrivals
 * gleichmäßig unregelmäßig, die Reihenfolge der Boote folgt ihrem Wunschzeitpunkt. Kurzhalter kommen
 * eher vormittags und mittags, Übernachter eher nachmittags. boat.arrivalWish ([von, bis] als
 * Tagesanteil) kann ein Modul im Hook 'arrival' setzen (Bootsgeschichten). Nur mit rules.shortStay.
 */
function sortByArrivalWish(state, ctx, list) {
  const sh = ctx.rules.shortStay;
  if (!sh || list.length < 2) return;
  const key = new Map();
  for (const b of list) {
    const w = b.arrivalWish ?? (isShortStay(b) ? sh.arriveShort ?? [0.05, 0.6] : sh.arriveNight ?? [0.3, 1]);
    key.set(b, w[0] + random(state) * (w[1] - w[0]));
  }
  list.sort((a, b) => key.get(a) - key.get(b));
}

/**
 * Herkunft eines Boots als Zahl von 0 bis unter 1 (Stelle entlang des Revierrands, die Ansicht
 * legt fest, wo das liegt). Aufeinanderfolgende Boote kommen aus deutlich verschiedenen Richtungen
 * (goldener Schnitt), je Spiel anders (Seed). Verbraucht keinen Zufall, damit Spielstände gleich bleiben.
 */
export function boatOrigin(state, n) {
  const x = n * 0.6180339887498949 + ((state.seed >>> 0) % 9973) / 9973;
  return (Math.round((x - Math.floor(x)) * 1000) % 1000) / 1000;
}

/**
 * Verteilt Ankünfte unregelmäßig über das ganze Fenster [from, to]: kein Pulk, kein Fließband, kein
 * langes Loch am Anfang. Jeder Abstand wird zwischen arrivalMinGap und arrivalMaxGap gewürfelt, dazu
 * ein Vorlauf vor dem ersten und ein Rest nach dem letzten Boot. Ist die Summe länger als das Fenster,
 * schrumpft nur der Teil über dem Mindestabstand; ist sie kürzer (wenige Boote), wird alles gestreckt,
 * damit die Boote über den ganzen Tag kommen. Passen nicht alle mit dem Mindestabstand hinein, kommen
 * sie gleichmäßig mit kleinerem Abstand. rnd liefert Zahlen von 0 bis unter 1 (Spielzufall).
 */
export function placeArrivals(list, from, to, rules, rnd) {
  const n = list.length;
  if (!n) return list;
  const span = Math.max(0, to - from);
  const min = rules.arrivalMinGap || 0;
  const max = Math.max(min, rules.arrivalMaxGap ?? min);
  const zug = () => { const u = rnd(); return u * u; };
  // Teile: Vorlauf, n - 1 Abstände, Rest. Vorlauf und Rest haben keinen Mindestabstand.
  const slack = [zug() * max];
  for (let i = 1; i < n; i++) slack.push(zug() * (max - min));
  slack.push(zug() * max);
  const fest = (n - 1) * min;
  const summe = fest + slack.reduce((a, b) => a + b, 0);
  let gaps;
  if (fest > span) {
    const g = span / n;
    gaps = [g / 2, ...Array(n - 1).fill(g)];
  } else if (summe > span) {
    const k = (span - fest) / (summe - fest || 1);
    gaps = slack.slice(0, n).map((x, i) => (i ? min : 0) + x * k);
  } else {
    const k = span / (summe || 1);
    gaps = slack.slice(0, n).map((x, i) => ((i ? min : 0) + x) * k);
  }
  let t = from;
  for (let i = 0; i < n; i++) {
    t += gaps[i];
    list[i].arriveAt = Math.round(Math.min(t, to) * 10) / 10;
  }
  return list;
}

/** Die nächsten Boote, die heute noch kommen (für die Vorschau). */
export function preview(state, ctx) {
  return state.upcoming.slice(0, ctx.rules.previewCount);
}

/**
 * Die Box, die sich ein Gast selbst sucht: unter den freien Boxen, in die er passt, die mit den
 * meisten erfüllten Platz-Wünschen (zum Beispiel Strom), bei Gleichstand die nächste, auch wenn
 * sie zu groß für ihn ist. Den Hafen gut zu belegen (kleine Boote in kleine Boxen, Komfort)
 * lohnt sich deshalb weiter von Hand oder mit dem Hafenbüro. "Nächste" misst
 * ctx.berthDistance(boat, berth, state) (die Brücke rechnet von der Warteboje zur Box); ohne
 * diese Angabe gilt die Reihenfolge am Steg (A01, A02, ...).
 */
export function selfBerth(state, ctx, boatId) {
  const boat = state.boats[boatId];
  if (!boat) return null;
  const dist = (b) => {
    const d = ctx.berthDistance?.(boat, b, state);
    return Number.isFinite(d) ? d : null;
  };
  const list = availableBerths(state, ctx)
    .filter((b) => isFree(state, b.id) && fits(boat, b, ctx.rules, state.stage) && !hookWhyNotFit(state, ctx, boat, b))
    .map((b) => ({ b, d: dist(b), w: berthWishHits(state, ctx, boat, b), h: hookScore(state, ctx, boat, b) }))
    // Die Crew sucht sich den Platz, der ihre Wünsche erfüllt; unter gleich guten den nächsten.
    // Vorher zählt die Vorliebe aus den Hooks (zum Beispiel freigehaltene Regattaplätze für Segler).
    .sort((x, y) => y.h - x.h || y.w - x.w || (x.d ?? Infinity) - (y.d ?? Infinity) || String(x.b.id).localeCompare(String(y.b.id), 'de', { numeric: true }));
  return list[0]?.b.id ?? null;
}

/**
 * Wartende Boote fahren von selbst ein: Wer seit queue.selfEnterAfter Sekunden im Revier ist und
 * nicht vom Spieler gehalten wird (boat.held, zum Beispiel ausgewählt oder im Schlepp), nimmt
 * die nächste passende freie Box. Passt keine, wartet das Boot weiter.
 */
export function selfEnter(state, ctx) {
  const events = [];
  const after = ctx.rules.queue.selfEnterAfter;
  if (after == null) return events;
  // Andrang: mehr Wartende als die halben Bojen. Mit Ansicht zaehlen nur Boote, die an der Boje
  // liegen; wer noch anfaehrt, macht die Bojen nicht voll (sonst fuhren ab Stufe 4 die
  // ersten Boote im Revier immer direkt in eine Box und keines lag je sichtbar an der Boje, P87).
  const ansicht = ctx.ansichtMeldetBoje?.();
  const wartend = ansicht ? state.queue.filter((id) => state.boats[id]?.atBuoy).length : state.queue.length;
  const rush = wartend > waitSpotCount(state, ctx) / 2;
  const office = officeAutomatic(state, ctx);
  // Wer über Nacht an der Boje lag, wird morgens zuerst bedient
  const order = [...state.queue].sort((a, b) => (state.boats[b]?.overnight || 0) - (state.boats[a]?.overnight || 0));
  for (const id of order) {
    const b = state.boats[id];
    if (!b || b.held || waitsForReservation(state, ctx, b) || !flotillaMayEnter(state, ctx, b)) continue;
    // Mit Hafenbüro wartet ein Sonderfall länger auf den Spieler (ohne Andrang-Abkürzung). Ebenso jedes Boot einer
    // Größe, deren Automatik der Spieler abgeschaltet hat ("Du weist selbst zu", W2-18, Welle 1 buero C1): Es fährt
    // erst nach office.special.selfEnterAfter selbst ein, nicht schon nach queue.selfEnterAfter.
    if (office && (state.officeAuto?.[b.size] === false || officeSpecialCase(state, ctx, id))) {
      const wait = ctx.rules.office.special?.selfEnterAfter;
      if (wait == null || !b.atBuoy || state.clock - b.atBuoySince < wait) continue;
      const best = selfBerth(state, ctx, id);
      if (best) {
        b.selfEntered = true;
        moor(state, ctx, b, best, events);
        events.push({ type: 'selfEntered', boatId: id, berthId: best });
        if (ctx.rules.queue.selfEnterOneByOne !== false) break;
      }
      continue;
    }
    // Ruhiger Betrieb: Das Boot liegt erst kurz an der Boje, Zeit für den Spieler, es zu lenken.
    // Andrang (mehr als die Hälfte der Bojen vergeben): Die Zeit zählt schon ab Ankunft im Revier,
    // das Boot hält von der Anfahrt aus direkt auf die Box zu und gibt seine Boje frei.
    // Mit 3D-Ansicht zaehlt "im Revier" erst, wenn das Boot von See her in der Karte ist (die Anfahrt
    // dauert dort Minuten, 'boot:im-revier'); sonst fuehre es schon weit draussen "selbst ein".
    const revier = ctx.ansichtMeldetBoje?.() ? b.revierSeit ?? null : b.waitingSince;
    // Andrang mit Ansicht: im Revier etwas laenger Zeit fuer den Spieler (queue.rushViewFactor x after),
    // damit man ein ankommendes Boot noch antippen und lenken kann
    const rushAfter = ctx.ansichtMeldetBoje?.() ? after * (ctx.rules.queue.rushViewFactor ?? 1) : after;
    const bojeAb = b.atBuoy ? b.atBuoySince : Infinity;
    const revierAb = rush && revier != null ? revier + rushAfter - after : Infinity;
    const since = Math.min(bojeAb, revierAb);
    if (!Number.isFinite(since) || state.clock - since < after) continue;
    const best = selfBerth(state, ctx, id);
    if (best) {
      b.selfEntered = true;
      moor(state, ctx, b, best, events);
      events.push({ type: 'selfEntered', boatId: id, berthId: best });
      // Nacheinander einfahren: pro Sekunde höchstens ein Boot, damit sie sich nicht in die Quere kommen
      if (ctx.rules.queue.selfEnterOneByOne !== false) break;
    }
  }
  return events;
}

// ---------------------------------------------------------------------------
// Ankunft und Warten

export function turnAway(state, ctx, boat, events, why, gruppe = true) {
  if (!boat) return;
  dropReservation(boat, events, why);
  // Liegt noch keins aus der Flottille, fahren alle zusammen weiter (die Gruppe bleibt beisammen);
  // liegt schon ein Teil, ist die Gruppe zerrissen
  const weiter = gruppe && boat.flotte && !flotillaMembers(state, boat.flotte.id).some((b) => b.status === 'moored');
  if (!weiter && gruppe) breakFlotilla(state, boat, events);
  // Baggern (P29): Hätte ein ausgebaggerter Steg dem Boot einen freien Platz gegeben?
  const zuFlach = why === 'winter' || why === 'spaet' || why === 'rebuild' ? [] : dredgeWouldHelp(state, ctx, boat);
  state.queue = state.queue.filter((id) => id !== boat.id);
  delete state.boats[boat.id];
  // Winterbeginn: Wer über Nacht an der Boje lag, fährt ins Winterlager. Das zählt nicht als weggefahren.
  // Kurzhalter, die abends nicht mehr dran waren ('spaet'), brauchten den Halt nicht mehr.
  if (why !== 'winter' && why !== 'spaet') {
    state.stats.turnedAway++;
    state.stats.turnedAwayToday++;
    const weg = heute(state).weggefahren;
    weg[why] = (weg[why] || 0) + 1;
  }
  const rated = turnAwayRating(state, ctx, boat, why);
  events.push({ type: 'turnedAway', boatId: boat.id, reason: why, rated, ...(rated ? { rating: ctx.rules.turnAway.rating, guest: guestInfo(boat), day: state.day } : {}), ...(zuFlach.length ? { zuFlach } : {}) });
  if (weiter) flotillaGoesOn(state, ctx, boat, events, why);
}

/** Zahl der Warteplätze (Bojen und Ankerfeld) vor dem Hafen in der aktuellen Stufe. */
export function waitSpotCount(state, ctx) {
  const spots = ctx.rules.queue.spots;
  return spots[state.stage] ?? spots[Math.max(...Object.keys(spots).map(Number))] ?? 0;
}

/** Kleinste freie Nummer eines Warteplatzes (0 = erste Boje) oder null, wenn alle belegt sind. */
export function freeWaitSpot(state, ctx) {
  const n = waitSpotCount(state, ctx);
  let wartend = waitingBoats(state);
  // Mit Ansicht belegt nur, wer im Revier oder an der Boje ist. Wer noch draussen auf See anfaehrt,
  // haelt keine Boje frei (sonst waren ab Stufe 4 alle Bojen von Anfahrenden "belegt", fast kein Boot
  // lag je sichtbar an einer Boje, und Neue fuhren direkt in eine Box oder drehten ab). Anfahrende
  // hoechstens so viele, wie es Bojen gibt; die Ansicht legt ein Boot auf eine belegte Boje auf die
  // naechste freie oder ins Ankerfeld.
  if (ctx.ansichtMeldetBoje?.()) {
    if (wartend.length >= 2 * n) return null;
    wartend = wartend.filter((b) => b.atBuoy || b.revierSeit != null);
  }
  const used = new Set(wartend.map((b) => b.waitSpot));
  for (let i = 0; i < n; i++) if (!used.has(i)) return i;
  return null;
}

export function arrive(state, ctx, boat, events) {
  state.boats[boat.id] = boat;
  let spot = freeWaitSpot(state, ctx);
  // Angemeldet und Box frei gehalten (P28): Das Boot fährt ohne Halt an der Boje in seine Box
  const res = reservedBerthReady(state, ctx, boat);
  if (res) {
    boat.status = 'waiting';
    boat.waitSpot = spot ?? state.queue.length % Math.max(1, waitSpotCount(state, ctx));
    boat.waitingSince = state.clock;
    boat.atBuoy = false;
    boat.atBuoySince = null;
    events.push({ type: 'arrived', boatId: boat.id, waitSpot: boat.waitSpot, direct: true, reserved: res });
    moor(state, ctx, boat, res, events);
    return;
  }
  // Flottille (P32): Sind alle Bojen belegt, gehen die Boote der Gruppe trotzdem vor Anker (die Ansicht
  // legt sie auf die nächste freie Boje oder ins Ankerfeld); eine Flottille dreht nicht einzeln ab
  // Wartet das Boot auf etwas (Hook 'hold', zum Beispiel auf die Flut), geht es ebenso vor Anker
  if (spot == null && ((boat.flotte && ctx.rules.flotilla) || holdsForHook(state, ctx, boat))) spot = state.queue.length % Math.max(1, waitSpotCount(state, ctx));
  if (spot == null) {
    // Alle Bojen belegt: Wer eine passende freie Box sieht, hält direkt darauf zu statt abzudrehen
    const direct = ctx.rules.queue.selfEnterAfter != null ? selfBerth(state, ctx, boat.id) : null;
    if (direct == null) {
      turnAway(state, ctx, boat, events, 'queueFull');
      return;
    }
    boat.status = 'waiting';
    boat.waitSpot = state.queue.length % Math.max(1, waitSpotCount(state, ctx));
    boat.waitingSince = state.clock;
    boat.atBuoy = false;
    boat.atBuoySince = null;
    boat.selfEntered = true;
    events.push({ type: 'arrived', boatId: boat.id, waitSpot: boat.waitSpot, direct: true });
    moor(state, ctx, boat, direct, events);
    events.push({ type: 'selfEntered', boatId: boat.id, berthId: direct, direct: true });
    return;
  }
  boat.status = 'waiting';
  boat.waitSpot = spot;
  boat.waitingSince = state.clock; // Beginn der Anfahrt zur Boje
  boat.atBuoy = false;
  boat.atBuoySince = null;
  state.queue.push(boat.id);
  events.push({ type: 'arrived', boatId: boat.id, waitSpot: spot });
  if (officeAutoFor(state, ctx, boat.size) && !waitsForReservation(state, ctx, boat)) {
    const fitting = fittingBerths(state, ctx, boat.id);
    const why = fitting.length ? officeSpecialCase(state, ctx, boat.id, fitting) : null;
    if (why) {
      events.push({ type: 'officeSpecial', boatId: boat.id, reason: why });
    }
    // Wartet schon jemand auf die einzige Box, bekommt der sie (autoAssign in Reihenfolge)
    else if (fitting.length > 1 || (fitting.length === 1 && !wartendeAufBox(state, ctx, fitting[0], boat.id))) leitstelleMoor(state, ctx, boat, fitting, events);
  }
}

/**
 * Boot ist an der Warteboje fest (meldet die 3D-Ansicht). Erst ab jetzt zählt seine Geduld.
 * Zuweisen geht schon während der Anfahrt.
 */
// Nach dem Laden eines Spielstands (W2-33, Welle 1 speichern C1): Wer schon an Boje oder Anker lag, liegt wieder
// dort. Wer noch auf der Anfahrt war, fährt von See neu an (die Ansicht schickt es wie ein ankommendes Boot los,
// render/bootsansicht/abgleich.js) und meldet die Boje wie sonst auch; Geduld und Selbst-Einfahren zählen erst
// ab dort. Vorher lag es sofort an der Boje, sparte Anfahrt und Wartezeit und fuhr am Handy sichtbar ein.
// Alte Stände ohne atBuoy behandelt queueStep (Wartezeit ab Ankunft).
export function settleWaiting(state) {
  for (const b of Object.values(state.boats || {})) {
    if (b.status === 'waiting' && b.atBuoy === false) { b.waitingSince = state.clock; b.revierSeit = null; }
    if (b.held) b.held = false; // nach dem Laden ist nichts ausgewählt
    if (b.geduldRuht) { delete b.geduldRuht; b.geduldAb = state.clock; }   // Einstieg hält nach dem Laden neu fest
    if (b.spaetFest === false) b.spaetFest = true; // nach dem Laden liegt er gleich in der Box (P53)
  }
  // Abreisende Boote zeigt die 3D-Ansicht nach dem Laden nicht mehr, ihre Boxen sind frei.
  state.leaving = {};
}

/** Die 3D-Ansicht meldet: das wartende Boot ist von See her im Revier (in der Karte). */
export function markInHarbor(state, ctx, boatId) {
  const boat = state.boats[boatId];
  if (!boat || boat.status !== 'waiting' || boat.revierSeit != null) return { ok: false, events: [] };
  boat.revierSeit = state.clock;
  return { ok: true, events: [] };
}

// spot: an welcher Boje das Boot wirklich liegt (Nummer), null = im Ankerfeld; undefined = unbekannt.
// Die Ansicht legt ein Boot auf die naechste freie Boje oder ins Ankerfeld, wenn seine Boje noch
// belegt ist. Ohne diese Rueckmeldung trugen zwei wartende Boote dieselbe Bojennummer (Schichttest).
export function markAtBuoy(state, ctx, boatId, spot) {
  const boat = state.boats[boatId];
  if (!boat || boat.status !== 'waiting') return { ok: false, events: [] };
  if (spot === null) boat.waitSpot = null;
  else if (Number.isInteger(spot) && spot >= 0 && spot < waitSpotCount(state, ctx)) {
    const besetzt = waitingBoats(state).some((o) => o !== boat && o.atBuoy && o.waitSpot === spot);
    if (!besetzt) boat.waitSpot = spot;
  }
  if (boat.atBuoy) return { ok: false, events: [] };
  boat.atBuoy = true;
  boat.atBuoySince = state.clock;
  return { ok: true, events: [{ type: 'atBuoy', boatId }] };
}

/**
 * Sekunden, die ein wartendes Boot noch an der Boje bleibt (während der Anfahrt die volle Geduld).
 * Abends läuft keine Geduld ab (queueStep): Dann steht der Wert so, wie er bei Tagesende war.
 */
export function patienceLeft(state, ctx, boatId) {
  const b = state.boats[boatId];
  if (!b || b.status !== 'waiting') return 0;
  if (!b.atBuoy) return ctx.rules.queue.patience;
  const clock = state.phase === 'day' ? state.clock : Math.min(state.clock, ctx.rules.dayLength);
  return Math.max(0, Math.min(ctx.rules.queue.patience, ctx.rules.queue.patience - (clock - patienceFrom(state, ctx, b))));
}

/** Läuft die Geduld dieses wartenden Boots gerade? (nicht abends, nicht auf der Anfahrt, nicht vor dem Morgen nach einer Nacht an der Boje) */
export function patienceRunning(state, ctx, boatId) {
  const b = state.boats[boatId];
  if (!b || b.status !== 'waiting' || !b.atBuoy || state.phase !== 'day') return false;
  return state.clock >= patienceFrom(state, ctx, b);
}

/**
 * Ab wann die Geduld eines Boots an der Boje zählt. Wer über Nacht gewartet hat, weiß, dass
 * morgens Gäste abreisen: Seine Geduld beginnt erst, wenn die Abreisezeit vorbei ist und die
 * letzten Boote ihre Box freigegeben haben (departWindow, leaveMax). Bis dahin bekommt es
 * frei werdende Boxen zuerst (selfEnter, autoAssign).
 */
export function patienceFrom(state, ctx, b) {
  if (b.geduldRuht) return Infinity;   // vom Einstieg gehalten: Geduld steht (holdBoat)
  const since = Math.max(b.atBuoySince ?? 0, b.geduldAb ?? -Infinity);
  if (!b.overnight) return since;
  const r = ctx.rules;
  const morning = Math.round((r.departWindow?.[1] ?? 0) * r.dayLength + (r.leaveMax ?? 0));
  return Math.max(since, morning);
}

/**
 * Ein wartendes Boot wegschicken (Spieler tippt "Abweisen"). Gleiche Folge wie Wegfahren aus
 * Ungeduld (turnAwayRating), damit Abweisen kein Schlupfloch ist. In stats.turnedAway zählt nur,
 * wer von selbst weiterfährt.
 */
export function dismiss(state, ctx, boatId) {
  const boat = state.boats[boatId];
  if (!boat || boat.status !== 'waiting') return { ok: false, events: [] };
  const pre = [];
  dropReservation(boat, pre, 'dismissed');
  breakFlotilla(state, boat, pre);
  const zuFlach = dredgeWouldHelp(state, ctx, boat);   // P29: wäre an einem ausgebaggerten Steg Platz gewesen?
  state.queue = state.queue.filter((id) => id !== boatId);
  delete state.boats[boatId];
  const weg = heute(state).weggefahren;
  weg.weggeschickt = (weg.weggeschickt || 0) + 1;
  const rated = turnAwayRating(state, ctx, boat, 'dismissed');
  return { ok: true, events: [...pre, { type: 'dismissed', boatId, rated, ...(rated ? { rating: ctx.rules.turnAway.rating, guest: guestInfo(boat), day: state.day } : {}), ...(zuFlach.length ? { zuFlach } : {}) }] };
}
