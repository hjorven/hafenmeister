// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Hafengeld: Liegegeld, Bojengeld, Einnahmen (Kasse), Abend, Wünsche prüfen, Kassieren.
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { turnAway, isShortStay, offerWishMet } from './ankuenfte.js';
import { berthHas } from './liegeplaetze.js';
import { modifiers } from './modifikatoren.js';
import { isRaftBerth } from './paeckchen.js';
import { updateAward } from './ruf.js';
import { heute } from './tagesabschluss.js';
import { endTrip } from './tagestoern.js';

// Hafengeld (fällig beim Anlegen und jeden Morgen) und Abend

/**
 * Grundpreis einer Nacht ohne Wünsche: je angefangenem Meter Bootslänge (B10, ECONOMY.klassen.proMeter),
 * sonst der feste Grundpreis der Klasse, beides mal feeFactor der Bootsart (P19). Bootsarten mit eigenem
 * Preis (fee) zahlen den.
 */
export function baseNightlyFee(ctx, boat) {
  const type = ctx.typeById[boat.typeId];
  if (type?.fee != null) return type.fee;
  // feeFactor der Bootsart (P19, data/boats): Aufschlag oder Nachlass, etwa für Mehrrumpfboote
  const faktor = type?.feeFactor ?? 1;
  const proMeter = ctx.rules.feePerMeter?.[boat.size];
  if (proMeter && boat.length > 0) return proMeter * Math.ceil(boat.length - 1e-9) * faktor;
  return (ctx.rules.baseFee[boat.size] ?? 0) * faktor;
}

/** Hafengeld für eine Nacht bei n erfüllten Wünschen. */
export function nightlyFee(state, ctx, boat, wishesMet, priceFactor = 1) {
  const base = baseNightlyFee(ctx, boat);
  return Math.round(base * (1 + ctx.rules.wishBonus * wishesMet) * priceFactor);
}

/** Wie viele Boote ein Service pro Tag versorgen kann. */
export function facilityCapacity(state, ctx, key) {
  const f = ctx.rules.facilities[key];
  return f ? f.levels[state.facilities[key] || 0] || 0 : 0;
}

/**
 * Auslastung der Versorgung heute: je gebauter Versorgung (Kapazität > 0) wie viele Boote heute schon
 * versorgt wurden und wie viele es höchstens werden können. Zählt neu an jedem Morgen (state.served).
 */
export function facilityLoad(state, ctx) {
  const out = {};
  for (const key of Object.keys(ctx.rules.facilities || {})) {
    const kapazitaet = facilityCapacity(state, ctx, key);
    if (kapazitaet > 0) out[key] = { versorgt: state.served?.[key] || 0, kapazitaet };
  }
  return out;
}

/**
 * Wie weit ein Platz vom nächsten Gebäude für einen Wunsch entfernt ist (Meter, Hook 'walk') und
 * wie viel der erfüllte Wunsch dann für die Note zählt (P19 B9). Ohne Hook oder für Wünsche
 * außerhalb von rules.walk.wishes: { far: false, share: 1 }.
 */
export function walkShare(state, ctx, berth, wish) {
  const w = ctx.rules.walk;
  if (!w || !berth || !w.wishes.includes(wish) || !ctx.hooks.walk?.length) return { far: false, share: 1, meters: null };
  let meters = null;
  for (const fn of ctx.hooks.walk) {
    try {
      const d = fn({ state, ctx, berth, wish });
      if (Number.isFinite(d)) meters = meters == null ? d : Math.min(meters, d);
    } catch (err) { console.error('Fehler im Wege-Hook', err); }
  }
  const far = meters != null && meters > w.far;
  return { far, share: far ? w.share : 1, meters };
}

/** Liegende Boote, nach Ankunft sortiert. */
export function mooredBoats(state) {
  return Object.values(state.boats)
    .filter((b) => b.status === 'moored')
    .sort((a, b) => a.id - b.id);
}

/** Wartende Boote in der Reihenfolge der Warteschlange. */
export function waitingBoats(state) {
  return state.queue.map((id) => state.boats[id]).filter(Boolean);
}

/**
 * Geld gutschreiben (auch für andere Module, zum Beispiel Services).
 * quelle ordnet den Betrag im Tagesabschluss ein (QUELLEN), detail unterteilt sie weiter
 * (zum Beispiel die Anlage bei 'services' oder 'rundgang' beim Liegegeld).
 */
