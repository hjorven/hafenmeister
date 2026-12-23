// Spielstand: Anlegen, Zufall mit Seed, Prüfen und Umbauen beim Laden.
// Kennt weder Three.js noch das DOM. Der Spielstand ist reines JSON.

import { RULES } from './data/rules.js';
import { flaggeAusSeed, flaggeSauber, hafenNameSauber } from './data/hafenflagge.js';

// Version des Spielstand-Kerns (state.version, hier geprüft). Nicht zu verwechseln mit SAVE_VERSION in
// save/storage.js, der Version des ganzen Speicherformats mit Migrationen. Bis W2-01 hießen beide
// SAVE_VERSION. In Welle 2 erhöht nur W2-33 die Version in save/storage.js; STAND_VERSION bleibt 1.
export const STAND_VERSION = 1;

/**
 * Legt einen neuen Spielstand an.
 * @param {object} [opts]
 * @param {number} [opts.seed] Startwert für den Zufall. Gleicher Seed, gleiche Spieleingaben, gleiches Spiel.
 * @param {object} [opts.rules] Regeln, Standard ist RULES.
 */
export function createState({ seed, rules = RULES } = {}) {
  const s = (seed ?? Math.floor(Math.random() * 2 ** 32)) >>> 0;
  const rep = rules.reputation;
  return {
    version: STAND_VERSION,
    seed: s,
    rng: s,
    harborName: '', // Name des Hafens, setzt der Speicherplatz (save/plaetze.js)
    flagge: flaggeAusSeed(s), // eigene Hafenflagge (P44, data/hafenflagge.js), neue Häfen bekommen eine aus dem Seed
    day: 1,
    phase: 'day', // 'day' oder 'evening'
    clock: 0, // Sekunden seit Tagesbeginn, Abend beginnt bei rules.dayLength
    stage: 1,
    region: 'ostsee', // 'ostsee' oder 'nordsee' (nur zwei Reviere)
    money: rules.startMoney ?? 0, // Startgeld aus economy.js (start.geld)
    guests: 0, // abgereiste Gäste insgesamt
    stageGuests: 0, // abgereiste Gäste in der aktuellen Ausbaustufe
    stageFerries: 0, // Abfahrten der Inselfähre in der aktuellen Ausbaustufe (P72, Ziel der Stufe 8)
    ratings: Array(rep.startSamples).fill(rep.start), // letzte Bewertungen, neueste hinten
    award: { level: 0, up: 0, down: 0, best: 0 }, // Auszeichnung des Hafens (P19 C5)
    facilities: Object.fromEntries(Object.keys(rules.facilities).map((k) => [k, 0])),
    office: 0,
    buildings: {}, // Bauprojekte und Anlagen mit Stufe, zum Beispiel { 'steg-d': 1, mole: 2 }
    berths: {}, // Liegeplatz-ID -> Boot-ID oder null (nur belegte Plätze stehen hier)
    boats: {}, // Boot-ID -> Boot, alle Boote, die da sind (wartend oder liegend)
    leaving: {}, // Liegeplatz-ID -> { boatId, elapsed }: Boot legt gerade ab, Box noch belegt
    queue: [], // Boot-IDs an der Einfahrt, älteste zuerst
    upcoming: [], // heute noch erwartete Boote, sortiert nach arriveAt
    scheduledDay: 0, // für welchen Tag die Ankünfte schon ausgewürfelt sind
    nextId: 1,
    modules: {}, // Spielstände anderer Module (Ereignisse, Services ...), je Modul ein JSON-Objekt
    logbook: {}, // Bootsart -> Modell-IDs, die schon angelegt haben
    stats: {
      dayIncome: 0,
      bestDayIncome: 0,
      totalIncome: 0,
      turnedAway: 0,
      turnedAwayToday: 0,
    },
  };
}

export { random, randomInt, randomRange, randomWeighted, randomPick } from './random.js';

// ---------------------------------------------------------------------------
// Speichern und Laden

/** Spielstand als JSON-Text. */
export function serialize(state) {
  return JSON.stringify(state);
}

