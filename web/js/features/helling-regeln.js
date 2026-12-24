// Schiffe aus Helling (P149, Paket B aus Issue 610, docs/schiffspass.md): die Regeln ohne Browser.
//
// Ein Schiffspass (HL-…, data/helling-pass.js) kommt über den Link ?schiff=HL-… oder das Feld an der Pinnwand.
// Am nächsten Morgen wird eines der erwarteten Boote zu diesem Schiff (wie die seltenen Besucher,
// features/besucher-regeln.js): Modell je Typ (data/helling-schiffe.js), Name aus dem Pass, Heimathafen Helling,
// Anmeldung per Funk, Ehrenplatz als Wunsch, eine Nacht. Danach steht an der Pinnwand ein Gruß-Code HG-… für
// Helling. Weil es kein besonderer Besucher ist, kann es wie jeder zufriedene Gast als Stammgast wiederkommen.
//
// Grenzen: Jede Schiffsnummer zählt je Spielstand einmal, höchstens ein Schiff aus Helling am Tag, nie im
// Winter. Passt das Schiff noch an keinen Platz, wartet der Pass, bis der Hafen groß genug ist. Container und
// Gastanker laufen nie ein: sie fahren draußen vorbei und grüßen mit dem Horn. Kein Geld, kein Ruf extra: das
// Schiff nimmt den Platz eines Gasts ein, der sonst gekommen wäre, und zahlt wie er. Nicht im Kreativmodus und
// nicht im Wochenhafen (dort sollen alle dieselben Boote bekommen).
// Ein Pass mit dem Namen „Hin“ (Typ Ruderboot) gehört zu Gretes Geschichte (P148): Er holt Brief 6 vor, Hin läuft
// dort ein und macht neben der Her fest, statt als Gast in eine Box zu fahren.
//
// Spielstand: state.modules.helling = {
//   paesse: [{ nummer, typ, name, sterne, werft, bautag, anstrich, eingang (Tag), ab (frühester Tag),
//              stand: 'angemeldet'|'wartet'|'unterwegs'|'da'|'abgereist'|'vorbei'|'hin'|'pier', stufe?, boatId?,
//              pier? (Kreuzfahrt: Tag des Besuchs an der Kreuzfahrtpier),
//              tag? (Ankunftstag), anker?, gruss? }],
//   letzterTag: Tag, an dem zuletzt ein Schiff aus Helling kam
// }
// Ereignisse: 'helling' { was: 'neu'|'kommt'|'vorbei'|'gruss', nummer, name }.

import * as sim from '../sim.js';
import { passLesen, grussVon, WERFTEN } from '../data/helling-pass.js';
import { MODELL_FUER, NUR_VORBEI, MIT_KREUZFAHRT, PIER, PIER_STUFE, HEIMAT, PASS_TEXTE as T, karteZeile } from '../data/helling-schiffe.js';
import { ECONOMY } from '../data/economy.js';
import { wochenhafenVon } from '../data/wochenhafen.js';
import { EHRENPLATZ, istEhrenplatz } from './besucher-regeln.js';
import * as hinUndHer from './hin-und-her-regeln.js';
import { postState, anPinnwand } from './gaestepost.js';
import { HIN } from '../data/hin-und-her.js';

export const HP = ECONOMY.hellingPass;
const STAENDE = ['angemeldet', 'wartet', 'unterwegs', 'da', 'abgereist', 'vorbei', 'hin', 'pier'];
const istObjekt = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const ganz = (v) => (Number.isInteger(v) ? v : null);

/** Kommen in diesem Spiel Schiffe aus Helling? Nicht im Kreativmodus, nicht im Wochenhafen. */
export function aktiv(state) {
  if (!state || !HP) return false;
  if (state.modules?.kreativ?.an === true) return false;
  if (wochenhafenVon(state)) return false;
  return true;
}

/** Spielstand anlegen und Unsinn aus einem geladenen Stand entfernen (fremde Eingabe: nur Text). */
export function hellingState(state) {
  state.modules ||= {};
  let s = state.modules.helling;
  if (!istObjekt(s)) s = state.modules.helling = {};
  if (!Array.isArray(s.paesse)) s.paesse = [];
  // Dieselben Objekte behalten (Aufrufer halten Verweise), nur Kaputtes entfernen und Felder geradeziehen
  if (s.paesse.some((p) => !istObjekt(p) || !Number.isInteger(p.nummer) || typeof p.typ !== 'string' || !STAENDE.includes(p.stand))) {
    s.paesse = s.paesse.filter((p) => istObjekt(p) && Number.isInteger(p.nummer) && typeof p.typ === 'string' && STAENDE.includes(p.stand));
  }
  for (const p of s.paesse) {
    if (typeof p.name !== 'string' || !p.name || p.name.length > 24) p.name = String(p.name ?? '').slice(0, 24) || 'Ohne Namen';
    if (!Number.isInteger(p.ab)) p.ab = 0;
    if (p.eingang != null && !Number.isInteger(p.eingang)) p.eingang = null;
  }
  s.letzterTag = ganz(s.letzterTag);
  return s;
}