export function addIncome(state, amount, quelle = 'sonstiges', detail = null) {
  if (!(amount > 0)) return;
  state.money += amount;
  state.stats.dayIncome += amount;
  state.stats.totalIncome += amount;
  const h = heute(state);
  h.einnahmen[quelle] = (h.einnahmen[quelle] || 0) + amount;
  if (detail) {
    const d = (h.details[quelle] ||= {});
    d[detail] = (d[detail] || 0) + amount;
  }
}

export function startEvening(state, ctx, events) {
  state.phase = 'evening';
  const mods = modifiers(state, ctx);
  // Wer noch wartet, fährt weiter
  // (außer sie dürfen über Nacht an der Boje bleiben und morgens weitermachen)
  if (!ctx.rules.queue.overnight) {
    for (const id of [...state.queue]) if (state.boats[id]) turnAway(state, ctx, state.boats[id], events, 'evening');
  }
  // Kurzhalter, die noch an der Boje warten, brauchen den Halt nicht mehr und fahren weiter (ohne Bewertung)
  for (const id of [...state.queue]) if (state.boats[id] && isShortStay(state.boats[id])) turnAway(state, ctx, state.boats[id], events, 'spaet');

  let visitors = 0;
  for (const boat of mooredBoats(state)) {
    endTrip(boat, events); // spätestens abends sind alle Ausflügler zurück
    visitors += boat.dayVisitors || 0;
    if (boat.stationed) {
      // Fischer und andere fest vergebene Plätze: feste Pacht je Abend (rules.stationedFee).
      // Dauerlieger: Anteil ihres Gastpreises, mit Vorauskasse (rules.dauer.vorauskasse) gar nichts
      // am Abend, weil die Saisonpacht schon bezahlt ist (features/dauerlieger.js).
      const share = Math.round(nightlyFee(state, ctx, boat, 0) * ctx.rules.stationedFeeShare);
      const fee = boat.dauer ? (ctx.rules.dauer?.vorauskasse ? 0 : share) : ctx.rules.stationedFee ?? share;
      if (fee > 0) {
        addIncome(state, fee, 'pacht');
        events.push({ type: 'stationedFee', boatId: boat.id, amount: fee });
      }
    }
  }
  visitors = Math.round(visitors * mods.visitorFactor);
  if (visitors > 0) {
    const amount = Math.round(visitors * ctx.rules.visitorSpend * (state.facilities.essen || 0) * mods.serviceIncomeFactor);
    if (amount > 0) {
      addIncome(state, amount, 'gastro');
      events.push({ type: 'visitorIncome', visitors, amount });
    }
  }
  // Hafenleitstelle (W2-18, Welle 1 buero B3): liegengebliebenes Liegegeld großer Boote (rules.office.eveningCollectSizes)
  // kassiert sie vor dem Rundgang voll, mit Nebenkosten und ohne Trinkgeld (das gibt es nur von Hand)
  const o = ctx.rules.office;
  if (state.office >= (o.eveningCollect ?? Infinity) && o.eveningCollectSizes?.length) {
    for (const boat of mooredBoats(state)) {
      if (boat.pendingFee > 0 && !boat.stationed && o.eveningCollectSizes.includes(boat.size)) {
        for (const ev of collect(state, ctx, boat.id).events) events.push({ ...ev, leitstelle: true });
      }
    }
  }
  updateAward(state, ctx, events);
  const boats = mooredBoats(state);
  for (const fn of ctx.hooks.evening) fn({ state, ctx, boats, events, addIncome: (a, quelle, detail) => addIncome(state, a, quelle, detail) });
  events.push({ type: 'evening', day: state.day });
}

/**
 * Wünsche eines liegenden Bootes für heute prüfen (beim Anlegen und an jedem Morgen). Die Versorgung
 * reicht je Tag für eine feste Zahl Boote, state.served zählt mit. Zählt für die Bewertung.
 */
