// Gemeinsames Ein- und Ausblenden für Karten und Meldungen (W2-03, Welle 1 code N1).
// Vorher blendete jedes Meldungsmodul selbst ein (eigene Klassen, oft hartes hidden). Hier eine Bewegung für
// alle, im Pixel-Stil: drei Stufen statt weichem Gleiten, kein Weichzeichnen. Mit "Weniger Bewegung"
// (game.ruhig(), body.hm-ruhig, System-Einstellung) erscheint alles ohne Bewegung.
//
//   import { zeige, verstecke } from '../core/einblenden.js';
//   zeige(el, { von: 'unten' | 'oben' | 'rechts' | 'links', dauer: 180 });
//   verstecke(el);                    // sofort weg (hidden), wie bisher
//   verstecke(el, { weich: true });   // erst ausblenden, dann hidden; ein zeige() dazwischen gewinnt
//
// Nutzt die Web Animations API (kein eigenes CSS, kein eigener Takt). Ohne sie (alte Browser, Node) nur hidden.

const WEG = { unten: [0, 10], oben: [0, -10], rechts: [12, 0], links: [-12, 0] };

/** true, wenn "Weniger Bewegung" gilt (Einstellung oder System). */
export function wenigBewegung() {
  if (typeof document === 'undefined') return true;
  if (document.body?.classList.contains('hm-ruhig')) return true;
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function bewegung(von, rein) {
  const [x, y] = WEG[von] ?? WEG.unten;
  const weg = { transform: `translate(${x}px, ${y}px)`, opacity: 0 };
  const da = { transform: 'translate(0, 0)', opacity: 1 };
  return rein ? [weg, da] : [da, weg];
}

/** Element zeigen; ist es schon sichtbar, passiert nichts. */
export function zeige(el, { von = 'unten', dauer = 180 } = {}) {
  if (!el) return;
  const warVersteckt = el.hidden || el.dataset.hmAusblenden === '1';
  el.hmAusblenden?.cancel?.();
  el.hmAusblenden = null;
  delete el.dataset.hmAusblenden;
  el.hidden = false;
  if (!warVersteckt || wenigBewegung() || typeof el.animate !== 'function') return;
  el.animate(bewegung(von, true), { duration: dauer, easing: 'steps(3, end)' });
}

/** Element verstecken; weich: erst ausblenden (Pixel-Stufen), dann hidden. */
export function verstecke(el, { weich = false, von = 'unten', dauer = 120 } = {}) {
  if (!el || el.hidden) return;
  if (!weich || wenigBewegung() || typeof el.animate !== 'function') {
    el.hmAusblenden?.cancel?.();
    el.hmAusblenden = null;
    delete el.dataset.hmAusblenden;
    el.hidden = true;
    return;
  }
  if (el.dataset.hmAusblenden === '1') return;
  el.dataset.hmAusblenden = '1';
  const a = el.animate(bewegung(von, false), { duration: dauer, easing: 'steps(3, end)', fill: 'forwards' });
  el.hmAusblenden = a;
  a.onfinish = () => {
    if (el.hmAusblenden !== a) return;   // inzwischen wieder gezeigt
    el.hmAusblenden = null;
    delete el.dataset.hmAusblenden;
    el.hidden = true;
    a.cancel();
  };
}
