// Lesbarkeit und Barrierefreiheit der Oberfläche (Welle 2, W2-23). ui/oberflaeche.js schreibt diese Regeln einmal in
// den <head>, nach den Bereichsdateien in web/css/oberflaeche/, deshalb mit body.hm-neu (eine Stufe genauer).
// Eigene Datei, damit die Bereichsdateien anderer Pakete (tafeln.css, karte.css, statuszeile.css) unberührt bleiben.
//
//   Fokus        Rahmen nur, solange zuletzt die Tastatur benutzt wurde (body.hm-tastatur, ui/fenster.js)
//   Einstellungen  ab 700 px Breite und quer zwei Spalten (Schalter | Wahlen, Grafik zuerst), Hinweis "geht weiter"
//   Wetter quer  eine Zeile je Tag über die freie Breite, Höhe bis über die Zeitsteuerung, Fest planen bleibt unten
//   Tippflächen  am Touchgerät mindestens 44 px (unsichtbare Erweiterung, das Bild bleibt gleich)
//   Schrift      in Tafeln nicht unter 12 px

export const LESBARKEIT_CSS = `
/* ---------------------------------------------------------------- Fokus nur bei Tastatur (barriere C4, quer C8) */
body.hm-neu:not(.hm-tastatur) :focus-visible { outline: none !important; }

/* ---------------------------------------------------------------- Einstellungen in Spalten (quer C2) */
body.hm-neu .hm-einst-spalte { display: contents; }
@media (min-width: 700px) and (min-height: 500px) {
  body.hm-neu #hm-einstellungen {
    width: min(720px, calc(100vw - var(--hm-links) - var(--hm-rechts)));
    grid-template-columns: 1fr 1fr; column-gap: 12px; align-items: start;
  }
  body.hm-neu #hm-einstellungen > .hm-karte-kopf, body.hm-neu #hm-einstellungen > .hm-knopf { grid-column: 1 / -1; }
  body.hm-neu .hm-einst-spalte { display: grid; gap: 6px; align-content: start; min-width: 0; }
}
/* Handy quer bleibt bei der Raster-Aufteilung aus tafeln.css (je zwei Zeilen nebeneinander, die Grafik steht mit den
 * Wahlen in der dritten Reihe): eigene Spalten wären dort 140 px höher, weil die Wahlen höher als die Schalter sind. */
/* Passt die Tafel nicht ganz, zeigt ein Verlauf unten, dass es weitergeht (quer hat ihn schon in tafeln.css) */
@media not ((max-height: 499px) and (orientation: landscape)) {
  body.hm-neu #hm-einstellungen.hm-mehr::after {
    content: ""; grid-column: 1 / -1; position: sticky; bottom: -12px; display: block; height: 22px; margin-top: -22px;
    background: linear-gradient(rgba(255, 250, 240, 0), var(--hm-papier)); pointer-events: none;
  }
}

/* ---------------------------------------------------------------- Wetterbericht quer (quer B2) */
@media (max-height: 499px) and (orientation: landscape) {
  body.hm-neu #hm-seite > #weather-panel.hm-tafel-px:not([hidden]) {
    display: block; right: auto;
    width: min(600px, calc(100vw - var(--hm-links) - var(--hm-rechts) - var(--hm-bauen) - 3 * var(--hm-rand)));
    max-width: none; overflow-y: auto; overscroll-behavior: contain;
  }
  body.hm-neu #weather-panel .wp-head { padding: 0 2px 2px; }
  body.hm-neu #weather-panel .wp-row { display: flex; align-items: flex-start; gap: 8px; padding: 3px 2px; }
  body.hm-neu #weather-panel .wp-row > svg { width: 20px; height: 20px; margin-top: 1px; }
  body.hm-neu #weather-panel .wp-row > div { flex: 1; min-width: 0; }
  body.hm-neu #weather-panel .wp-row > div > strong { display: inline; }
  body.hm-neu #weather-panel .wp-row > div > span { display: inline; margin: 0 0 0 6px; }
  /* Eigenes Hafenfest: Zeile mit "Fest planen" bleibt unten im Bild, auch wenn der Bericht rollt */
  body.hm-neu #weather-panel .hf-wp { position: sticky; bottom: -6px; z-index: 1; background: var(--hm-papier); box-shadow: 0 -6px 6px -4px rgba(36, 54, 74, 0.18); }
  /* eine Zeile: Symbol, Titel, Satz (gekürzt, ganz im Planer), Knopf */
  body.hm-neu #weather-panel .hf-wp { align-items: center; padding: 2px; }
  body.hm-neu #weather-panel .hf-wp > div { display: flex; align-items: center; column-gap: 8px; }
  body.hm-neu #weather-panel .hf-wp > div > strong { flex: none; }
  body.hm-neu #weather-panel .hf-wp > div > span { flex: 1; min-width: 0; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  body.hm-neu #weather-panel .hf-wp .evv-knoepfe { margin-left: auto; }
  body.hm-neu #weather-panel .hf-wp .hm-knopf { margin: 0; min-height: 40px; }
}

/* ---------------------------------------------------------------- Tippflächen ab 44 px (hoch C3) */
/* Unsichtbar erweitert: das Bild bleibt gleich, der Finger trifft. Nur wo nichts daneben liegt, das man stattdessen
 * treffen wollte (Reiter und Listenzeilen wachsen nur nach oben und unten). */
@media (pointer: coarse) {
  /* Schilder der linken Spalte (Ausbau, Heute, Auftrag): 44 statt 40 px hoch; die Tafeln darunter rechnen mit --hm-chip */
  body.hm-neu #hm-seite { --hm-chip: 44px; }
  body.hm-neu :is(.bau-tab, .hm-lb-reiter, .hm-lb-groesse, .bau-rat, .hm-wahl-stufen button) { position: relative; }
  body.hm-neu :is(.bau-tab, .hm-lb-reiter, .hm-lb-groesse, .bau-rat, .hm-wahl-stufen button)::before {
    content: ""; position: absolute; left: 0; right: 0; top: min(0px, calc(50% - 22px)); bottom: min(0px, calc(50% - 22px));
  }
  body.hm-neu .hm-zu { position: relative; }
  body.hm-neu .hm-zu::after { content: ""; position: absolute; inset: min(0px, calc(50% - 22px)); }
  body.hm-neu #weather-chip::after { content: ""; position: absolute; inset: -6px -4px; }
  body.hm-neu #hm-hilfe summary { min-height: 44px; }
}

/* ---------------------------------------------------------------- Schrift nicht unter 12 px (hoch C4) */
@media (max-width: 599px), (max-height: 499px) {
  body.hm-neu .hm-schalter-text span { font-size: max(12px, calc(var(--hm-s) - 4px)); }
}
`;
