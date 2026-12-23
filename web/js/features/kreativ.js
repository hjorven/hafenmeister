// Kreativmodus (Roadmap P45, F24). Beschreibung: docs/kreativ.md. Zahlen: ECONOMY.kreativ.
//
// Ein eigener Spielstand zum freien Bauen und Gestalten, ohne Geld und ohne Zeitdruck:
// - Angelegt unter Spielstände, Neues Spiel, Spielart "Kreativ" (save/save-panel.js, save/index.js) mit
//   frei gewählter Startstufe 1 bis 9 und beiden Revieren. Was ein Spieler bis dahin gebaut hätte, steht schon:
//   Stufenprojekte, Stege, Versorgung, Hafenbüro und Services der früheren Stufen (je Wahlplatz die erste Option).
// - Die Kasse steht immer auf ECONOMY.kreativ.kasse: Alles im Baumenü ist kostenlos, nichts muss angespart werden.
// - Ausbaustufen gehen jederzeit, ohne Gäste- und Rufziel und ohne Bauabschnitte über Nacht (sim.canAdvanceStage,
//   ui/bauen/).
// - Erfolge zählen nicht, Tagesziele gibt es nicht, der Hafen schaltet die Nordsee nicht frei (save/reviere.js).
// - Gäste kommen trotzdem: Der Hafen lebt, man sieht, wie die Boote das Gebaute nutzen.
// - "Gestalten": Bänke, Bäume, Kübel, Laternen und Hafenkram einzeln frei auf das Land setzen, drehen und wieder
//   wegnehmen (ui/kreativ-gestalten.js, Bild in render/verschoenern-bild.js).
//
// Die Regeln (alles außer init) laufen ohne Browser, getestet in tests/kreativ.test.mjs.
// Spielstand: state.modules.kreativ = { an: true, startStufe, deko: [{ a: art, x, z, d: dreh }] } (Weltmeter, Bogenmaß)
// Schnittstelle: game.kreativ = { an(), stuecke(), setzen(art, x, z, dreh), entfernen(i), verschieben(i, x, z, dreh?), drehen(i, schritt),
//   naechstes(x, z, max), zielDaten(), gestalten(auf?) }
// Ereignisse: 'kreativ:deko' { art, grund: 'neu' | 'weg' | 'dreh', index }.

import * as sim from '../sim.js';
import { ECONOMY } from '../data/economy.js';
import { regelnBereit } from './regeln-bereit.js';
import { erstelleRegeln, neuerZustand } from '../services/rules.js';

export const KREATIV = ECONOMY.kreativ ?? { kasse: 1000000, maxStuecke: 150 };

/**
 * Stücke zum freien Setzen. r: Platzbedarf (Halbmesser in Metern), quelle: woher das Modell kommt
 * ('deko': render/verschoenern-bild.js, 'ziel': features/ziel-deko.js), blick: dreht sich beim Setzen zum Wasser.
 */
export const STUECKE = [
  { id: 'baenke', name: 'Bank', kurz: 'Bank', r: 1.2, quelle: 'deko', blick: true, sym: 'bank' },
  { id: 'baeume', name: 'Baum', kurz: 'Baum', r: 1.8, quelle: 'deko', sym: 'baum' },
  { id: 'kuebel', name: 'Blumenkübel', kurz: 'Kübel', r: 0.7, quelle: 'deko', sym: 'kuebel' },
  { id: 'laternen', name: 'Laterne', kurz: 'Laterne', r: 0.45, quelle: 'deko', sym: 'laterne' },
  { id: 'rettungsring', name: 'Rettungsring', kurz: 'Ring', r: 0.7, quelle: 'ziel', blick: true, sym: 'rettungsring' },
  { id: 'anker', name: 'Alter Anker', kurz: 'Anker', r: 1.1, quelle: 'ziel', sym: 'anker' },
  { id: 'fischkisten', name: 'Fischkisten', kurz: 'Kisten', r: 1.3, quelle: 'ziel', sym: 'fischkisten' },
  { id: 'tonne', name: 'Alte Tonne', kurz: 'Tonne', r: 0.9, quelle: 'ziel', sym: 'tonne' },
];
export const stueckDef = (art) => STUECKE.find((s) => s.id === art) ?? null;