/** Name ist „Hin“, Typ Ruderboot, und Gretes Geschichte läuft und Hin ist noch nicht da? */
function istGretesHin(state, schiff) {
  if (schiff.typ !== 'ruderboot' || schiff.name.trim().toLowerCase() !== HIN.toLowerCase()) return false;
  return hinUndHer.aktiv(state) && hinUndHer.hhState(state).hinDa == null;
}

/** Bootsdaten des Modells für den Typ aus dem Pass (ohne id), oder null (Container, Gastanker, unbekannt). */
export function bootDaten(ctx, typ) {
  const id = MODELL_FUER[typ];
  if (!id) return null;
  const typId = id.replace(/-\d+$/, '');
  const t = ctx.typeById[typId];
  const m = t?.models?.find((x) => x.id === id);
  if (!t || !m) return null;
  return {
    typeId: t.id, modelId: m.id, name: m.name, size: t.size, kind: t.kind, fromStage: m.fromStage ?? t.minStage ?? 1,
    length: m.length, beam: m.beam, draft: m.draft, motor: !!t.motor, special: !!t.special, stationed: false,
  };
}

/** Passt das Schiff in diesem Hafen an einen Platz (frei oder belegt)? */
export function passtJetzt(state, ctx, daten) {
  return !!daten && state.stage >= daten.fromStage && sim.couldEverFit(state, ctx, daten);
}

/**
 * Ab welcher Stufe passt das Schiff? Die erste Stufe ab der Modellstufe, in der es einen Platz der Karte gibt,
 * an den es passt (gekaufte Ausbauten außer Acht). Nur für den Satz an der Pinnwand.
 */
export function abStufe(state, ctx, daten) {
  const max = Math.max(9, state.stage || 1);
  for (let s = Math.max(daten.fromStage, (state.stage || 1) + 1); s <= max; s++) {
    if (ctx.berths.some((b) => (b.stages ? b.stages.includes(s) : b.stage <= s) && sim.fits(daten, b, ctx.rules, s))) return s;
  }
  return max;
}

/**
 * Pass einreichen (Feld an der Pinnwand oder ?schiff=). Gibt { ok, text, pass? } zurück; text ist ein Satz für
 * den Spieler. Merkt den Pass, schreibt eine Karte an die Pinnwand und sagt Gretes Geschichte Bescheid.
 */
export function einreichen(state, ctx, eingabe) {
  if (!aktiv(state)) return { ok: false, text: T.kreativ };
  const r = passLesen(eingabe);
  if (!r.ok) return { ok: false, text: r.text };
  const schiff = r.schiff;
  const s = hellingState(state);
  const alt = s.paesse.find((p) => p.nummer === schiff.nummer);
  if (alt) return { ok: false, text: T.schonDa(alt.name), pass: alt };
  const pass = { ...schiff, eingang: state.day, ab: state.day + 1, stand: 'angemeldet' };
  if (NUR_VORBEI.includes(schiff.typ)) pass.stand = 'vorbei';
  else if (istGretesHin(state, schiff)) pass.stand = 'hin';
  else if (MIT_KREUZFAHRT.includes(schiff.typ)) Object.assign(pass, { stand: 'wartet', stufe: PIER_STUFE });
  else {
    const daten = bootDaten(ctx, schiff.typ);
    if (!daten) return { ok: false, text: passLesen('').text };
    if (!passtJetzt(state, ctx, daten)) Object.assign(pass, { stand: 'wartet', stufe: abStufe(state, ctx, daten) });
  }
  s.paesse.push(pass);
  hinUndHer.passGekommen(state, { name: schiff.name });
  karte(state, pass);
  return { ok: true, text: passText(pass, state, ctx), pass };
}