/** Liest einen JSON-Text, prüft ihn und hebt ältere Versionen an. Wirft bei kaputten Daten einen Fehler. */
export function deserialize(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Spielstand ist kein gültiges JSON');
  }
  return validate(migrate(data));
}

function migrate(data) {
  if (!data || typeof data !== 'object') throw new Error('Spielstand ist leer');
  if (typeof data.version !== 'number') throw new Error('Spielstand hat keine Version');
  if (data.version > STAND_VERSION) throw new Error('Spielstand stammt aus einer neueren Spielversion');
  // Hier kommen später Schritte von Version n zu n+1 hinzu.
  return data;
}

function validate(data) {
  const fresh = createState({ seed: 0 });
  // Hafenflagge (P44): nur bekannte Muster, Farben und Zeichen; fehlt sie, kommt die Flagge zum Seed
  data.flagge = flaggeSauber(data.flagge, Number.isFinite(data.seed) ? data.seed : 0);
  // Felder, ohne die nichts geht. Alle anderen fehlenden Felder werden mit Startwerten ergänzt.
  for (const key of ['day', 'stage', 'money', 'boats', 'berths', 'ratings']) {
    if (!(key in data)) throw new Error(`Spielstand unvollständig: ${key} fehlt`);
  }
  for (const key of Object.keys(fresh)) {
    if (!(key in data)) data[key] = fresh[key];
    if (typeof data[key] !== typeof fresh[key] && fresh[key] !== null) {
      throw new Error(`Spielstand fehlerhaft: ${key} hat den falschen Typ`);
    }
  }
  if (!Array.isArray(data.ratings) || !Array.isArray(data.queue) || !Array.isArray(data.upcoming)) {
    throw new Error('Spielstand fehlerhaft: Listen beschädigt');
  }
  if (!Number.isFinite(data.money) || !Number.isFinite(data.day)) {
    throw new Error('Spielstand fehlerhaft: Zahlen beschädigt');
  }
  tiefPruefen(data);
  return data;
}

const istObjekt = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const zahlIn = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;

/**
 * Prüft verschachtelte Daten (roadmap C03), bevor ein Stand übernommen wird. Falsche Typen und
 * unmögliche Zahlen werfen einen Fehler; lose Verweise (Platz zeigt auf ein Boot, das es nicht gibt)
 * werden entfernt, damit ein leicht beschädigter Stand trotzdem lädt.
 */
