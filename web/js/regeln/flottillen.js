// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Flottillen (P32, docs/flottillen.md): Gruppen im Konvoi an einem Steg.
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { FLOTTILLEN_ARTEN, FLOTTILLEN_NAMEN } from '../data/flottillen.js';
import { liegeGeometrie } from '../data/liegelage.js';
import { eligibleTypes, rollWishes, makeBoat, dropStayWishes, turnAway } from './ankuenfte.js';
import { hash01, reservableBerths, dropReservation } from './funk-anmeldung.js';
import { range } from './hilfen.js';
import { availableBerths, fits, couldEverFit, isFree, hookWhyNotFit, berthScore } from './liegeplaetze.js';
import { modifiers } from './modifikatoren.js';
import { isRaftBerth, raftInner } from './paeckchen.js';

// Flottillen (P32, docs/flottillen.md)
//
// An manchen Tagen (rules.flotilla.share je Stufe) kommen drei bis fünf Boote einer Art zusammen
// (Feld group der Bootsdaten): ein Segelverein, eine Charterflotte, ein Klassikertreffen. Sie fahren im
// Konvoi ein (rules.flotilla.gap Sekunden Abstand, gleiche Herkunft) und wollen am selben Steg liegen.
// Liegen alle an einem Steg, gibt jede Crew rules.flotilla.together Anker mehr; wird die Gruppe aufgeteilt
// oder ein Boot weggeschickt, rules.flotilla.apart weniger. Die Flottille ersetzt Boote des Tages (es kommen
// nicht mehr Gäste), Art, Größe, Modelle und Maße kommen aus Seed und Tag (verbraucht keinen Spielzufall).
// Jedes Boot trägt boat.flotte = { id, name, n, nr, art, palette } (id = Boot-id des ersten Boots), daraus
// ergibt sich alles andere; der Spielstand braucht kein eigenes Feld.

const FLOTTE_SCORE = 5000;

const FLOTTE_NAH = 900;

/** Steg eines Platzes: Feld jetty, sonst die Buchstaben vor der Nummer ('C12' -> 'C'). */
export function jettyOf(berth) {
  if (!berth) return null;
  return berth.jetty ?? String(berth.raft ?? berth.id).match(/^[A-Za-z]+/)?.[0] ?? String(berth.id);
}

/** Folge fester Zahlen aus Seed, Tag und Salz (wie hash01, verbraucht keinen Spielzufall). */
function hashFolge(state, salt) {
  let i = 0;
  return () => hash01(state, salt + 131 * i++);
}

/** Bootsarten, die heute als Flottille kommen können (group bis mindestens 3, Texte in data/flottillen.js). */
export function flotillaTypes(state, ctx, mods = modifiers(state, ctx)) {
  return eligibleTypes(state, ctx, mods).filter((t) => FLOTTILLEN_ARTEN[t.id] && range(t.group ?? 1)[1] >= 3 && !t.special);
}

/** Wie viele gebaute Plätze je Steg ein Boot dieser Maße nehmen kann (frei oder belegt). */
function jettyCapacity(state, ctx, probe) {
  const out = new Map();
  for (const b of availableBerths(state, ctx)) {
    if (b.reserved || !fits(probe, b, ctx.rules, state.stage)) continue;
    const j = jettyOf(b);
    out.set(j, (out.get(j) || 0) + 1);
  }
  return out;
}

