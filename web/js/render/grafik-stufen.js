// Grafik-Stufen (P103) ohne Three.js: Stufen, Vorwahl nach Gerät, Drosselung erkennen.
// Benutzt von render/grafik.js (Anwenden im Spiel), ui/einstellungen.js (Wahl) und Node-Tests.

/** Schätzt die passende Qualitätsstufe des Geländes für das Gerät. */
export function autoQualitaet() {
  const kurz = Math.min(screen.width, screen.height);
  const touch = matchMedia('(pointer: coarse)').matches;
  const kerne = navigator.hardwareConcurrency || 4;
  const speicher = navigator.deviceMemory || 4;
  if (touch && kurz < 600) return 'niedrig';
  if (touch || kerne <= 4 || speicher <= 4) return 'mittel';
  return 'hoch';
}
export const GRAFIK_STUFEN = {
  akku: { titel: 'Akku sparen', pixel: 1, bilder: 30, gelaende: () => 'niedrig' },
  ausgewogen: { titel: 'Ausgewogen', pixel: 1.5, bilder: 0, gelaende: () => (autoQualitaet() === 'niedrig' ? 'niedrig' : 'mittel') },
  schoen: { titel: 'Schön', pixel: 2, bilder: 0, gelaende: () => 'hoch' },
};
const SCHLUESSEL = 'hafenmeister:einstellungen';
// wiederholen: nach der ersten Minute alle so viele Sekunden noch ein Fenster messen (W2-03, Welle 1 leistung C1:
// iPhones werden meist erst nach 5 bis 15 Minuten warm); 0 = nur die erste Minute wie bis Welle 1
export const DROSSEL = { messenAb: 5, basisBis: 15, fenster: 5, ende: 60, faktor: 1.2, mindestMs: 2, wiederholen: 120 };
export const SCHAUEN_BILDER = 30;
// Ruhe (W2-03, Welle 1 leistung B4): Pause oder großes Fenster offen, höchstens so viele Bilder; nach einer
// Eingabe frei Sekunden lang wieder volle Bildrate (der Spieler bewegt die Kamera)
export const RUHE = { bilder: 30, frei: 2 };

/** Die Stufe, die das Spiel für dieses Gerät vorwählt. */
export function autoGrafik() {
  return autoQualitaet() === 'hoch' ? 'schoen' : 'ausgewogen';
}

/** Vom Spieler gewählte Stufe (localStorage der Einstellungen) oder null. */
export function gewaehlteGrafik() {
  try {
    const g = JSON.parse(localStorage.getItem(SCHLUESSEL) || '{}')?.grafik;
    return GRAFIK_STUFEN[g] ? g : null;
  } catch { return null; }
}

export function grafikAusAdresse() {
  const g = new URLSearchParams(globalThis.location?.search || '').get('grafik');
  return GRAFIK_STUFEN[g] ? g : null;
}

/** Stufe beim Start: Adresse, sonst Wahl des Spielers, sonst nach Gerät. */
export function startGrafik() {
  return grafikAusAdresse() || gewaehlteGrafik() || autoGrafik();
}

/** Geländequalität für die Landschaft beim Start (render/landscape.js). */
export function startGelaende() {
  return GRAFIK_STUFEN[startGrafik()].gelaende();
}

/** Median einer Zahlenliste (leere Liste: 0). */
export function median(liste) {
  if (!liste.length) return 0;
  const a = [...liste].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

/**
 * Drosselung erkennen (V18), ohne Grafik: bekommt Zeitpunkt (s seit Start) und Bildzeit (ms) jedes Bildes.
 * Liefert true, sobald ein 5-s-Fenster zwischen 15 und 60 s im Median mehr als 20 % (und 2 ms) über der
 * Grundlinie aus Sekunde 5 bis 15 liegt. Danach (W2-03) alle r.wiederholen Sekunden noch ein 5-s-Fenster
 * (120 bis 125 s, 240 bis 245 s, ...) gegen dieselbe Grundlinie. Nach einem Treffer ist die Messung zu Ende,
 * ohne Wiederholen (wiederholen: 0) auch nach 60 s.
 */
export function drosselMesser(r = DROSSEL) {
  const basis = [];
  let fenster = [], fensterStart = r.basisBis, grund = 0, fertig = false;
  let spaet = [], spaetStart = 0;
  const zuWarm = (m) => m > grund * r.faktor && m - grund > r.mindestMs;
  return {
    get fertig() { return fertig; },
    get grund() { return grund; },
    bild(t, ms) {
      if (fertig) return false;
      if (t >= r.ende) {
        if (!(r.wiederholen > 0) || !grund) { fertig = true; return false; }
        // Spätes Fenster: [k * wiederholen, k * wiederholen + fenster)
        const k = Math.floor(t / r.wiederholen);
        const start = k * r.wiederholen;
        if (spaet.length && spaetStart !== start) {
          const m = median(spaet);
          spaet = [];
          if (zuWarm(m)) { fertig = true; return true; }
        }
        if (k >= 1 && t < start + r.fenster) { spaetStart = start; spaet.push(ms); }
        else if (spaet.length) {
          const m = median(spaet);
          spaet = [];
          if (zuWarm(m)) { fertig = true; return true; }
        }
        return false;
      }
      if (t < r.messenAb) return false;
      if (t < r.basisBis) { basis.push(ms); return false; }
      if (!grund) grund = median(basis) || ms;
      if (t >= fensterStart + r.fenster) {
        const m = median(fenster);
        fenster = [];
        fensterStart += r.fenster * Math.floor((t - fensterStart) / r.fenster);
        if (zuWarm(m)) { fertig = true; return true; }
      }
      fenster.push(ms);
      return false;
    },
  };
}
