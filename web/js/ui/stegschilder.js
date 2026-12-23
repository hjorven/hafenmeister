// Stegschilder (Paket P69 "Bedienung großer Häfen", docs/ausbau-stufe-7-20.md Abschnitt 7, docs/hafenzeichen.md).
//
// Am Landende jedes gebauten Stegs steht ein kleines Pixel-Schild mit dem Kürzel des Stegs und der Zahl
// seiner freien Plätze ("B 3", grünes Kästchen; "B 0" mit rotem Kästchen, wenn alles belegt ist).
// - Einmal antippen: Die Kamera fährt zum Steg (zoomt heran, nie heraus).
// - Noch einmal antippen: Die Kamera zeigt den ganzen Steg, über jedem freien Platz steht ein paar
//   Sekunden ein grüner Punkt. Ein drittes Tippen fährt wieder heran.
// Schilder gibt es erst ab zwei Stegen (vorher gibt es nichts zu suchen), nicht im Baumodus, im
// Fotomodus und in der Übersicht. Liegt ein Knopf oder eine Tafel darüber, bleibt das Schild weg.
// Im Winter fehlt die Zahl (keine Gäste, wie die Grün-Rot-Schilder).
// W2-24 (docs/hafenzeichen.md Abschnitt 6): Schrift folgt "Größere Schrift" (--hm-gross), nie unter 12 px;
// mit "Schilder mit Form" trägt ein voller Steg ein Pixel-Kreuz statt des roten Kästchens. Fest vergebene
// Plätze (Fischer) zählen nicht als Gastplätze: Der Fischersteg zeigt einen Fisch statt "F 0".
// Schilder weichen einander und den Bedienelementen aus (Reihe für Reihe höher, dann seitlich), bleiben
// ganz im Bild und fragen Bedienelemente über ui/bedienflaechen.js ab (kein elementFromPoint je Bild).
//
// Liest nur (game.stege.gebaut, game.sim, game.camera), schreibt nichts in den Spielstand.
// Meldet 'stegschild' { steg, art: 'hin' | 'ganz' } beim Antippen.
// Schnittstelle: game.stegschilder = { liste(), antippen(steg), aktualisieren() }.
import { VORRANG } from './meldungen.js';
import { eigeneEbene, rechteckBelegt } from './bedienflaechen.js';

// ------------------------------------------------------------------ Reine Regeln (auch für Node-Tests)

/** Kurzname für das Schild: Kai heißt "Kai", sonst das Kürzel aus harbor.js (A, B, C, CS, D, F, ...). */
export function stegKurz(id) {
  return id === 'K' ? 'Kai' : String(id);
}

/**
 * Stege aus game.stege.gebaut().stege zusammenfassen: je Steg-Kürzel alle Linien, das Landende
 * (der Punkt mit der kleinsten Plan-y, dort liegt das Ufer) und das umschließende Rechteck.
 * Linien ohne Kürzel (Dienststege) fallen weg.
 * -> [{ steg, wurzel: [x, y], rahmen: { minX, maxX, minY, maxY } }] in Planeinheiten, sortiert nach x der Wurzel.
 */
export function stegeZusammenfassen(linien) {
  const map = new Map();
  for (const l of linien ?? []) {
    if (!l?.steg || !Array.isArray(l.punkte) || !l.punkte.length) continue;
    let e = map.get(l.steg);
    if (!e) { e = { steg: l.steg, wurzel: null, rahmen: { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity } }; map.set(l.steg, e); }
    for (const [x, y] of l.punkte) {
      if (!e.wurzel || y < e.wurzel[1]) e.wurzel = [x, y];
      e.rahmen.minX = Math.min(e.rahmen.minX, x); e.rahmen.maxX = Math.max(e.rahmen.maxX, x);
      e.rahmen.minY = Math.min(e.rahmen.minY, y); e.rahmen.maxY = Math.max(e.rahmen.maxY, y);
    }
  }
  return [...map.values()].sort((a, b) => a.wurzel[0] - b.wurzel[0] || a.steg.localeCompare(b.steg));
}

// Platzarten, die fest vergeben sind und nie Gäste nehmen (data/harbor.js, art)
export const FESTE_ARTEN = new Set(['fischer']);

/**
 * Freie Plätze je Steg. plaetze: [{ id, jetty, kind }] (verfügbare Plätze), zustand(id) -> 'frei' | ...
 * -> { A: { frei, gast, fest } } mit gast = Plätze, die überhaupt Gäste nehmen (nicht fest vergeben),
 * fest = fest vergebene Plätze (Fischer), die nie mitzählen.
 */