/** Morgens: Flottille des Tages auswürfeln (oder null). Boote ohne id, sortiert nach Platz im Konvoi. */
export function planFlotilla(state, ctx, mods, winter) {
  const f = ctx.rules.flotilla;
  if (!f || winter || state.stage < f.fromStage) return null;
  const stufen = Object.keys(f.share).map(Number);
  const share = f.share[state.stage] ?? f.share[Math.max(...stufen)] ?? 0;
  if (!(hash01(state, 21) < share)) return null;
  const rnd = hashFolge(state, 300);
  const mix = ctx.rules.sizeMix[state.stage] || {};
  let types = flotillaTypes(state, ctx, mods).filter((t) => (mix[t.size] ?? 0) > 0);
  const zahl = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  const masz = (lo, hi) => Math.round((lo + rnd() * (hi - lo)) * 10) / 10;
  while (types.length) {
    const gewicht = types.map((t) => (t.weight || 1) * (mix[t.size] ?? 0));
    let r = rnd() * gewicht.reduce((a, b) => a + b, 0);
    let i = 0;
    while (i < types.length - 1 && (r -= gewicht[i]) >= 0) i++;
    const type = types[i];
    types = types.filter((t) => t !== type);
    const [gMin, gMax] = range(type.group);
    // Mittleres Boot der Art: an so viele Plätze eines Stegs muss die Gruppe passen
    const probe = { size: type.size, length: (type.length[0] + type.length[1]) / 2, beam: (type.beam[0] + type.beam[1]) / 2, draft: (type.draft[0] + type.draft[1]) / 2 };
    const platz = Math.max(0, ...jettyCapacity(state, ctx, probe).values());
    const n = Math.min(zahl(gMin, gMax), platz);
    if (n < Math.max(3, gMin)) continue;
    const art = FLOTTILLEN_ARTEN[type.id];
    const selten = new Set(ctx.rules.reputationDraw?.rare ?? []);
    const models = type.models.filter((m) => (m.minStage ?? type.minStage) <= state.stage && !selten.has(m.id));
    const fest = art.gleichesModell && models.length ? models[Math.floor(rnd() * models.length)] : null;
    const [nMin, nMax] = range(type.nights ?? ctx.rules.nightsBySize?.[type.size] ?? ctx.rules.nights);
    const nights = Math.max(1, zahl(nMin, nMax));
    const wishes = rollWishes(state, ctx, type, rnd);
    const name = FLOTTILLEN_NAMEN[Math.floor(hash01(state, 23) * FLOTTILLEN_NAMEN.length)];
    const palette = Math.floor(hash01(state, 24) * 4);
    const boote = [];
    for (let k = 0; k < n; k++) {
      let boat = null;
      for (let versuch = 0; versuch < 8; versuch++) {
        const model = fest ?? (models.length ? models[Math.floor(rnd() * models.length)] : null);
        const dim = (key) => (model && model[key] != null ? model[key] : masz(...type[key]));
        boat = makeBoat({
          typeId: type.id, modelId: model ? model.id : null, name: model ? model.name : type.name,
          size: type.size, kind: type.kind, length: dim('length'), beam: dim('beam'), draft: dim('draft'),
          motor: type.motor, special: false, dayVisitors: type.dayVisitors, wishes: [...wishes], nights,
          flotte: { id: null, name, n, nr: k, art: type.id, palette },
        });
        if (couldEverFit(state, ctx, boat)) break;
        boat = null;
      }
      if (boat) { dropStayWishes(ctx, boat); boote.push(boat); }
    }
    if (boote.length < 3) continue;
    for (const b of boote) b.flotte.n = boote.length;
    return boote;
  }
  return null;
}

/**
 * Nach dem Verteilen der Ankunftszeiten: Hinter dem ersten Boot der Flottille kommen die übrigen im
 * Konvoi (rules.flotilla.gap), alle Boote danach rücken um die Länge des Konvois nach hinten (so bleibt
 * zu allen anderen der Mindestabstand). Module, die danach Zeiten tauschen, lassen Flottillen aus.
 */
export function expandFlotilla(state, ctx, list, flotte) {
  const f = ctx.rules.flotilla;
  const spitze = flotte[0];
  if (!list.includes(spitze)) return;
  const t0 = spitze.arriveAt;
  const konvoi = (flotte.length - 1) * f.gap;
  for (const b of list) if (b !== spitze && b.arriveAt > t0) b.arriveAt = Math.round((b.arriveAt + konvoi) * 10) / 10;
  flotte.forEach((b, i) => {
    b.arriveAt = Math.round((t0 + i * f.gap) * 10) / 10;
    if (i > 0) list.push(b);
  });
  list.sort((a, b) => a.arriveAt - b.arriveAt || (a.flotte?.nr ?? 0) - (b.flotte?.nr ?? 0));
}

/** Alle Boote einer Flottille, die heute erwartet werden oder da sind (wartend oder liegend). */
export function flotillaMembers(state, flotteId) {
  const out = (state.upcoming || []).filter((b) => b?.flotte?.id === flotteId);
  for (const b of Object.values(state.boats || {})) if (b?.flotte?.id === flotteId) out.push(b);
  return out.sort((a, b) => a.flotte.nr - b.flotte.nr);
}