function tiefPruefen(data) {
  const fehler = (was) => { throw new Error(`Spielstand fehlerhaft: ${was}`); };
  for (const key of ['boats', 'berths', 'buildings', 'facilities', 'modules', 'leaving', 'logbook', 'stats']) {
    if (!istObjekt(data[key])) fehler(`${key} ist kein Objekt`);
  }
  if (!Number.isInteger(data.day) || !zahlIn(data.day, 1, 1e6)) fehler('Tag');
  if (!Number.isInteger(data.stage) || !zahlIn(data.stage, 1, 20)) fehler('Stufe');
  if (!zahlIn(data.money, -1e12, 1e12)) fehler('Geld');
  if (!zahlIn(data.clock, 0, 1e7)) fehler('Uhrzeit');
  if (!Number.isFinite(data.seed) || !Number.isFinite(data.rng)) fehler('Zufall');
  if (data.ratings.length > 10000 || !data.ratings.every((r) => zahlIn(r, 0, 5))) fehler('Bewertungen');
  // Tag jeder Bewertung (Ruf über die letzten Tage, P19); fehlt in älteren Spielständen
  if (data.ratingDays != null && (!Array.isArray(data.ratingDays) || data.ratingDays.length > data.ratings.length
    || !data.ratingDays.every((t) => Number.isInteger(t) && t >= 0))) fehler('Tage der Bewertungen');
  // Auszeichnung des Hafens (P19 C5); fehlt in älteren Spielständen
  if (data.award != null && (!istObjekt(data.award)
    || !['level', 'up', 'down', 'best'].every((k) => data.award[k] == null || (Number.isInteger(data.award[k]) && zahlIn(data.award[k], 0, 1000)))))
    fehler('Auszeichnung');
  const boote = Object.entries(data.boats);
  if (boote.length > 5000) fehler('zu viele Boote');
  let hoechste = 0;
  for (const [key, b] of boote) {
    if (!istObjekt(b) || !Number.isFinite(b.id) || String(b.id) !== key) fehler(`Boot ${key}`);
    if (typeof b.status !== 'string') fehler(`Boot ${key} ohne Zustand`);
    for (const f of ['length', 'beam', 'draft']) if (f in b && !zahlIn(b[f], 0, 1000)) fehler(`Boot ${key}: ${f}`);
    if (b.berthId != null && typeof b.berthId !== 'string') fehler(`Boot ${key}: Platz`);
    hoechste = Math.max(hoechste, b.id);
  }
  if (!Number.isInteger(data.nextId) || data.nextId <= hoechste) data.nextId = Math.floor(hoechste) + 1;
  // Bauwerke (W2-33, Welle 1 speichern C2): Stufen sind ganze Zahlen 0 bis 20. Eine kaputte Stufe ('x', -1, 2.5)
  // warf vorher still Gäste aus ihren Boxen (die Bauten galten als nicht gebaut). Lesbare Zahlen werden
  // gerundet und begrenzt, Unlesbares gilt als gebaut (Stufe 1): lieber ein Steg zu viel als Gäste ohne Box.
  for (const [id, stufe] of Object.entries(data.buildings)) {
    if (Number.isInteger(stufe) && stufe >= 0 && stufe <= 20) continue;
    const n = typeof stufe === 'boolean' ? Number(stufe) : Number(stufe);
    data.buildings[id] = Number.isFinite(n) && typeof stufe !== 'object' ? Math.max(0, Math.min(20, Math.round(n))) : 1;
    if (typeof console !== 'undefined') console.info(`Spielstand geprüft: Bauwerk ${id} hatte die Stufe ${JSON.stringify(stufe)}, jetzt ${data.buildings[id]}`);
  }
  // Module (C3): jedes Modul hat ein eigenes Objekt; was kein Objekt ist, startet leer (das Modul legt neu an)
  for (const [name, wert] of Object.entries(data.modules)) {
    if (istObjekt(wert) || wert == null) continue;
    data.modules[name] = {};
    if (typeof console !== 'undefined') console.info(`Spielstand geprüft: Modul ${name} war beschädigt und startet neu`);
  }
  for (const [platz, id] of Object.entries(data.berths)) {
    if (!data.boats[id]) delete data.berths[platz];
  }
  // Logbuch (P21): je Bootsart eine Liste von Modell-IDs (Text), alles andere fällt weg
  for (const [typ, liste] of Object.entries(data.logbook)) {
    if (!Array.isArray(liste)) { delete data.logbook[typ]; continue; }
    data.logbook[typ] = [...new Set(liste.filter((x) => typeof x === 'string' && x.length < 40))];
  }
  data.queue = data.queue.filter((id) => data.boats[id]);
  data.upcoming = data.upcoming.filter((u) => u !== null && (typeof u === 'object' || data.boats[u]));
  // Hafenname: nur Text aus erlaubten Zeichen, höchstens 32 Zeichen (Audit C05, data/hafenflagge.js)
  data.harborName = hafenNameSauber(typeof data.harborName === 'string' ? data.harborName : '', '');
}

// Speichern im Browser, Speicherplätze, Export und Import: web/js/save/ (ein Speicherweg,
// docs/speichern.md). Der frühere Rückfall unter 'hafenmeister.save' mit Kurztext "HM1:"
// wird von save/plaetze.js beim ersten Start übernommen, "HM1:"-Texte liest save/storage.js.

// ---------------------------------------------------------------------------
// Start im Browser: main.js ruft init(game) auf. Die Anbindung liegt in bridge.js,
// damit diese Datei ohne Browser testbar bleibt.

export async function init(game) {
  const { initBridge } = await import('./bridge.js');
  return initBridge(game);
}