export function freiJeSteg(plaetze, zustand) {
  const r = {};
  for (const p of plaetze ?? []) {
    if (!p?.jetty) continue;
    const z = zustand(p.id);
    if (z === 'aus') continue;
    const e = r[p.jetty] ?? (r[p.jetty] = { frei: 0, gast: 0, fest: 0 });
    if (FESTE_ARTEN.has(p.kind)) { e.fest++; continue; }
    if (z !== 'reserviert') e.gast++;
    if (z === 'frei') e.frei++;
  }
  return r;
}

/**
 * Breite (Meter), in der ein Rechteck mit Ausdehnung ex (quer im Bild) und ez (im Bild nach oben)
 * ganz zu sehen ist. aspekt = Bildbreite / Bildhöhe, neigung in Bogenmaß (90 Grad = von oben).
 * Mit Rand, damit Knöpfe oben und unten nichts abschneiden.
 */
export function breiteFuer(ex, ez, aspekt, neigung, rand = 1.45) {
  const hoch = ez * Math.max(0.35, Math.sin(neigung)) * aspekt;
  return Math.max(ex, hoch) * rand;
}

// Breite beim ersten Antippen: nah genug, um die Boxen zu erkennen (Meter je Bildhöhe, im Querformat breiter)
export const NAH_BREITE = 50;
export const nahBreite = (aspekt) => NAH_BREITE * Math.max(1, Math.min(1.8, aspekt || 1));
// Höchstens so viele Reihen übereinander, wenn Schilder dicht stehen
const REIHEN = 5;
// Abstand zwischen zwei Schildern (Pixel). Am Touchgerät so groß wie die unsichtbare Tippfläche über den
// Rand hinaus (TIPP_RAND): Wer ein Schild sieht und tippt, trifft nie die Tippfläche des Nachbarn.
export const LUECKE = 3;
export const TIPP_RAND = 4;
export const lueckeFuer = (grob) => (grob ? TIPP_RAND : LUECKE);

// Größte unsichtbare Tippfläche über den Rand hinaus (Pixel), wenn daneben kein anderes Schild steht
export const TIPP_MAX = { oben: 8, unten: 12, seite: 6 };

/**
 * Tippfläche je Schild: so weit über den Rand, wie bis zum nächsten Schild Platz ist (halbe Lücke),
 * höchstens TIPP_MAX, mindestens 2 px. rechtecke = [{ l, r, t, b }] der sichtbaren Schilder.
 * -> [{ oben, unten, links, rechts }] in derselben Reihenfolge.
 */
export function tippRaender(rechtecke) {
  return rechtecke.map((a, i) => {
    let oben = TIPP_MAX.oben, unten = TIPP_MAX.unten, links = TIPP_MAX.seite, rechts = TIPP_MAX.seite;
    rechtecke.forEach((b, j) => {
      if (i === j) return;
      const waag = a.l < b.r && a.r > b.l, senk = a.t < b.b && a.b > b.t;
      if (waag && b.t >= a.b) unten = Math.min(unten, (b.t - a.b) / 2);
      if (waag && b.b <= a.t) oben = Math.min(oben, (a.t - b.b) / 2);
      if (senk && b.l >= a.r) rechts = Math.min(rechts, (b.l - a.r) / 2);
      if (senk && b.r <= a.l) links = Math.min(links, (a.l - b.r) / 2);
    });
    const r = (v) => Math.max(2, Math.floor(v));
    return { oben: r(oben), unten: r(unten), links: r(links), rechts: r(rechts) };
  });
}

/**
 * Platz für ein Schild suchen (reine Rechnung, auch für Node-Tests).
 * p = Fußpunkt des Stiels { x, y } in Pixeln der Ebene, w/h = Maße des Schilds, breite = Breite der Ebene,
 * belegte = schon gesetzte Rechtecke [{ l, r, t, b, stiel? }], frei(re) -> false, wenn ein Bedienelement darunter liegt.
 * Versucht Reihe für Reihe höher (mit längerem Stiel) gerade darüber, dann etwas nach rechts und links.
 * Am linken und rechten Rand rückt das Schild ins Bild, der Stiel bleibt am Steg (unter dem Schild).
 * Erst ohne Kreuzungen: weder der eigene Stiel läuft durch ein anderes Schild noch das Schild über einen
 * fremden Stiel (sonst sieht es aus, als gehöre der Stiel zum falschen Steg). Passt es so nirgends,
 * darf der Stiel hinter anderen Schildern laufen.
 * -> { x, y, stiel, zeile, re, stielRe } oder null (passt nirgends ganz ins Bild).
 */