/** Startstufen, die das Fenster "Neues Spiel" anbietet. */
export const START_STUFEN = [1, 2, 3, 4, 5, 6, 7, 8, 9];   // Stufe 7 Hafenstadt seit P70, Stufe 8 Fährhafen seit P71, Stufe 9 Werfthafen seit P72

/** Ist dieser Spielstand ein Kreativ-Hafen? */
export const istKreativ = (state) => state?.modules?.kreativ?.an === true;

const zahl = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const rund = (v, n = 100) => Math.round(v * n) / n;
const VOLL = Math.PI * 2;
const winkel = (w) => rund(((w % VOLL) + VOLL) % VOLL, 1000);

/** Spielstand des Kreativmodus, aufgeräumt (unbekannte Stücke, kaputte Zahlen, zu viele fallen weg). */
export function kreativState(state) {
  state.modules ||= {};
  const m = (state.modules.kreativ ||= { an: false });
  m.an = m.an === true;
  const liste = Array.isArray(m.deko) ? m.deko : [];
  m.deko = liste
    .filter((s) => s && typeof s === 'object' && stueckDef(s.a) && zahl(s.x) != null && zahl(s.z) != null && Math.abs(s.x) < 5000 && Math.abs(s.z) < 5000)
    .slice(0, KREATIV.maxStuecke)
    .map((s) => ({ a: s.a, x: rund(s.x), z: rund(s.z), d: winkel(zahl(s.d) ?? 0) }));
  if (m.startStufe != null && !START_STUFEN.includes(m.startStufe)) m.startStufe = 1;
  return m;
}

/**
 * Macht aus einem frischen Spielstand einen Kreativ-Hafen auf Stufe stufe (wie ?stufe=n: alles bis dahin
 * gebaut, Versorgung der früheren Stufen, guter Ruf), aber als echten Spielstand, der gespeichert wird.
 */
export function kreativStart(state, rules, stufe = 1) {
  const n = START_STUFEN.includes(stufe) ? stufe : 1;
  if (n > 1) {
    sim.applyTestStage(state, { rules }, n);
    delete state.testmodus;
    kreativAusbau(state, rules, n);
  }
  state.modules ||= {};
  state.modules.kreativ = { an: true, startStufe: n, deko: [] };
  // Einführung, Geschenk fürs erste Bauwerk und Sparziele gehören zum normalen Spiel
  state.modules.einstieg = { fertig: true, erledigt: [] };
  state.money = KREATIV.kasse;
  return state;
}

/**
 * Hafenbüro und Services, die ein Spieler bis Stufe n gebaut hätte (Welle 1, kreativ B2): jede Büro- und
 * Service-Stufe, die schon in einer früheren Hafenstufe baubar war, dazu die geschenkten Services der Stufe n
 * (Fähre, Werft). Auf einem Wahlplatz steht die erste Option (wer sie baut, kommt im Katalog zuerst); die andere
 * baut der Spieler im Baumenü kostenlos um. Bau-Voraussetzungen (braucht) gelten wie im Spiel, der Ruf zählt nicht.
 */
export function kreativAusbau(state, rules, n) {
  const o = rules?.office;
  if (o?.cost) {
    let lvl = 0;
    for (let k = 1; o.cost[k] != null; k++) if ((o.fromStage?.[k] ?? 1) < n) lvl = k; else break;
    state.office = Math.max(state.office || 0, lvl);
  }
  const R = erstelleRegeln();
  state.modules ||= {};
  const z = state.modules.services?.gebaut ? state.modules.services : neuerZustand();
  const kontext = { stufe: n - 1, ruf: 5, immer: true, tag: state.day ?? 1 };
  // Mehrere Runden, weil manches erst nach einem anderen Service geht (Fischhalle nach Räucherei)
  for (let runde = 0, neu = true; neu && runde < 12; runde++) {
    neu = false;
    for (const s of R.liste(z, { stufe: n - 1 })) {
      for (let p = R.pruefe(z, s.id, kontext); p.ok && !p.umbau; p = R.pruefe(z, s.id, kontext)) {
        R.bauen(z, s.id, kontext);
        neu = true;
      }
    }
  }
  R.geschenke(z, { stufe: n, tag: kontext.tag });
  state.modules.services = z;
  return state;
}

