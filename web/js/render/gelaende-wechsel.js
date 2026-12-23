// Gelände-Wechsel ohne Hänger (W2-36, Welle 1 leistung B5, N1, N5).
//
// Seit W2-36 baut landschaft/index.js das Gelände über mehrere Bilder verteilt neu (altes Gelände bleibt
// sichtbar, bis das neue fertig ist). Dieses Modul macht den Wechsel sichtbar und angenehm:
//   - Aufstieg oder anderes Revier (Stufe, Region): heller Seenebel zieht von See über das Bild (0,6 s),
//     dahinter baut das Spiel mit mehr Rechenzeit je Bild, dann lichtet sich der Nebel über dem neuen Hafen.
//   - Andere Grafik (Einstellungen): ein kurzer Wischer, links schon neu, rechts noch alt (0,45 s).
//   - Shader des neuen Geländes vor dem Tausch übersetzen (renderer.compileAsync), damit das erste Bild
//     mit dem neuen Gelände nicht hängt.
// Bei "Weniger Bewegung" (game.ruhig()) ohne Wischer; der Nebel blendet nur ein und aus.
const CSS = `
.hm-seenebel, .hm-wischer {
  position: absolute; inset: 0; pointer-events: none;
  /* über dem Bild und den Schildern im Hafen (sonst schweben sie im Nebel), unter Statuszeile und Knöpfen */
  z-index: calc(var(--ebene-schild) + 1);
}
.hm-seenebel {
  opacity: 0;
  background:
    radial-gradient(60% 40% at 25% 30%, rgba(255, 255, 255, 0.55), transparent 70%),
    radial-gradient(55% 35% at 75% 55%, rgba(255, 255, 255, 0.5), transparent 70%),
    radial-gradient(70% 45% at 45% 85%, rgba(255, 255, 255, 0.45), transparent 70%),
    linear-gradient(to bottom, rgba(232, 240, 243, 0.97), rgba(226, 236, 240, 0.93) 55%, rgba(220, 232, 237, 0.88));
  transform: translateY(-18%);
  transition: opacity 0.6s ease-out, transform 0.6s ease-out;
}
.hm-seenebel.an { opacity: 1; transform: translateY(0); }
.hm-seenebel.weg { opacity: 0; transform: translateY(6%); transition: opacity 0.9s ease-in, transform 0.9s ease-in; }
.hm-wischer { width: 100%; height: 100%; clip-path: inset(0 0 0 0); }
.hm-wischer.los { clip-path: inset(0 0 0 100%); transition: clip-path 0.45s ease-in-out; }
.hm-wischer::after {
  content: ""; position: absolute; top: 0; bottom: 0; left: 0; width: 3px;
  background: rgba(255, 252, 246, 0.9); box-shadow: 0 0 8px rgba(255, 252, 246, 0.8);
}
`;

const NEBEL_EIN_MS = 600;
const BUDGET_NEBEL = 24;   // ms Rechenzeit je Bild, solange der Nebel das Bild verdeckt

export function init(game) {
  const land = game.landschaft ?? game.landscape;
  if (!land?.beiTausch || typeof document === 'undefined') return;
  const buehne = game.canvas?.parentElement ?? document.getElementById('game');
  if (!buehne) return;
  if (!document.getElementById('hm-gelaende-wechsel-stil')) {
    const st = document.createElement('style');
    st.id = 'hm-gelaende-wechsel-stil';
    st.textContent = CSS;
    document.head.append(st);
  }
  const renderer = game.renderer;
  const budgetNormal = land.budgetMs;

  // Shader vorab übersetzen: der Tausch wartet höchstens 400 ms darauf
  if (renderer?.compileAsync && 'vorbereiten' in land) {
    land.vorbereiten = (obj) => Promise.race([
      renderer.compileAsync(obj, game.camera.camera, game.scene).catch(() => {}),
      new Promise((r) => setTimeout(r, 400)),
    ]);
  }

  // ---- Seenebel bei Aufstieg und Revierwechsel
  let nebel = null, nebelSeit = 0;
  function nebelZeigen() {
    if (!nebel) {
      nebel = document.createElement('div');
      nebel.className = 'hm-seenebel';
      nebel.setAttribute('aria-hidden', 'true');
      buehne.append(nebel);
      // erst im nächsten Bild "an", sonst springt der Übergang
      void nebel.offsetWidth;
    }
    nebel.classList.remove('weg');
    nebel.classList.add('an');
    nebelSeit = performance.now();
    land.budgetMs = BUDGET_NEBEL;
    nebel.dataset.zustand = 'an';
  }
  function nebelLichten() {
    if (!nebel) return;
    const n = nebel;
    const rest = Math.max(0, NEBEL_EIN_MS - (performance.now() - nebelSeit));
    setTimeout(() => {
      if (nebel !== n || land.neubau) return;   // inzwischen neuer Neubau: Nebel bleibt
      land.budgetMs = budgetNormal;
      n.classList.remove('an');
      n.classList.add('weg');
      n.dataset.zustand = 'weg';
      setTimeout(() => { if (nebel === n && n.classList.contains('weg')) { n.remove(); nebel = null; } }, 950);
    }, rest + 120);
  }

  // ---- Wischer bei anderer Grafik: letztes altes Bild über das neue legen und wegwischen
  function wischen() {
    if (game.ruhig?.()) return;
    const quelle = renderer?.domElement;
    if (!quelle?.width) return;
    try {
      renderer.render(game.scene, game.camera.camera);   // altes Gelände noch einmal zeichnen und abgreifen
      const b = buehne.clientWidth, h = buehne.clientHeight;
      const c = document.createElement('canvas');
      const dichte = Math.min(1.5, window.devicePixelRatio || 1);
      c.width = Math.round(b * dichte); c.height = Math.round(h * dichte);
      c.getContext('2d').drawImage(quelle, 0, 0, c.width, c.height);
      c.className = 'hm-wischer';
      c.setAttribute('aria-hidden', 'true');
      buehne.append(c);
      void c.offsetWidth;
      requestAnimationFrame(() => c.classList.add('los'));
      setTimeout(() => c.remove(), 700);
    } catch { /* ohne Wischer */ }
  }

  land.beimNeubauStart(({ grund }) => {
    if (grund === 'stufe' || grund === 'region') nebelZeigen();
  });
  land.beiTausch(({ grund }) => {
    if (grund === 'qualitaet' && !nebel) wischen();
  });
  // Nach jedem fertigen Neubau: Nebel lichten
  const warteAufFertig = () => land.fertig().then(() => nebelLichten());
  land.beimNeubauStart(() => { warteAufFertig(); });

  game.gelaendeWechsel = {
    /** Zustand für Tests: { nebel: 'an' | 'weg' | null, budgetMs } */
    stand: () => ({ nebel: nebel?.dataset.zustand ?? null, budgetMs: land.budgetMs }),
  };
}