export function platzSuchen(p, w, h, breite, belegte, frei = () => true, luecke = LUECKE, reihen = REIHEN) {
  return platzSuchenMit(p, w, h, breite, belegte, frei, luecke, reihen, true)
    ?? platzSuchenMit(p, w, h, breite, belegte.filter((q) => !q.stiel), frei, luecke, reihen, false);
}
function platzSuchenMit(p, w, h, breite, belegte, frei, luecke, reihen, ohneKreuzung) {
  const trifft = (re) => belegte.some((q) => re.l < q.r && re.r > q.l && re.t < q.b && re.b > q.t);
  const halb = w / 2;
  // Wie weit der Stiel aus der Mitte rücken darf und trotzdem unter dem Schild bleibt
  const stielSpiel = Math.max(0, halb - 5);
  for (let reihe = 0; reihe < reihen; reihe++) {
    for (const seite of [0, 1, -1]) {
      const stiel = 6 + reihe * (h + 3 + luecke);
      const y = p.y - stiel - 2;
      let x = p.x + seite * (halb - 6);
      // ganz ins Bild schieben (2 px Rand), solange der Stiel unter dem Schild bleibt
      x = Math.max(halb + 2, Math.min(breite - halb - 2, x));
      if (Math.abs(x - p.x) > stielSpiel) continue;
      const re = { l: x - halb - luecke / 2, r: x + halb + luecke / 2, t: y - h - luecke / 2, b: y + luecke / 2 };
      if (y - h < 0) continue;   // oben aus dem Bild: lässt sich nicht sicher tippen
      if (trifft(re)) continue;
      // Stiel vom Schild bis zum Steg als schmales Rechteck
      const stielRe = { l: p.x - 1, r: p.x + 1, t: y + luecke / 2, b: p.y, stiel: true };
      if (ohneKreuzung && stiel > 8 && belegte.some((q) => !q.stiel && stielRe.l < q.r && stielRe.r > q.l && stielRe.t < q.b && stielRe.b > q.t)) continue;
      if (!frei(re)) continue;
      return { x, y, stiel, zeile: reihe, re, stielRe };
    }
  }
  return null;
}
// Wie lange die Punkte über den freien Plätzen stehen (ms)
export const PUNKTE_MS = 8000;
// Wie lange ein zweites Tippen als "ganzen Steg zeigen" zählt (ms)
export const ZWEITES_TIPPEN_MS = 12000;

// ------------------------------------------------------------------ Aussehen
const CSS = `
#hm-stegschild-ebene { position: absolute; inset: 0; pointer-events: none; z-index: 7; overflow: hidden; }
body.foto #hm-stegschild-ebene, body.building #hm-stegschild-ebene, body.hm-ueberblick #hm-stegschild-ebene { display: none !important; }
.hm-stegschild { position: absolute; left: 0; top: 0; display: flex; align-items: center; gap: 3px; margin: 0; padding: 2px 4px 2px 3px;
  border: 0; background: #f4efe2; color: #24364a; font: 600 calc(13px * var(--hm-gross, 1))/1 var(--hm-pixel); white-space: nowrap; cursor: pointer;
  box-shadow: 0 0 0 2px #24364a, 2px 3px 0 2px rgba(20,32,48,.3); pointer-events: auto; touch-action: manipulation;
  -webkit-tap-highlight-color: transparent; will-change: transform; }
.hm-stegschild[hidden] { display: none; }
/* Wischen und Kneifen auf einem Schild übernimmt die Karte (druckAn/uebergeben), nicht der Browser.
   Mit Kennung, weil .hm-neu button sonst manipulation setzt und der Browser den Finger abbricht. */
#hm-stegschild-ebene .hm-stegschild { touch-action: none; }
/* Am Touchgerät ist das Schild kleiner als ein Finger: unsichtbar größere Tippfläche (mind. 40 px hoch) */
/* W2-24: je Seite nur bis zur halben Lücke zum Nachbarn (tippRaender), sonst trifft man das falsche Schild */
@media (pointer: coarse) { .hm-stegschild::before { content: ""; position: absolute;
  inset: calc(-1 * var(--tipp-o, 4px)) calc(-1 * var(--tipp-r, 4px)) calc(-1 * var(--tipp-u, 4px)) calc(-1 * var(--tipp-l, 4px)); } }
.hm-stegschild b { font-weight: 700; }
.hm-stegschild i { display: block; width: calc(8px * var(--hm-gross, 1)); height: calc(8px * var(--hm-gross, 1)); background: #2fb24c; box-shadow: 0 0 0 1px #24364a; }
.hm-stegschild.voll i { background: #e0453a; }
/* Schilder mit Form (W2-24): voller Steg mit Pixel-Kreuz statt Kästchen, auch ohne Farbsehen klar */
body.hm-formen .hm-stegschild.voll i { background: var(--px-stegkreuz) center / 100% 100% no-repeat; box-shadow: none; image-rendering: pixelated; }
/* Steg nur mit fest vergebenen Plätzen (Fischer): Fisch statt Zahl */
.hm-stegschild.fisch i { display: block; width: calc(12px * var(--hm-gross, 1)); height: calc(8px * var(--hm-gross, 1)); background: var(--px-stegfisch) center / 100% 100% no-repeat; box-shadow: none; image-rendering: pixelated; }
.hm-stegschild .hm-stegschild-zahl:empty, .hm-stegschild.ohne i { display: none; }
.hm-stegschild.aktiv { background: #f2c14e; }
.hm-stegschild::after { content: ""; position: absolute; left: calc(50% - var(--stiel-x, 0px)); top: 100%; width: 2px; height: var(--stiel, 6px); margin: 2px 0 0 -1px; background: #24364a; }
.hm-stegschild:focus-visible { outline: 3px dashed var(--hm-gold, #f2c14e); outline-offset: 2px; }
.hm-stegschild.klein { font-size: max(12px, calc(11px * var(--hm-gross, 1))); padding: 1px 3px 1px 2px; }
.hm-stegschild.klein i { width: 6px; height: 6px; }
.hm-stegschild.klein.fisch i { width: 9px; height: 6px; }
.hm-stegpunkt { position: absolute; left: 0; top: 0; width: 12px; height: 12px; margin: -12px 0 0 -6px; background: #2fb24c;
  box-shadow: 0 0 0 2px #24364a, 1px 2px 0 2px rgba(20,32,48,.3); pointer-events: none; will-change: transform;
  animation: hm-stegpunkt 0.9s steps(2, jump-none) infinite alternate; }
.hm-stegpunkt[hidden] { display: none; }
@keyframes hm-stegpunkt { 0% { background: #2fb24c; } 100% { background: #7be08c; } }
@media (prefers-reduced-motion: reduce) { .hm-stegpunkt { animation: none; } }
body.hm-ruhig .hm-stegpunkt { animation: none; }
`;

