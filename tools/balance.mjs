#!/usr/bin/env node
// Hafenmeister: Balancing ohne Grafik.
//
// Spielt die echten Spielregeln (web/js/sim.js) mit den Zahlen aus web/js/data/economy.js und den
// Liegeplätzen aus web/js/data/harbor.js viele Male durch und meldet, wie lange jede
// Ausbaustufe dauert. Drei Spielertypen: "geschickt" (kauft sofort das Sinnvollste),
// "gemütlich" (schaut nur jeden zweiten Tag in den Bauplan, lässt Käufe aus, weist Boote
// nicht immer optimal zu) und zum Vergleich "untätig" (tut nichts, 30 Tage).
//
// Aufruf (aus dem Repo-Hauptordner):
//   node tools/balance.mjs                 Bericht, 60 Durchläufe je Spielertyp
//   node tools/balance.mjs --laeufe 200    mehr Durchläufe
//   node tools/balance.mjs --pruefen       nur Daten prüfen (Exit-Code 1 bei Fehlern)
//   node tools/balance.mjs --json          Ergebnis als JSON (für CI oder Diagramme)
//   node tools/balance.mjs --verlauf 1     Tagesprotokoll eines Laufs (Seed 1, geschickt)
//   node tools/balance.mjs --spieler zeitraffer   wie der Bot im Zeitraffer (Vergleich mit dem Spiel)
//   node tools/balance.mjs --ohne-ansicht         nur die Regeln, ohne Zeit der 3D-Ansicht
//   node tools/balance.mjs --ohne-geschichte      ohne Gretes Geschichte (P148), zum Vergleich: Zahlen müssen gleich bleiben
//   node tools/balance.mjs --preis gehoben        Preisstufe für alle so wählen (P35; sonst je Profil, siehe PROFILE)
//   node tools/balance.mjs --revier nordsee       Nordsee-Hafen mit Ebbe und Flut und Startgeld aus 4 Ankern (P57, docs/nordsee.md)
//   node tools/balance.mjs --langzeit 4           nach dem Abschluss 4 Saisons weiter: Stufe 7 bis 9, Saisonziele
//                                                 mit Saisonkarten, Hafenprojekte, Leerlauf (W2-25)
//   node tools/balance.mjs --stufe0               Stufe 0 "Ein Poller am Strand" (P98, docs/stufe0.md): erster Euro,
//                                                 erste Box, Dauer bis Stufe 1, Tage ohne Kauf (V28, V29, V90)
//
// Services kommen aus web/js/services/rules.js, Ereignisse sind nicht eingerechnet
// (siehe docs/balancing.md).

import { pathToFileURL } from 'node:url';
import { startgeld as nordseeStartgeld } from '../web/js/save/reviere.js';
import { ECONOMY as E } from '../web/js/data/economy.js';
import { HAFEN as HAFEN_DATEI } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import { SERVICES, GROSSSCHIFF_BESUCHE } from '../web/js/data/services.js';
import { createState } from '../web/js/state.js';
import * as sim from '../web/js/sim.js';
import { erstelleRegeln, mitZahlen, neuerZustand } from '../web/js/services/rules.js';
import { createScheduler } from '../web/js/events/scheduler.js';
import { pruefeZahlen } from './zahlen.mjs';
import * as ANFANG from '../web/js/features/anfang-regeln.js';
import { zufallAus } from '../web/js/random.js';
import { installiere as geschichtenEinhaengen, wetterWorte } from '../web/js/geschichten/regeln.js';
import { haengeEin as gezeitenEinhaengen } from '../web/js/features/gezeiten-regeln.js';
import { haengeEin as stammEinhaengen } from '../web/js/features/stammgaeste.js';
import { haengeEin as postEinhaengen } from '../web/js/features/gaestepost.js';
import { haengeEin as hinUndHerEinhaengen } from '../web/js/features/hin-und-her-regeln.js';
import { haengeEin as preisEinhaengen, waehle as preisWaehlen, darfWaehlen as preisDarf, klugeWahl as preisKlug } from '../web/js/features/preisstufe-regeln.js';
import { haengeEin as besucherEinhaengen } from '../web/js/features/besucher-regeln.js';
import { haengeEin as nachruestEinhaengen, angebote as nachruestAngebote, kaufen as nachruestKaufen } from '../web/js/features/nachruesten.js';
import { nacht as aufstiegNacht, aufstiegState, waehleKarte } from '../web/js/features/aufstieg.js';
import { stufenName as kuestenStufenName } from '../web/js/data/kuestennamen.js';
import { angebote as projektAngebote, kaufen as projektKaufen, haengeEin as projektEinhaengen } from '../web/js/features/hafenprojekte-regeln.js';
import { angebote as dekoAngebote, kaufen as dekoKaufen, haengeEin as dekoEinhaengen, FARBEN as DEKO_FARBEN } from '../web/js/features/verschoenern.js';
import { angebote as baggerAngebote, kaufen as baggerKaufen, merken as baggerMerken, haengeEin as baggerEinhaengen } from '../web/js/features/baggern.js';

// Hat harbor.js für eine Stufe aus economy.js noch keine Plätze (Stufe 6 vor dem Export der
// Pier), rechnet das Werkzeug mit den Plätzen der letzten Hafenstufe weiter und sagt das.
const HAFEN_STUFEN = Math.max(...HAFEN_DATEI.plaetze.flatMap((p) => p.stufen));
const ECO_STUFEN = Math.max(...E.stufen.map((x) => x.stufe));
export const HAFEN_ERGAENZT = ECO_STUFEN > HAFEN_STUFEN;
const HAFEN = HAFEN_ERGAENZT ? {
  ...HAFEN_DATEI,
  plaetze: HAFEN_DATEI.plaetze.map((p) => p.stufen.includes(HAFEN_STUFEN)
    ? { ...p, stufen: [...p.stufen, ...Array.from({ length: ECO_STUFEN - HAFEN_STUFEN }, (_, i) => HAFEN_STUFEN + 1 + i)],
      tiefe: { ...p.tiefe, ...Object.fromEntries(Array.from({ length: ECO_STUFEN - HAFEN_STUFEN }, (_, i) => [HAFEN_STUFEN + 1 + i, p.tiefe[HAFEN_STUFEN]])) },
      lage: { ...p.lage, ...Object.fromEntries(Array.from({ length: ECO_STUFEN - HAFEN_STUFEN }, (_, i) => [HAFEN_STUFEN + 1 + i, p.lage[HAFEN_STUFEN]])) } }
    : p),
} : HAFEN_DATEI;

// ------------------------------------------------------------------ Zufall (deterministisch)
// Gemeinsamer Zufall des Spiels (web/js/random.js)
const rng = (seed) => zufallAus((seed * 2654435761) >>> 0 || 1);