function checkWishes(state, ctx, boat, mods = modifiers(state, ctx)) {
  const berth = ctx.berthById[boat.berthId];
  const served = (state.served ||= {});
  const metList = [];
  let weight = 0;
  for (const w of boat.wishes) {
    const prop = ctx.rules.berthWishes[w];
    let ok;
    if (prop) ok = berthHas(state, ctx, berth, prop);
    else if (ctx.rules.offerWishes?.[w]) ok = offerWishMet(ctx, w, mods);
    else {
      ok = (served[w] || 0) < facilityCapacity(state, ctx, w);
      if (ok) served[w] = (served[w] || 0) + 1;
    }
    if (ok) {
      metList.push(w);
      // Weiter Weg (B9): zählt für die Note nur zum Anteil, das Liegegeld bleibt voll
      const weg = walkShare(state, ctx, berth, w);
      weight += weg.share;
      if (weg.far) (boat.far ||= {})[w] = (boat.far[w] || 0) + 1;
    } else (boat.missed ||= {})[w] = (boat.missed[w] || 0) + 1; // für Gästebuch und Bewertung (ratingParts)
  }
  boat.wishesMet += weight;
  boat.wishesTotal += boat.wishes.length;
  // Was heute erfüllt ist (Signalflaggen P49: erfüllte Wünsche holt die Crew ein)
  boat.erfuellt = [...metList];
  return metList;
}

/**
 * Kassiert das Büro das Liegegeld dieser Größe beim Festmachen selbst? Kassenautomat S und M (rules.office.autoCollectAt
 * je Größe, W2-18). Ohne autoCollectAt (alte Regeln) gelten autoCollect und autoCollectSizes.
 */
export function bueroKassiert(state, ctx, size) {
  const o = ctx.rules.office;
  if (!(state.office >= o.autoCollect)) return false;
  const ab = o.autoCollectAt?.[size];
  if (ab != null) return state.office >= ab;
  return !o.autoCollectSizes || o.autoCollectSizes.includes(size);
}

/**
 * Liegegeld fällig stellen: beim Anlegen und für Bleibende jeden Morgen. Mit rules.prepay (Zahl) zahlt
 * ein Gast beim Anlegen bis zu so viele geplante Nächte auf einmal (boat.paidThrough = letzter bezahlter Tag);
 * an den Morgen danach werden nur noch die Wünsche geprüft. Bleibt er länger (Sturm), wird jede
 * weitere Nacht wieder einzeln fällig. Das Boot gilt als unbezahlt (boat.paid = false), bis
 * kassiert ist. Mit dem Kassenautomaten kassiert das Büro sofort selbst.
 * feeReady trägt amount, base (Grundpreis aller Nächte), bonus (Wunschbonus), nights.
 */
export function chargeFee(state, ctx, boat, mods, events) {
  if (boat.feeDay === state.day) return; // heute schon abgerechnet
  // Hafensignal (W2-08): liegt das Boot noch draußen, gilt es bis zum Festmachen als Bojenlieger (reedeVormerken)
  const draussen = !boat.reede && !!ctx.aufReede?.(boat);
  const vorher = draussen ? wunschStand(state, boat) : null;
  liegegeld(state, ctx, boat, mods, events);
  if (draussen) reedeVormerken(state, ctx, boat, vorher);
}

function liegegeld(state, ctx, boat, mods, events) {
  // Päckchen (P27): außen zahlt nur den Anteil rules.raft.fee
  if (isRaftBerth(boat.berthId) && ctx.rules.raft) mods = { ...mods, priceFactor: (mods.priceFactor ?? 1) * ctx.rules.raft.fee };
  // Bojenfeld (P36): an der Boje zahlt der Gast nur den Anteil feeFactor
  const fb = ctx.berthById[boat.berthId]?.feeFactor;
  if (fb != null && fb !== 1) mods = { ...mods, priceFactor: (mods.priceFactor ?? 1) * fb };
  const metList = checkWishes(state, ctx, boat, mods);
  boat.feeDay = state.day;
  if (boat.paidThrough != null && state.day <= boat.paidThrough) return; // schon im Voraus bezahlt
  if (isShortStay(boat)) {
    // Tagesliegegeld: Anteil vom Nachtpreis, mindestens 1
    const share = ctx.rules.shortStay?.fee ?? 0.5;
    const full = nightlyFee(state, ctx, boat, metList.length, mods.priceFactor);
    const base = nightlyFee(state, ctx, boat, 0, mods.priceFactor);
    const fee = Math.max(1, Math.round(full * share));
    const baseFee = Math.min(fee, Math.max(1, Math.round(base * share)));
    boat.paidThrough = state.day;
    boat.pendingFee += fee;
    boat.paid = false;
    events.push({ type: 'feeReady', boatId: boat.id, amount: fee, base: baseFee, bonus: fee - baseFee, nights: 0, kurz: true, wishesMet: metList });
    if (bueroKassiert(state, ctx, boat.size)) events.push(...collect(state, ctx, boat.id).events);
    return;
  }
  const nights = boat.paidThrough == null ? Math.max(1, Math.min(ctx.rules.prepay || 1, boat.nights || 1)) : 1;
  const perNight = nightlyFee(state, ctx, boat, metList.length, mods.priceFactor);
  const basePerNight = Math.min(perNight, nightlyFee(state, ctx, boat, 0, mods.priceFactor));
  const fee = perNight * nights;
  boat.paidThrough = state.day + nights - 1;
  boat.pendingFee += fee;
  boat.paid = false;
  events.push({ type: 'feeReady', boatId: boat.id, amount: fee, base: basePerNight * nights, bonus: (perNight - basePerNight) * nights, nights, wishesMet: metList });
  if (bueroKassiert(state, ctx, boat.size)) events.push(...collect(state, ctx, boat.id).events);
}

