// Spielstand speichern, laden, exportieren und importieren.
//
// Kennt die Spielregeln nicht: Der Spielzustand (aus js/state.js) wird als
// einfaches JSON-Objekt übergeben und unverändert wieder herausgegeben.
// Alle Pfade sind relativ, damit das Spiel unter /hafenmeister/ läuft.
//
// Hintergrund: Safari auf iPhone und iPad löscht localStorage von Seiten,
// die 7 Tage nicht besucht wurden. Als App auf dem Home-Bildschirm gilt das
// nicht. Darum gibt es zusätzlich Export und Import als Datei.

import { aufbauenAusAltstand } from '../ui/logbuch-daten.js';
import { flaggeSauber } from '../data/hafenflagge.js';

export const SAVE_FORMAT = 'hafenmeister-spielstand';
// Version des Speicherformats (mit MIGRATIONS unten). In Welle 2 erhöht sie nur das Paket W2-33, damit
// parallele Pakete keine zwei Sprünge auf dieselbe Nummer machen (docs/speichern.md). Die Kernversion
// von state.js heißt seit W2-01 STAND_VERSION.
// Version 5 (W2-33, Dezember 2026): Boote verdichtet (save/verdichten.js). P73 (Hafenverbund) nimmt danach 6.
export const SAVE_VERSION = 5;

// Der Spielstand des gerade aktiven Speicherplatzes liegt immer unter KEY_SAVE (auch
// data/stegbild.js liest ihn dort vor dem Start). Die anderen Plätze: save/plaetze.js.
export const KEY_SAVE = 'hafenmeister.spielstand';
export const KEY_BACKUP = 'hafenmeister.spielstand.vorher';
const KEY_META = 'hafenmeister.meta';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

// Umbauten alter Spielstände: MIGRATIONS[n] macht aus Version n die Version n+1.
// Wer das Format von state.js ändert, erhöht SAVE_VERSION und trägt hier ein,
// wie ein alter Stand umgebaut wird. Beispiel:
//   MIGRATIONS[1] = (game) => ({ ...game, ruf: game.ruf ?? 3 });
const MIGRATIONS = {
  // Version 2 (November 2026): Geländeform und Stegbild stehen ausdrücklich im Stand. Ältere Stände
  // stammen aus der Zeit vor den Formen und Varianten: Geländeform 1 (Nehrung), Stegbild 0 (Grundbild).
  // Das Landbild (Felder, Wald, Dorf) braucht kein Feld, es folgt aus dem seed.
  1: (game) => {
    const modules = game.modules && typeof game.modules === 'object' ? { ...game.modules } : {};
    if (!Number.isInteger(modules.gelaende?.nr)) modules.gelaende = { nr: 1 };
    if (!Number.isInteger(modules.stegbild?.nr)) modules.stegbild = { nr: 0 };
    return { ...game, modules };
  },
  // Version 3 (November 2026, P21): Logbuch und Hafenchronik in modules.logbuch. Was schon im Logbuch
  // steht, bleibt (ohne Tag), die letzten Tage aus stats.verlauf werden als Chronik nachgetragen.
  2: (game) => aufbauenAusAltstand(game),
  // Version 4 (November 2026, P44): eigene Hafenflagge in game.flagge. Ältere Häfen bekommen die
  // Flagge, die zu ihrem Seed gehört (jeder Hafen eine andere, immer dieselbe); änderbar im Spiel.
  3: (game) => ({ ...game, flagge: flaggeSauber(game.flagge, Number.isFinite(game.seed) ? game.seed : 0) }),
  // Version 5 (Dezember 2026, W2-33): Boote dürfen verdichtet sein (Marke _v, save/verdichten.js). Ältere Stände
  // haben alle Felder ausgeschrieben und brauchen keinen Umbau. Die Nummer steigt trotzdem, damit eine ältere
  // Spielversion (zum Beispiel aus dem Offline-Vorrat) einen verdichteten Stand nicht falsch liest, sondern
  // "Neuere Version" meldet und nichts überschreibt.
  4: (game) => game,
};

