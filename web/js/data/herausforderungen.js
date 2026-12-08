// Herausforderungen mit Seed (Roadmap P42, F21). Beschreibung: docs/herausforderungen.md.
//
// Sonderregeln, die beim Gründen eines Hafens unter "Neues Spiel" gewählt werden und danach fest zum Hafen
// gehören (nicht abschaltbar). Zusammen mit dem Startwert ergeben sie eine Herausforderung, die man als
// Hafen-Code (data/hafencode.js) weitergeben kann: Wer den Code öffnet, spielt dieselbe Welt mit denselben Regeln.
//
// Spielstand: state.modules.herausforderung = { regeln: ['segler', ...] } (nur bekannte ids, in der Reihenfolge
// von REGELN). Ein Stand ohne das Modul ist ein normaler Hafen. Kein neuer SAVE_VERSION nötig: Das Modul ist neu,
// ältere Stände haben es nicht, beim Laden räumt herausforderungState() auf.
//
// Wirkung (ohne Browser, in sim.js eingehängt, damit Zeitraffer und Tests sie genauso sehen):
// - 'segler':    Motorboote kommen nicht als Gäste (modifiers().motorGuests = false, sim.eligibleTypes).
// - 'ohneBuero': Das Hafenbüro lässt sich nicht bauen (sim.upgradeOffice, Baumenü zeigt es gesperrt).
// - 'doppelt':   Doppelt so viele Ankünfte (modifiers().arrivalFactor x 2).
// Erfolge, die in einem solchen Hafen erreicht werden, tragen die Regeln mit (features/erfolge-daten.js).
//
// Neue Regeln nur hinten anhängen: Ihre Stelle in REGELN ist ihr Bit im Hafen-Code.
import { tr } from '../i18n.js';

export const REGELN = [
  { id: 'segler', name: tr('Nur Segler'), kurz: tr('Nur Segler'), sym: 'wind',
    text: tr('Motorboote bleiben weg. Es kommen nur Segler, Ruderer und Paddler: weniger Gäste, jeder zählt.') },
  { id: 'ohneBuero', name: tr('Ohne Hafenbüro'), kurz: tr('Ohne Büro'), sym: 'muenze',
    text: tr('Kein Funk, kein Kassenautomat, keine Leitstelle, keine Preistafel. Einweisen und Kassieren bleibt Handarbeit.') },
  { id: 'doppelt', name: tr('Doppelte Ankünfte'), kurz: tr('Doppelt'), sym: 'holzboot',
    text: tr('Doppelt so viele Boote wollen herein. Wer keinen Platz findet, fährt weiter und schimpft.') },
];
export const REGEL_BY_ID = new Map(REGELN.map((r) => [r.id, r]));

const istObjekt = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Saubere Liste von Regel-ids: nur bekannte, ohne doppelte, in der Reihenfolge von REGELN. */
export function regelnSauber(liste) {
  const roh = Array.isArray(liste) ? liste.filter((x) => typeof x === 'string') : [];
  return REGELN.map((r) => r.id).filter((id) => roh.includes(id));
}

/** Regeln eines Spielstands (immer eine Liste, auch ohne Modul). Liest nur, ändert nichts. */
export function regelnVon(state) {
  const m = state?.modules?.herausforderung;
  return istObjekt(m) ? regelnSauber(m.regeln) : [];
}

export const regelAn = (state, id) => regelnVon(state).includes(id);
export const istHerausforderung = (state) => regelnVon(state).length > 0;

/** Räumt das Modul beim Laden auf (unbekannte Regeln fallen weg). Gibt die Liste zurück. */
export function herausforderungState(state) {
  if (!state) return [];
  const m = state.modules?.herausforderung;
  if (m === undefined) return [];
  const regeln = istObjekt(m) ? regelnSauber(m.regeln) : [];
  if (regeln.length) state.modules.herausforderung = { regeln };
  else delete state.modules.herausforderung;
  return regeln;
}

/** Setzt die Regeln eines neuen Hafens (leere Liste: normaler Hafen). */
export function regelnSetzen(state, liste) {
  const regeln = regelnSauber(liste);
  state.modules ||= {};
  if (regeln.length) state.modules.herausforderung = { regeln };
  else delete state.modules.herausforderung;
  return regeln;
}

/** Modifikator für sim.modifiers (null ohne Regel, die Boote betrifft). */
export function regelModifikator(state) {
  const r = regelnVon(state);
  if (!r.length) return null;
  const m = {};
  if (r.includes('doppelt')) m.arrivalFactor = 2;
  if (r.includes('segler')) m.motorGuests = false;
  return Object.keys(m).length ? m : null;
}

/** Regeln als Bitmaske für den Hafen-Code (Bit i = REGELN[i]). */
export const regelnMaske = (liste) => regelnSauber(liste).reduce((m, id) => m | (1 << REGELN.findIndex((r) => r.id === id)), 0);

/** Bitmaske -> Liste. Unbekannte Bits: null (Code aus neuerer Version). */
export function regelnAusMaske(maske) {
  if (!Number.isInteger(maske) || maske < 0 || maske >= 2 ** REGELN.length) return null;
  return REGELN.filter((_, i) => maske & (1 << i)).map((r) => r.id);
}

/** Kurzer Text für Listen: "Nur Segler, Doppelt". */
export const regelnText = (liste, lang = false) => regelnSauber(liste).map((id) => (lang ? REGEL_BY_ID.get(id).name : REGEL_BY_ID.get(id).kurz)).join(', ');