/** Kasse auffüllen (und nie über die Kreativ-Kasse wachsen lassen). true, wenn sich etwas geändert hat. */
export function kasseAuffuellen(state) {
  if (!istKreativ(state) || state.money === KREATIV.kasse) return false;
  state.money = KREATIV.kasse;
  return true;
}

/** Stück setzen. Ob der Platz an Land frei ist, prüft das Bild (game.verschoenern.platzFrei). */
export function stueckSetzen(state, art, x, z, dreh = 0) {
  if (!istKreativ(state)) return { ok: false, grund: 'modus' };
  if (!stueckDef(art)) return { ok: false, grund: 'art' };
  if (zahl(x) == null || zahl(z) == null) return { ok: false, grund: 'ort' };
  const m = kreativState(state);
  if (m.deko.length >= KREATIV.maxStuecke) return { ok: false, grund: 'voll' };
  m.deko.push({ a: art, x: rund(x), z: rund(z), d: winkel(zahl(dreh) ?? 0) });
  return { ok: true, index: m.deko.length - 1 };
}

export function stueckEntfernen(state, i) {
  const m = kreativState(state);
  if (!Number.isInteger(i) || i < 0 || i >= m.deko.length) return { ok: false };
  const [weg] = m.deko.splice(i, 1);
  return { ok: true, stueck: weg };
}

/** Setzt ein Stück an eine neue Stelle (dreh: neue Drehung oder null für die alte). */
export function stueckVerschieben(state, i, x, z, dreh = null) {
  const m = kreativState(state);
  const s = m.deko[i];
  if (!s || zahl(x) == null || zahl(z) == null) return { ok: false };
  s.x = rund(x);
  s.z = rund(z);
  if (zahl(dreh) != null) s.d = winkel(dreh);
  return { ok: true };
}

/** Dreht ein Stück um schritt (Standard: eine Achteldrehung). */
export function stueckDrehen(state, i, schritt = Math.PI / 4) {
  const m = kreativState(state);
  const s = m.deko[i];
  if (!s) return { ok: false };
  s.d = winkel(s.d + schritt);
  return { ok: true, dreh: s.d };
}

/** Index des Stücks, das (x, z) am nächsten liegt, höchstens max Meter plus seinem Halbmesser entfernt. */
export function naechstesStueck(state, x, z, max = 1.5) {
  const liste = state?.modules?.kreativ?.deko ?? [];
  let best = -1;
  let bd = Infinity;
  liste.forEach((s, i) => {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d <= max + (stueckDef(s.a)?.r ?? 1) && d < bd) { bd = d; best = i; }
  });
  return best;
}

// ---------------------------------------------------------------------------
// Im Browser