/** Flottillen des Tages (Ids der Gruppen, die erwartet werden oder da sind). */
export function flotillaIds(state) {
  const ids = new Set();
  for (const b of state.upcoming || []) if (b?.flotte) ids.add(b.flotte.id);
  for (const b of Object.values(state.boats || {})) if (b?.flotte) ids.add(b.flotte.id);
  return [...ids];
}

/**
 * Lage einer Flottille: wie viele da sind, liegen, warten, an welchen Stegen.
 * together: true (alle n liegen an einem Steg), false (aufgeteilt oder ein Boot weggeschickt),
 * null (noch offen, nicht alle liegen).
 */
export function flotillaState(state, ctx, flotteId) {
  const alle = flotillaMembers(state, flotteId);
  if (!alle.length) return null;
  const ref = alle[0].flotte;
  const stege = {};
  let liegen = 0, warten = 0, erwartet = 0;
  for (const b of alle) {
    if (b.status === 'moored') {
      liegen++;
      const j = jettyOf(ctx.berthById[b.berthId]);
      stege[j] = (stege[j] || 0) + 1;
    } else if (b.status === 'waiting') warten++;
    else erwartet++;
  }
  const zerrissen = alle.some((b) => b.flotte.zerrissen);
  const namen = Object.keys(stege);
  const together = zerrissen || namen.length > 1 ? false : liegen === ref.n ? true : null;
  return { id: flotteId, name: ref.name, art: ref.art, n: ref.n, da: alle.length, liegen, warten, erwartet, stege, steg: namen.length === 1 ? namen[0] : null, together, zerrissen };
}

/** Ein Boot der Flottille fährt ohne Platz: die Gruppe ist auseinander (die anderen merken es sich). */
export function breakFlotilla(state, boat, events) {
  if (!boat?.flotte) return;
  const rest = flotillaMembers(state, boat.flotte.id).filter((b) => b !== boat && b.id !== boat.id);
  for (const b of rest) b.flotte.zerrissen = true;
  if (rest.length && !boat.flotte.gemeldet) {
    for (const b of rest) b.flotte.gemeldet = true;
    events.push({ type: 'flotillaSplit', flotte: boat.flotte.id, name: boat.flotte.name, boatId: boat.id, zerrissen: true, stege: {} });
  }
}

/** Nachts vor der Abreise: jede Crew einer Flottille merkt sich, ob die Gruppe zusammen liegt. */
export function rateFlotillas(state, ctx) {
  for (const id of flotillaIds(state)) {
    const st = flotillaState(state, ctx, id);
    if (!st) continue;
    // Noch nicht alle da oder fest: wer jetzt liegt, liegt nicht mit der ganzen Gruppe zusammen.
    // Sind die übrigen schon abgereist (Päckchen: höchstens eine Nacht), bleibt die Wertung von vorher.
    const wert = st.together ?? (st.warten + st.erwartet > 0 ? false : null);
    if (wert == null) continue;
    for (const b of flotillaMembers(state, id)) if (b.status === 'moored') b.flotte.zusammen = wert;
  }
}

/** Freie Plätze je Steg, die dieses Boot jetzt nehmen könnte (ohne Platzwahl, keine Rekursion). */
// klasse: nur Plätze der Größenklasse des Boots zählen (Stege, die für diese Boote gebaut sind)
function freeByJetty(state, ctx, boat, klasse = false) {
  const out = new Map();
  for (const b of availableBerths(state, ctx)) {
    if (klasse && b.size !== boat.size) continue;
    if (!isFree(state, b.id) || !fits(boat, b, ctx.rules, state.stage) || hookWhyNotFit(state, ctx, boat, b)) continue;
    const j = jettyOf(b);
    out.set(j, (out.get(j) || 0) + 1);
  }
  return out;
}

/**
 * Stege, an denen ein Boot der Flottille liegen möchte: der Steg, an dem schon andere aus der Gruppe
 * liegen (bei mehreren der mit den meisten); liegt noch keins, alle Stege mit genug freien Plätzen für
 * alle, die noch keinen haben (sonst der mit den meisten). Leere Menge, wenn nichts passt; null ohne Flottille.
 */