// ------------------------------------------------------------------ Daten prüfen
export const hinweise = [];
export function pruefen() {
  const fehler = [];
  hinweise.length = 0;
  const plaetze = new Map(HAFEN.plaetze.map((p) => [p.id, p]));
  const besitz = new Map(); // id -> { quelle, stufe }
  const nimm = (id, quelle, stufe) => {
    if (!plaetze.has(id)) {
      // Stufe, die harbor.js noch nicht kennt (Export folgt): nur Hinweis, kein Fehler
      if (stufe > HAFEN_STUFEN) hinweise.push(`${quelle}: Platz ${id} fehlt noch in harbor.js (Stufe ${stufe})`);
      else fehler.push(`${quelle}: Platz ${id} gibt es nicht in harbor.js`);
      return;
    }
    if (!plaetze.get(id).stufen.some((n) => n >= stufe))
      fehler.push(`${quelle}: Platz ${id} gibt es ab Stufe ${stufe} nicht (nur ${plaetze.get(id).stufen.join(',')})`);
    if (besitz.has(id)) fehler.push(`Platz ${id} doppelt: ${besitz.get(id).quelle} und ${quelle}`);
    besitz.set(id, { quelle, stufe });
  };
  E.start.plaetze.forEach((id) => nimm(id, 'start', 1));
  E.stufen.forEach((s) => s.ausbau && s.ausbau.plaetze.forEach((id) => nimm(id, `ausbau ${s.ausbau.id}`, s.stufe + 1)));
  const ids = new Set();
  for (const p of E.stegprojekte) {
    if (ids.has(p.id)) fehler.push(`Stegprojekt ${p.id} doppelt`);
    ids.add(p.id);
    if (!(p.kosten > 0)) fehler.push(`Stegprojekt ${p.id}: kosten fehlt`);
    p.plaetze.forEach((id) => nimm(id, `stegprojekt ${p.id}`, p.stufe));
    // Gekaufte Plätze dürfen beim Umbau nicht verschwinden: je Stufe nie weniger als beim Kauf
    const anzahl = (n) => p.plaetze.filter((id) => plaetze.get(id)?.stufen.includes(n)).length;
    const maxStufe = Math.min(HAFEN_STUFEN, Math.max(...E.stufen.map((x) => x.stufe)));
    for (let n = p.stufe + 1; n <= maxStufe; n++) {
      if (anzahl(n) < anzahl(n - 1)) fehler.push(`Stegprojekt ${p.id}: in Stufe ${n} ${anzahl(n)} statt ${anzahl(n - 1)} Plätze (Ersatz fehlt)`);
    }
  }
  // Doppelboxen (P59) sind ein Umbau zweier Boxen, kein eigener Platz eines Projekts
  // Das Bojenfeld (P36) ist eigener Ausbau (ECONOMY.bojenfeld, features/bojenfeld.js), kein Stegprojekt
  for (const p of HAFEN.plaetze) {
    if (p.doppel || p.art === 'boje') continue;
    if (!besitz.has(p.id)) fehler.push(`Platz ${p.id} (Stufen ${p.stufen.join(',')}) gehört zu keinem Projekt`);
  }
  // Je Stufe: Summe der Plätze wie im Katalog
  for (const s of E.stufen) {
    const n = s.stufe;
    if (!HAFEN.stufen[n]) continue;
    const soll = HAFEN.stufen[n].anzahl.gesamt;
    const ist = HAFEN.plaetze.filter((p) => p.stufen.includes(n) && besitz.has(p.id) && besitz.get(p.id).stufe <= n).length;
    if (soll !== ist) fehler.push(`Stufe ${n}: ${ist} Plätze erreichbar, Katalog sagt ${soll}`);
    const mixSumme = Object.values(s.mix).reduce((a, b) => a + b, 0);
    if (Math.abs(mixSumme - 1) > 1e-6) fehler.push(`Stufe ${n}: mix ergibt ${mixSumme}, nicht 1`);
  }
  for (const [k, b] of Object.entries(E.bauwerke)) {
    let vor = 0;
    b.stufen.forEach((st, i) => {
      if (!(st.kosten > 0)) fehler.push(`bauwerke.${k}[${i}]: kosten fehlt`);
      if (st.abStufe < vor) fehler.push(`bauwerke.${k}[${i}]: abStufe sinkt`);
      vor = st.abStufe;
    });
  }
  for (const [k, s] of Object.entries(E.services)) {
    s.stufen.forEach((st, i) => {
      // geschenkt (P71 Fährhafen): die erste Stufe kommt mit dem Ausbau und kostet nichts
      if (!(st.kosten > 0) && !(s.geschenkt && i === 0 && st.kosten === 0)) fehler.push(`services.${k}[${i}]: kosten fehlt`);
      if (st.unterhalt) fehler.push(`services.${k}[${i}]: unterhalt ist verboten (keine laufenden Kosten)`);
    });
  }
  // Ungelesene Felder, Ja/Nein statt Zahl, Stufen billiger als davor (tools/zahlen.mjs)
  fehler.push(...pruefeZahlen());
  // Stufe 0 (P98): Planken je Box, Preise und Ziel müssen passen
  const an = E.anfang;
  if (an) {
    if (!(an.planke > 0) || !(an.box > 0)) fehler.push('anfang: planke und box brauchen einen Preis');
    if (!Array.isArray(an.planken) || an.planken.length !== (E.start?.plaetze ?? []).length || an.planken.some((n) => !(n >= 1)))
      fehler.push('anfang.planken: je Startbox (start.plaetze) mindestens eine Planke');
    if (!(an.verleih?.preis > 0) || !(an.verleih?.runde > 0)) fehler.push('anfang.verleih: Preis und Runde fehlen');
    if (!(an.ziel?.gaeste >= 1)) fehler.push('anfang.ziel.gaeste: mindestens ein Gast');
  }
  return fehler;
}

// ------------------------------------------------------------------ Spiel mit sim.js
// Die echten Spielregeln (web/js/sim.js) mit den Zahlen aus economy.js, dazu die Services
// (web/js/services/rules.js). Ein Bot spielt: weist Boote zu, kassiert, baut.
const RULES = sim.rulesFromEconomy(E);

// Was die 3D-Ansicht im echten Spiel an Zeit kostet und die Regeln allein nicht kennen (P17,
// docs/balancing.md "Rechnung und Spiel"). Gemessen mit dem Zeitraffer im Browser (Messung im Bot von
// tools/zeitraffer/lauf.cjs, Ergebnis "messung" in ergebnis-<gerät>.json), Stand 15.11. nach PR 327:
// - anfahrt: Sekunden je Stufe von der Ankunft im Revier bis zur Warteboje (ohne Ansicht gilt
//   anfahrtMax). Stand 20.11. nach P66 (PR 351, Marschfahrt auf See): Stufe 1 bis 3 rund 23 bis 31 s,
//   Stufe 4 54 s, Stufe 5 87 s, Stufe 6 92 s.
// - ablegen: Sekunden, die ein abreisendes Boot seine Box hält, bis es sichtbar heraus ist (ohne
//   Ansicht wird die Box nach ausBoxMax frei).
// --ohne-ansicht rechnet nur die Regeln.
export const ANSICHT = {
  anfahrt: { 1: 25, 2: 28, 3: 31, 4: 54, 5: 87, 6: 92 },
  ablegen: { 1: 35, 2: 35, 3: 35, 4: 35, 5: 35, 6: 35 },
};
const SVC = erstelleRegeln(mitZahlen(SERVICES, E.services));
const PLATZ = new Map(HAFEN.plaetze.map((p) => [p.id, p]));

const PROFILE = {
  // weist alle 5 s zu, wählt den besten Platz, kauft jeden Tag
  geschickt: { zuweisenAlle: 5, kaufAlleTage: 1, auslassen: 0, fehlZuweisung: 0, preis: 'klug' },
  // schaut nur alle 20 s auf die Einfahrt, nimmt jedes vierte Mal irgendeinen passenden Platz,
  // kauft jeden zweiten Tag und lässt ein Drittel der Gelegenheiten aus
  gemuetlich: { zuweisenAlle: 20, kaufAlleTage: 2, auslassen: 0.35, fehlZuweisung: 0.25 },
  // spielt wie der Bot im Zeitraffer (tools/zeitraffer/lauf.cjs): weist nie zu (Boote fahren selbst
  // ein), kassiert sofort, kauft jeden Tag in derselben Reihenfolge wie der Bot. Dient zum Vergleich
  // der Rechnung mit dem echten Spiel im Browser (docs/balancing.md, "Rechnung und Spiel").
  zeitraffer: { zuweisenAlle: 1, kaufAlleTage: 1, auslassen: 0, fehlZuweisung: 0, keinZuweisen: true, kaufWieZeitraffer: true, preis: 'klug' },
  // tut nichts: weist nie zu (Boote fahren nach selbstEinfahrenNach selbst ein), kassiert nie (nur die
  // Kasse des Vertrauens nachts), kauft nichts. Zeigt, was das Spiel ohne Spieler hergibt.
  untaetig: { zuweisenAlle: 5, kaufAlleTage: Infinity, auslassen: 1, fehlZuweisung: 0, nichts: true },
};
// Spielertypen im Bericht, die bis zum Abschluss spielen
const SPIELER = ['geschickt', 'gemuetlich'];
let MIT_ANSICHT = true;
let MIT_GESCHICHTE = true;   // Gretes Geschichte (P148), --ohne-geschichte schaltet sie ab
// Preisstufe (P35): ohne --preis wählt jeder Spielertyp nach seinem Profil (preis: 'klug' = Faustregel
// preisstufe-regeln.js klugeWahl je Saison, sonst bleibt normal). --preis normal|guenstig|gehoben|klug gilt für alle.
let PREIS = null;
// Revier (P57): 'ostsee' (Standard) oder 'nordsee' (Ebbe und Flut, features/gezeiten-regeln.js)
let REVIER = 'ostsee';
// Ruf des Ostsee-Hafens beim Wechsel an die Nordsee (Startgeld), wie im Zeitraffer
const START_RUF = 4;