// Verdichter (save/verdichten.js), angemeldet von bridge.js, sobald die Bootsdaten geladen sind.
// Ohne Anmeldung (Werkzeuge, Tests, vor dem Start) wird alles ausgeschrieben gespeichert und nichts entpackt.
let verdichterJetzt = null;

/** Verdichter anmelden: { packen(spiel), entpacken(spiel) } oder null. */
export function setzeVerdichter(v) {
  verdichterJetzt = v && typeof v.packen === 'function' && typeof v.entpacken === 'function' ? v : null;
}

const packen = (game) => {
  if (!verdichterJetzt) return game;
  try { return verdichterJetzt.packen(game); } catch { return game; }
};
const entpacken = (game) => (verdichterJetzt ? verdichterJetzt.entpacken(game) : game);

export class SaveError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'SaveError';
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// Speicher-Zugriff (austauschbar für Tests)

let store = null;

function defaultStore() {
  try {
    const s = globalThis.localStorage;
    const probe = '__hafenmeister_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null; // privater Modus, Speicher gesperrt oder kein Browser
  }
}

function getStore() {
  if (store === null) store = defaultStore();
  return store;
}

/** Der Browserspeicher (localStorage) oder null. Für save/plaetze.js. */
export function speicher() {
  return getStore();
}

/** Nur für Tests: anderen Speicher mit getItem/setItem/removeItem setzen. */
export function _setStore(s) {
  store = s;
}

/** true, wenn der Browser überhaupt speichern darf. */
export function storageAvailable() {
  return getStore() !== null;
}

// ---------------------------------------------------------------------------
// Umschlag: Format, Version, Zeit, Spielzustand

export function wrap(game, now = new Date()) {
  if (game === null || typeof game !== 'object' || Array.isArray(game)) {
    throw new SaveError('ungueltig', 'Der Spielzustand muss ein Objekt sein.');
  }
  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    gespeichert: now.toISOString(),
    spiel: packen(game),
  };
}

/**
 * Prüft einen Umschlag, baut ältere Versionen um und gibt den Spielzustand zurück.
 * Wirft SaveError mit code 'ungueltig' oder 'zu-neu'.
 */
export function unwrap(data) {
  if (data === null || typeof data !== 'object') {
    throw new SaveError('ungueltig', 'Das ist kein Hafenmeister-Spielstand.');
  }
  if (data.format !== SAVE_FORMAT) {
    throw new SaveError('ungueltig', 'Das ist kein Hafenmeister-Spielstand.');
  }
  let version = data.version;
  if (!Number.isInteger(version) || version < 1) {
    throw new SaveError('ungueltig', 'Der Spielstand hat keine gültige Version.');
  }
  if (version > SAVE_VERSION) {
    throw new SaveError('zu-neu',
      'Dieser Spielstand stammt aus einer neueren Version des Spiels. Bitte die Seite neu laden.');
  }
  let game = data.spiel;
  if (game === null || typeof game !== 'object' || Array.isArray(game)) {
    throw new SaveError('ungueltig', 'Der Spielstand ist beschädigt.');
  }
  while (version < SAVE_VERSION) {
    const step = MIGRATIONS[version];
    if (typeof step !== 'function') {
      throw new SaveError('ungueltig', `Spielstand Version ${version} kann nicht umgebaut werden.`);
    }
    game = step(game);
    version += 1;
  }
  game = entpacken(game);
  return { game, savedAt: typeof data.gespeichert === 'string' ? data.gespeichert : null };
}

function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new SaveError('ungueltig', 'Die Datei ist kein gültiger Spielstand.');
  }
}

// ---------------------------------------------------------------------------
// Speichern und Laden im Browser

/**
 * Speichert den Spielzustand. Der vorige Stand bleibt als Sicherung erhalten.
 * Gibt true zurück, wenn gespeichert wurde, sonst false (Speicher voll oder gesperrt).
 */