export function flotillaTargets(state, ctx, boat) {
  if (!boat?.flotte) return null;
  const alle = flotillaMembers(state, boat.flotte.id);
  const key = `${boat.id}|${state.day}|${state.clock}|${state.stage}|${Object.keys(state.berths).length}|${alle.map((b) => `${b.status}${b.berthId ?? ''}${b.funk?.platz ?? ''}`).join(',')}`;
  const cache = ctx.flotteCache ?? (ctx.flotteCache = new Map());
  if (cache.has(key)) return cache.get(key);
  const stege = new Map();
  for (const b of alle) {
    if (b === boat || b.id === boat.id || b.status !== 'moored') continue;
    const j = jettyOf(ctx.berthById[b.berthId]);
    stege.set(j, (stege.get(j) || 0) + 1);
  }
  let out;
  if (stege.size) {
    const best = Math.max(...stege.values());
    out = new Set([...stege].filter(([, n]) => n === best).map(([j]) => j));
  } else {
    const { genug, frei } = flotillaRoom(state, ctx, boat, alle);
    const best = Math.max(0, ...frei.values());
    out = new Set(genug.length ? genug : best > 0 ? [...frei].filter(([, n]) => n === best).map(([j]) => j) : []);
  }
  if (cache.size > 200) cache.clear();
  cache.set(key, out);
  return out;
}

/**
 * Stege, an denen gerade alle Boote der Flottille Platz hätten, die noch keine Box haben (genug), und die
 * freien Plätze je Steg für dieses Boot (frei). Am liebsten Stege ihrer Größe (Kajütboote an den M-Steg,
 * nicht in die großen Boxen).
 */
function flotillaRoom(state, ctx, boat, alle = flotillaMembers(state, boat.flotte.id)) {
  const offen = alle.filter((b) => b.status !== 'moored' || b.id === boat.id).length;
  const passend = freeByJetty(state, ctx, boat, true);
  const frei = freeByJetty(state, ctx, boat);
  const genugPassend = [...passend].filter(([, n]) => n >= offen).map(([j]) => j);
  const genug = genugPassend.length ? genugPassend : [...frei].filter(([, n]) => n >= offen).map(([j]) => j);
  return { genug, frei };
}

/**
 * Fährt dieses Boot der Flottille jetzt von selbst ein? Liegt schon eins aus der Gruppe, ja (es sucht
 * den Steg der Gruppe). Liegt noch keins, nur wenn ein Steg Platz für alle hat: eine Flottille teilt sich
 * nicht von selbst auf. Sonst wartet sie an der Boje auf den Spieler (Umlegen, Boxen von Hand) und
 * fährt, wenn die Geduld zu Ende ist, als Ganzes weiter (turnAway).
 */
export function flotillaMayEnter(state, ctx, boat) {
  if (!boat?.flotte || !ctx.rules.flotilla) return true;
  const alle = flotillaMembers(state, boat.flotte.id);
  if (alle.some((b) => b.status === 'moored')) return true;
  return flotillaRoom(state, ctx, boat, alle).genug.length > 0;
}

/**
 * Plätze, die eine Flottille gerade braucht: Liegt ein Teil der Gruppe schon an einem Steg und kommen
 * die übrigen noch (an der Boje oder unterwegs), hält die Crew die passenden freien Boxen daneben für
 * ihre Freunde frei ("da kommt noch wer"), solange dort nicht mehr frei ist, als die Gruppe braucht.
 * Map Steg -> { boote: Boote ohne Box, flotte: id }. Je Spielstand und Uhrzeit nur einmal gerechnet.
 */
function flotillaHolds(state, ctx) {
  const key = `${state.day}|${state.clock}|${state.stage}|${Object.keys(state.berths).length}|${Object.keys(state.leaving || {}).length}|${state.queue.length}|${state.upcoming?.length ?? 0}`;
  const cache = ctx.flotteHold ?? (ctx.flotteHold = new WeakMap());
  const alt = cache.get(state);
  if (alt?.key === key) return alt.out;
  const out = new Map();
  for (const id of flotillaIds(state)) {
    const alle = flotillaMembers(state, id);
    const fest = alle.filter((b) => b.status === 'moored');
    const offen = alle.filter((b) => b.status !== 'moored' && !b.funk?.platz);
    if (!fest.length || !offen.length || alle.some((b) => b.flotte.zerrissen)) continue;
    const stege = new Map();
    for (const b of fest) { const j = jettyOf(ctx.berthById[b.berthId]); stege.set(j, (stege.get(j) || 0) + 1); }
    const j = [...stege].sort((a, b) => b[1] - a[1])[0][0];
    const frei = freeByJetty(state, ctx, offen[0]).get(j) || 0;
    if (frei > 0 && frei <= offen.length) out.set(j, { boote: offen, flotte: id });
  }
  cache.set(state, { key, out });
  return out;
}