// weiter: so viele Spieltage nach dem Regionsabschluss weiterspielen (Langzeitspiel: Stufe 7, Saisonziele des
// Endlosspiels aus features/aufstieg.js). 0 = die Partie endet mit dem Abschluss.
export function spiel(seed, profilName = 'geschickt', { maxTage = 600, protokoll = null, mitEreignissen = true, beobachter = null, ansicht = MIT_ANSICHT, weiter = 0, revier = REVIER, startgeld = null } = {}) {
  const prof = PROFILE[profilName];
  // Mit Ansicht: eigene Warteschlangen-Regeln je Spiel, die Anfahrt folgt der Stufe (siehe ablegen())
  const regeln = ansicht ? { ...RULES, queue: { ...RULES.queue, approachMax: ANSICHT.anfahrt[1] } } : RULES;
  const ctx = sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN, rules: regeln });
  const state = createState({ seed, rules: regeln });
  state.region = revier;
  // Startgeld wie im Spiel: ein neuer Nordsee-Hafen bekommt Geld aus dem Ruf des Ostsee-Hafens (save/reviere.js),
  // gerechnet mit START_RUF Ankern wie der Zeitraffer (tools/zeitraffer/lauf.cjs)
  state.money = startgeld ?? (revier === 'nordsee' ? nordseeStartgeld(START_RUF) : state.money);
  // Wie die Ansicht im Spiel: abreisende Boote melden 'boot:noch-in-box', bis ihre Ablegezeit um ist
  const ablegen = () => {
    if (!ansicht) return;
    ctx.rules.queue.approachMax = ANSICHT.anfahrt[state.stage] ?? ANSICHT.anfahrt[6];
    const halten = ANSICHT.ablegen[state.stage] ?? 0;
    for (const l of Object.values(state.leaving || {})) {
      if (l.off && (l.total ?? 0) + RULES.leaveMax < halten) sim.holdLeaving(state, l.boatId);
    }
  };
  const r = rng(seed + 7919);
  const svc = neuerZustand();
  let effekte = SVC.effekte(svc);
  // wie render/services.js fuerSpielregeln: gebaute Angebote erfüllen Wünsche, kein Ruf-Aufschlag (P19 C3)
  sim.addHook(ctx, 'modifiers', () => ({ sizeFactor: effekte.gaeste, offers: { ...effekte.angebote } }));
  // Ereignisse (Nebel, Sommertag, Sturm, Regatta, Hafenfest, Winter) wie im Spiel
  const plan = mitEreignissen ? createScheduler({ seed, revier }) : null;
  // Stammgäste und Gästepost wie im Spiel (P25): Reihenfolge wie MODULES (Stammgäste, Geschichten, ..., Gästepost)
  stammEinhaengen((n, f) => sim.addHook(ctx, n, f));
  // Bootsgeschichten wie im Spiel (geschichten/geschichten.js): Anlass je Boot, besondere Tage, Tagestörns
  geschichtenEinhaengen(ctx, sim, { umfeld: (st, tag = st.day) => { const w = plan?.weather?.(tag); return { ereignis: w?.event ?? null, wetter: wetterWorte(w) }; } });
  postEinhaengen((n, f) => sim.addHook(ctx, n, f));
  // Gretes Geschichte (P148): Briefe von drüben, ohne Geld und Ruf; --ohne-geschichte zum Vergleich
  if (MIT_GESCHICHTE) hinUndHerEinhaengen((n, f) => sim.addHook(ctx, n, f));
  besucherEinhaengen((n, f) => sim.addHook(ctx, n, f), (k, d) => sim.addService(ctx, k, d));   // P40: seltene Besucher
  // Stege nachrüsten wie im Spiel (features/nachruesten.js): Wasserhähne erfüllen den Wunsch Frischwasser (P31)
  nachruestEinhaengen((n, f) => sim.addHook(ctx, n, f), () => state);
  // Baggern und Niedrigwasser wie im Spiel (features/baggern.js, P29): Pegel jeden Morgen aus dem Wetter
  baggerEinhaengen((n, f) => sim.addHook(ctx, n, f), plan ? (tag) => plan.weather(tag) : null);
  // Preisstufe wie im Spiel (features/preisstufe.js); gewählt wird mit --preis jede Saison neu
  preisEinhaengen((n, f) => sim.addHook(ctx, n, f));
  // Dienste der Services wie im Spiel (render/services.js, Haken 'arrivals'): Mast legen,
  // Radtour, Reparatur verlängern den Aufenthalt und werden am ersten Abend bezahlt (P23)
  const wetterAm = (tag) => (plan?.weather?.(tag)?.event === 'sturm' ? 'sturm' : (plan && (plan.weather(tag).rain ?? 0) > 0.3) ? 'regen' : 'sonne');
  sim.addHook(ctx, 'arrivals', ({ state: st, ctx: c, list }) => {
    for (const boat of list ?? []) {
      const b = { id: boat.id, klasse: boat.size, antrieb: boat.motor ? 'motor' : c.typeById[boat.typeId]?.sail ? 'segel' : 'ruder',
        nights: boat.nights, special: boat.special, stationed: boat.stationed };
      const d = SVC.dienstBeiAnkunft(svc, b, { tag: st.day, wetter: wetterAm(st.day) });
      if (!d) continue;
      boat.nights += d.naechte;
      boat.dienste = { ...(boat.dienste ?? {}), [d.id]: 'offen' };
    }
  });
  const gebaeude = () => {
    const b = { ...state.buildings, ...svc.gebaut };
    if (effekte.freischalten.includes('regatta') || svc.gebaut.segelclub) b.segelclub = Math.max(b.segelclub ?? 0, 1);
    b.seenotretterSchutz = effekte.sturmschutz;
    return b;
  };
  if (plan) sim.addHook(ctx, 'modifiers', () => {
    plan.advanceTo(state.day, { stage: state.stage, buildings: gebaeude() });
    const m = plan.modifiers();
    const id = plan.current?.id;
    const f = id === 'regatta' ? effekte.regatta : id === 'hafenfest' ? effekte.hafenfest : 1;
    if (f !== 1) { m.visitorFactor *= f; m.serviceIncomeFactor *= f; }
    return m;
  });

  // Ebbe und Flut wie im Spiel (features/gezeiten.js): als Letztes, nach den Bootsgeschichten (Hook 'arrivals')
  gezeitenEinhaengen((n, f) => sim.addHook(ctx, n, f));
  // Endlosspiel nach dem Abschluss wie im Spiel (features/aufstieg.js, Hook 'night'): Saisonziele, Sterne, Belohnung
  if (weiter) sim.addHook(ctx, 'night', aufstiegNacht);
  // Verschönern (P60) wie im Spiel; der Bot kauft es erst nach dem Abschluss (Geldsenke ab Stufe 7, --langzeit)
  if (weiter) dekoEinhaengen((n, f) => sim.addHook(ctx, n, f), () => state);
  // Hafenprojekte (W2-25): Geldsenke nach dem Abschluss, ein Abschnitt zur Zeit
  if (weiter) projektEinhaengen((n, f) => sim.addHook(ctx, n, f), () => state);

  const lauf = { briefe: [], stufeTag: { 1: 1 }, zielTag: {}, sparTage: {}, pausen: [], letzterKauf: 1, kaeufe: 0,
    einStufe: {}, ende: null, grossschiffBesuche: 0, leerlauf: {}, geldAmTag: {},
    quellen: {},   // [stufe][quelle oder service-id] = Summe (Einnahmen je Quelle, Bericht --langzeit)
    nach: { geldBeiAbschluss: null, leerTage: 0, saisonTage: 0, letzterKaufTag: null, geldAmEnde: null } };
  let abgewiesen = {}; let unerfuellt = {};
  const rufWert = () => sim.reputation(state);

  const kaufe = (art, id, kosten, ok) => {
    if (!ok) return false;
    lauf.kaeufe++;
    if (state.day - lauf.letzterKauf > 0) lauf.pausen.push([state.day - lauf.letzterKauf, state.stage]);
    lauf.letzterKauf = state.day;
    if (lauf.ende) lauf.nach.letzterKaufTag = state.day;
    protokoll?.push(`Tag ${state.day}: kauft ${art} ${id} für ${kosten} €`);
    return true;
  };

  // Die Partie endet mit dem Regionsabschluss (Stufe 6 Ostsee): der Ausbau zu Stufe 7 (P70) kommt erst nach der
  // Regionsfeier und zählt nicht in die Rechnung bis zum Abschluss.
  const inLetzterStufe = () => state.stage >= (RULES.regionStage ?? RULES.maxStage) || !E.stufen[state.stage - 1].ausbau;
  const optionen = () => {
    const o = [];
    for (const p of sim.openJettyProjects(state, ctx)) {
      const plaetze = RULES.berthProjects[p.id] || [];
      if (!plaetze.some((id) => PLATZ.get(id)?.stufen.includes(state.stage))) continue; // veraltet
      const klassen = new Set(plaetze.map((id) => PLATZ.get(id).klasse));
      const stirn = plaetze.some((id) => PLATZ.get(id).art === 'stirn');
      // Bedarf: Boote dieser Klasse wurden abgewiesen, oder es gibt für die Klasse noch gar keinen
      // Platz (dann kommen ihre Boote gar nicht erst, der Spieler sieht aber den neuen Steg)
      const vorhanden = new Set(sim.availableBerths(state, ctx).map((b) => PLATZ.get(b.id)?.klasse));
      const bedarf = [...klassen].some((k) => abgewiesen[k] > 0 || !vorhanden.has(k)) || (stirn && abgewiesen.stirn > 0);
      const letzteStufe = inLetzterStufe();  // Abschluss braucht alle Plätze
      o.push({ art: 'steg', id: p.id, kosten: p.cost, prio: prof.kaufWieZeitraffer ? 1 : bedarf ? 1 : letzteStufe ? 2 : 3,
        tu: () => sim.buildJettyProject(state, ctx, p.id).ok });
    }
    for (const k of Object.keys(RULES.facilities)) {
      const u = sim.facilityUpgrade(state, ctx, k);
      if (!u || u.reason === 'max' || u.reason === 'stage') continue;
      o.push({ art: 'bauwerk', id: k, kosten: u.cost, prio: prof.kaufWieZeitraffer ? 3 : unerfuellt[k] > 0 ? 1 : 4,
        tu: () => sim.upgradeFacility(state, ctx, k).ok });
    }
    // Wasserhähne (P31) an Stegen, an denen Gäste liegen, die Frischwasser wollen; Fingerstege und Laternen
    // kauft der Bot nicht (sie heben nur Anker, die Rechnung bleibt vorsichtig)
    for (const a of nachruestAngebote(state, ctx)) {
      if (a.gesperrt || !E.nachruesten?.[a.art]?.wunsch) continue;
      const w = E.nachruesten[a.art].wunsch;
      o.push({ art: 'nachruesten', id: `${a.art}:${a.steg}`, kosten: a.kosten, prio: prof.kaufWieZeitraffer ? 3 : unerfuellt[w] > 0 ? 1 : 4,
        tu: () => nachruestKaufen(state, ctx, a.art, a.steg).ok });
    }
    // Baggern (P29): wie "Als Nächstes" im Spiel (ui/bauen-rat.js), wenn mindestens zwei Boote an einem
    // flachen Steg Platz gehabt hätten
    for (const a of baggerAngebote(state, ctx)) {
      if (a.flach < 2) continue;
      o.push({ art: 'baggern', id: a.steg, kosten: a.kosten, prio: a.flach >= 3 ? 1 : 2, tu: () => baggerKaufen(state, ctx, a.steg).ok });
    }
    // Nach dem Regionsabschluss (--langzeit): Verschönern und Anstrich als letzte Wahl, wie ein Spieler mit vollem Konto
    if (lauf.ende) {
      // Hafenprojekte (W2-25): wie ein Spieler, der das Geld für den nächsten Ausbau zurücklegt
      const naechster = sim.canAdvanceStage(state, ctx)?.goal?.cost ?? 0;
      for (const a of projektAngebote(state)) {
        if (a.gesperrt || state.money < a.kosten + naechster) continue;
        o.push({ art: 'projekt', id: `${a.id}:${a.nr}`, kosten: a.kosten, prio: 4, tu: () => projektKaufen(state, a.id).ok });
      }
      for (const a of dekoAngebote(state, ctx)) {
        if (a.gesperrt || (a.art === 'anstrich' && !a.erster && state.money < 20 * a.kosten)) continue;
        const farbe = DEKO_FARBEN[0]?.id ?? DEKO_FARBEN[0];
        o.push({ art: 'deko', id: a.art, kosten: a.kosten, prio: 4, tu: () => dekoKaufen(state, ctx, a.art, a.art === 'anstrich' ? farbe : null).ok });
      }
    }
    const on = state.office + 1;
    if (RULES.office.cost[on] && state.stage >= RULES.office.fromStage[on]) {
      o.push({ art: 'buero', id: 'hafenbuero', kosten: RULES.office.cost[on], prio: 2,
        tu: () => sim.upgradeOffice(state, ctx).ok });
    }
    for (const s of SERVICES) {
      const pr = SVC.pruefe(svc, s.id, { stufe: state.stage, ruf: rufWert() });
      if (!pr.freigeschaltet) continue;
      // Entweder-oder (P23 F3): einmal gewählt, wird nicht wieder umgebaut
      if (pr.umbau) continue;
      // In der letzten Stufe zählen Besuche großer Schiffe: Anleger mit Besuchen zuerst
      // (auf sie wird gespart wie auf einen fehlenden Steg)
      const besuch = inLetzterStufe() && GROSSSCHIFF_BESUCHE.includes(pr.def?.wirkung?.besuch?.art);
      const prioSvc = prof.kaufWieZeitraffer ? (state.stage >= (RULES.regionStage ?? RULES.maxStage) ? 1 : 3) : besuch ? 1 : 3;
      o.push({ art: 'service', id: s.id, kosten: pr.kosten, prio: prioSvc, tu: () => {
        if (!sim.spend(state, pr.kosten)) return false;
        SVC.bauen(svc, s.id, { stufe: state.stage, ruf: rufWert(), tag: state.day });
        effekte = SVC.effekte(svc);
        return true;
      } });
    }
    return o;
  };

  // Ausbau in Bauabschnitten wie im Bauen-Menü (ui/bauen/, P18): bautage Abschnitte (höchstens drei),
  // jeder einzeln bezahlt und am nächsten Morgen fertig; der nächste lässt sich erst dann beauftragen.
  // Bei einem Abschnitt geht der Ausbau sofort (wie sim.advanceStage im Spiel).
  let bau = null;   // { stufe, fertig, imBau, seit, teile }
  const ausbauTeile = () => {
    const a = E.stufen[state.stage - 1]?.ausbau;
    if (!a) return null;
    const n = Math.max(1, Math.min(3, Math.round(a.bautage ?? 1)));
    const teile = [];
    let rest = a.kosten;
    for (let i = 0; i < n; i++) { const k = i === n - 1 ? rest : Math.round(a.kosten / n / 100) * 100; teile.push(k); rest -= k; }
    return teile;
  };
  const stufeErreicht = () => {
    lauf.stufeTag[state.stage] = state.day;
    protokoll?.push(`Tag ${state.day}: Stufe ${state.stage} erreicht`);
    // Geschenkte Services kommen mit dem Ausbau (P71: Inselfähre mit dem Fähranleger, wie render/services.js)
    if (SVC.geschenke(svc, { stufe: state.stage, tag: state.day }).length) effekte = SVC.effekte(svc);
  };
  // Morgens: der Abschnitt von gestern ist fertig, der letzte schließt den Ausbau ab
  const bauMorgens = () => {
    if (!bau?.imBau || bau.seit >= state.day) return;
    bau.fertig++;
    bau.imBau = false;
    if (bau.fertig >= bau.teile.length) {
      bau = null;
      if (sim.advanceStage(state, ctx, { prepaid: true }).ok) stufeErreicht();
    }
  };

  const einkaufen = () => {
    // Gekauft wird morgens (nach dem Tageswechsel): der Abschnitt von gestern ist dann fertig
    bauMorgens();
    for (let runde = 0; runde < 12; runde++) {
      const check = sim.canAdvanceStage(state, ctx);
      const teile = ausbauTeile();
      const begonnen = bau && bau.stufe === state.stage;
      if (begonnen || (teile && teile.length > 1 && check.missing.every((m) => m === 'money'))) {
        lauf.zielTag[state.stage] ??= state.day;
        // Baustelle läuft: heute kein Abschnitt mehr, gespart wird für den nächsten
        const nr = begonnen ? bau.fertig + (bau.imBau ? 1 : 0) : 0;
        const kosten = teile[Math.min(nr, teile.length - 1)];
        if (!(begonnen && bau.imBau) && state.money >= kosten) {
          if (!nr) lauf.sparTage[state.stage] = state.day - lauf.zielTag[state.stage];
          sim.spend(state, kosten, 'ausbau');
          bau = { stufe: state.stage, fertig: nr, imBau: true, seit: state.day, teile };
          protokoll?.push(`Tag ${state.day}: Bauabschnitt ${nr + 1} von ${teile.length} für ${kosten} €`);
          lauf.kaeufe++;
          continue;
        }
        // sparen auf den nächsten Abschnitt: nur Dringendes, das wenig kostet
        const dring = optionen().filter((o) => o.prio === 1 && o.kosten <= 0.1 * kosten && o.kosten <= state.money);
        if (!dring.length) break;
        const d = dring.sort((a, b) => a.kosten - b.kosten)[0];
        kaufe(d.art, d.id, d.kosten, d.tu());
        continue;
      }
      const nurGeld = check.missing.length === 1 && check.missing[0] === 'money';
      if (check.ok || nurGeld) {
        lauf.zielTag[state.stage] ??= state.day;
        if (check.ok) {
          lauf.sparTage[state.stage] = state.day - lauf.zielTag[state.stage];
          sim.advanceStage(state, ctx);
          lauf.kaeufe++;
          stufeErreicht();
          continue;
        }
        // sparen: nur noch Dringendes, das wenig kostet
        const dring = optionen().filter((o) => o.prio === 1 && o.kosten <= 0.1 * check.goal.cost && o.kosten <= state.money);
        if (!dring.length) break;
        const d = dring.sort((a, b) => a.kosten - b.kosten)[0];
        kaufe(d.art, d.id, d.kosten, d.tu());
        continue;
      }
      const alle = optionen();
      const dringend = alle.filter((o) => o.prio === 1).sort((a, b) => a.kosten - b.kosten)[0];
      if (!prof.kaufWieZeitraffer && dringend && dringend.kosten > state.money) break;
      const opts = alle.filter((o) => o.kosten <= state.money);
      if (!opts.length) break;
      opts.sort((a, b) => a.prio - b.prio || a.kosten - b.kosten);
      if (r() < prof.auslassen) break;
      if (!kaufe(opts[0].art, opts[0].id, opts[0].kosten, opts[0].tu())) break;
    }
  };

  const zielErreicht = () => {
    if (lauf.ende) return false;
    const z = E.stufen[state.stage - 1].ziel;
    if (!inLetzterStufe()) return false;
    if (rufWert() < z.ruf) return false;
    if (z.gaeste != null && (state.stageGuests || 0) < z.gaeste) return false;
    if (z.grossschiffBesuche != null && lauf.grossschiffBesuche < z.grossschiffBesuche) return false;
    if (z.allePlaetze && sim.openJettyProjects(state, ctx).some((p) =>
      (RULES.berthProjects[p.id] || []).some((id) => PLATZ.get(id)?.stufen.includes(state.stage)))) return false;
    return true;
  };

  while (state.day < maxTage) {
    const tag = state.day;
    const stufe = state.stage;
    const geldVorher = state.stats.totalIncome;
    abgewiesen = {}; unerfuellt = {};
    const winter = sim.season(state, ctx).winter;
    let liegend = [];
    while (state.day === tag) {
      const events = [];
      for (let t = 0; t < prof.zuweisenAlle; t++) { events.push(...sim.tick(state, ctx, 1)); ablegen(); }
      for (const e of events) {
        if (e.type === 'postNeu' && e.art === 'drueben') lauf.briefe.push([state.day, e.nr]);
        else if (e.type === 'hinUndHer' && e.was === 'hinKommt') lauf.briefe.push([state.day, 'hin']);
      }
      beobachter?.(state, ctx, events);
      if (!prof.nichts && !prof.keinZuweisen && state.phase === 'day') {
        // Mit Hafenbüro-Automatik weist der Spieler nur noch die Sonderfälle selbst zu
        const buero = sim.officeAutomatic(state, ctx);
        for (const id of [...state.queue]) {
          if (buero && !sim.officeSpecialCase(state, ctx, id)) continue;
          const passend = sim.fittingBerths(state, ctx, id);
          if (!passend.length) continue;
          const platz = r() < prof.fehlZuweisung ? passend[Math.floor(r() * passend.length)] : passend[0];
          sim.assign(state, ctx, id, platz);
        }
      }
      for (const ev of events) {
        if (ev.type === 'turnedAway') {
          abgewiesen.alle = (abgewiesen.alle || 0) + 1;
          // Baggern (P29): wie features/baggern.js im Spiel mitzählen, wer an einem flachen Steg Platz gehabt hätte
          if (ev.zuFlach) baggerMerken(state, ev.zuFlach);
        } else if (ev.type === 'feeReady') {
          const b = state.boats[ev.boatId];
          for (const w of b?.wishes ?? []) if (!ev.wishesMet.includes(w)) unerfuellt[w] = (unerfuellt[w] || 0) + 1;
        } else if (ev.type === 'seasonEnd') {
          lauf.nach.saisons = [...(lauf.nach.saisons || []), { saison: ev.saison, karte: ev.karte, stufe: state.stage, ziele: ev.ziele.map((z) => ({ art: z.art, soll: z.soll, ist: z.ist, ok: z.ok })) }];
        } else if (ev.type === 'dayEnd' && weiter) {
          const q = (lauf.quellen[stufe] ||= {});
          for (const [k, v] of Object.entries(ev.bericht?.einnahmen ?? {})) if (k !== 'sonstiges') q[k] = (q[k] || 0) + v;
        } else if (ev.type === 'evening') {
          liegend = sim.mooredBoats(state).filter((b) => !b.stationed)
            .map((b) => ({ id: b.id, klasse: b.size, antrieb: b.motor ? 'motor' : 'segel', ...(b.dienste ? { dienste: { ...b.dienste } } : {}) }));
          if (!prof.nichts) sim.collectAll(state, ctx, true);
        }
      }
    }
    // Abgewiesen: welche Klassen fehlen? Freie Plätze je Klasse prüfen
    if (abgewiesen.alle) {
      const frei = sim.availableBerths(state, ctx).filter((b) => sim.isFree(state, b.id));
      for (const k of ['S', 'M', 'L', 'XL']) if (!frei.some((b) => b.size === k || PLATZ.get(b.id)?.klasse === k)) abgewiesen[k] = 1;
      if (!frei.some((b) => PLATZ.get(b.id)?.art === 'stirn')) abgewiesen.stirn = 1;
    }
    const wetter = plan?.current?.id === 'sturm' ? 'sturm' : (plan && (plan.weather(tag).rain ?? 0) > 0.3) ? 'regen' : 'sonne';
    const abschluss = SVC.tagesabschluss(svc, { tag, winter, wetter, boote: liegend }, r);
    for (const d of abschluss.dienstBezahlt) { const b = state.boats[d.boatId]; if (b?.dienste?.[d.id] === 'offen') b.dienste[d.id] = 'bezahlt'; }
    sim.addIncome(state, abschluss.summe);
    if (weiter) { const q = (lauf.quellen[stufe] ||= {}); for (const e of abschluss.einnahmen) q[`svc:${e.id}`] = (q[`svc:${e.id}`] || 0) + e.betrag; }
    // Besuche großer Schiffe (Kreuzfahrtschiff, Flottenbesuch) zählen in der letzten Stufe
    if (inLetzterStufe()) {
      const n = abschluss.besuche.filter((b) => GROSSSCHIFF_BESUCHE.includes(b.art)).length;
      lauf.grossschiffBesuche += n;
      // wie im Spiel (render/services.js): state.bigVisits zählt für Abschluss und Saisonziele
      if (weiter && n) sim.addBigVisit(state, ctx, n);
    }
    // Abfahrten der Inselfähre zählen für das Ziel der Stufe 8 (P72, wie bridge.js im Spiel)
    for (const bs of abschluss.besuche) if (bs.art === 'faehre' && bs.fahrten > 0) sim.addStageFerries(state, ctx, bs.fahrten);
    lauf.einStufe[stufe] = (lauf.einStufe[stufe] || 0) + state.stats.totalIncome - geldVorher;

    if (zielErreicht()) {
      lauf.ende = state.day;
      if (!weiter) break;
      // Weiterspielen nach der Regionsfeier: der Ausbau zu Stufe 7 wird frei (sim.canAdvanceStage)
      state.regionDone = true;
      lauf.nach.geldBeiAbschluss = Math.round(state.money);
      protokoll?.push(`Tag ${state.day}: Regionsabschluss, Geld ${Math.round(state.money)}`);
    }
    if (lauf.ende && state.day >= lauf.ende + weiter) break;
    const kaeufeVorher = lauf.kaeufe;
    if (state.day % prof.kaufAlleTage === 0) einkaufen();
    // Saisonkarte (W2-25): der Spieler wählt am ersten Saisontag eine der drei, verteilt über Seed und Saison
    const endlos = weiter ? aufstiegState(state).endlos : null;
    if (endlos && !endlos.wartet && endlos.start && !endlos.karte && endlos.karten?.length) {
      waehleKarte(state, ctx, endlos.karten[(seed + endlos.saison) % endlos.karten.length]);
    }
    const preisArt = PREIS ?? prof.preis ?? 'normal';
    if (preisArt !== 'normal') {
      const d = preisDarf(state, ctx);
      if (d.ok && !d.heuteNoch && (state.modules?.preisstufe?.jahr !== d.jahr || d.ausbau)) {
        const w = preisArt === 'klug' ? preisKlug(state, ctx) : preisArt;
        if (preisWaehlen(state, ctx, w).ok) protokoll?.push(`Tag ${state.day}: Preisstufe ${w} für Saison ${d.jahr}`);
      }
    }
    // Leerlauf: ein Saisontag, an dem der Spieler nichts kaufen konnte (nur zuweisen, kassieren, warten)
    if (!prof.nichts && !winter && lauf.kaeufe === kaeufeVorher) {
      lauf.leerlauf[state.stage] = (lauf.leerlauf[state.stage] || 0) + 1;
      if (lauf.ende) lauf.nach.leerTage++;
    }
    if (lauf.ende && !winter) lauf.nach.saisonTage++;
    lauf.geldAmTag[state.day] = Math.round(state.stats.totalIncome);
    protokoll?.push(`Tag ${state.day}${winter ? ' (Winter)' : ''}: Stufe ${state.stage}, Geld ${Math.round(state.money)}, Ruf ${rufWert().toFixed(2)}, Gäste ${state.stageGuests}, Boote ${sim.mooredBoats(state).length}, abgewiesen ${state.stats.turnedAway}`);
  }
  if (weiter) {
    lauf.nach.geldAmEnde = Math.round(state.money);
    lauf.nach.endlos = aufstiegState(state).endlos;
    lauf.nach.offen = optionen().map((o) => `${o.art}:${o.id}:${o.kosten}`);
  }
  return {
    nach: weiter ? lauf.nach : null, quellen: lauf.quellen,
    seed, profil: profilName, stufeTag: lauf.stufeTag, ende: lauf.ende, stufe: state.stage, ruf: rufWert(),
    kaeufe: lauf.kaeufe, laengstePause: Math.max(0, ...lauf.pausen.map((x) => x[0])),
    pauseJeStufe: Object.fromEntries(E.stufen.map((x) => [x.stufe, Math.max(0, ...lauf.pausen.filter((p) => p[1] === x.stufe).map((p) => p[0]))])),
    gaeste: state.guests, sparTage: lauf.sparTage, einStufe: lauf.einStufe, abgewiesen: state.stats.turnedAway,
    leerlauf: lauf.leerlauf, geldAmTag: lauf.geldAmTag, briefe: lauf.briefe,
  };
}

