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
//
// Liest nur (game.stege.gebaut, game.sim, game.camera), schreibt nichts in den Spielstand.
// Meldet 'stegschild' { steg, art: 'hin' | 'ganz' } beim Antippen.
// Schnittstelle: game.stegschilder = { liste(), antippen(steg), aktualisieren() }.
import { VORRANG } from './meldungen.js';
import { tr as tr_ } from '../i18n.js';

// ------------------------------------------------------------------ Reine Regeln (auch für Node-Tests)

/** Kurzname für das Schild: Kai heißt "Kai", sonst das Kürzel aus harbor.js (A, B, C, CS, D, F, ...). */
export function stegKurz(id) {
  return id === 'K' ? tr_('Kai') : String(id);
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

/**
 * Freie Plätze je Steg. plaetze: [{ id, jetty }] (verfügbare Plätze), zustand(id) -> 'frei' | ...
 * -> { A: { frei, gast } } mit gast = Plätze, die überhaupt Gäste nehmen (nicht fest vergeben).
 */
export function freiJeSteg(plaetze, zustand) {
  const r = {};
  for (const p of plaetze ?? []) {
    if (!p?.jetty) continue;
    const z = zustand(p.id);
    if (z === 'aus') continue;
    const e = r[p.jetty] ?? (r[p.jetty] = { frei: 0, gast: 0 });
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
const REIHEN = 3;
// Wie lange die Punkte über den freien Plätzen stehen (ms)
export const PUNKTE_MS = 8000;
// Wie lange ein zweites Tippen als "ganzen Steg zeigen" zählt (ms)
export const ZWEITES_TIPPEN_MS = 12000;

// ------------------------------------------------------------------ Aussehen
const CSS = `
#hm-stegschild-ebene { position: absolute; inset: 0; pointer-events: none; z-index: 7; overflow: hidden; }
body.foto #hm-stegschild-ebene, body.building #hm-stegschild-ebene, body.hm-ueberblick #hm-stegschild-ebene { display: none !important; }
.hm-stegschild { position: absolute; left: 0; top: 0; display: flex; align-items: center; gap: 3px; margin: 0; padding: 2px 4px 2px 3px;
  border: 0; background: #f4efe2; color: #24364a; font: 600 13px/1 var(--hm-pixel); white-space: nowrap; cursor: pointer;
  box-shadow: 0 0 0 2px #24364a, 2px 3px 0 2px rgba(20,32,48,.3); pointer-events: auto; touch-action: manipulation;
  -webkit-tap-highlight-color: transparent; will-change: transform; }
.hm-stegschild[hidden] { display: none; }
/* Wischen und Kneifen auf einem Schild übernimmt die Karte (druckAn/uebergeben), nicht der Browser.
   Mit Kennung, weil .hm-neu button sonst manipulation setzt und der Browser den Finger abbricht. */
#hm-stegschild-ebene .hm-stegschild { touch-action: none; }
/* Am Touchgerät ist das Schild kleiner als ein Finger: unsichtbar größere Tippfläche (mind. 40 px hoch) */
@media (pointer: coarse) { .hm-stegschild::before { content: ""; position: absolute; inset: -10px -6px; } }
.hm-stegschild b { font-weight: 700; }
.hm-stegschild i { display: block; width: 8px; height: 8px; background: #2fb24c; box-shadow: 0 0 0 1px #24364a; }
.hm-stegschild.voll i { background: #e0453a; }
.hm-stegschild .hm-stegschild-zahl:empty, .hm-stegschild.ohne i { display: none; }
.hm-stegschild.aktiv { background: #f2c14e; }
.hm-stegschild::after { content: ""; position: absolute; left: calc(50% - var(--stiel-x, 0px)); top: 100%; width: 2px; height: var(--stiel, 6px); margin: 2px 0 0 -1px; background: #24364a; }
.hm-stegschild:focus-visible { outline: 3px dashed var(--hm-gold, #f2c14e); outline-offset: 2px; }
.hm-stegschild.klein { font-size: 11px; padding: 1px 3px 1px 2px; }
.hm-stegschild.klein i { width: 6px; height: 6px; }
.hm-stegpunkt { position: absolute; left: 0; top: 0; width: 12px; height: 12px; margin: -12px 0 0 -6px; background: #2fb24c;
  box-shadow: 0 0 0 2px #24364a, 1px 2px 0 2px rgba(20,32,48,.3); pointer-events: none; will-change: transform;
  animation: hm-stegpunkt 0.9s steps(2, jump-none) infinite alternate; }
.hm-stegpunkt[hidden] { display: none; }
@keyframes hm-stegpunkt { 0% { background: #2fb24c; } 100% { background: #7be08c; } }
@media (prefers-reduced-motion: reduce) { .hm-stegpunkt { animation: none; } }
body.hm-ruhig .hm-stegpunkt { animation: none; }
`;

export function init(game) {
  if (typeof document === 'undefined') return;
  const root = document.getElementById('game') || document.body;
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  const style = el('style');
  style.id = 'hm-stegschilder-stil';
  style.textContent = CSS;
  document.head.append(style);

  const ebene = el('div');
  ebene.id = 'hm-stegschild-ebene';
  root.append(ebene);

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

  const name = (id) => stegNamen[id] ?? tr_('Steg {id}', { id });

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
      const ohne = winter || !f || !f.gast;
      const text = ohne ? '' : String(f.frei);
      if (text !== sch.text) {
        sch.text = text;
        sch.zahl.textContent = text;
        sch.masse = null;
        sch.node.classList.toggle('ohne', ohne);
        sch.node.classList.toggle('voll', !ohne && f.frei === 0);
        const label = ohne ? tr_('{name}: hinfahren', { name: name(id) }) : tr_('{name}: {x} frei, hinfahren', { name: name(id), x: f.frei === 1 ? tr_('1 Platz') : tr_('{frei} Plätze', { frei: f.frei }) });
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
  function belegt(x, y, stage, canvas) {
    const e = document.elementFromPoint(x, y);
    if (!e || e === stage || e === canvas || e === document.body || e === document.documentElement || e === root) return false;
    if (e.closest('#hm-stegschild-ebene') || e.closest('#hm-zeiger-ebene') || e.closest('#hm-auslastung-ebene')) return false;
    return true;
  }
  function masseVon(sch) {
    const w = sch.node.offsetWidth, h = sch.node.offsetHeight;
    if (w > 0 && h > 0) return { w, h };
    const z = sch.klein ? 7 : 8.5;   // Pixelify Sans, 11 oder 13 px
    const kurz = stegKurz(sch.node.dataset.steg).length;
    const zahl = sch.text ? sch.text.length : 0;
    return { w: Math.round(7 + z * kurz + (zahl ? 11 + z * zahl : 0)), h: sch.klein ? 15 : 17, geschaetzt: true };
  }
  function verdeckungPruefen() {
    const stage = document.getElementById('stage');
    const canvas = game.renderer?.domElement;
    for (const sch of schilder.values()) {
      if (!sch.soll) { sch.verdeckt = false; continue; }
      // soll = Mitte der Unterkante des Schilds
      const [x, y] = sch.soll;
      const w = (sch.masse?.w ?? 34) / 2 + 2;
      const h = sch.masse?.h ?? 18;
      sch.verdeckt = belegt(x, y - h / 2, stage, canvas) || belegt(x - w, y - h / 2, stage, canvas) || belegt(x + w, y - h / 2, stage, canvas)
        || belegt(x, y - h - 2, stage, canvas) || belegt(x, y + 4, stage, canvas);
    }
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

  function setzen() {
    const cam = game.camera?.camera;
    const canvas = game.renderer?.domElement;
    const an = sichtbar() && cam && canvas;
    const rc = an ? canvas.getBoundingClientRect() : null;
    const rr = an ? ebene.getBoundingClientRect() : null;
    const klein = (game.camera?.viewWidth ?? 100) > 420;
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
    for (const { sch, p } of liste) {
      // Versteckte Schilder haben keine Maße (offsetWidth 0): dann schätzen und messen, sobald es steht.
      // Früher blieb der Ersatzwert 34 x 18 hängen, dann überlappten Schilder wie "F 0" und "B 28".
      if (!sch.masse || (sch.masse.geschaetzt && !sch.node.hidden)) sch.masse = masseVon(sch);
      const { w, h } = sch.masse;
      // Versuche: Reihe für Reihe höher, je Reihe gerade darüber, dann etwas nach rechts oder links
      // (der Stiel bleibt am Steg)
      let stiel = 6, y = 0, x = p.x, re = null, passt = false, zeile = 0;
      for (let reihe = 0; reihe < REIHEN && !passt; reihe++) {
        for (const seite of [0, 1, -1]) {
          stiel = 6 + reihe * (h + 5);
          y = p.y - stiel - 2;
          x = p.x + seite * (w / 2 - 6);
          re = { l: x - w / 2 - 2, r: x + w / 2 + 2, t: y - h - 2, b: y + 2 };
          // Halb aus dem Bild ragende Schilder (oben über den Rand geschoben) lassen sich nicht sicher tippen
          const imBild = re.t >= 0 && re.l >= -2 && re.r <= rr.width + 2;
          if (imBild && !belegtRe.some((q) => re.l < q.r && re.r > q.l && re.t < q.b && re.b > q.t)) { passt = true; zeile = reihe; break; }
        }
      }
      sch.soll = passt ? [x + rr.left, y + rr.top] : null;
      const zeigen = passt && !sch.verdeckt;
      if (sch.node.hidden === zeigen) sch.node.hidden = !zeigen;
      if (!zeigen) continue;
      belegtRe.push(re);
      if (sch.stiel !== stiel) { sch.stiel = stiel; sch.node.style.setProperty('--stiel', `${stiel}px`); }
      // Untere Reihen liegen oben: Der lange Stiel eines höheren Schilds läuft sonst quer über die Zahl darunter
      const zi = String(REIHEN - zeile);
      if (sch.node.style.zIndex !== zi) sch.node.style.zIndex = zi;
      const sx = Math.round(x - p.x);
      if (sch.stielX !== sx) { sch.stielX = sx; sch.node.style.setProperty('--stiel-x', `${sx}px`); }
      const tr = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
      if (sch.pos !== tr) { sch.node.style.transform = tr; sch.pos = tr; }
    }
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
    if (takt > 0.3 || dt === 0) { takt = 0; abgleichen(); verdeckungPruefen(); }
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
    liste: () => [...schilder].map(([steg, s]) => ({ steg, text: s.text, sichtbar: !s.node.hidden })),
    /** Wie ein Tippen auf das Schild: -> 'hin' | 'ganz' | false */
    antippen,
    /** Punkte über freien Plätzen: [platzId] */
    punkte: () => (punkte ? punkte.knoten.map((k) => k.id) : []),
    aktualisieren() { sig = null; abgleichen(); verdeckungPruefen(); setzen(); },
  };
}

export default init;