export function saveGame(game) {
  const s = getStore();
  const text = JSON.stringify(wrap(game));
  if (!s) { letzterFehler = 'kein-speicher'; return false; }
  try {
    const previous = s.getItem(KEY_SAVE);
    if (previous !== null) {
      // Die Sicherung ist zweitrangig: passt sie nicht mehr, geht der laufende Stand vor (W2-33)
      try { s.setItem(KEY_BACKUP, previous); } catch (err) {
        if (!istVoll(err)) throw err;
        try { s.removeItem(KEY_BACKUP); } catch { /* egal */ }
      }
    }
    s.setItem(KEY_SAVE, text);
    updateMeta({ zuletztGespeichert: new Date().toISOString() });
    letzterFehler = null;
    letzteGroesse = text.length;
    return true;
  } catch (err) {
    letzterFehler = istVoll(err) ? 'voll' : 'gesperrt';
    return false;
  }
}

// Warum das letzte saveGame scheiterte (W2-33, Welle 1 speichern B3): 'voll' (Speicher voll), 'gesperrt'
// (Browser lehnt ab, privates Fenster), 'kein-speicher' (kein localStorage) oder null (hat geklappt).
let letzterFehler = null;
let letzteGroesse = 0;

/** Grund des letzten Fehlschlags von saveGame oder null. */
export function speicherFehler() {
  return letzterFehler;
}

/** Zeichen des zuletzt gespeicherten Stands (für die Messung, 0 = noch nichts gespeichert). */
export function letzteStandGroesse() {
  return letzteGroesse;
}

/** Ist der Fehler "Speicher voll"? (QuotaExceededError, Firefox NS_ERROR_DOM_QUOTA_REACHED, alte Codes 22/1014) */
export function istVoll(err) {
  if (!err) return false;
  return err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22 || err.code === 1014
    || (err instanceof SaveError && err.code === 'voll');
}

/**
 * Lädt den letzten Spielstand. Ist er beschädigt, wird die Sicherung versucht.
 * pruefen(game) darf werfen, dann gilt der Stand als beschädigt (strenge Prüfung aus state.js).
 * Gibt { game, savedAt, ausSicherung } oder null zurück.
 */
export function loadGame({ pruefen = null } = {}) {
  const s = getStore();
  if (!s) return null;
  for (const [key, ausSicherung] of [[KEY_SAVE, false], [KEY_BACKUP, true]]) {
    let text = null;
    try { text = s.getItem(key); } catch { text = null; }
    if (text === null) continue;
    try {
      const { game, savedAt } = unwrap(parse(text));
      if (pruefen) pruefen(game); // wirft, wenn state.js den Stand nicht annimmt
      return { game, savedAt, ausSicherung };
    } catch {
      // beschädigt oder unbekannt: nächsten Versuch
    }
  }
  return null;
}

/** true, wenn ein Spielstand im Browser liegt. */
export function hasSave() {
  const s = getStore();
  if (!s) return false;
  try { return s.getItem(KEY_SAVE) !== null; } catch { return false; }
}

/** Löscht Spielstand und Sicherung (neues Spiel). */
export function clearSave() {
  const s = getStore();
  if (!s) return;
  try {
    s.removeItem(KEY_SAVE);
    s.removeItem(KEY_BACKUP);
  } catch { /* nichts zu tun */ }
}

// ---------------------------------------------------------------------------
// Zusatzdaten: wann zuletzt gespeichert und exportiert

export function readMeta() {
  const s = getStore();
  if (!s) return {};
  try {
    const m = JSON.parse(s.getItem(KEY_META) || '{}');
    return m && typeof m === 'object' ? m : {};
  } catch {
    return {};
  }
}

function updateMeta(patch) {
  const s = getStore();
  if (!s) return;
  try {
    s.setItem(KEY_META, JSON.stringify({ ...readMeta(), ...patch }));
  } catch { /* egal */ }
}

/** Ganze Tage seit dem letzten Export, oder null, wenn noch nie exportiert. */
export function daysSinceExport(now = new Date()) {
  const t = Date.parse(readMeta().zuletztExportiert || '');
  if (Number.isNaN(t)) return null;
  return Math.floor((now.getTime() - t) / 86400000);
}