// ------------------------------------------------------------------ Bericht
// Gretes Geschichte (P148): kommen alle Briefe, nie zwei an einem Tag, wann kommt Hin?
function geschichteBericht(res) {
  if (!MIT_GESCHICHTE) return null;
  const tagVon = (x, nr) => x.briefe.find((b) => b[1] === nr)?.[0] ?? null;
  const doppelt = res.filter((x) => new Set(x.briefe.map((b) => b[0])).size < x.briefe.length).length;
  const reihe = res.filter((x) => x.briefe.every((b, i) => i === 0 || b[1] === 'hin' || x.briefe[i - 1][1] === 'hin' || b[1] === x.briefe[i - 1][1] + 1)).length;
  const alle = res.filter((x) => [1, 2, 3, 4, 5, 6, 'hin'].every((nr) => tagVon(x, nr) != null)).length;
  const tage = [1, 2, 3, 4, 5, 6, 'hin'].map((nr) => `${nr === 'hin' ? 'Hin' : `Brief ${nr}`} Tag ${quantil(res.map((x) => tagVon(x, nr)).filter((t) => t != null), 0.5) ?? '-'}`);
  return { alle, doppelt, reihe, text: `Hin und Her (P148): Brief 1 bis 6 und Hin in ${alle} von ${res.length} Läufen, zwei an einem Tag in ${doppelt}, in Reihenfolge in ${reihe}; Median ${tage.join(', ')}` };
}