// Hafensignal und Reede (W2-08, docs/hafensignal.md)
//
// Ab Stufe 5 führen die Spielregeln einen Gast schon beim Zuweisen als fest, obwohl er bei rotem Signal
// noch draußen auf der Reede liegt. Mit 3D-Ansicht setzt features/hafensignal.js ctx.aufReede(boat): true,
// solange das Boot noch nicht in seiner Box liegt. Das Liegegeld bleibt wie immer beim Zuweisen fällig (die
// Box ist ihm sicher). Bewertet wird bis zum Festmachen wie ein Bojenlieger: Wünsche an den Platz (Strom)
// fehlen, an Land zählt die Versorgung wie bei jedem Gast, kein Komfort der Box (reedeBewertung); im
// Gästebuch der Grund 'reede'. Liegt das Boot in der Box, nimmt reedeFest das zurück.
// Bewusst kein "nur Bojengeld": in der Messung kam gut die Hälfte der Gäste ab Stufe 5 nie in die Box,
// die Einnahmen der Stufe 5 hätten sich halbiert (PR W2-08, Offen).

const wunschStand = (state, boat) => ({ met: boat.wishesMet || 0, total: boat.wishesTotal || 0, missed: { ...(boat.missed || {}) },
  far: { ...(boat.far || {}) }, erfuellt: boat.erfuellt, served: { ...(state.served || {}) } });

/** Stand nach dem Liegegeld (mit Box) gegen die Prüfung ohne Platz tauschen und den Unterschied merken. */
function reedeVormerken(state, ctx, boat, vorher) {
  const box = wunschStand(state, boat);
  boat.wishesMet = vorher.met;
  boat.wishesTotal = vorher.total;
  boat.missed = { ...vorher.missed };
  boat.far = { ...vorher.far };
  const platz = boat.berthId;
  boat.berthId = null;
  try { checkWishes(state, ctx, boat); } finally { boat.berthId = platz; }
  state.served = box.served;   // die Versorgung zählt den Gast nur einmal
  const delta = { met: box.met - boat.wishesMet, total: box.total - boat.wishesTotal, missed: {}, far: {} };
  for (const k of new Set([...Object.keys(box.missed), ...Object.keys(boat.missed)])) delta.missed[k] = (box.missed[k] || 0) - (boat.missed[k] || 0);
  for (const k of new Set([...Object.keys(box.far), ...Object.keys(boat.far)])) delta.far[k] = (box.far[k] || 0) - (boat.far[k] || 0);
  boat.reede = { tag: state.day, delta, erfuellt: box.erfuellt };
  boat.missed.reede = 1;
}

/** Das Boot ist in seiner Box fest (oder es gibt keine Ansicht mehr): Bewertung wie in der Box. */
export function reedeFest(state, ctx, boatId) {
  const boat = state.boats[boatId];
  if (!boat?.reede) return [];
  const d = boat.reede.delta;
  boat.wishesMet = Math.max(0, (boat.wishesMet || 0) + d.met);
  boat.wishesTotal = Math.max(0, (boat.wishesTotal || 0) + d.total);
  const plus = (o, dd) => { for (const [k, n] of Object.entries(dd)) { const v = (o[k] || 0) + n; if (v > 0) o[k] = v; else delete o[k]; } return o; };
  boat.missed = plus(boat.missed || {}, d.missed);
  boat.far = plus(boat.far || {}, d.far);
  if (boat.reede.erfuellt) boat.erfuellt = boat.reede.erfuellt;
  delete boat.missed.reede;
  delete boat.reede;
  return [];
}