// Kreuz 8 x 8 (voller Steg, Schilder mit Form) und Fisch 12 x 8 (Fischersteg): 'k' dunkel, 'r' rot, 'w' hell
const KREUZ = ['rr....rr', 'rrr..rrr', '.rrrrrr.', '..rrrr..', '..rrrr..', '.rrrrrr.', 'rrr..rrr', 'rr....rr'];
const FISCH = ['....kkkk....', '..kkwwwwk..k', '.kwwwwwwwkkk', 'kwkwwwwwwwkk', 'kwwwwwwwwwkk', '.kwwwwwwwkkk', '..kkwwwwk..k', '....kkkk....'];
export function pixelSvg(raster, farben) {
  let r = '';
  raster.forEach((z, y) => [...z].forEach((c, x) => { if (farben[c]) r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${farben[c]}"/>`; }));
  const w = raster[0].length, h = raster.length;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${r}</svg>`;
}
const svgUrl = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

export function init(game) {
  if (typeof document === 'undefined') return;
  const root = document.getElementById('game') || document.body;
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  const style = el('style');
  style.id = 'hm-stegschilder-stil';
  style.textContent = CSS + `\n:root { --px-stegkreuz: ${svgUrl(pixelSvg(KREUZ, { r: '#c8452f' }))}; --px-stegfisch: ${svgUrl(pixelSvg(FISCH, { k: '#24364a', w: '#7fb3d5' }))}; }`;
  document.head.append(style);

  const ebene = el('div');
  ebene.id = 'hm-stegschild-ebene';
  root.append(ebene);
  eigeneEbene(ebene);

  let inWelt = (x, y) => ({ x: x * 0.62, z: -y * 0.62 });
  let stegNamen = {};
  import('../data/harbor.js').then((m) => { inWelt = m.inWelt; stegNamen = m.HAFEN?.stege ?? {}; sig = null; }).catch(() => {});

  const schilder = new Map();   // steg -> { node, zahl, daten, welt: {x, z}, mitte: {x, z}, verdeckt, text }
  let sig = null;
  let stege = [];
  // Letztes Antippen: { steg, art: 'hin' | 'ganz', t, x, z }
  let zuletzt = null;
  // Punkte über freien Plätzen: { steg, bis, knoten: [{ node, x, z, id }] }
  let punkte = null;

  const name = (id) => stegNamen[id] ?? `Steg ${id}`;

  // ---------------------------------------------------------------- Wischen über ein Schild
  // Ab Stufe 7 stehen viele Schilder mitten im Hafen. Ein Finger, der auf einem Schild landet und
  // dann wischt (oder zu dem ein zweiter Finger kommt), gehört der Karte: Er wird an core/input.js
  // übergeben (game.input.uebernehmen), sonst bleibt die Karte stehen und Kneifen zoomt nicht.
  const WISCH_PX = 10;   // wie TAP_SLOP in core/input.js
  let druck = null;      // { id, x, y, node } Finger auf einem Schild, noch ein möglicher Tipp
  let klickSperre = 0;
  function druckAn(ev) {
    if (ev.button !== undefined && ev.button > 0) return;
    druck = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, node: ev.currentTarget };
    // Ein Finger ist eben an die Karte gegangen (Kneifen beginnt) und der zweite landet auf einem anderen
    // Schild: auch ihn gleich an die Karte geben, sonst zoomt sie nicht
    if (performance.now() < klickSperre) uebergeben();
  }
  function uebergeben() {
    const d = druck; druck = null;
    const canvas = game.renderer?.domElement ?? game.canvas;
    if (!d || !canvas || !game.input?.uebernehmen) return;
    klickSperre = performance.now() + 600;
    try { d.node.releasePointerCapture?.(d.id); } catch { /* schon frei */ }
    try { canvas.setPointerCapture(d.id); } catch { /* Finger schon weg */ }
    const r = canvas.getBoundingClientRect();
    game.input.uebernehmen(d.id, { x: d.x - r.left, y: d.y - r.top });
  }
  function druckBewegt(ev) {
    if (!druck || ev.pointerId !== druck.id) return;
    if (Math.hypot(ev.clientX - druck.x, ev.clientY - druck.y) >= WISCH_PX) uebergeben();
  }
  function druckEnde(ev) { if (druck && ev.pointerId === druck.id) druck = null; }
  // Zweiter Finger irgendwo (meist auf der Karte): den ersten mitnehmen, bevor core/input.js zählt
  window.addEventListener('pointerdown', (ev) => { if (druck && ev.pointerId !== druck.id) uebergeben(); }, true);

  function abgleichen() {
    const g = game.stege?.gebaut?.();
    const s = game.sim?.state;
    const neuSig = g ? `${g.sig}|${Object.keys(stegNamen).length}` : null;
    if (neuSig !== sig) {
      sig = neuSig;
      stege = g ? stegeZusammenfassen(g.stege) : [];
      const da = new Set(stege.map((e) => e.steg));
      for (const [id, sch] of [...schilder]) if (!da.has(id)) { sch.node.remove(); schilder.delete(id); }
      for (const e of stege) {
        let sch = schilder.get(e.steg);
        if (!sch) {
          const node = el('button', 'hm-stegschild');
          node.type = 'button';
          node.dataset.steg = e.steg;
          const kurz = el('b', null, stegKurz(e.steg));
          const punkt = el('i');
          const zahl = el('span', 'hm-stegschild-zahl');
          node.append(kurz, punkt, zahl);
          node.hidden = true;
          node.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); druckAn(ev); });
          node.addEventListener('pointermove', druckBewegt);
          node.addEventListener('pointerup', druckEnde);
          node.addEventListener('pointercancel', druckEnde);
          node.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (performance.now() < klickSperre) return;   // war ein Wischen, das die Karte bekam
            antippen(e.steg);
          });
          ebene.append(node);
          sch = { node, zahl, text: null };
          schilder.set(e.steg, sch);
        }
        sch.daten = e;
        // Schild ein kleines Stück vom Ufer auf den Steg gerückt
        sch.welt = inWelt(e.wurzel[0], e.wurzel[1] + 3);
        const r = e.rahmen;
        sch.mitte = inWelt((r.minX + r.maxX) / 2, (r.minY + r.maxY) / 2);
      }
    }
    // Zahlen
    const plaetze = game.sim?.availableBerths?.() ?? [];
    const winter = !!game.sim?.season?.()?.winter;
    const frei = s && game.sim?.platzZustand ? freiJeSteg(plaetze, (id) => game.sim.platzZustand(id)) : {};
    for (const [id, sch] of schilder) {
      const f = frei[id];
      // Nur fest vergebene Plätze (Fischersteg): kein Freizähler, sondern ein Fisch
      const fisch = !winter && !!f && !f.gast && f.fest > 0;
      const ohne = winter || !f || !f.gast;
      const text = ohne ? '' : String(f.frei);
      const art = `${text}|${fisch}`;
      if (art !== sch.art) {
        sch.art = art;
        sch.text = text;
        sch.zahl.textContent = text;
        sch.masse = null;
        sch.node.classList.toggle('ohne', ohne && !fisch);
        sch.node.classList.toggle('fisch', fisch);
        sch.node.classList.toggle('voll', !ohne && f.frei === 0);
        const label = fisch ? `${name(id)}, fest an Fischer vergeben: hinfahren`
          : ohne ? `${name(id)}: hinfahren` : `${name(id)}: ${f.frei === 1 ? '1 Platz' : `${f.frei} Plätze`} frei, hinfahren`;
        sch.node.setAttribute('aria-label', label);
        sch.node.title = label;
      }
    }
  }

  // ---------------------------------------------------------------- Antippen
  function rahmenWelt(e) {
    // Steglinien plus die Plätze dieses Stegs (Boxen ragen seitlich über die Linie hinaus)
    const r = e.rahmen;
    const pts = [inWelt(r.minX, r.minY), inWelt(r.maxX, r.maxY), inWelt(r.minX, r.maxY), inWelt(r.maxX, r.minY)];
    for (const b of game.sim?.availableBerths?.() ?? []) {
      if (b.jetty !== e.steg) continue;
      const p = game.stege?.platz?.(b.id);
      if (p) pts.push({ x: p.x, z: p.z });
    }
    return pts;
  }

  function ganzZeigen(e) {
    const cam = game.camera;
    const pts = rahmenWelt(e);
    const yaw = cam.yaw ?? 0;
    // Achsen im Bild: rechts und oben (wie camera._pan)
    const rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity, sx = 0, sz = 0;
    for (const p of pts) {
      const a = p.x * rx + p.z * rz, b = p.x * fx + p.z * fz;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
    }
    // Mitte des Rechtecks in Weltkoordinaten zurückrechnen
    const am = (a0 + a1) / 2, bm = (b0 + b1) / 2;
    sx = am * rx + bm * fx; sz = am * rz + bm * fz;
    // Leisten oben und unten (Geld, Zeit, Meldungen) abziehen und die Mitte in den freien Bereich legen
    const W = cam.screenW || 1, H = cam.screenH || 1;
    const oben = cam.insets?.top ?? 0, unten = cam.insets?.bottom ?? 0;
    const freiH = Math.max(H * 0.4, H - oben - unten);
    const neigung = cam.pitch ?? 0.9;
    const breite = Math.max(NAH_BREITE * 0.8, breiteFuer(a1 - a0 + 8, b1 - b0 + 8, W / freiH, neigung));
    const d = ((oben - unten) / 2) * (breite / W) / Math.max(0.35, Math.sin(neigung));
    cam.flyTo(sx + fx * d, sz + fz * d, breite);
    punkteZeigen(e.steg);
  }

  function antippen(steg) {
    const sch = schilder.get(steg);
    const cam = game.camera;
    if (!sch?.daten || !cam?.flyTo) return false;
    const jetzt = performance.now();
    // Zweites Tippen: nur wenn die Kamera noch dort steht, wo das erste sie hingebracht hat
    const t = cam.target;
    const nochDa = zuletzt && zuletzt.steg === steg && jetzt - zuletzt.t < ZWEITES_TIPPEN_MS
      && (!t || Math.hypot(t.x - zuletzt.x, t.z - zuletzt.z) < Math.max(12, (cam.viewWidth ?? 60) * 0.25));
    const art = nochDa && zuletzt.art === 'hin' ? 'ganz' : 'hin';
    if (art === 'ganz') {
      ganzZeigen(sch.daten);
    } else {
      punkteWeg();
      const breite = Math.min(cam.viewWidth ?? NAH_BREITE, nahBreite(cam.aspect));
      // Ziel etwas seewärts vom Schild, damit die ersten Boxen mit im Bild sind
      const r = sch.daten.rahmen;
      const ziel = inWelt(sch.daten.wurzel[0], Math.min(r.maxY, sch.daten.wurzel[1] + 25));
      cam.flyTo(ziel.x, ziel.z, breite);
    }
    const ziel = cam._fly ?? { x: t?.x ?? 0, z: t?.z ?? 0 };
    zuletzt = { steg, art, t: jetzt, x: ziel.x, z: ziel.z };
    for (const [id, s] of schilder) s.node.classList.toggle('aktiv', id === steg);
    game.emit?.('stegschild', { steg, art });
    return art;
  }

  // ---------------------------------------------------------------- Punkte über freien Plätzen
  function punkteWeg() {
    if (!punkte) return;
    for (const k of punkte.knoten) k.node.remove();
    punkte = null;
  }
  function punkteZeigen(steg) {
    punkteWeg();
    const knoten = [];
    for (const b of game.sim?.availableBerths?.() ?? []) {
      if (b.jetty !== steg || game.sim.platzZustand?.(b.id) !== 'frei') continue;
      const p = game.stege?.platz?.(b.id);
      if (!p) continue;
      const node = el('i', 'hm-stegpunkt');
      node.hidden = true;
      node.setAttribute('aria-hidden', 'true');
      ebene.append(node);
      knoten.push({ node, x: p.x, z: p.z, id: b.id });
    }
    punkte = { steg, bis: performance.now() + PUNKTE_MS, knoten };
  }

  // ---------------------------------------------------------------- Liegt etwas Bedienbares darüber?
  // Über den gemeinsamen Zwischenspeicher (ui/bedienflaechen.js); die Schilder-Ebenen selbst zählen nicht.
  const DURCH = ['#hm-stegschild-ebene', '#hm-zeiger-ebene', '#hm-auslastung-ebene', '#hm-wunsch-ebene'];
  const grossFaktor = () => (document.body.classList.contains('hm-gross') ? 1.2 : 1);
  function masseVon(sch) {
    const w = sch.node.offsetWidth, h = sch.node.offsetHeight;
    if (w > 0 && h > 0) return { w, h };
    const g = grossFaktor();
    const z = (sch.klein ? 7.6 : 8.5) * g;   // Pixelify Sans, 12 oder 13 px (mal Größere Schrift)
    const kurz = stegKurz(sch.node.dataset.steg).length;
    const zahl = sch.text ? sch.text.length : 0;
    const zeichen = sch.node.classList.contains('fisch') ? 15 * g : zahl ? 11 * g + z * zahl : 0;
    return { w: Math.round(7 + z * kurz + zeichen), h: Math.round((sch.klein ? 15 : 17) * g), geschaetzt: true };
  }

  // ---------------------------------------------------------------- Setzen (jedes Bild)
  const sichtbar = () => {
    if (schilder.size < 2) return false;
    const stand = game.meldungen?.stand?.();
    return !(stand && stand.vorrang >= VORRANG.winter);
  };

  function projizieren(x, z, hoehe, cam, rc, rr) {
    const THREE = game.THREE;
    if (!THREE) return null;
    const v = new THREE.Vector3(x, hoehe, z).project(cam);
    if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return null;
    return { x: rc.left - rr.left + (v.x + 1) / 2 * rc.width, y: rc.top - rr.top + (1 - v.y) / 2 * rc.height };
  }

  // Rechtecke der zuletzt gesetzten Schilder (Bildpunkte), für Auslastungsschilder (ui/hafenzeichen.js)
  let gesetzt = [];
  let gross = null;
  function setzen() {
    const cam = game.camera?.camera;
    const canvas = game.renderer?.domElement;
    const an = sichtbar() && cam && canvas;
    const rc = an ? canvas.getBoundingClientRect() : null;
    const rr = an ? ebene.getBoundingClientRect() : null;
    const klein = (game.camera?.viewWidth ?? 100) > 420;
    // Größere Schrift umgeschaltet: alle Maße neu messen
    const g = document.body.classList.contains('hm-gross');
    if (g !== gross) { gross = g; for (const sch of schilder.values()) sch.masse = null; }
    const luecke = lueckeFuer(!!globalThis.matchMedia?.('(pointer: coarse)').matches);
    const deck = game.stege?.deckHoehe?.('holz') ?? 0.9;
    // Erst alle Punkte, dann von links nach rechts in Reihen legen: Stehen Schilder (herausgezoomt) dicht
    // nebeneinander, rückt das nächste eine Reihe höher, mit längerem Stiel. Passt es in keine Reihe, fehlt es.
    const liste = [];
    for (const sch of schilder.values()) {
      if (sch.klein !== klein) { sch.klein = klein; sch.node.classList.toggle('klein', klein); sch.masse = null; }
      const p = an && sch.welt ? projizieren(sch.welt.x, sch.welt.z, deck + 2.2, cam, rc, rr) : null;
      if (p) liste.push({ sch, p });
      else { sch.soll = null; if (!sch.node.hidden) sch.node.hidden = true; }
    }
    liste.sort((a, b) => a.p.x - b.p.x);
    const belegtRe = [];   // schon gesetzte Schilder als Rechtecke { l, r, t, b }
    // Bedienelemente (Zeit, Bauen, Statuszeile, Tafeln) unter dem Rechteck? In Bildpunkten des Fensters prüfen.
    const frei = (re) => !rechteckBelegt({ l: re.l + rr.left, r: re.r + rr.left, t: re.t + rr.top, b: re.b + rr.top + 6 }, DURCH);
    gesetzt = [];
    for (const { sch, p } of liste) {
      // Versteckte Schilder haben keine Maße (offsetWidth 0): dann schätzen und messen, sobald es steht.
      // Früher blieb der Ersatzwert 34 x 18 hängen, dann überlappten Schilder wie "F 0" und "B 28".
      if (!sch.masse || (sch.masse.geschaetzt && !sch.node.hidden)) sch.masse = masseVon(sch);
      const { w, h } = sch.masse;
      // Reihe für Reihe höher, je Reihe gerade darüber, dann etwas nach rechts oder links (der Stiel bleibt am
      // Steg); nie unter Knöpfen und Tafeln, nie halb aus dem Bild
      const platz = platzSuchen(p, w, h, rr.width, belegtRe, frei, luecke);
      sch.soll = platz ? [platz.x + rr.left, platz.y + rr.top] : null;
      const zeigen = !!platz;
      if (sch.node.hidden === zeigen) sch.node.hidden = !zeigen;
      if (!zeigen) continue;
      const { x, y, stiel, zeile, re, stielRe } = platz;
      belegtRe.push(re, stielRe);
      gesetzt.push({ steg: sch.node.dataset.steg, l: re.l + rr.left, r: re.r + rr.left, t: re.t + rr.top, b: y + rr.top + stiel + 2,
        sch, schild: { l: x - w / 2, r: x + w / 2, t: y - h, b: y } });
      if (sch.stiel !== stiel) { sch.stiel = stiel; sch.node.style.setProperty('--stiel', `${stiel}px`); }
      // Untere Reihen liegen oben: Der lange Stiel eines höheren Schilds läuft sonst quer über die Zahl darunter
      const zi = String(REIHEN - zeile);
      if (sch.node.style.zIndex !== zi) sch.node.style.zIndex = zi;
      const sx = Math.round(x - p.x);
      if (sch.stielX !== sx) { sch.stielX = sx; sch.node.style.setProperty('--stiel-x', `${sx}px`); }
      const tr = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
      if (sch.pos !== tr) { sch.node.style.transform = tr; sch.pos = tr; }
    }
    // Tippflächen: so groß wie möglich, ohne in den Nachbarn zu ragen
    const raender = tippRaender(gesetzt.map((g) => g.schild));
    gesetzt.forEach((g, i) => {
      const t = raender[i];
      const k = `${t.oben}|${t.unten}|${t.links}|${t.rechts}`;
      if (g.sch.tipp === k) return;
      g.sch.tipp = k;
      const st = g.sch.node.style;
      st.setProperty('--tipp-o', `${t.oben}px`); st.setProperty('--tipp-u', `${t.unten}px`);
      st.setProperty('--tipp-l', `${t.links}px`); st.setProperty('--tipp-r', `${t.rechts}px`);
    });
    for (const g of gesetzt) { delete g.sch; delete g.schild; }
    if (punkte) {
      if (performance.now() > punkte.bis || !an) { punkteWeg(); return; }
      for (const k of punkte.knoten) {
        const p = projizieren(k.x, k.z, deck + 1.6, cam, rc, rr);
        if (k.node.hidden === !!p) k.node.hidden = !p;
        if (p) k.node.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
      }
    }
  }

  // ---------------------------------------------------------------- Takt
  let takt = 1;
  game.onTick?.((dt) => {
    takt += dt || 0.016;
    if (takt > 0.3 || dt === 0) { takt = 0; abgleichen(); }
    setzen();
    // Schild des zuletzt angetippten Stegs nur kurz hervorheben
    if (zuletzt && performance.now() - zuletzt.t > ZWEITES_TIPPEN_MS) {
      zuletzt = null;
      for (const s of schilder.values()) s.node.classList.remove('aktiv');
    }
  });
  for (const ev of ['stege', 'stufe', 'build', 'ready', 'sim:berthState', 'sim:moored', 'sim:change', 'region']) {
    game.on?.(ev, () => { takt = 1; if (ev !== 'sim:berthState' && ev !== 'sim:moored') sig = null; });
  }

  game.stegschilder = {
    /** [{ steg, text, sichtbar }] */
    liste: () => [...schilder].map(([steg, s]) => ({ steg, text: s.text, sichtbar: !s.node.hidden, fisch: s.node.classList.contains('fisch') })),
    /** Wie ein Tippen auf das Schild: -> 'hin' | 'ganz' | false */
    antippen,
    /** Punkte über freien Plätzen: [platzId] */
    punkte: () => (punkte ? punkte.knoten.map((k) => k.id) : []),
    /** Rechtecke der sichtbaren Schilder samt Stiel, Bildpunkte: [{ steg, l, r, t, b }] */
    rechtecke: () => gesetzt.map((r) => ({ ...r })),
    aktualisieren() { sig = null; abgleichen(); setzen(); },
  };
}

export default init;