function quantil(a, q) { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }
// Annahme für "mit Vorspulen": die Hälfte der Spielzeit läuft auf der höchsten Stufe
// (2x bis zum Hafenbüro in Stufe 3, danach 3x), die andere Hälfte auf 1x.
const typisch = () => 0.5 + 0.5 / 4;   // halbe Zeit mit Vorspulen 4x (Taste F, Sonne ziehen)
const zahl = (n) => String(n).replace('.', ',');
const fmtZeit = (min) => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')} min`;

function bericht(laeufe, json) {
  const out = {};
  for (const profil of SPIELER) {
    const res = Array.from({ length: laeufe }, (_, i) => spiel(i + 1, profil));
    const stufen = {};
    // Gerechnet wird bis zum Regionsabschluss (Stufe 6); Stufen darüber zeigt --langzeit
    const N = RULES.regionStage ?? E.stufen.length;
    for (let n = 1; n <= N; n++) {
      const dauer = res.map((x) => {
        const a = x.stufeTag[n]; const b = n < N ? x.stufeTag[n + 1] : x.ende;
        return a != null && b != null ? b - a : null;
      }).filter((d) => d != null);
      const spar = res.map((x) => x.sparTage[n]).filter((d) => d != null);
      stufen[n] = { median: quantil(dauer, 0.5), p10: quantil(dauer, 0.1), p90: quantil(dauer, 0.9), fertig: dauer.length,
        sparen: spar.length ? quantil(spar, 0.5) : null, pause: quantil(res.map((x) => x.pauseJeStufe[n]), 0.5),
        leerlauf: quantil(res.map((x) => x.leerlauf[n] || 0), 0.5) };
    }
    const ende = res.map((x) => x.ende).filter(Boolean);
    out[profil] = {
      stufen, laeufe, fertig: ende.length,
      gesamt: { median: quantil(ende, 0.5), p10: quantil(ende, 0.1), p90: quantil(ende, 0.9) },
      laengstePause: quantil(res.map((x) => x.laengstePause), 0.5),
      kaeufe: quantil(res.map((x) => x.kaeufe), 0.5),
      einnahmenTag30: quantil(res.map((x) => x.geldAmTag[30] ?? 0), 0.5),
      geschichte: geschichteBericht(res),
    };
  }
  // Vergleich: wer nichts tut (30 Tage, Stufe 1)
  const nichts = Array.from({ length: Math.min(laeufe, 20) }, (_, i) => spiel(i + 1, 'untaetig', { maxTage: 31 }));
  out.untaetig = { laeufe: nichts.length, einnahmenTag30: quantil(nichts.map((x) => x.geldAmTag[30] ?? 0), 0.5),
    gaeste: quantil(nichts.map((x) => x.gaeste), 0.5), ruf: quantil(nichts.map((x) => Math.round(x.ruf * 100) / 100), 0.5) };
  if (json) { console.log(JSON.stringify(out, null, 2)); return; }
  const tagMin = (E.zeit.tagSekunden + E.zeit.abendSekunden) / 60;
  for (const profil of SPIELER) {
    const o = out[profil];
    console.log(`\nSpielertyp ${profil} (${o.laeufe} Läufe, ${o.fertig} bis zum Regionsabschluss)`);
    console.log('| Stufe | Name | Spieltage Median | 10 % bis 90 % | davon Sparen | Leerlauf | längste Pause ohne Kauf | Echtzeit bei 1x | mit Vorspulen |');
    console.log('|---|---|---|---|---|---|---|---|---|');
    for (let n = 1; n <= (RULES.regionStage ?? E.stufen.length); n++) {
      const s = o.stufen[n];
      console.log(`| ${n} | ${kuestenStufenName(n, REVIER)} | ${s.median ?? '-'} | ${s.p10 ?? '-'} bis ${s.p90 ?? '-'} | ${s.sparen ?? '-'} | ${s.leerlauf} | ${s.pause} | ${s.median != null ? fmtZeit(s.median * tagMin) : '-'} | ${s.median != null ? fmtZeit(s.median * tagMin * typisch(n)) : '-'} |`);
    }
    const g = o.gesamt;
    let typ = 0; for (let n = 1; n <= (RULES.regionStage ?? E.stufen.length); n++) typ += (o.stufen[n].median || 0) * tagMin * typisch(n);
    console.log(`| | **Gesamt** | **${g.median ?? '-'}** | ${g.p10 ?? '-'} bis ${g.p90 ?? '-'} | | | | **${g.median != null ? fmtZeit(g.median * tagMin) : '-'}** | **${fmtZeit(typ)}** |`);
    console.log(`Käufe (Median): ${o.kaeufe}, längste Pause ohne Kauf (Median): ${o.laengstePause} Tage, Einnahmen bis Tag 30: ${o.einnahmenTag30} €`);
    if (o.geschichte) console.log(o.geschichte.text);
  }
  const u = out.untaetig;
  console.log(`\nZum Vergleich, Spielertyp untätig (${u.laeufe} Läufe, weist nie zu, kassiert nie, kauft nichts): Einnahmen bis Tag 30 ${u.einnahmenTag30} €, Gäste ${u.gaeste}, Ruf ${zahl(u.ruf)}`);
  console.log('Leerlauf = Saisontage der Stufe ohne Kauf (Median, nur zuweisen, kassieren, warten).');
}

