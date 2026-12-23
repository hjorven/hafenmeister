// Liegt an einem Bildpunkt ein Bedienelement (Knopf, Tafel, Leiste)? Gemeinsamer Zwischenspeicher für
// die Schilder über der Welt (Paket W2-24, docs/hafenzeichen.md Abschnitt 6).
//
// Früher fragten Stegschilder, Randzeiger, Auslastungsschilder und Wunschreihen jeden Punkt mit
// document.elementFromPoint ab. Das zwingt den Browser jedes Mal zum Layout, weil die Schilder ihre
// Lage im selben Bild schon geändert haben (Welle 1, leistung-akku C2: 24 bis 43 ms je 6 s).
// Jetzt merkt sich dieses Modul die Antwort je Rasterfeld (8 px). Neu gefragt wird erst, wenn sich die
// Oberfläche ändert: Fenstergröße, ein Knopf oder eine Tafel geht auf oder zu (hidden, class, open)
// oder ein Knoten kommt dazu. Was sich nur über style bewegt, holt spätestens die Auffrischung nach
// FRISCH_MS nach. Mutationen in den eigenen Schilder-Ebenen zählen nicht (die ändern sich jedes Bild).
// Je Bild gibt es höchstens BUDGET neue Abfragen; ein Feld, das noch nicht dran war, gilt solange als frei.
//
// Reine Rechnung (rasterSchluessel) läuft auch unter Node; alles andere braucht ein DOM.

export const RASTER = 8;
export const FRISCH_MS = 1500;
export const BUDGET = 40;

/** Schlüssel des Rasterfelds für einen Bildpunkt (ganze Zahl, eindeutig bis 32768 px). */
export function rasterSchluessel(x, y, raster = RASTER) {
  const ix = Math.floor(x / raster), iy = Math.floor(y / raster);
  return (iy + 4096) * 8192 + (ix + 4096);
}

const eigene = new Set();       // Ebenen, deren Änderungen nichts an den Bedienelementen ändern
const felder = new Map();       // Schlüssel -> Element oder null
let stand = 0;                  // zählt hoch, wenn der Speicher geleert wird (für Rechteck-Speicher)
let gefuellt = 0;               // performance.now() beim letzten Leeren
let rest = BUDGET, neuGeplant = false;   // Abfragebudget je Bild (ein Bild = ein Durchlauf ohne Pause im Stapel)
let laeuft = false;
let abfragen = 0;               // Zähler für Tests (game.bedienflaechen.abfragen)
const rechtecke = new Map();    // Selektor -> { stand, r }

function leeren() {
  felder.clear();
  rechtecke.clear();
  stand++;
  gefuellt = performance.now();
}

function istEigen(node) {
  for (const e of eigene) if (e === node || e.contains(node)) return true;
  return false;
}

function starten() {
  if (laeuft || typeof document === 'undefined') return;
  laeuft = true;
  gefuellt = performance.now();
  const mo = new MutationObserver((liste) => {
    for (const m of liste) {
      // Gleicher Wert neu gesetzt (z. B. hidden = true auf schon verstecktem Knopf): ändert nichts
      if (m.type === 'attributes' && m.oldValue === m.target.getAttribute(m.attributeName)) continue;
      if (istEigen(m.target)) continue;
      leeren();
      return;
    }
  });
  mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['hidden', 'class', 'open', 'aria-hidden', 'inert'] });
  addEventListener('resize', leeren);
  addEventListener('orientationchange', leeren);
  globalThis.visualViewport?.addEventListener?.('resize', leeren);
}

/** Eine Ebene anmelden, deren eigene Änderungen (Schilder schieben, ein- und ausblenden) nicht zählen. */
export function eigeneEbene(el) {
  if (el) eigene.add(el);
  starten();
}

/**
 * Element an einem Bildpunkt (wie document.elementFromPoint), aus dem Speicher.
 * -> Element, null (nichts) oder undefined (Budget dieses Bilds aufgebraucht, noch unbekannt).
 */
export function elementAn(x, y) {
  starten();
  const jetzt = performance.now();
  if (jetzt - gefuellt > FRISCH_MS) leeren();
  const k = rasterSchluessel(x, y);
  if (felder.has(k)) return felder.get(k);
  // Budget je Bild: Alle Takt-Rückrufe eines Bilds laufen in einem Stück, danach füllt ein Microtask auf
  if (!neuGeplant) { neuGeplant = true; queueMicrotask(() => { rest = BUDGET; neuGeplant = false; }); }
  if (rest <= 0) return undefined;
  rest--;
  abfragen++;
  // Mitte des Felds abfragen, damit Nachbarpunkte im selben Feld dieselbe Antwort bekommen
  const mx = (Math.floor(x / RASTER) + 0.5) * RASTER, my = (Math.floor(y / RASTER) + 0.5) * RASTER;
  const e = document.elementFromPoint(mx, my);
  felder.set(k, e);
  return e;
}

/**
 * Liegt an (x, y) etwas Bedienbares? Spielfläche, Leinwand, body und html zählen nicht, ebenso alles
 * innerhalb der Selektoren in `durch` (die eigenen Schilder-Ebenen). Unbekannt (Budget) zählt als frei.
 */
export function belegt(x, y, durch = []) {
  const e = elementAn(x, y);
  if (!e) return false;
  if (e === document.body || e === document.documentElement || e.id === 'stage' || e.id === 'game' || e.tagName === 'CANVAS') return false;
  for (const s of durch) if (e.closest(s)) return false;
  return true;
}

/** Ist eines der Rechtecke { l, t, r, b } (Bildpunkte) an Ecken, Kanten oder Mitte belegt? */
export function rechteckBelegt(re, durch = []) {
  const mx = (re.l + re.r) / 2, my = (re.t + re.b) / 2;
  const punkte = [[re.l, re.t], [mx, re.t], [re.r, re.t], [re.l, my], [mx, my], [re.r, my], [re.l, re.b], [mx, re.b], [re.r, re.b]];
  // Breite Schilder: Zwischenpunkte, damit ein schmaler Knopf nicht zwischen zwei Prüfpunkte fällt
  if (re.r - re.l > 3 * RASTER) for (const f of [0.25, 0.75]) { const x = re.l + (re.r - re.l) * f; punkte.push([x, re.t], [x, re.b]); }
  return punkte.some(([x, y]) => belegt(x, y, durch));
}

/**
 * Rechteck eines Elements (getBoundingClientRect), gemerkt bis zur nächsten Änderung der Oberfläche.
 * -> { l, t, r, b } oder null, wenn es nicht da oder nicht sichtbar ist.
 */
export function rechteckVon(sel) {
  starten();
  if (performance.now() - gefuellt > FRISCH_MS) leeren();
  const m = rechtecke.get(sel);
  if (m && m.stand === stand) return m.r;
  const e = document.querySelector(sel);
  let r = null;
  if (e && !e.hidden && e.offsetParent !== null) {
    const b = e.getBoundingClientRect();
    if (b.width > 0 && b.height > 0) r = { l: b.left, t: b.top, r: b.right, b: b.bottom };
  }
  rechtecke.set(sel, { stand, r });
  return r;
}

/** Für Tests und Messungen: wie oft wirklich elementFromPoint gefragt wurde. */
export const zaehler = () => abfragen;
/** Speicher leeren (z. B. nach einem Kamerasprung, in Tests). */
export const vergessen = leeren;