// ---------------------------------------------------------------------------
// Export und Import als Datei

/** Hafenname als Teil eines Dateinamens: "Möwenhafen Süd" -> "moewenhafen-sued". */
export function dateiTeil(name) {
  return String(name ?? '').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

/**
 * Dateiname wie hafenmeister-2026-11-11.json (lokales Datum),
 * mit Hafenname hafenmeister-moewenhafen-2026-11-11.json.
 */
export function exportFileName(now = new Date(), name = '') {
  const p = (n) => String(n).padStart(2, '0');
  const teil = dateiTeil(name);
  return `hafenmeister-${teil ? `${teil}-` : ''}${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

/** Spielstand als Text, z.B. zum Kopieren. */
export function exportText(game) {
  return JSON.stringify(wrap(game), null, 1);
}

/**
 * Text aus einer Datei oder Zwischenablage zurück in einen Spielzustand.
 * Versteht auch den alten Kurztext "HM1:..." (Base64 des reinen Spielzustands), den
 * state.js früher erzeugt hat, damit solche Sicherungen nicht verloren sind.
 */
export function importText(text) {
  if (typeof text !== 'string' || text.trim() === '') {
    throw new SaveError('ungueltig', 'Die Datei ist leer.');
  }
  if (text.length > MAX_IMPORT_BYTES) {
    throw new SaveError('ungueltig', 'Die Datei ist zu groß für einen Spielstand.');
  }
  const t = text.replace(/^\ufeff/, '').trim();
  if (t.startsWith(ALT_EXPORT_PREFIX)) return altenStandLesen(alterKurztext(t));
  return unwrap(parse(t)).game;
}

// ---------------------------------------------------------------------------
// Alter zweiter Speicherweg aus state.js (bis November 2026): reiner Spielzustand mit
// eigenem Feld "version" unter 'hafenmeister.save', Export als "HM1:" + Base64.

const ALT_EXPORT_PREFIX = 'HM1:';

function alterKurztext(text) {
  let bin;
  try {
    bin = atob(text.slice(ALT_EXPORT_PREFIX.length).replace(/\s+/g, ''));
  } catch {
    throw new SaveError('ungueltig', 'Der Spielstand ist beschädigt.');
  }
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return parse(new TextDecoder().decode(bytes));
}

/** Prüft einen reinen Spielzustand aus dem alten Speicherweg grob und gibt ihn zurück. */
export function altenStandLesen(data) {
  if (data === null || typeof data !== 'object' || Array.isArray(data)
    || typeof data.version !== 'number' || !('day' in data) || !('boats' in data)) {
    throw new SaveError('ungueltig', 'Das ist kein Hafenmeister-Spielstand.');
  }
  // Ein alter Stand hat keinen Umschlag und damit keine Version: wie Version 1 umbauen,
  // sonst fehlen später Felder wie modules.stegbild.nr (MIGRATIONS füllen nur Fehlendes).
  let game = data;
  for (let v = 1; v < SAVE_VERSION; v++) game = MIGRATIONS[v](game);
  return game;
}

/** Roher Text des aktiven Spielstands (auch wenn er beschädigt ist) oder null. */
export function rohText() {
  const s = getStore();
  if (!s) return null;
  try { return s.getItem(KEY_SAVE); } catch { return null; }
}

/**
 * Bietet den Spielstand als Datei an.
 * Auf Handy und Tablet öffnet sich, wo möglich, das Teilen-Menü
 * (In Dateien sichern, per Nachricht schicken). Sonst normaler Download.
 * Gibt 'geteilt', 'heruntergeladen' oder 'abgebrochen' zurück.
 */
export async function exportGame(game, { preferShare = isTouchDevice(), hafenName = game?.harborName } = {}) {
  const name = exportFileName(new Date(), hafenName);
  const text = exportText(game);
  const blob = new Blob([text], { type: 'application/json' });

  if (preferShare && typeof File === 'function' && navigator.canShare) {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Hafenmeister Spielstand' });
        updateMeta({ zuletztExportiert: new Date().toISOString() });
        return 'geteilt';
      } catch (err) {
        if (err && err.name === 'AbortError') return 'abgebrochen';
        // sonst unten per Download weiter
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  updateMeta({ zuletztExportiert: new Date().toISOString() });
  return 'heruntergeladen';
}

/** Liest eine gewählte Datei (File) und gibt eine Liste { name, spiel } zurück (siehe importInhalt). */
export async function importFile(file) {
  if (!file) throw new SaveError('abgebrochen', 'Keine Datei gewählt.');
  if (file.size > MAX_IMPORT_BYTES * 8) {
    throw new SaveError('ungueltig', 'Die Datei ist zu groß für einen Spielstand.');
  }
  return importInhalt(await file.text());
}

// ---------------------------------------------------------------------------
// Alle Häfen in einer Datei (Gesamt-Export)

export const SAMMLUNG_FORMAT = 'hafenmeister-sammlung';

/** Text einer Datei mit allen Häfen. plaetze = [{ name, spiel }]. */
export function sammlungText(plaetze, now = new Date()) {
  return JSON.stringify({
    format: SAMMLUNG_FORMAT,
    version: 1,
    gespeichert: now.toISOString(),
    plaetze: plaetze.map(({ name, spiel }) => ({ name, ...wrap(spiel, now) })),
  }, null, 1);
}

/**
 * Liest eine Datei mit einem Hafen (Umschlag oder alter HM1-Text) oder mit allen Häfen.
 * Gibt immer eine Liste [{ name, spiel }] zurück.
 */
export function importInhalt(text) {
  if (typeof text !== 'string' || text.trim() === '') {
    throw new SaveError('ungueltig', 'Die Datei ist leer.');
  }
  const t = text.replace(/^\ufeff/, '').trim();
  if (t.startsWith('{') && t.includes(SAMMLUNG_FORMAT)) {
    const data = parse(t);
    if (data?.format === SAMMLUNG_FORMAT) {
      if (!Array.isArray(data.plaetze)) throw new SaveError('ungueltig', 'Die Datei ist beschädigt.');
      const liste = data.plaetze.map((p) => ({ name: typeof p?.name === 'string' ? p.name : '', spiel: unwrap(p).game }));
      if (!liste.length) throw new SaveError('ungueltig', 'In der Datei ist kein Hafen.');
      return liste;
    }
  }
  const spiel = importText(t);
  return [{ name: typeof spiel.harborName === 'string' ? spiel.harborName : '', spiel }];
}

// ---------------------------------------------------------------------------
// Hafen mitnehmen als Text (W2-33, Welle 1 speichern A1/I1)
//
// Auf dem iPhone hat die App vom Home-Bildschirm einen eigenen Speicher, getrennt von Safari (WebKit Bug
// 181849). Damit der Hafen trotzdem umzieht, gibt es ihn als kurzen Text für die Zwischenablage:
// "HM2:g" + Base64 des gzip-gepackten Umschlags (wie die Datei), ohne CompressionStream "HM2:j" + Base64 des
// Umschlags. Kein Server. Der Text wird wie eine Datei gelesen (unwrap, Prüfung im Fenster).

export const MITNEHMEN_PREFIX = 'HM2:';

function zuBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function ausBase64(text) {
  let bin;
  try { bin = atob(text); } catch { throw new SaveError('ungueltig', 'Der Text ist unvollständig. Bitte noch einmal ganz kopieren.'); }
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function durchStrom(bytes, strom) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(strom)).arrayBuffer());
}

/** Spielstand als Text zum Mitnehmen (Zwischenablage). Gepackt, wo der Browser es kann. */
export async function mitnehmenText(game) {
  const bytes = new TextEncoder().encode(JSON.stringify(wrap(game)));
  if (typeof CompressionStream === 'function') {
    try { return `${MITNEHMEN_PREFIX}g${zuBase64(await durchStrom(bytes, new CompressionStream('gzip')))}`; } catch { /* ungepackt */ }
  }
  return `${MITNEHMEN_PREFIX}j${zuBase64(bytes)}`;
}

/** true, wenn der Text wie ein Mitnehmen-Text aussieht (auch mit Leerzeichen oder Zeilenumbrüchen dazwischen). */
export function istMitnehmenText(text) {
  return typeof text === 'string' && text.replace(/\s+/g, '').startsWith(MITNEHMEN_PREFIX);
}

/**
 * Liest einen eingefügten Text: Mitnehmen-Text (HM2:), Inhalt einer Spielstand-Datei oder alter HM1-Text.
 * Gibt wie importInhalt eine Liste [{ name, spiel }] zurück.
 */
export async function importInhaltText(text) {
  if (typeof text !== 'string' || !text.trim()) throw new SaveError('ungueltig', 'Füge zuerst den kopierten Text ein.');
  if (text.length > MAX_IMPORT_BYTES * 2) throw new SaveError('ungueltig', 'Der Text ist zu lang für einen Spielstand.');
  if (!istMitnehmenText(text)) return importInhalt(text);
  const t = text.replace(/\s+/g, '').slice(MITNEHMEN_PREFIX.length);
  const art = t[0];
  let bytes = ausBase64(t.slice(1));
  if (art === 'g') {
    if (typeof DecompressionStream !== 'function') {
      throw new SaveError('ungueltig', 'Dieser Browser kann den Text nicht entpacken. Nimm den Hafen als Datei mit.');
    }
    try { bytes = await durchStrom(bytes, new DecompressionStream('gzip')); } catch {
      throw new SaveError('ungueltig', 'Der Text ist unvollständig. Bitte noch einmal ganz kopieren.');
    }
  } else if (art !== 'j') throw new SaveError('ungueltig', 'Das ist kein Hafenmeister-Text.');
  if (bytes.length > MAX_IMPORT_BYTES) throw new SaveError('ungueltig', 'Der Text ist zu lang für einen Spielstand.');
  return importInhalt(new TextDecoder().decode(bytes));
}

/** Bietet einen fertigen Text als Datei an (Teilen-Menü oder Download), wie exportGame. */
export async function exportDatei(text, name, { preferShare = isTouchDevice(), merken = true } = {}) {
  const blob = new Blob([text], { type: 'application/json' });
  if (preferShare && typeof File === 'function' && navigator.canShare) {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Hafenmeister Spielstände' });
        if (merken) updateMeta({ zuletztExportiert: new Date().toISOString() });
        return 'geteilt';
      } catch (err) {
        if (err && err.name === 'AbortError') return 'abgebrochen';
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  if (merken) updateMeta({ zuletztExportiert: new Date().toISOString() });
  return 'heruntergeladen';
}

/**
 * Öffnet die Dateiauswahl und gibt die Häfen der gewählten Datei zurück ([{ name, spiel }]).
 * Muss direkt aus einem Klick oder Tipp heraus aufgerufen werden.
 * Ohne accept-Filter, weil iOS .json-Dateien sonst teils ausgraut.
 */
export function pickAndImport() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      input.remove();
      if (!file) {
        reject(new SaveError('abgebrochen', 'Keine Datei gewählt.'));
        return;
      }
      importFile(file).then(resolve, reject);
    }, { once: true });
    input.addEventListener('cancel', () => {
      input.remove();
      reject(new SaveError('abgebrochen', 'Keine Datei gewählt.'));
    }, { once: true });
    document.body.appendChild(input);
    input.click();
  });
}

// ---------------------------------------------------------------------------
// Dauerhaften Speicher anfragen

/**
 * Bittet den Browser, die Daten nicht automatisch zu löschen.
 * Chrome und Firefox entscheiden selbst, Safari ignoriert es meist.
 * Gibt true zurück, wenn der Speicher als dauerhaft gilt.
 */
export async function requestPersistentStorage() {
  try {
    if (!navigator.storage || !navigator.storage.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

function isTouchDevice() {
  try {
    return globalThis.matchMedia ? globalThis.matchMedia('(pointer: coarse)').matches : false;
  } catch {
    return false;
  }
}