// ------------------------------------------------------------------ Langzeitspiel (--langzeit)
// Spielt nach dem Regionsabschluss weiter (Ausbau Stufe 7, Saisonziele des Endlosspiels) und zeigt, ob es
// danach noch etwas zu tun gibt: Geld beim Abschluss, wann Stufe 7 steht, wann der letzte Kauf war, wie viele
// Saisontage ohne Kauf bleiben, Einnahmen je Tag und wie oft jedes Saisonziel erreicht wird.
function langzeit(laeufe, saisons) {
  const weiter = saisons * (E.zeit.saisonTage + E.zeit.winterTage);
  const ab = RULES.regionStage ?? 6;
  for (const profil of SPIELER) {
    const res = Array.from({ length: laeufe }, (_, i) => spiel(i + 1, profil, { weiter, maxTage: 900 }));
    const ok = res.filter((x) => x.ende);
    const q = (f) => quantil(ok.map(f).filter((v) => v != null), 0.5);
    console.log(`\nLangzeit ${profil} (${ok.length} von ${laeufe} Läufen bis zum Abschluss, danach ${weiter} Tage = ${saisons} Saisons)`);
    console.log(`Abschluss an Tag ${q((x) => x.ende)}, Geld dabei ${q((x) => x.nach.geldBeiAbschluss)} €, ${Array.from({ length: RULES.maxStage - ab }, (_, i) => ab + 1 + i).map((n) => `Stufe ${n} ${q((x) => x.stufeTag[n] != null ? x.stufeTag[n] - x.ende : null)} Tage danach`).join(', ')}, letzter Kauf ${q((x) => (x.nach.letzterKaufTag ?? x.ende) - x.ende)} Tage danach`);
    console.log(`Saisontage ohne Kauf nach dem Abschluss: ${q((x) => x.nach.leerTage)} von ${q((x) => x.nach.saisonTage)}, Geld am Ende ${q((x) => x.nach.geldAmEnde)} €`);
    const tage = {}; const summe = {};
    for (const x of ok) {
      for (const [st, quellen] of Object.entries(x.quellen)) {
        const n = Number(st);
        const bis = x.stufeTag[n + 1] ?? (x.ende + weiter);
        if (x.stufeTag[n] == null) continue;
        tage[n] = (tage[n] || 0) + (bis - x.stufeTag[n]);
        summe[n] = (summe[n] || 0) + Object.values(quellen).reduce((a, b) => a + b, 0);
      }
    }
    console.log('Einnahmen je Tag (Mittel): ' + Object.keys(tage).map((n) => `Stufe ${n} ${Math.round(summe[n] / tage[n])} €`).join(', '));
    const ziele = {};
    for (const x of ok) for (const s of x.nach.saisons || []) {
      if (s.saison === 1) continue;   // erste Saison oft nur anteilig
      for (const z of s.ziele) { const e = (ziele[z.art] ||= { ok: 0, n: 0, ist: [], soll: [] }); e.n++; if (z.ok) e.ok++; e.ist.push(z.ist); e.soll.push(z.soll); }
    }
    console.log('Saisonziele ab Saison 2 (erreicht, Median ist / soll, Saisons): ' + Object.entries(ziele).map(([k, e]) =>
      `${k} ${Math.round(100 * e.ok / e.n)} % (${Math.round(quantil(e.ist, 0.5) * 100) / 100} / ${quantil(e.soll, 0.5)}, ${e.n})`).join(', '));
    // Sterne je Saison und Saisons mit allen drei Zielen (Endlosspiel, W2-25)
    const ab2 = ok.flatMap((x) => (x.nach.saisons || []).filter((s) => s.saison > 1));
    if (ab2.length) {
      const sterne = ab2.map((s) => s.ziele.filter((z) => z.ok).length);
      console.log(`Saisons ab Saison 2: ${ab2.length}, Sterne je Saison im Mittel ${zahl(Math.round(10 * sterne.reduce((a, b) => a + b, 0) / sterne.length) / 10)}, alle Ziele in ${Math.round(100 * sterne.filter((n, i) => n === ab2[i].ziele.length).length / sterne.length)} %, Endlosspiel ab Stufe ${quantil(ab2.map((s) => s.stufe), 0)}`);
    }
  }
}

