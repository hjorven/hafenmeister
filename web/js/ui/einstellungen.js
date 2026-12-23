// Einstellungen für Sicht und Bewegung (roadmap.md F25, Paket P50).
// Gilt je Gerät (localStorage), nicht je Spielstand: wer am Handy größere Schrift braucht, braucht sie in jedem Hafen.
//
// Schalter                Klasse am body     Wirkung
//   formen                hm-formen          Platzschilder zeigen den Zustand auch über die Form (rot mit weißem Balken)
//   ruhig                 hm-ruhig           keine Oberflächen-Animationen, weniger Regen, Schnee und Funken
//   gross                 hm-gross           Schrift der Oberfläche etwa ein Fünftel größer
//   links                 hand-links         Touch: Bauen links, Zeit rechts (Linkshänder)
//   einfahren             (keine)            Boote fahren selbst ein: normal (8 s), langsam (20 s), aus (roadmap A7)
//                                            setzt game.sim.ctx.rules.queue.selfEnterAfter
//   ankuenfte             (keine)            Große Ankünfte (P47): Mit Kamera, nur Horn, aus
//   nahAnlegen            (keine)            Nah beim Anlegen (P96): Schiffe (nur große), Alle, Aus
//   grafik                (keine)            Grafik-Stufe (P103): Akku sparen, Ausgewogen, Schön; ohne Wahl nach Gerät
//                                            (render/grafik.js liest den Wert, auch schon vor dieser Tafel)
//
// Schnittstelle: game.einstellungen = { wert(name), setze(name, an), alle(), ruhigSelbst() }, Ereignis 'einstellungen' { name, an, alle }
// Die Tafel öffnet ui/oberflaeche.js aus dem Menü (Eintrag "Einstellungen").

import { autoGrafik, GRAFIK_STUFEN } from '../render/grafik-stufen.js';

const SCHLUESSEL = 'hafenmeister:einstellungen';

export const SCHALTER = [
  { name: 'formen', klasse: 'hm-formen', titel: 'Schilder mit Form', text: 'Belegte Plätze bekommen zusätzlich einen weißen Balken, nicht nur die rote Farbe.' },
  { name: 'ruhig', klasse: 'hm-ruhig', titel: 'Weniger Bewegung', text: 'Knöpfe und Tafeln springen nicht, Regen und Schnee fallen sparsamer.' },
  { name: 'gross', klasse: 'hm-gross', titel: 'Größere Schrift', text: 'Texte der Oberfläche und der Karten werden größer.' },
  { name: 'links', klasse: 'hand-links', titel: 'Linkshänder', text: 'Bauen wandert nach unten links, die Zeit nach unten rechts.', nurTouch: true },
];

// Auswahl mit mehreren Stufen
export const WAHLEN = [
  {
    name: 'einfahren', titel: 'Boote fahren selbst ein', text: 'Wie lange ein Boot an der Boje auf dich wartet, bevor es sich selbst eine freie Box sucht.',
    stufen: [['normal', 'Normal'], ['langsam', 'Langsam'], ['aus', 'Nie']],
  },
  {
    // P47 (features/grosse-ankunft.js): Großschiffe und seltene Besucher tuten beim Einlaufen, die Kamera fährt kurz hin
    name: 'ankuenfte', titel: 'Große Ankünfte', text: 'Wenn ein großes Schiff einläuft: Horn und eine kurze Kamerafahrt, nur wenn du gerade nichts tust.',
    stufen: [['kamera', 'Mit Kamera'], ['horn', 'Nur Horn'], ['aus', 'Aus']],
  },
  {
    // P96 (render/anlegen-gefuehl.js): Kamera fährt kurz an ein Boot heran, das gerade festmacht, und zurück
    name: 'nahAnlegen', titel: 'Nah beim Anlegen', text: 'Macht ein Boot im Bild gleich fest, fährt die Kamera kurz heran und zurück, nur wenn du gerade nichts tust. Schiffe: nur große Schiffe.',
    stufen: [['gross', 'Schiffe'], ['alle', 'Alle'], ['aus', 'Aus']],
  },
  {
    // P103 (render/grafik.js): ohne eigene Wahl ist die Stufe nach dem Gerät vorgewählt
    name: 'grafik', titel: 'Grafik', text: 'Akku sparen zeichnet 30 Bilder je Sekunde und etwas gröber. Schön zeigt feineres Land mit Schatten.',
    stufen: Object.entries(GRAFIK_STUFEN).map(([id, s]) => [id, s.titel]),
  },
];
const LANGSAM = 2.5;   // Faktor auf ECONOMY.warten.selbstEinfahrenNach (8 s -> 20 s)

function lesen() {
  try {
    const roh = JSON.parse(localStorage.getItem(SCHLUESSEL) || '{}');
    return roh && typeof roh === 'object' && !Array.isArray(roh) ? roh : {};
  } catch { return {}; }
}

