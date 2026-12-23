// Hafen mitnehmen, Tab-Sperre und das Schild "Nicht gespeichert" (W2-33, Welle 1 speichern A1, B1 bis B3).
//
// - mitnehmen(spiel): Spielstand als Text (save/storage.js mitnehmenText) in die Zwischenablage. Gedacht für
//   iPhone und iPad: Die App vom Home-Bildschirm hat einen eigenen Speicher, getrennt von Safari (WebKit Bug
//   181849). In der App holt "Hafen einfügen" im Fenster Spielstände den Hafen zurück.
// - appFrageFaellig/zeigeAppFrage: Beim ersten Start der Home-App, solange dort nur ein frischer Hafen liegt,
//   einmal fragen, ob der Hafen aus Safari kommen soll.
// - zeigeTabFremd: Ein anderer Tab hat denselben Speicher übernommen (save/plaetze.js tabAnmelden).
// - warnSchild: kleines Schild links, solange nicht gespeichert wird; ein Tipp führt zur Lösung.
//
// Fenster im Stil der Spielstände (save-panel.js openHinweis).

import { mitnehmenText } from './storage.js';
import { isStandalone } from './pwa.js';
import { openHinweis, ensureStyle } from './save-panel.js';
import { wort } from '../core/geraet.js';

const KEY_APP_FRAGE = 'hafenmeister.app-frage';

/**
 * Kopiert den Spielstand als Text. Ruft die Zwischenablage noch im Tipp auf (Safari verlangt das), der Text
 * selbst entsteht danach (gzip ist asynchron): ClipboardItem mit Versprechen, sonst writeText nach dem Packen.
 * Gibt { ok, text } zurück.
 */
export async function mitnehmen(spiel) {
  const textVersprechen = mitnehmenText(spiel);
  const cb = globalThis.navigator?.clipboard;
  try {
    if (cb?.write && typeof globalThis.ClipboardItem === 'function') {
      const blob = textVersprechen.then((t) => new Blob([t], { type: 'text/plain' }));
      await cb.write([new globalThis.ClipboardItem({ 'text/plain': blob })]);
      return { ok: true, text: await textVersprechen };
    }
  } catch { /* unten weiter */ }
  const text = await textVersprechen;
  try {
    if (cb?.writeText) { await cb.writeText(text); return { ok: true, text }; }
  } catch { /* unten weiter */ }
  // Alter Weg ohne Zwischenablage-Schnittstelle
  try {
    const feld = document.createElement('textarea');
    feld.value = text;
    feld.setAttribute('readonly', '');
    feld.style.position = 'fixed';
    feld.style.opacity = '0';
    document.body.append(feld);
    feld.select();
    const ok = document.execCommand?.('copy') === true;
    feld.remove();
    return { ok, text };
  } catch {
    return { ok: false, text };
  }
}

/**
 * Soll die Home-App fragen, ob der Hafen aus Safari kommt? Nur als App vom Home-Bildschirm, nur einmal je
 * Gerät, und nur solange es dort genau einen Hafen gibt, der noch ganz am Anfang steht (Tag 1, Stufe 1 oder 0).
 */
export function appFrageFaellig({ verzeichnis, state, standalone = isStandalone(), speicher = globalThis.localStorage }) {
  try {
    if (!standalone || speicher?.getItem(KEY_APP_FRAGE)) return false;
    if ((verzeichnis?.plaetze?.length ?? 0) !== 1) return false;
    return (state?.day ?? 1) <= 1 && (state?.stage ?? 1) <= 1 && !(state?.guests > 0);
  } catch { return false; }
}