// ------------------------------------------------------------------ Stufe 0 (--stufe0, P98, V90)
// Spielt nur Stufe 0 "Ein Poller am Strand" mit den echten Regeln (features/anfang-regeln.js). Zwei Spieler:
// "geschickt" tippt nach 3 s, nimmt jede Münze und kauft sofort; "gemütlich" tippt nach 12 s, lässt Münzen
// liegen (sie fallen nach anfang.muenzeAuto Sekunden von selbst in die Dose) und kauft erst ab doppeltem Preis.
function stufe0Lauf(seed, profil) {
  const ctx = sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN_DATEI, rules: sim.rulesFromEconomy(E) });
  ANFANG.haengeEin((n, f) => sim.addHook(ctx, n, f));
  const st = createState({ seed, rules: ctx.rules });
  ANFANG.starteStufe0(st);
  const gemuetlich = profil === 'gemuetlich';
  const reaktion = gemuetlich ? 12 : 3;
  const r = { ersteMuenze: null, ersteBox: null, alleBoxen: null, fertig: null, tag: null, kaufTage: new Set(), weg: 0 };
  let gastSeit = null;
  for (let t = 1; t <= 4 * 3600; t++) {
    for (const e of sim.tick(st, ctx, 1)) if (e.type === 'stageUp' && e.anfang) { r.fertig = t; r.tag = st.day; }
    if (r.ersteMuenze == null && st.stats.totalIncome > 0) r.ersteMuenze = t;
    if (!ANFANG.aktiv(st)) break;
    const a = st.modules.anfang;
    if (a.verleih.gast) { gastSeit ??= t; if (t - gastSeit >= reaktion) { ANFANG.verleihen(st); gastSeit = null; } } else gastSeit = null;
    if (!gemuetlich) for (const mu of [...a.muenzen]) if (st.clock - mu.seit > 2) ANFANG.muenzeNehmen(st, mu.nr);
    if (st.phase === 'day') {
      for (let k = ANFANG.naechsterKauf(st); k && st.money >= k.kosten * (gemuetlich ? 2 : 1); k = ANFANG.naechsterKauf(st)) {
        if (!ANFANG.kaufen(st).ok) break;
        r.kaufTage.add(st.day);
        if (k.art === 'box') { r.ersteBox ??= t; if (a.boxen.length === ANFANG.startBoxen().length) r.alleBoxen = t; }
      }
      for (const d of ANFANG.dinge(st)) if (d.geht && st.money > d.kosten + (gemuetlich ? 30 : 10) && ANFANG.dingKaufen(st, d.id).ok) r.kaufTage.add(st.day);
    }
    if (t % (gemuetlich ? 6 : 1) === 0) for (const b of sim.waitingBoats(st)) {
      const f = sim.fittingBerths(st, ctx, b.id);
      if (f.length) sim.assign(st, ctx, b.id, f[0].id ?? f[0]);
    }
  }
  r.weg = st.stats.turnedAway ?? 0;
  r.geld = st.money;
  r.tageOhneKauf = r.tag ? r.tag - r.kaufTage.size : null;
  return r;
}

