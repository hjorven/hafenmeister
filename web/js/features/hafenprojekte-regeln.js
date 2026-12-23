// Hafenprojekte: Regeln ohne Browser (W2-25, docs/hafenprojekte.md). Zahlen: ECONOMY.hafenprojekte.
//
// Nach dem Regionsabschluss stehen im Baumenü (Reiter Hafen) große Vorhaben für Ort und Hafen. Jedes hat
// vier Abschnitte; ein Bautrupp baut einen Abschnitt zur Zeit, fertig nach ECONOMY.hafenprojekte.bautage
// Nächten. Preis je Abschnitt in Tageswerten der aktuellen Stufe (ECONOMY.endlos.tageswert). Jeder fertige
// Abschnitt hebt die Bewertung jedes Gastes um anker (Hook 'schoen') und steht sichtbar im Hafen
// (render/hafenprojekte-bild.js). Keine laufenden Kosten, nichts verfällt.
//
// Spielstand: state.modules.hafenprojekte = { gebaut: { [id]: Abschnitte }, bau: { id, nr, bisTag } | null }
// Ereignis aus dem Nacht-Hook: { type: 'projektFertig', id, nr, fertig } (fertig: letzter Abschnitt).

import * as sim from '../sim.js';
import { ECONOMY } from '../data/economy.js';
import { tageswert } from './saisonziele-regeln.js';

export const ZAHLEN = ECONOMY.hafenprojekte ?? { bautage: 1, projekte: {} };
export const IDS = Object.keys(ZAHLEN.projekte ?? {});

/** Namen und Texte je Projekt und Abschnitt (nur Worte, Zahlen in ZAHLEN). */
export const TEXTE = {
  pavillon: {
    name: 'Musikpavillon im Hafenpark',
    satz: 'Ein Pavillon auf dem Rasen am Hafen, wo abends die Shantys spielen.',
    abschnitte: ['Rasen und Fundament', 'Säulen und Geländer', 'Dach mit Wetterfahne', 'Lichterkette und Bänke'],
  },
  museum: {
    name: 'Hafenmuseum in der Fischerkate',
    satz: 'Die alte Fischerkate wird Museum für das, was der Hafen erlebt hat.',
    abschnitte: ['Kate herrichten', 'Reetdach neu decken', 'Ausstellung im Garten', 'Museumsschild und Fahnen'],
  },
  leuchtturm: {
    name: 'Hafenleuchtturm',
    satz: 'Ein Leuchtturm am Hafen, rot und weiß, mit Licht für die Nacht.',
    abschnitte: ['Sockel aus Feldstein', 'Turm mauern', 'Rote Ringe malen', 'Laterne mit Leuchtfeuer'],
  },
  museumsschiff: {
    name: 'Museumsschiff an Land',
    satz: 'Ein alter Frachtsegler kommt an Land und wird zum Schiff zum Anfassen.',
    abschnitte: ['Rumpf auf Pallen setzen', 'Deck und Ruderhaus', 'Masten stellen', 'Takelage und Flaggen'],
  },
};

export function projektState(state) {
  state.modules ||= {};
  const m = (state.modules.hafenprojekte ||= {});
  m.gebaut ||= {};
  for (const id of Object.keys(m.gebaut)) {
    const n = Math.floor(Number(m.gebaut[id]) || 0);
    m.gebaut[id] = Math.max(0, Math.min(ZAHLEN.projekte[id]?.kosten.length ?? 0, n));
  }
  if (m.bau && !ZAHLEN.projekte[m.bau.id]) m.bau = null;
  m.bau ??= null;
  return m;
}

/** Fertige Abschnitte eines Projekts (ohne den Spielstand anzufassen). */
export function gebaut(state, id) {
  const n = Math.floor(Number(state?.modules?.hafenprojekte?.gebaut?.[id]) || 0);
  return Math.max(0, Math.min(ZAHLEN.projekte[id]?.kosten.length ?? 0, n));
}

/** Gibt es Hafenprojekte? Nach dem Regionsabschluss, nicht im Kreativmodus (dort ist Geld kein Thema). */
export function offen(state) {
  return !!state?.regionDone && state.modules?.kreativ?.an !== true;
}

/** Preis eines Abschnitts in der aktuellen Stufe. */
export function preis(state, id, nr) {
  const k = ZAHLEN.projekte[id]?.kosten?.[nr - 1];
  if (k == null) return null;
  return Math.max(1000, Math.round((k * tageswert(state.stage ?? 1)) / 1000) * 1000);
}

/**
 * Was im Baumenü steht: je Projekt der nächste Abschnitt.
 * { id, nr, von, kosten, name, abschnitt, gesperrt, imBau, fertig }
 */
export function angebote(state) {
  if (!offen(state)) return [];
  const m = state.modules?.hafenprojekte;
  const bau = m?.bau ?? null;
  const out = [];
  for (const id of IDS) {
    const von = ZAHLEN.projekte[id].kosten.length;
    const n = gebaut(state, id);
    if (n >= von) continue;
    const t = TEXTE[id] ?? { name: id, abschnitte: [] };
    const imBau = bau?.id === id;
    out.push({
      id, nr: n + 1, von, kosten: preis(state, id, n + 1), name: t.name, abschnitt: t.abschnitte[n] ?? `Abschnitt ${n + 1}`,
      imBau, gesperrt: imBau ? 'Baustelle läuft, morgen fertig' : bau ? `Der Bautrupp baut gerade am ${TEXTE[bau.id]?.name ?? bau.id}` : null,
    });
  }
  return out;
}

/** Abschnitt beauftragen. bezahle(kosten) bucht die Ausgabe. { ok, grund?, angebot? } */
export function kaufen(state, id, bezahle = (k) => sim.spend(state, k, 'bau')) {
  const a = angebote(state).find((x) => x.id === id);
  if (!a) return { ok: false, grund: 'unbekannt' };
  if (a.gesperrt) return { ok: false, grund: 'bautrupp' };
  if (state.money < a.kosten || !bezahle(a.kosten)) return { ok: false, grund: 'geld' };
  const m = projektState(state);
  m.bau = { id, nr: a.nr, bisTag: (state.day ?? 1) + Math.max(1, ZAHLEN.bautage ?? 1) };
  return { ok: true, angebot: a };
}

/** Anker, um die jeder Gast den Hafen besser bewertet (alle fertigen Abschnitte). */
export function bonus(state) {
  let b = 0;
  for (const id of IDS) b += gebaut(state, id) * (ZAHLEN.projekte[id].anker ?? 0);
  return Math.round(b * 1000) / 1000;
}

/** Nachts: Abschnitt fertig, wenn seine Bautage um sind. */
export function nacht({ state, events }) {
  const m = state.modules?.hafenprojekte;
  const bau = m?.bau;
  if (!bau || (state.day ?? 1) + 1 < bau.bisTag) return;
  m.gebaut[bau.id] = Math.max(gebaut(state, bau.id), bau.nr);
  m.bau = null;
  events?.push({ type: 'projektFertig', id: bau.id, nr: bau.nr, fertig: bau.nr >= (ZAHLEN.projekte[bau.id]?.kosten.length ?? 0) });
}

/** Hooks in einen Regel-Kontext hängen (Browser über game.sim.addHook, balance.mjs und Tests über sim.addHook). */
export function haengeEin(addHook, getState) {
  addHook('schoen', () => { const s = getState(); return s ? bonus(s) : 0; });
  addHook('night', nacht);
}