/** Frage beim ersten Start der Home-App: Hafen aus Safari einfügen oder hier neu anfangen. */
export function zeigeAppFrage({ pause, weiter, einfuegen, speicher = globalThis.localStorage }) {
  try { speicher?.setItem(KEY_APP_FRAGE, new Date().toISOString()); } catch { /* fragt dann noch einmal */ }
  openHinweis({
    art: 'app-frage',
    titel: 'Kommst du aus Safari?',
    text: 'Die App auf dem Home-Bildschirm hat ihren eigenen Speicher und sieht deinen Hafen aus Safari nicht. '
      + 'So ziehst du ihn um: In Safari unter Spielstände auf "Hafen mitnehmen" tippen, dann hier "Hafen einfügen".',
    pause,
    weiter,
    knoepfe: [
      { text: 'Hafen einfügen', primaer: true, fn: () => { setTimeout(einfuegen, 0); return true; } },
      { text: 'Hier neu anfangen', fn: () => true },
    ],
  });
}

/** Ein anderer Tab spielt denselben Hafen: Spiel anhalten, "Hier weiterspielen" lädt dessen Stand hier. */
export function zeigeTabFremd({ pause, weiter, hierWeiter }) {
  openHinweis({
    art: 'tab-fremd',
    titel: 'In einem anderen Fenster offen',
    text: 'Dein Hafen läuft gerade in einem anderen Fenster oder Tab. Damit sich die beiden nicht überschreiben, '
      + 'speichert dieses Fenster nichts mehr. "Hier weiterspielen" holt den neuesten Stand hierher.',
    pause,
    weiter,
    knoepfe: [
      { text: 'Hier weiterspielen', primaer: true, fn: () => { hierWeiter(); return true; } },
      { text: 'Schließen', fn: () => true },
    ],
  });
}

const SCHILD_TEXT = {
  tab: 'Anderes Fenster',
  voll: 'Speicher voll',
  gesperrt: 'Nicht gespeichert',
  'kein-speicher': 'Nicht gespeichert',
};
const SCHILD_TITEL = {
  tab: 'Dieser Hafen läuft in einem anderen Fenster, hier wird nichts gespeichert.',
  voll: 'Der Speicher im Browser ist voll. Spielstände öffnen und aufräumen.',
  gesperrt: 'Der Browser speichert gerade nichts. Spielstände öffnen und als Datei sichern.',
  'kein-speicher': 'Der Browser speichert gerade nichts. Spielstände öffnen und als Datei sichern.',
};

/**
 * Schild links (in #hm-seite, wie "Probe-Kopie"), solange nicht gespeichert wird. zustand() liefert
 * null (alles gut), 'tab', 'voll', 'gesperrt' oder 'kein-speicher'. Gibt { zeigen() } zurück.
 */
export function warnSchild({ zustand, tippen }) {
  let knopf = null;
  let art = null;
  function zeigen() {
    let jetzt = null;
    try { jetzt = zustand(); } catch { jetzt = null; }
    if (!jetzt) { knopf?.remove(); knopf = null; art = null; return; }
    if (!knopf) {
      ensureStyle();
      knopf = document.createElement('button');
      knopf.type = 'button';
      knopf.id = 'hm-speicher-schild';
      knopf.className = 'hm-px hm-chip hm-speicher-chip';
      const sym = document.createElement('i');
      sym.className = 'hm-sym';
      sym.setAttribute('aria-hidden', 'true');
      sym.style.setProperty('--sym', 'var(--px-warnung)');
      knopf.append(sym, document.createElement('span'));
      knopf.addEventListener('click', () => tippen(art));
    }
    art = jetzt;
    knopf.dataset.art = jetzt;
    knopf.lastChild.textContent = SCHILD_TEXT[jetzt] ?? SCHILD_TEXT.gesperrt;
    knopf.title = `${SCHILD_TITEL[jetzt] ?? SCHILD_TITEL.gesperrt} ${wort('Tippen', 'Klicken')} hilft.`;
    const seite = document.getElementById('hm-seite');
    if (seite && knopf.parentNode !== seite) seite.append(knopf);
    else if (!seite && !knopf.parentNode) document.body.append(knopf);
  }
  return { zeigen };
}
