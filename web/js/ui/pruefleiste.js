// Prüfleiste für Entwickler und Bau-Threads: ?pruefen=an in der Adresse (Welle 2, W2-06; Welle 1 code I3,
// leistung I1). Ohne den Schalter tut dieses Modul nichts.
//
// Kleine Leiste oben rechts mit Bildern je Sekunde, Bildzeit (Median und 95 %), Zeichenaufrufen,
// Dreiecken, Geometrien, Texturen, Shader-Programmen, Spielschritten (Takte) je Bild, Booten und
// Detailstufen, JS-Speicher (nur Chrome), Fehlerzähler und den letzten fünf Ereignissen. Antippen klappt
// die Leiste auf und zu; "Kopieren" legt alle Werte als eine Zeile in die Zwischenablage, so lassen sich
// echte iPhone-Werte einfach schicken.
//
// Gemessen wird nur mit vorhandenen Haken: game.nachBild (direkt nach dem Zeichnen, renderer.info ist
// dann vom aktuellen Bild), game.onTick (Spielschritte zählen) und ein Mantel um game.emit. Keine eigene
// Bildschleife, kein Intervall. Für Skripte: game.pruefleiste.werte() liefert dieselben Zahlen.

const FENSTER = 120;          // Bildzeiten der letzten so vielen Bilder
const ANZEIGE_MS = 500;       // Anzeige so oft neu schreiben
const EREIGNISSE = 5;
// Ereignisse, die in jedem Bild kommen, verdecken sonst die seltenen
const LEISE = new Set(['tick', 'frame', 'sim:change', 'kamera:bewegt', 'camera:change']);