/** Abzug für fremde Boote an Boxen, die eine Flottille gerade für ihre übrigen Boote frei hält. */
export function flotillaHoldScore(state, ctx, boat, berth) {
  if (!ctx.rules.flotilla || !berth || isRaftBerth(berth.id)) return 0;
  const h = flotillaHolds(state, ctx).get(jettyOf(berth));
  if (!h || boat?.flotte?.id === h.flotte) return 0;
  return h.boote.some((b) => fits(b, berth, ctx.rules, state.stage)) ? FLOTTE_SCORE : 0;
}

/** Vorliebe bei der Platzwahl (Selbst-Einfahren, Vorschlag des Büros): Steg der Gruppe zuerst. */
export function flotillaScore(state, ctx, boat, berth) {
  if (!boat?.flotte || !ctx.rules.flotilla) return 0;
  const ziel = flotillaTargets(state, ctx, boat);
  if (!ziel?.has(jettyOf(berth))) return 0;
  return FLOTTE_SCORE + flotillaNear(state, ctx, boat, berth);
}

/** Nebeneinander: Bonus bis FLOTTE_NAH für Plätze dicht an einem schon liegenden Boot der Gruppe. */
function flotillaNear(state, ctx, boat, berth) {
  let geo;
  try { geo = liegeGeometrie(ctx.harbor, state.stage); } catch { return 0; }
  const ich = geo?.get(raftInner(berth.id) ?? berth.id);
  if (!ich) return 0;
  let d = Infinity;
  for (const b of flotillaMembers(state, boat.flotte.id)) {
    if (b.id === boat.id || b.status !== 'moored') continue;
    const g = geo.get(raftInner(b.berthId) ?? b.berthId);
    if (g) d = Math.min(d, Math.hypot(g.c[0] - ich.c[0], g.c[1] - ich.c[1]));
  }
  return Number.isFinite(d) ? Math.round(FLOTTE_NAH * 8 / (8 + d)) : 0;
}

/** Erwartete Wertung, wenn dieses Boot an diesen Platz kommt (für das Schild beim Einrasten). */
export function flotillaExpect(state, ctx, boat, berth) {
  const st = flotillaState(state, ctx, boat.flotte.id);
  if (!st) return null;
  const j = jettyOf(berth);
  let andere = 0, fremd = 0;
  for (const b of flotillaMembers(state, boat.flotte.id)) {
    if (b.id === boat.id || b.status !== 'moored') continue;
    if (jettyOf(ctx.berthById[b.berthId]) === j) andere++;
    else fremd++;
  }
  return { zusammen: !st.zerrissen && fremd === 0, steg: j, dort: andere, woanders: fremd, n: st.n, name: st.name };
}

/** Flottille per Funk angemeldet (alle Boote haben boat.funk). */
export function announceFlotilla(state, ctx, events) {
  const boote = state.upcoming.filter((b) => b.flotte && !b.funk && !b.stationed);
  if (!boote.length) return;
  for (const b of boote) b.funk = { platz: null };
  events.push({ type: 'announced', boatIds: boote.map((b) => b.id), flotte: boote[0].flotte.id });
}

/**
 * Stege, an denen man der angemeldeten Flottille alle Boxen frei halten kann, der beste zuerst:
 * [{ jetty, plaetze: { bootId: platzId } }]. Die eigenen Reservierungen der Gruppe zählen dabei nicht.
 */