/** Karte des Passes an der Pinnwand (Kartenart 'helling'); der Text kommt aus dem Pass (passText). */
function karte(state, pass) {
  const p = postState(state);
  if (p.karten.some((k) => k.art === 'helling' && k.nummer === pass.nummer)) return;
  anPinnwand(p, { id: `helling-${pass.nummer}`, art: 'helling', nummer: pass.nummer, bootsname: pass.name, heimathafen: HEIMAT, geschrieben: state.day, ankunft: state.day, gelesen: false, stand: 'brief' });
}

/** Der Pass zu einer Karte an der Pinnwand. */
export function passZu(state, karte) {
  return hellingState(state).paesse.find((p) => p.nummer === karte?.nummer) ?? null;
}

/** Satz zum Stand eines Passes (Pinnwand, Feld). */
export function passText(pass, state = null, ctx = null) {
  switch (pass.stand) {
    case 'angemeldet': return state && ctx && sim.season(state, ctx).winter ? T.wartetWinter(pass.name) : T.angemeldet(pass.name);
    case 'wartet': return MIT_KREUZFAHRT.includes(pass.typ) ? T.wartetPier(pass.name) : T.wartet(pass.name, pass.stufe ?? '?');
    case 'pier': return T.pier(pass.name, Math.max(0, (pass.pier ?? 0) - (state?.day ?? pass.pier ?? 0)));
    case 'unterwegs': return T.unterwegs(pass.name);
    case 'da': return T.da(pass.name);
    case 'abgereist': return T.abgereist(pass.name);
    case 'vorbei': return pass.tag != null ? T.vorbeiGewesen(pass.name) : T.vorbei(pass.name);
    case 'hin': return pass.gruss ? T.hinDa : T.hin;
    default: return '';
  }
}

/** Zeile auf der Bootskarte: „Gebaut in Helling, Bootsschuppen am See, 5 Sterne“ */
export function werftVon(pass) {
  return WERFTEN[pass?.werft] ?? WERFTEN[1];
}

/** Welches erwartete Boot wird zum Schiff? Ein normales Boot (kein Stammgast, keine Flottille, kein Besuch). */
function waehleBoot(list) {
  const ok = list.filter((b) => !b.stationed && !b.flotte && !b.stammId && !b.funk && !b.besucher && !b.selten && !b.havarie && !b.freundVon && !b.angekuendigt && !b.helling);
  if (!ok.length) return null;
  // Das Boot, das am nächsten an der Mitte des Ankunftsfensters ankommt (fest, kein Zufall)
  return ok[Math.min(ok.length - 1, Math.floor(ok.length / 2))];
}

/** Ein erwartetes Boot wird zum Schiff aus dem Pass. */
export function verwandle(state, ctx, boot, pass, daten) {
  for (const k of ['story', 'stay', 'arrivalWish', 'tripPlan', 'stammId', 'stamm', 'lieblingsplatz', 'selten', 'gewachsen', 'paeckchen', 'dienste', 'kurz']) delete boot[k];
  const { fromStage, ...felder } = daten;
  const ehren = sim.availableBerths(state, ctx).some((b) => istEhrenplatz(b) && sim.fits(felder, b, ctx.rules, state.stage));
  Object.assign(boot, felder, {
    // Ehrenplatz wie bei den seltenen Besuchern, wenn der Hafen einen hat, an den das Schiff passt
    wishes: ehren ? [EHRENPLATZ] : [],
    nights: HP.naechte,
    bootsname: pass.name,
    heimathafen: HEIMAT,
    besuche: 1,
    helling: pass.nummer,
    hellingZeile: karteZeile(werftVon(pass), pass.sterne),
    funk: { platz: null },
  });
  pass.stand = 'unterwegs';
  pass.boatId = boot.id;
  pass.tag = state.day;
}

/**
 * Hook 'arrivals' (morgens): höchstens ein Schiff aus Helling am Tag, nie im Winter, nie am letzten Saisontag.
 * Wartende Pässe prüfen, ob der Hafen jetzt groß genug ist.
 */