/** Hook 'rating': Wer nur auf der Reede lag, bekommt den Komfort seiner Box nicht. */
export function reedeBewertung({ ctx, boat }) {
  if (!boat?.reede) return 0;
  return -(ctx.berthById[boat.berthId]?.comfort || 0) * (ctx.rules.comfortBonus ?? 1);
}

/**
 * Münze über einem Boot einstreichen. Mit { hand: true } holt der Spieler sie selbst ab (Tippen,
 * Strich): Große Boote (rules.tip.sizes) geben dann Trinkgeld (rules.tip.share des Betrags).
 * Ab der Bürostufe mit 'nebenkosten' (rules.office.extras) rechnet das Büro Strom, Wasser und
 * Duschen ab: rules.officeExtrasShare des Liegegelds kommt dazu (Ereignis collected mit extras).
 */
export function collect(state, ctx, boatId, { hand = false } = {}) {
  const boat = state.boats[boatId];
  if (!boat || boat.pendingFee <= 0) return { ok: false, events: [] };
  const t = ctx.rules.tip;
  const tip = hand && t?.sizes?.includes(boat.size) ? Math.round(boat.pendingFee * t.share) : 0;
  const extras = state.office >= (ctx.rules.office.extras ?? Infinity) ? Math.round(boat.pendingFee * (ctx.rules.officeExtrasShare || 0)) : 0;
  const amount = boat.pendingFee + tip + extras;
  boat.pendingFee = 0;
  boat.paid = true;
  addIncome(state, amount - tip - extras, 'liegegeld', 'kassiert');
  addIncome(state, tip, 'liegegeld', 'trinkgeld');
  addIncome(state, extras, 'liegegeld', 'nebenkosten');
  const ev = { type: 'collected', boatId, amount };
  if (hand) ev.hand = true;
  if (tip) ev.tip = tip;
  if (extras) ev.extras = extras;
  return { ok: true, events: [ev] };
}

/** Anteil, den der Hafenmeister für liegengebliebene Münzen abliefert (Rundgang und Nacht). */
export function roundShare(ctx) {
  return ctx.rules.roundShare ?? ctx.rules.uncollectedShare;
}

/**
 * Hafenmeister-Rundgang am Abend: Wer seine Münze liegen ließ, zahlt dem Hafenmeister. Er ist ein
 * Helfer, kein Ersatz: in die Kasse kommt nur der Anteil rules.roundShare (vier Fünftel).
 * Ohne Rundgang (keine Figuren, oder er kam nicht mehr vorbei) passiert dasselbe in der Nacht.
 * collected trägt full (was die Münze wert war) und round: true.
 */
export function collectOnRound(state, ctx, boatId, { night = false } = {}) {
  const boat = state.boats[boatId];
  if (!boat || boat.pendingFee <= 0) return { ok: false, events: [] };
  const full = boat.pendingFee;
  const amount = Math.round(full * roundShare(ctx));
  boat.pendingFee = 0;
  boat.paid = true;
  addIncome(state, amount, 'liegegeld', night ? 'nacht' : 'rundgang');
  const ev = { type: 'collected', boatId, amount, full, round: true };
  if (night) ev.night = true;
  return { ok: true, events: [ev] };
}

/**
 * Trinkgeld für einen langen Kassierstrich: ab rules.strokeTip.from Münzen in einem Zug gibt es
 * je weitere Münze den Anteil perCoin auf die eingestrichene Summe, höchstens max.
 * coins: Zahl der Münzen, sum: ihr Wert zusammen.
 */
export function strokeTip(state, ctx, coins, sum) {
  const t = ctx.rules.strokeTip;
  if (!t || coins < t.from || !(sum > 0)) return { ok: false, amount: 0, events: [] };
  const share = Math.min(t.max, t.perCoin * (coins - t.from + 1));
  const amount = Math.max(1, Math.round(sum * share));
  addIncome(state, amount, 'liegegeld', 'strichtrinkgeld');
  return { ok: true, amount, events: [{ type: 'strokeTip', amount, coins, share }] };
}

/** Alles kassieren. Ohne Hafenbüro nur mit force (Automatik, Tests). */
export function collectAll(state, ctx, force = false) {
  if (!force && state.office < ctx.rules.office.collectAllButton) return [];
  const events = [];
  for (const boat of mooredBoats(state)) events.push(...collect(state, ctx, boat.id).events);
  return events;
}
