// Grafik-Stufen und Akku sparen (P103, docs/verbesserungen.md V16 bis V19, Doku docs/grafik-stufen.md).
//
// Drei Stufen in den Einstellungen, die erste Wahl trifft das Spiel selbst nach dem Gerät:
//   akku        Akku sparen: höchstens 30 Bilder je Sekunde, 1 Bildpunkt je CSS-Pixel, einfaches Gelände
//   ausgewogen  wie bisher: 1,5 Bildpunkte, Gelände nach Gerät (Handy niedrig, sonst mittel), keine Grenze
//   schoen      Schön: bis 2 Bildpunkte, feines Gelände mit Sonnenschatten
// "Hafen schauen" (P15) zeichnet immer höchstens 30 Bilder: es bewegt sich langsam, der Akku hält länger.
// Drosselung (V18): Hat der Spieler nichts gewählt und steigt die Bildzeit in der ersten Minute um mehr als
// 20 %, geht das Spiel für diese Sitzung selbst auf 30 Bilder (Gerät wird warm). Kein Spielregel-Einfluss.
//
// Schnittstelle game.grafik = { stufe, gewaehlt, gedrosselt, bildGrenze, bildrate(), setzeGedrosselt(an) }
// Adresse: ?grafik=akku|ausgewogen|schoen (nur Ansicht, wird nicht gespeichert); ?qualitaet= bleibt für das Gelände
//          ?drossel=an prüft die Drosselung auch in automatischen Tests (sonst dort aus, Bildzeiten schwanken).
import {
  GRAFIK_STUFEN, SCHAUEN_BILDER, autoGrafik, gewaehlteGrafik, grafikAusAdresse, startGrafik, drosselMesser,
} from './grafik-stufen.js';

export { startGelaende } from './grafik-stufen.js';

export function init(game) {
  const { renderer } = game;
  const adresse = grafikAusAdresse();
  const dpr = globalThis.devicePixelRatio || 1;
  let stufe = startGrafik();
  let gewaehlt = adresse || gewaehlteGrafik();
  let gedrosselt = false;
  let schauen = false;

  function grenze() {
    const s = GRAFIK_STUFEN[stufe];
    if (s.bilder) return s.bilder;
    if (gedrosselt || schauen) return SCHAUEN_BILDER;
    return 0;
  }

  function anwenden() {
    const s = GRAFIK_STUFEN[stufe];
    const pixel = Math.min(dpr, s.pixel);
    // setPixelRatio passt die Zeichenfläche selbst an; Detailstufen (boot-lod.js) lesen die Dichte jedes Bild
    if (Math.abs(renderer.getPixelRatio() - pixel) > 1e-3) renderer.setPixelRatio(pixel);
    game.bildGrenze = grenze();
    // Gelände nur nach Wahl umbauen; ?qualitaet= in der Adresse hat Vorrang (Prüfwerkzeuge)
    const land = game.landschaft;
    const ziel = s.gelaende();
    if (land?.setzeQualitaet && !new URLSearchParams(location.search).get('qualitaet') && land.qualitaet !== ziel) {
      land.setzeQualitaet(ziel);
    }
    const schatten = !!land?.licht?.sonne?.castShadow;
    if (renderer.shadowMap.enabled !== schatten) {
      renderer.shadowMap.enabled = schatten;
      game.scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); });
    }
  }

  // Bildrate der letzten 5 Sekunden (gezeichnete Bilder), für die Anzeige in den Einstellungen und für V19
  const zeiten = [];
  let start = null, vorher = null;
  const messen = !globalThis.navigator?.webdriver || new URLSearchParams(location.search).get('drossel') === 'an';
  const drossel = drosselMesser();
  game.nachJedemBild((jetzt) => {
    zeiten.push(jetzt);
    while (zeiten.length && jetzt - zeiten[0] > 5000) zeiten.shift();
    if (document.hidden) { vorher = null; return; }
    if (start === null) start = jetzt;
    const ms = vorher === null ? null : jetzt - vorher;
    vorher = jetzt;
    if (ms === null || ms > 250 || !messen || gewaehlt || game.bildGrenze > 0 || drossel.fertig) return;
    if (drossel.bild((jetzt - start) / 1000, ms)) api.setzeGedrosselt(true);
  });

  const api = {
    get stufe() { return stufe; },
    /** Stufe vom Spieler oder aus der Adresse; null heißt "automatisch nach Gerät". */
    get gewaehlt() { return gewaehlt; },
    get gedrosselt() { return gedrosselt; },
    get bildGrenze() { return game.bildGrenze; },
    get grundBildzeit() { return drossel.grund; },
    /** Gezeichnete Bilder je Sekunde, gemittelt über die letzten 5 s. */
    bildrate() {
      if (zeiten.length < 2) return 0;
      return Math.round(((zeiten.length - 1) * 1000) / (zeiten[zeiten.length - 1] - zeiten[0]));
    },
    setzeGedrosselt(an) {
      if (gedrosselt === !!an) return;
      gedrosselt = !!an;
      anwenden();
      game.emit('grafik', { stufe, gedrosselt, bildGrenze: game.bildGrenze });
    },
  };
  game.grafik = api;

  game.on('einstellungen', (e) => {
    if (adresse) return;   // Adresse ist Ansicht: Einstellungen ändern hier nichts
    const g = e?.alle?.grafik;
    const neu = GRAFIK_STUFEN[g] ? g : autoGrafik();
    const neuGewaehlt = GRAFIK_STUFEN[g] ? g : null;
    if (neu === stufe && neuGewaehlt === gewaehlt) return;
    stufe = neu;
    gewaehlt = neuGewaehlt;
    if (gewaehlt) gedrosselt = false;   // eigene Wahl gilt, die Automatik hält sich raus
    anwenden();
    game.emit('grafik', { stufe, gedrosselt, bildGrenze: game.bildGrenze });
  });
  game.on('schauen:an', () => { schauen = true; game.bildGrenze = grenze(); });
  game.on('schauen:aus', () => { schauen = false; game.bildGrenze = grenze(); });
  anwenden();
  return api;
}