export function ankunftsHook({ state, ctx, list }) {
  if (!aktiv(state)) return;
  const s = hellingState(state);
  if (!s.paesse.length) return;
  const sea = sim.season(state, ctx);
  kreuzfahrten(state, ctx, s);
  for (const p of s.paesse) {
    if (p.stand !== 'wartet' || MIT_KREUZFAHRT.includes(p.typ)) continue;
    const d = bootDaten(ctx, p.typ);
    if (passtJetzt(state, ctx, d)) p.stand = 'angemeldet';
    else if (d) p.stufe = abStufe(state, ctx, d);
  }
  // Vorbeifahrt: zählt nicht als Schiff des Tages (läuft nicht ein), nur am Morgen nach dem Pass
  for (const p of s.paesse) {
    if (p.stand === 'vorbei' && p.tag == null && state.day >= p.ab) {
      p.tag = state.day;
      p.gruss = grussVon({ nummer: p.nummer, anker: sim.reputation(state, ctx.rules) || 3, stufe: state.stage });
    }
  }
  if (sea.winter || sea.day >= ctx.rules.seasonDays) return;
  if (s.letzterTag === state.day) return;
  const p = s.paesse.find((x) => x.stand === 'angemeldet' && state.day >= x.ab);
  if (!p) return;
  const d = bootDaten(ctx, p.typ);
  if (!passtJetzt(state, ctx, d)) { p.stand = 'wartet'; p.stufe = abStufe(state, ctx, d); return; }
  const boot = waehleBoot(list);
  if (!boot) return;     // heute kommt keiner: morgen wieder
  verwandle(state, ctx, boot, p, d);
  s.letzterTag = state.day;
}

/**
 * Expeditions- und Kreuzfahrtschiffe (morgens): Steht die Kreuzfahrtpier, kommt das Schiff mit dem nächsten
 * regelmäßigen Besuch (state.modules.services.besuche). Kein Besuch mehr als ohne Pass, nur der Name ist neu.
 */
function kreuzfahrten(state, ctx, s) {
  const z = state.modules?.services;
  const naechster = z?.gebaut?.[PIER] ? z.besuche?.[PIER] : null;
  for (const p of s.paesse) {
    if (!MIT_KREUZFAHRT.includes(p.typ)) continue;
    if (p.stand === 'wartet' && Number.isInteger(naechster)) {
      // Nur ein Schiff je Besuch: der Tag ist schon an ein anderes Schiff aus Helling vergeben?
      if (s.paesse.some((x) => x !== p && x.stand === 'pier' && x.pier === naechster)) continue;
      Object.assign(p, { stand: 'pier', pier: Math.max(naechster, p.ab) });
    }
    if (p.stand === 'pier' && state.day >= p.pier) {
      // Der Besuch liegt heute an der Pier (oder wurde verschoben: dann der neue Tag)
      if (Number.isInteger(naechster) && naechster > p.pier && state.day < naechster) { p.pier = naechster; continue; }
      Object.assign(p, { stand: 'da', tag: state.day });
      s.letzterTag = state.day;
    }
  }
}

/** Hook 'night': Abreise mit Bewertung (Gruß-Code), verpasst (abgewiesen) heißt: morgen wieder anmelden. */
export function nachtHook({ state, ctx, events }) {
  if (!aktiv(state)) return;
  const s = hellingState(state);
  if (!s.paesse.length) return;
  for (const p of s.paesse) {
    if (p.stand === 'hin') {
      const h = hinUndHer.hhState(state);
      if (h.hinDa != null && !p.gruss) p.gruss = grussVon({ nummer: p.nummer, anker: sim.reputation(state, ctx.rules) || 3, stufe: state.stage });
      continue;
    }
    if (p.stand === 'da' && MIT_KREUZFAHRT.includes(p.typ)) {
      p.stand = 'abgereist';
      p.anker = Math.round((sim.reputation(state, ctx.rules) || 3) * 10) / 10;
      p.gruss = grussVon({ nummer: p.nummer, anker: p.anker, stufe: state.stage });
      continue;
    }
    if (p.stand !== 'unterwegs' && p.stand !== 'da') continue;
    const weg = events.find((e) => e.type === 'departed' && e.boatId === p.boatId);
    if (weg) {
      p.stand = 'abgereist';
      p.anker = Math.round(weg.rating * 10) / 10;
      p.gruss = grussVon({ nummer: p.nummer, anker: weg.rating, stufe: state.stage });
      continue;
    }
    const b = state.boats[p.boatId];
    if (b?.status === 'moored') { p.stand = 'da'; continue; }
    if (b || state.upcoming.some((x) => x.id === p.boatId)) continue;
    // Weder da noch erwartet noch abgereist: abgewiesen oder weggefahren. Neuer Versuch übermorgen
    Object.assign(p, { stand: 'angemeldet', ab: state.day + 2 });
    delete p.boatId;
  }
}

export function haengeEin(addHook) {
  const ab = [addHook('arrivals', ankunftsHook), addHook('night', nachtHook)];
  return () => ab.forEach((f) => f?.());
}
