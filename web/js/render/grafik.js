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
// Ruhe (W2-03, Welle 1 leistung B4): In der Pause und solange ein großes Fenster offen ist (Logbuch, Statistik,
// Gästebuch, Einstellungen, Tastenhilfe), zeichnet das Spiel höchstens 30 Bilder (game.ruheBilder). Jede Eingabe
// (Finger, Maus, Rad, Taste) gibt für 2 s die volle Bildrate frei. Fotomodus, Feier und Überblicksflug sind ausgenommen.
// Wärme (W2-03, leistung C1): Die Drosselung misst nach der ersten Minute alle 2 Minuten erneut.
//
// Schnittstelle game.grafik = { stufe, gewaehlt, gedrosselt, bildGrenze, ruhe, bildrate(), setzeGedrosselt(an) }
// Adresse: ?grafik=akku|ausgewogen|schoen (nur Ansicht, wird nicht gespeichert); ?qualitaet= bleibt für das Gelände
//          ?drossel=an prüft die Drosselung auch in automatischen Tests (sonst dort aus, Bildzeiten schwanken).
import {
  GRAFIK_STUFEN, SCHAUEN_BILDER, RUHE, autoGrafik, gewaehlteGrafik, grafikAusAdresse, startGrafik, drosselMesser,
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
  game.nachBild((jetzt) => {
    zeiten.push(jetzt);
    while (zeiten.length && jetzt - zeiten[0] > 5000) zeiten.shift();
    if (document.hidden) { vorher = null; return; }
    if (start === null) start = jetzt;
    const ms = vorher === null ? null : jetzt - vorher;
    vorher = jetzt;
    if (ms === null || ms > 250 || !messen || gewaehlt || game.bildGrenze > 0 || game.ruheBilder > 0 || drossel.fertig) return;
    if (drossel.bild((jetzt - start) / 1000, ms)) api.setzeGedrosselt(true);
  });

  const api = {
    get stufe() { return stufe; },
    /** Stufe vom Spieler oder aus der Adresse; null heißt "automatisch nach Gerät". */
    get gewaehlt() { return gewaehlt; },
    get gedrosselt() { return gedrosselt; },
    get bildGrenze() { return game.bildGrenze; },
    get grundBildzeit() { return drossel.grund; },
    /** true, solange die Ruhe gilt (Pause oder großes Fenster, keine Eingabe seit 2 s) */
    get ruhe() { return game.ruheBilder > 0; },
    ruheGrund: () => ruheGrund(),
    letzteEingabe: () => `${letzteEingabe} (${eingaben})`,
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
  // ---------------------------------------------------------------- Ruhe
  let freiBis = 0;
  const sichtbar = (sel) => { const e = document.querySelector(sel); return !!e && !e.hidden && e.offsetParent !== null; };
  function fensterOffen() {
    return !!(game.logbuch?.offen || game.statistik?.offen?.() || game.gaestebuch?.offen
      || sichtbar('#hm-einstellungen') || sichtbar('.pc-help'));
  }
  // Warum gilt die Ruhe (oder nicht)? Für Tests und die Fehlersuche: 'eingabe', 'foto', 'feier', 'fenster',
  // 'pause', 'ueberblick' oder 'spiel' (läuft, nichts offen)
  function ruheGrund() {
    if (performance.now() < freiBis) return 'eingabe';
    const b = document.body.classList;
    if (b.contains('foto')) return 'foto';
    if (b.contains('hm-feier-an')) return 'feier';
    // Ein offenes Fenster hält den Überblicksflug beim Laden an (main.js), dann gilt die Ruhe; sonst soll er flüssig sein
    if (fensterOffen()) return 'fenster';
    if (!game.paused) return 'spiel';
    return b.contains('hm-ueberblick') ? 'ueberblick' : 'pause';
  }
  const ruhe = () => ['fenster', 'pause'].includes(ruheGrund());
  const ruheAnwenden = () => {
    const ziel = ruhe() ? RUHE.bilder : 0;
    if (game.ruheBilder !== ziel) game.ruheBilder = ziel;
  };
  let letzteEingabe = '', eingaben = 0;
  const eingabe = (e) => {
    letzteEingabe = e?.type || ''; eingaben++;
    freiBis = performance.now() + RUHE.frei * 1000;
    if (game.ruheBilder) game.ruheBilder = 0;
  };
  if (typeof window !== 'undefined') {
    for (const ev of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(ev, eingabe, { capture: true, passive: true });
    // Nur echte Bewegung: Chrome schickt nach Änderungen am Bild unter einer ruhenden Maus eigene pointermove,
    // teils mit movementX/Y oder buttons ungleich 0, aber an derselben Stelle (PR-Check pc, 23.12.). Gezählt wird
    // nur ein Weg von mehr als 2 px seit der letzten Lage, sonst hielte das offene Logbuch die Ruhe am PC fern
    let mx = NaN, my = NaN;
    window.addEventListener('pointermove', (e) => {
      const weg = !(Math.abs(e.clientX - mx) <= 2 && Math.abs(e.clientY - my) <= 2);
      mx = e.clientX; my = e.clientY;
      if (weg) {
        eingabe(e);
        letzteEingabe = `pointermove ${Math.round(e.clientX)},${Math.round(e.clientY)} Tasten ${e.buttons}`;
      }
    }, { capture: true, passive: true });
  }
  game.uiTakt?.(ruheAnwenden, { alle: 0.25 });
  game.on('pause', () => ruheAnwenden());

  game.on('schauen:an', () => { schauen = true; game.bildGrenze = grenze(); });
  game.on('schauen:aus', () => { schauen = false; game.bildGrenze = grenze(); });
  anwenden();
  return api;
}