function median(a, q) {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

export function init(game) {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  if (q?.get('pruefen') !== 'an') return;

  const zeiten = [];
  let letztesBild = null;
  let bilderSek = 0;
  let sekStart = performance.now();
  let fps = 0;
  let takte = 0;
  let takteJeBild = 0;
  let fehler = 0;
  const ereignisse = [];        // [name, anzahl]
  let werte = {};
  let zuletztAnzeige = 0;
  // Handy: erst zusammengeklappt (eine Zeile), damit die Leiste den Hafen nicht verdeckt
  let offen = window.innerWidth >= 700;
  const start = performance.now();

  // Fehler zählen (console.error und unbehandelte Fehler)
  const origFehler = console.error.bind(console);
  console.error = (...a) => { fehler++; origFehler(...a); };
  window.addEventListener('error', () => { fehler++; });
  window.addEventListener('unhandledrejection', () => { fehler++; });

  // Letzte Ereignisse: Mantel um game.emit (Module rufen game.emit(...) zur Laufzeit nach)
  const origEmit = game.emit;
  game.emit = (name, daten) => {
    if (!LEISE.has(name)) {
      const letzt = ereignisse[ereignisse.length - 1];
      if (letzt && letzt[0] === name) letzt[1]++;
      else {
        ereignisse.push([name, 1]);
        if (ereignisse.length > EREIGNISSE) ereignisse.shift();
      }
    }
    return origEmit(name, daten);
  };

  game.onTick(() => { takte++; });

  // --- Anzeige ---------------------------------------------------------------------------------
  const el = document.createElement('div');
  el.id = 'hm-pruefleiste';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'off');
  el.style.cssText = [
    'position:fixed', 'top:calc(env(safe-area-inset-top, 0px) + 56px)', 'right:calc(env(safe-area-inset-right, 0px) + 4px)',
    'z-index:calc(var(--ebene-fehler, 1000) - 1)', 'max-width:min(260px, 62vw)', 'padding:4px 6px',
    'background:rgba(16,32,48,0.82)', 'color:#e8f4f8', 'font:11px/1.35 ui-monospace,Menlo,Consolas,monospace',
    'border:1px solid #4a6c80', 'white-space:pre', 'overflow:hidden', 'cursor:pointer', 'user-select:none',
  ].join(';');
  const text = document.createElement('div');
  const knopf = document.createElement('button');
  knopf.type = 'button';
  knopf.textContent = 'Kopieren';
  knopf.style.cssText = 'margin-top:4px;font:inherit;padding:2px 6px;cursor:pointer;background:#e8f4f8;color:#102030;border:1px solid #4a6c80';
  knopf.style.display = offen ? '' : 'none';
  knopf.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const zeile = JSON.stringify({ ...werte, ereignisse: ereignisse.map(([n, k]) => (k > 1 ? `${n} x${k}` : n)) });
    navigator.clipboard?.writeText(zeile).then(() => { knopf.textContent = 'Kopiert'; }, () => { knopf.textContent = 'Nicht möglich'; });
    setTimeout(() => { knopf.textContent = 'Kopieren'; }, 1500);
  });
  el.addEventListener('click', () => { offen = !offen; knopf.style.display = offen ? '' : 'none'; zeigen(); });
  el.append(text, knopf);
  document.body.appendChild(el);

  const zahl = (n) => (n >= 10000 ? `${Math.round(n / 1000)}k` : String(Math.round(n)));

  function messen() {
    const r = game.renderer;
    const info = r?.info;
    const lod = game.bootLod?.stand?.() ?? null;
    const heap = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
    werte = {
      fps,
      bildMs: +median(zeiten, 0.5).toFixed(1),
      bild95Ms: +median(zeiten, 0.95).toFixed(1),
      aufrufe: info?.render.calls ?? 0,
      dreiecke: info?.render.triangles ?? 0,
      geometrien: info?.memory.geometries ?? 0,
      texturen: info?.memory.textures ?? 0,
      programme: info?.programs?.length ?? 0,
      takteJeBild: +takteJeBild.toFixed(1),
      boote: game.boatAnim?.boats?.size ?? game.boatAnim?.boats?.length ?? 0,
      lod: lod ? { nah: lod.nah, mittel: lod.mittel, fern: lod.fern, gesammelt: lod.gesammelt, sammelnetze: lod.sammlungen, leer: lod.leer } : null,
      dichte: r?.getPixelRatio?.() ?? 1,
      bildGrenze: game.bildGrenze ?? 0,
      tempo: game.speed,
      pause: !!game.paused,
      heapMB: heap,
      fehler,
      laufzeitMin: +((performance.now() - start) / 60000).toFixed(1),
    };
    return werte;
  }

  function zeigen() {
    const w = werte;
    if (!offen) { text.textContent = `${w.fps} B/s  ${zahl(w.aufrufe)} Aufr.`; return; }
    const z = [
      `${w.fps} B/s  ${w.bildMs}/${w.bild95Ms} ms`,
      `Aufrufe ${zahl(w.aufrufe)}  Dreiecke ${zahl(w.dreiecke)}`,
      `Geo ${w.geometrien}  Tex ${w.texturen}  Prog ${w.programme}`,
      `Takte/Bild ${w.takteJeBild}  Tempo ${w.tempo}x${w.pause ? ' Pause' : ''}`,
      `Boote ${w.boote}${w.lod ? `  n/m/f ${w.lod.nah}/${w.lod.mittel}/${w.lod.fern}` : ''}`,
    ];
    if (w.lod) z.push(`Sammelnetze ${w.lod.sammelnetze}  leer ${w.lod.leer}`);
    z.push(`Dichte ${w.dichte}${w.bildGrenze ? `  Grenze ${w.bildGrenze}` : ''}${w.heapMB !== null ? `  JS ${w.heapMB} MB` : ''}`);
    z.push(`Fehler ${w.fehler}  ${w.laufzeitMin} min`);
    for (let i = ereignisse.length - 1; i >= 0; i--) {
      const [n, k] = ereignisse[i];
      z.push(`· ${n}${k > 1 ? ` x${k}` : ''}`);
    }
    text.textContent = z.join('\n');
  }

  game.nachBild((jetzt) => {
    if (letztesBild !== null) {
      zeiten.push(jetzt - letztesBild);
      if (zeiten.length > FENSTER) zeiten.shift();
    }
    letztesBild = jetzt;
    takteJeBild = takteJeBild * 0.9 + takte * 0.1;
    takte = 0;
    bilderSek++;
    if (jetzt - sekStart >= 1000) {
      fps = Math.round((bilderSek * 1000) / (jetzt - sekStart));
      bilderSek = 0;
      sekStart = jetzt;
    }
    if (jetzt - zuletztAnzeige >= ANZEIGE_MS) {
      zuletztAnzeige = jetzt;
      messen();
      zeigen();
    }
  });

  game.pruefleiste = { werte: () => messen(), element: el };
}

export default init;