export async function init(game) {
  const api = await regelnBereit(game);
  const st = () => api.state;
  const an = () => istKreativ(st());

  // Zum Ausprobieren im Testmodus: ?stufe=3&kreativ=1 (der echte Spielstand bleibt unberührt)
  try {
    const q = new URLSearchParams(location.search);
    if (q.get('kreativ') === '1' && st()?.testmodus && !an()) {
      st().modules.kreativ = { an: true, startStufe: st().stage, deko: [] };
      st().modules.einstieg = { fertig: true, erledigt: [] };
    } else if (q.get('kreativ') === '1' && !st()?.testmodus) {
      // Allein würde der Schalter den echten Spielstand verändern: er wirkt nur mit ?stufe=n (docs/tests.md)
      console.info('?kreativ=1 wirkt nur zusammen mit ?stufe=n, zum Beispiel ?stufe=4&kreativ=1. Einen echten Kreativ-Hafen legst du unter Neues Spiel an.');
    }
  } catch { /* ohne Adresse */ }

  function zeige() {
    const k = an();
    document.body.classList.toggle('hm-kreativ', k);
    if (k) kreativState(st());
    if (k && kasseAuffuellen(st())) game.emit('sim:change', { reason: 'kreativ' });
  }
  zeige();
  // Kasse nach jedem Kauf wieder auffüllen, im nächsten Bild (Käufe rechnen im selben Zug mit dem Preis)
  game.onTick?.(() => { if (an() && st().money !== KREATIV.kasse) { kasseAuffuellen(st()); game.emit('sim:change', { reason: 'kreativ' }); } });
  game.on('ready', zeige);
  game.on('sim:change', (e) => { if (e?.reason === 'load' || e?.reason === 'new') zeige(); });

  // Ziel-Fähnchen links (ui/oberflaeche.js): statt Gäste, Ruf und Kasse nur "jederzeit ausbauen"
  function zielDaten() {
    if (!an()) return null;
    const adv = game.sim.canAdvanceStage?.();
    if (!adv?.goal) {
      return { titel: 'Kreativ', kopf: 'Kreativmodus: Dein Hafen ist ganz ausgebaut. Gestalte ihn weiter mit Deko.', zeilen: [], fertig: true, zahl: 'frei',
        aktion: { text: 'Gestalten', tun: () => gestalten(true) } };
    }
    return {
      titel: 'Ausbau', kopf: `Kreativmodus: ${adv.goal.name ?? 'nächste Ausbaustufe'} geht jederzeit, ohne Kosten.`, zeilen: [], fertig: true, zahl: 'frei',
      aktion: game.bauen?.oeffnen ? { text: 'Im Baumenü ausbauen', tun: () => game.bauen.oeffnen('hafen') } : null,
    };
  }

  // Jede Änderung gleich sichern (wie nach jedem Kauf), kurz gesammelt, falls schnell hintereinander gesetzt wird
  let sichern = 0;
  const melde = (art, grund, index) => {
    game.emit('kreativ:deko', { art, grund, index });
    clearTimeout(sichern);
    sichern = setTimeout(() => { if (!st()?.testmodus) game.spielstand?.speichern?.(); }, 400);
  };
  let gestaltenMod = null;
  function gestalten(auf) {
    if (!an()) return;
    gestaltenMod?.auf?.(auf);
  }

  game.kreativ = {
    an,
    zahlen: KREATIV,
    stuecke: () => (st()?.modules?.kreativ?.deko ?? []).map((s) => ({ ...s })),
    setzen(art, x, z, dreh = 0) {
      const r = stueckSetzen(st(), art, x, z, dreh);
      if (r.ok) melde(art, 'neu', r.index);
      return r;
    },
    entfernen(i) {
      const r = stueckEntfernen(st(), i);
      if (r.ok) melde(r.stueck.a, 'weg', i);
      return r;
    },
    verschieben(i, x, z, dreh = null) {
      const r = stueckVerschieben(st(), i, x, z, dreh);
      if (r.ok) melde(st().modules.kreativ.deko[i].a, 'neu', i);
      return r;
    },
    drehen(i, schritt) {
      const r = stueckDrehen(st(), i, schritt);
      if (r.ok) melde(st().modules.kreativ.deko[i].a, 'dreh', i);
      return r;
    },
    naechstes: (x, z, max) => naechstesStueck(st(), x, z, max),
    zielDaten,
    gestalten,
  };

  // Nach einem Ausbau stehen neue Gebäude, Wege und Anlagen: Stücke, die jetzt im Weg wären, räumt der Hafen ab.
  // (Bänke auf dem neuen Kai sollen niemanden einsperren.) Die automatische Deko weicht den Stücken von selbst aus.
  function nachAusbau() {
    if (!an() || !game.verschoenern?.platzFrei) return;
    const liste = st().modules.kreativ.deko;
    let weg = 0;
    for (let i = liste.length - 1; i >= 0; i--) {
      const s = liste[i];
      const r = game.verschoenern.platzFrei(s.x, s.z, stueckDef(s.a)?.r ?? 1, i);
      if (!r.ok && r.grund !== 'deko') { liste.splice(i, 1); weg++; }
    }
    if (!weg) return;
    melde(null, 'weg', -1);
    game.banner?.zeige?.('hinweis', weg === 1 ? 'Ein Stück ist dem Ausbau gewichen' : `${weg} Stücke sind dem Ausbau gewichen`,
      'Wo jetzt Gebäude, Wege oder Bauplätze sind, wurden Bänke, Bäume und Hafenkram abgeräumt. Unter „Gestalten“ setzt du sie neu.', 8);
  }
  game.on('stufe', () => setTimeout(nachAusbau, 400));

  // Bedienung "Gestalten" (Chip links, Tafel mit Stücken) nur, wenn sie gebraucht wird
  import('../ui/kreativ-gestalten.js').then((m) => { gestaltenMod = m.init(game); }).catch((err) => console.error('Kreativmodus: Gestalten', err));
}