export function flotillaReservable(state, ctx, flotteId) {
  const boote = flotillaMembers(state, flotteId).filter((b) => b.funk && (b.status === 'expected' || b.status === 'waiting'));
  if (!boote.length) return [];
  const alt = boote.map((b) => b.funk.platz);
  for (const b of boote) b.funk.platz = null;
  try {
    // Größte zuerst, damit die kleinen nicht die großen Boxen nehmen
    const order = [...boote].sort((a, b) => b.length - a.length || b.beam - a.beam || a.flotte.nr - b.flotte.nr);
    const frei = new Map(order.map((b) => [b.id, reservableBerths(state, ctx, b.id)]));
    const stege = new Set(availableBerths(state, ctx).map(jettyOf));
    const out = [];
    for (const j of stege) {
      const plaetze = {};
      const vergeben = new Set();
      let wert = 0;
      let ok = true;
      for (const b of order) {
        const p = frei.get(b.id).find((id) => !vergeben.has(id) && jettyOf(ctx.berthById[id]) === j);
        if (!p) { ok = false; break; }
        plaetze[b.id] = p;
        vergeben.add(p);
        wert += berthScore(state, ctx, b, ctx.berthById[p]);
      }
      if (ok) out.push({ jetty: j, plaetze, wert });
    }
    return out.sort((a, b) => b.wert - a.wert || String(a.jetty).localeCompare(String(b.jetty))).map(({ jetty, plaetze }) => ({ jetty, plaetze }));
  } finally {
    boote.forEach((b, i) => { b.funk.platz = alt[i]; });
  }
}

/** Der ganzen Flottille Boxen an einem Steg frei halten (ohne jetty: am besten Steg). */
export function reserveFlotilla(state, ctx, flotteId, jetty = null) {
  const events = [];
  const wahl = flotillaReservable(state, ctx, flotteId);
  const o = jetty != null ? wahl.find((w) => w.jetty === jetty) : wahl[0];
  if (!o) return { ok: false, reason: jetty != null ? 'notReservable' : 'noFreeBerth', events };
  for (const b of flotillaMembers(state, flotteId)) {
    const ziel = o.plaetze[b.id];
    if (!ziel || !b.funk) continue;
    if (b.funk.platz === ziel) continue;
    if (b.funk.platz) events.push({ type: 'reservationReleased', boatId: b.id, berthId: b.funk.platz, reason: 'moved' });
    b.funk.platz = ziel;
    events.push({ type: 'reserved', boatId: b.id, berthId: ziel, flotte: flotteId });
  }
  events.push({ type: 'flotillaReserved', flotte: flotteId, jetty: o.jetty, berthIds: Object.values(o.plaetze) });
  return { ok: true, jetty: o.jetty, berthIds: Object.values(o.plaetze), events };
}

/** Frei gehaltene Boxen der ganzen Flottille wieder freigeben. */
export function releaseFlotilla(state, ctx, flotteId) {
  const events = [];
  for (const b of flotillaMembers(state, flotteId)) {
    if (b.funk?.platz && (b.status === 'expected' || b.status === 'waiting')) dropReservation(b, events, 'released');
  }
  return { ok: events.length > 0, events };
}

/**
 * Nach dem Festmachen oder Umlegen eines Boots der Flottille: liegen alle zusammen, 'flotillaComplete';
 * ist die Gruppe zum ersten Mal aufgeteilt, einmal 'flotillaSplit' (für Oberfläche und Logbuch).
 */
export function flotillaMoored(state, ctx, boat, events) {
  if (!boat?.flotte) return;
  const st = flotillaState(state, ctx, boat.flotte.id);
  if (!st) return;
  if (st.together === true) {
    events.push({ type: 'flotillaComplete', flotte: st.id, name: st.name, n: st.n, jetty: st.steg, boatId: boat.id });
  } else if (st.together === false && !boat.flotte.gemeldet) {
    for (const b of flotillaMembers(state, st.id)) b.flotte.gemeldet = true;
    events.push({ type: 'flotillaSplit', flotte: st.id, name: st.name, boatId: boat.id, stege: { ...st.stege }, zerrissen: st.zerrissen });
  }
}

/** Die übrigen Boote der Flottille fahren mit weiter (wartende an der Boje, angekündigte kommen nicht mehr). */
export function flotillaGoesOn(state, ctx, boat, events, why) {
  const fid = boat.flotte.id;
  const rest = flotillaMembers(state, fid);
  state.upcoming = state.upcoming.filter((b) => b?.flotte?.id !== fid);
  for (const b of rest) if (state.boats[b.id] && b.status === 'waiting') turnAway(state, ctx, b, events, why, false);
  events.push({ type: 'flotillaLeft', flotte: fid, name: boat.flotte.name, n: boat.flotte.n, reason: why, boatId: boat.id });
}