// Gespeicherte Werte prüfen (Welle 1 barriere C3): Schalter zählen nur bei echtem true ("nein" ist kein An),
// Wahlen nur mit einer Stufe, die es gibt (alte Stände, umbenannte Stufen). Alles andere fällt auf den
// Grundwert zurück. 'ruhig' kommt nur mit, wenn der Spieler ihn selbst geschaltet hat (C2, siehe unten).
export function pruefen(roh) {
  const sauber = {};
  for (const s of SCHALTER) if (typeof roh?.[s.name] === 'boolean') sauber[s.name] = roh[s.name];
  for (const w of WAHLEN) {
    const v = roh?.[w.name];
    if (typeof v === 'string' && w.stufen.some(([id]) => id === v)) sauber[w.name] = v;
  }
  // Ältere Stände speicherten 'ruhig' immer mit, auch wenn er nur vom System übernommen war. Ohne Merker
  // gilt so ein Wert nur, wenn er vom Systemwert abweicht (dann hat ihn der Spieler sicher selbst geschaltet).
  if ('ruhig' in sauber && roh.ruhigSelbst !== true) sauber.ruhigUnsicher = true;
  else if ('ruhig' in sauber) sauber.ruhigSelbst = true;
  return sauber;
}
function schreiben(werte, ruhigSelbst) {
  // 'ruhig' nur speichern, wenn der Spieler ihn selbst geschaltet hat (C2), mit Merker für spätere Starts
  const { ruhig, ...rest } = werte;
  const speichern = ruhigSelbst ? { ...rest, ruhig, ruhigSelbst: true } : rest;
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(speichern)); } catch { /* privates Fenster: gilt nur bis zum Neuladen */ }
}

export function initEinstellungen(game) {
  const systemRuhig = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const gelesen = pruefen(lesen());
  // 'ruhig' ohne eigene Wahl folgt dem System, bei jedem Start neu (C2): schaltet der Spieler das System später
  // zurück, wird auch das Spiel wieder lebhaft. Ein alter, ungeprüft mitgespeicherter Wert gleich dem
  // Systemwert zählt nicht als eigene Wahl.
  let ruhigSelbst = !!gelesen.ruhigSelbst;
  if (gelesen.ruhigUnsicher) {
    ruhigSelbst = gelesen.ruhig !== systemRuhig;
    if (!ruhigSelbst) delete gelesen.ruhig;
  }
  delete gelesen.ruhigSelbst;
  delete gelesen.ruhigUnsicher;
  const werte = { formen: false, ruhig: systemRuhig, gross: false, links: false, einfahren: 'normal', ankuenfte: 'kamera', nahAnlegen: 'gross', ...gelesen };

  // Selbst-Einfahren: Grundwert aus den Regeln merken, dann je nach Wahl verlängern oder abschalten
  let grundwert;
  function einfahrenAnwenden() {
    const q = game.sim?.ctx?.rules?.queue;
    if (!q) return;
    if (grundwert === undefined) grundwert = q.selfEnterAfter;
    if (grundwert == null) return;   // Regeln ohne Selbst-Einfahren: nichts zu ändern
    q.selfEnterAfter = werte.einfahren === 'aus' ? null : werte.einfahren === 'langsam' ? grundwert * LANGSAM : grundwert;
  }

  function anwenden() {
    for (const s of SCHALTER) document.body.classList.toggle(s.klasse, !!werte[s.name]);
    einfahrenAnwenden();
  }
  anwenden();
  // game.sim entsteht erst nach dem Laden der Bootsdaten (bridge.js)
  if (!game.sim) {
    const t = setInterval(() => { if (game.sim) { clearInterval(t); einfahrenAnwenden(); } }, 100);
    setTimeout(() => clearInterval(t), 30000);
  }

  game.einstellungen = {
    wert: (name) => (name === 'grafik' ? (GRAFIK_STUFEN[werte.grafik] ? werte.grafik : autoGrafik())
      : WAHLEN.some((w) => w.name === name) ? werte[name] : !!werte[name]),
    alle: () => ({ ...werte }),
    // true, wenn 'ruhig' selbst geschaltet ist; sonst folgt er dem System ("Bewegung reduzieren")
    ruhigSelbst: () => ruhigSelbst,
    setze(name, an) {
      const wahl = WAHLEN.find((w) => w.name === name);
      if (wahl) {
        if (!wahl.stufen.some(([id]) => id === an)) return;
        werte[name] = an;
      } else if (SCHALTER.some((s) => s.name === name)) {
        werte[name] = an === true;
        if (name === 'ruhig') ruhigSelbst = true;
      } else return;
      schreiben(werte, ruhigSelbst);
      anwenden();
      game.emit?.('einstellungen', { name, an: werte[name], alle: { ...werte } });
    },
  };
  // Module, die vor diesem geladen wurden, bekommen den gespeicherten Stand einmal mitgeteilt
  game.emit?.('einstellungen', { name: null, an: null, alle: { ...werte } });
  return game.einstellungen;
}
