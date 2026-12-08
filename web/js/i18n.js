// Sprache der Oberfläche (Englisch und Deutsch).
//
// Die deutschen Texte im Code sind zugleich die Schlüssel: tr('Liegeplatz') liefert auf Englisch
// den Eintrag aus den Wörterbüchern in js/i18n/ und auf Deutsch den Text selbst. Fehlt eine
// Übersetzung, bleibt der deutsche Text stehen (nie ein roher Schlüssel, nie ein Absturz).
// Platzhalter in geschweiften Klammern: tr('{n} Boote warten', { n: 3 }).
// Plural: Ein englischer Eintrag kann ein Paar [Einzahl, Mehrzahl] sein, gewählt wird nach params.n.
//
// Die Wahl gilt je Gerät (localStorage 'hafenmeister.sprache'), Standard ist Englisch.
// Beim Umschalten lädt die Seite neu, weil viele Texte schon beim Laden der Module entstehen.
// Ohne Browserseite (Node, Tests, Werkzeuge) gilt Deutsch, ausser HM_LANG=en ist gesetzt.
//
// Spielstände bleiben unverändert: Gespeicherte Texte (z. B. Chronik) werden erst beim Anzeigen
// mit trGespeichert() übersetzt.

import EN_UI from './i18n/en-ui.js';
import EN_FEATURES from './i18n/en-features.js';
import EN_DATA from './i18n/en-data.js';
import EN_REST from './i18n/en-rest.js';

export const SPRACHEN = ['en', 'de'];
const SCHLUESSEL = 'hafenmeister.sprache';
const EN = Object.assign(Object.create(null), EN_DATA, EN_FEATURES, EN_UI, EN_REST);

function startSprache() {
  if (typeof document === 'undefined') {
    const env = globalThis.process?.env?.HM_LANG;
    return env === 'en' ? 'en' : 'de';
  }
  try {
    const s = globalThis.localStorage?.getItem(SCHLUESSEL);
    if (s === 'de' || s === 'en') return s;
  } catch { /* privates Fenster */ }
  return 'en';
}

let aktuell = startSprache();
if (typeof document !== 'undefined') document.documentElement.lang = aktuell;

/** Aktuelle Sprache: 'en' oder 'de'. */
export function sprache() { return aktuell; }

/** Sprache wählen und merken. neuLaden=true lädt die Seite neu (Texte entstehen beim Laden). */
export function spracheSetzen(s, neuLaden = true) {
  if (!SPRACHEN.includes(s)) return;
  try { globalThis.localStorage?.setItem(SCHLUESSEL, s); } catch { /* privates Fenster */ }
  if (s === aktuell) return;
  aktuell = s;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = s;
    if (neuLaden) globalThis.location?.reload();
  }
}

/** Nur für Tests: Sprache ohne Speichern und ohne Neuladen umstellen. */
export function _spracheFuerTest(s) { aktuell = s; }

/** Locale für Zahlen (toLocaleString). */
export function locale() { return aktuell === 'en' ? 'en-GB' : 'de-DE'; }
/** Dezimalzeichen für Text wie String(x).replace('.', dezimal()). */
export function dezimal() { return aktuell === 'en' ? '.' : ','; }

// Eingesetzte Werte, die selbst deutsche Texte aus den Daten sind (z. B. Bootsart aus dem Spielstand),
// werden mit übersetzt, wenn es dafür einen Eintrag gibt.
function wert(v) {
  if (typeof v !== 'string' || aktuell !== 'en') return v;
  const e = EN[v];
  return typeof e === 'string' ? e : v;
}

function einsetzen(text, params) {
  if (!params || typeof text !== 'string' || !text.includes('{')) return text;
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in params && params[k] != null ? String(wert(params[k])) : m));
}

function zahlAus(params) {
  if (!params) return null;
  if (typeof params.n === 'number') return params.n;
  for (const v of Object.values(params)) if (typeof v === 'number') return v;
  return null;
}

/** Übersetzt einen deutschen Text (Schlüssel) in die aktuelle Sprache. */
export function tr(text, params) {
  if (typeof text !== 'string') return text;
  let out = text;
  if (aktuell === 'en') {
    const e = EN[text];
    if (Array.isArray(e)) {
      const n = zahlAus(params);
      out = n === 1 ? e[0] : e[1];
    } else if (typeof e === 'string') out = e;
  }
  return einsetzen(out, params);
}

/** Gibt es eine englische Übersetzung für diesen Text? */
export function hatUebersetzung(text) { return typeof EN[text] === 'string' || Array.isArray(EN[text]); }

// Für gespeicherte Texte mit schon eingesetzten Werten: Schlüssel mit Platzhaltern als Muster.
let muster = null;
function musterBauen() {
  muster = [];
  for (const [de, en] of Object.entries(EN)) {
    if (!de.includes('{') || typeof en !== 'string') continue;
    const namen = [];
    const teile = de.split(/(\{\w+\})/);
    const quelle = teile.map((teil) => {
      const m = /^\{(\w+)\}$/.exec(teil);
      if (m) { namen.push(m[1]); return '(.+?)'; }
      return teil.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    if (!namen.length) continue;
    muster.push({ re: new RegExp(`^${quelle}$`, 's'), namen, en });
  }
}
const gespeichertCache = new Map();

/** Übersetzt einen gespeicherten deutschen Text, auch wenn schon Werte eingesetzt sind. */
export function trGespeichert(text) {
  if (aktuell !== 'en' || typeof text !== 'string' || !text) return text;
  if (typeof EN[text] === 'string') return EN[text];
  if (gespeichertCache.has(text)) return gespeichertCache.get(text);
  if (!muster) musterBauen();
  let out = text;
  for (const m of muster) {
    const treffer = m.re.exec(text);
    if (!treffer) continue;
    const params = {};
    m.namen.forEach((n, i) => { params[n] = treffer[i + 1]; });
    out = einsetzen(m.en, params);
    break;
  }
  if (gespeichertCache.size > 500) gespeichertCache.clear();
  gespeichertCache.set(text, out);
  return out;
}

/** Statische Texte im HTML: data-i18n="Text", data-i18n-aria="Text", data-i18n-title="Text". */
export function htmlUebersetzen(wurzel = globalThis.document) {
  if (!wurzel?.querySelectorAll) return;
  for (const el of wurzel.querySelectorAll('[data-i18n]')) el.textContent = tr(el.dataset.i18n);
  for (const el of wurzel.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', tr(el.dataset.i18nAria));
  for (const el of wurzel.querySelectorAll('[data-i18n-title]')) el.setAttribute('title', tr(el.dataset.i18nTitle));
}