function stufe0(laeufe, json) {
  const out = {};
  const min = (s) => (s == null ? null : Math.round(s / 6) / 10);
  for (const profil of SPIELER) {
    const res = Array.from({ length: laeufe }, (_, i) => stufe0Lauf(i + 1, profil));
    const q = (f) => { const v = res.map(f).filter((x) => x != null); return v.length ? quantil(v, 0.5) : null; };
    out[profil] = {
      laeufe, fertig: res.filter((x) => x.fertig).length,
      ersteMuenzeSek: q((x) => x.ersteMuenze), ersteBoxMin: min(q((x) => x.ersteBox)), alleBoxenMin: min(q((x) => x.alleBoxen)),
      dauerMin: min(q((x) => x.fertig)), dauerP90Min: (() => { const v = res.map((x) => x.fertig).filter(Boolean); return v.length ? min(quantil(v, 0.9)) : null; })(),
      tag: q((x) => x.tag), tageOhneKauf: q((x) => x.tageOhneKauf), weggeschickt: q((x) => x.weg), geldBeiStufe1: q((x) => x.geld),
    };
  }
  if (json) { console.log(JSON.stringify(out, null, 2)); return out; }
  console.log('\nStufe 0 "Ein Poller am Strand" (Echtzeit bei 1x, Median; Ziel V28: 20 bis 30 min, V29: erster Euro in der ersten Minute)');
  console.log('| Spielertyp | Läufe fertig | erster Euro | erste Box | alle Boxen | Stufe 0 fertig | 90 % fertig bis | an Tag | Tage ohne Kauf | weggeschickt | Geld bei Stufe 1 |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const profil of SPIELER) {
    const o = out[profil];
    console.log(`| ${profil} | ${o.fertig} von ${o.laeufe} | ${o.ersteMuenzeSek} s | ${o.ersteBoxMin} min | ${o.alleBoxenMin} min | ${o.dauerMin} min | ${o.dauerP90Min} min | ${o.tag} | ${o.tageOhneKauf} | ${o.weggeschickt} | ${o.geldBeiStufe1} € |`);
  }
  return out;
}

// ------------------------------------------------------------------ Aufruf
// Nur wenn direkt gestartet, nicht beim Import aus den Tests.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.includes('--ohne-ansicht')) MIT_ANSICHT = false;
  if (args.includes('--ohne-geschichte')) MIT_GESCHICHTE = false;
  // --spieler zeitraffer: wie der Bot im Zeitraffer (zum Vergleich mit dem echten Spiel)
  const sp = args.indexOf('--spieler');
  if (sp >= 0) SPIELER.splice(0, SPIELER.length, ...args[sp + 1].split(','));
  const pr = args.indexOf('--preis');
  if (pr >= 0) PREIS = args[pr + 1];
  const rv = args.indexOf('--revier');
  if (rv >= 0) REVIER = args[rv + 1];
  const wert = (name, std) => { const i = args.indexOf(name); return i >= 0 ? Number(args[i + 1]) : std; };
  const fehler = pruefen();
  if (fehler.length) {
    console.error('Datenfehler:\n- ' + fehler.join('\n- '));
    process.exit(1);
  }
  if (hinweise.length) console.warn('Hinweis:\n- ' + hinweise.join('\n- '));
  if (HAFEN_ERGAENZT) console.warn(`Hinweis: harbor.js kennt nur Stufen bis ${HAFEN_STUFEN}, gerechnet wird dort mit den Plätzen der Stufe ${HAFEN_STUFEN}.`);
  if (args.includes('--pruefen')) {
    console.log(`Daten in Ordnung: ${HAFEN.plaetze.length} Plätze, ${E.stegprojekte.length} Stegprojekte, ${Object.keys(E.bauwerke).length} Bauwerke, ${Object.keys(E.services).length} Services.`);
  } else if (args.includes('--stufe0')) {
    stufe0(wert('--laeufe', 20), args.includes('--json'));
  } else if (args.includes('--langzeit')) {
    langzeit(wert('--laeufe', 12), wert('--langzeit', 4) || 4);
  } else if (args.includes('--verlauf')) {
    const log = [];
    const res = spiel(wert('--verlauf', 1), args.includes('--gemuetlich') ? 'gemuetlich' : 'geschickt', { protokoll: log });
    console.log(log.join('\n')); console.log(res);
  } else {
    bericht(wert('--laeufe', 60), args.includes('--json'));
  }
}
