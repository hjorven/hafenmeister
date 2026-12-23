// Aufstieg und Abschluss feiern, Endlosspiel mit Saisonzielen (Paket P16, docs/aufstieg.md).
//
// - Stufenaufstieg: Kamerafahrt über den Hafen, Titel der neuen Stufe, Zahlen der abgeschlossenen
//   Stufe (Tage, Gäste, Einnahmen, bester Tag, Ruf) und was neu ist (Plätze, Bootsgrößen, Bauten).
// - Abschluss der Region: größere Feier mit Titel "Hafenmeister der Ostsee", Zahlen der ganzen
//   Region, Chronik aller Stufen und "Weiterspielen".
// - Endlosspiel, sobald kein Ausbau mehr wartet (W2-25, heute ab Stufe 9): jede Saison drei Ziele, die mit
//   dem Hafen wachsen (Gäste, Ruf, eine Saisonkarte zur Wahl). Am Saisonende Bilanz mit Sternen, Belohnung
//   und Rang. Regeln in features/saisonziele-regeln.js.
//
// Die Regeln (ohne init) laufen ohne Browser: tests/aufstieg.test.mjs.
// Spielstand: state.modules.aufstieg = {
//   chronik: { [stufe]: { abTag, gaeste, einnahmen, besterTag, besterRuf } }   Stand bei Stufenbeginn
//   stufen: [{ stufe, abTag, bisTag, gaeste, einnahmen, besterTag, ruf }]        abgeschlossene Stufen
//   xl: abgereiste XL-Gäste insgesamt
//   endlos: null | { saison, jahr, wartet, anteil, start, ziele, karten, karte, zaehler, vorsaison, sterne, bilanz, beste }
//   geparkt: null | { saison, sterne, bilanz, beste }   Endlosspiel ruht, solange ein Ausbau wartet
// }
// Ereignisse (über game.sim.dispatch, also als 'sim:<type>'):
//   'seasonEnd' { jahr, saison, ziele: [{ art, soll, ist, ok }], sterne, belohnung, rang, neuerRang, karte, neueBeste }
//   'seasonStart' { jahr, saison, ziele, karten }
//   'seasonCard' { saison, karte, auto }   Saisonkarte vom Hafenbüro gewählt (auto) oder im Brett ('aufstieg:karte')
// Zahlen: ECONOMY.endlos (web/js/data/zahlen/endlos.js).

import * as sim from '../sim.js';
import { ECONOMY } from '../data/economy.js';
import { stufenName as kuestenStufenName } from '../data/kuestennamen.js';
import { SERVICES } from '../data/services.js';
import { regelnBereit } from './regeln-bereit.js';
import { pixelBild } from '../ui/pixel-symbole.js';
import {
  aufstiegState, ZIEL_NAMEN, KARTEN, pruefeEndlos, saisonStand, endlosNacht, waehleKarte, wahlBisTag, ruf2, endlosDran, sollFuer,
} from './saisonziele-regeln.js';

export {
  aufstiegState, ZIEL_NAMEN, KARTEN, starteEndlos, pruefeEndlos, saisonStand, werteSaison, rang, waehleKarte,
  kartenFuer, sollFuer, hafenwert, tageswert, ausbauWartet, endlosDran, ruf2,
} from './saisonziele-regeln.js';

export const REGION_NAMEN = { ostsee: 'Ostsee', nordsee: 'Nordsee' };

function stand(state) {
  return {
    abTag: state.day,
    gaeste: state.guests || 0,
    einnahmen: state.stats?.totalIncome || 0,
    besterTag: 0,
    besterRuf: sim.reputation(state),
    // Einnahmen, die am ersten Tag der Stufe schon vor dem Aufstieg kamen: gehören zur alten Stufe
    tagSchon: state.stats?.dayIncome || 0,
  };
}

/** Einnahmen des laufenden Tages, die in die Stufe c fallen. */
function heuteInStufe(state, c) {
  const heute = state.stats?.dayIncome || 0;
  return Math.max(0, heute - (c && c.abTag === state.day ? c.tagSchon || 0 : 0));
}

/**
 * Stand zu Beginn der aktuellen Stufe sicherstellen. Ein neues Spiel beginnt Stufe 1 an Tag 1
 * bei null; wird ein alter Spielstand geladen, zählt die Stufe ab dem Laden (abTag sagt es).
 */
export function sichereChronik(state) {
  const m = aufstiegState(state);
  if (!m.chronik[state.stage]) {
    m.chronik[state.stage] = state.stage === 1 && state.day === 1 && !state.guests
      ? { abTag: 1, gaeste: 0, einnahmen: 0, besterTag: 0, besterRuf: sim.reputation(state) }
      : stand(state);
  }
  return m.chronik[state.stage];
}

/** Abend für Abend: bester Tag und bester Ruf der laufenden Stufe. */
export function merkeTag(state) {
  const c = sichereChronik(state);
  c.besterTag = Math.max(c.besterTag || 0, heuteInStufe(state, c));
  c.besterRuf = Math.max(c.besterRuf || 0, sim.reputation(state));
}

/**
 * Stufe abgeschlossen (Hook 'stageUp'): Zahlen der alten Stufe festhalten, neue Stufe beginnt.
 * Gibt den Eintrag der abgeschlossenen Stufe zurück.
 */
export function stufeAbschliessen(state, from, to) {
  const m = aufstiegState(state);
  const c = m.chronik[from] || (from === 1 ? { abTag: 1, gaeste: 0, einnahmen: 0, besterTag: 0, besterRuf: 0 } : null);
  const eintrag = {
    stufe: from,
    abTag: c?.abTag ?? null,
    bisTag: state.day,
    gaeste: c ? (state.guests || 0) - c.gaeste : null,
    einnahmen: c ? (state.stats?.totalIncome || 0) - c.einnahmen : null,
    besterTag: Math.max(c?.besterTag || 0, heuteInStufe(state, c)),
    ruf: sim.reputation(state),
  };
  m.stufen = m.stufen.filter((s) => s.stufe !== from);
  m.stufen.push(eintrag);
  m.stufen.sort((a, b) => a.stufe - b.stufe);
  m.chronik[to] = stand(state);
  return eintrag;
}

// ---------------------------------------------------------------------------- Endlosspiel
// Regeln der Saisonziele in features/saisonziele-regeln.js (W2-25); hier nur weitergereicht.

/**
 * Nacht-Hook: XL-Gäste zählen, besten Tag merken, dann das Endlosspiel (Saisonziele, Karte, Wertung).
 */
export function nacht({ state, ctx, events }) {
  const m = aufstiegState(state);
  for (const ev of events) {
    if (ev.type !== 'departed' || ev.reason === 'rebuild') continue;
    if (ctx.typeById?.[ev.typeId]?.size === 'XL') m.xl++;
  }
  merkeTag(state);
  endlosNacht(state, ctx, events);
}

// ---------------------------------------------------------------------------- Was ist neu

const GROESSE_TEXT = { S: 'kleine Boote (S)', M: 'mittlere Boote (M)', L: 'große Yachten (L)', XL: 'Traditionssegler und Großyachten (XL)', XXL: 'Großschiffe (XXL)' };

/** Was die neue Stufe bringt, aus den Spielzahlen abgeleitet (keine Versprechen, nur was es gibt). */
export function neuInStufe(ctx, from, to) {
  const r = ctx.rules;
  const neu = [];
  const ausbau = r.stageGoals?.[from];
  const plaetze = ausbau?.project ? (r.berthProjects?.[ausbau.project] || []).length : 0;
  if (plaetze) neu.push(plaetze === 1 ? 'Ein neuer Liegeplatz mit dem Ausbau' : `${plaetze} neue Liegeplätze mit dem Ausbau`);
  const stege = (r.jettyProjects || []).filter((p) => p.stage === to);
  if (stege.length) neu.push(stege.length === 1 ? 'Ein neues Stegprojekt im Baumenü' : `${stege.length} neue Stegprojekte im Baumenü`);
  const vorher = Object.keys(r.sizeMix?.[from] || {});
  for (const g of Object.keys(r.sizeMix?.[to] || {})) {
    if (!vorher.includes(g)) neu.push(`Ab jetzt kommen ${GROESSE_TEXT[g] || g}`);
  }
  const bauten = [];
  for (const [key, f] of Object.entries(r.facilities || {})) {
    for (const [lvl, ab] of Object.entries(f.fromStage || {})) {
      if (ab === to) bauten.push(f.names?.[lvl] || r.facilityNames?.[key] || key);
    }
  }
  for (const s of SERVICES) {
    (s.stufen || []).forEach((st, i) => {
      const ab = st.abStufe ?? s.abStufe;
      if (ab === to) bauten.push(i === 0 ? s.name : st.name);
    });
  }
  const buero = r.office;
  if (buero?.fromStage) {
    for (const [lvl, ab] of Object.entries(buero.fromStage)) if (ab === to && buero.names?.[lvl]) bauten.push(buero.names[lvl]);
  }
  const einzig = [...new Set(bauten)];
  if (einzig.length) neu.push(`Neu zu bauen: ${kurzListe(einzig, 4)}`);
  // Belegungsplan je Steg (P70, features/belegungsplan-regeln.js)
  if (ECONOMY.belegungsplan?.abStufe === to) neu.push('Belegungsplan je Steg in der Leitstelle (Baumenü, Reiter Hafen)');
  return neu;
}

function kurzListe(liste, n) {
  if (liste.length <= n) return liste.join(', ');
  return `${liste.slice(0, n).join(', ')} und ${liste.length - n} mehr`;
}

// ============================================================================ Oberfläche

const euro = (n) => `${Math.round(n).toLocaleString('de-DE')} €`;
const ganz = (n) => Math.round(n).toLocaleString('de-DE');
const num1 = (n) => (Math.round(n * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function el(tag, attrs = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kinder.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
}

// Ruf mit zwei Stellen, abgerundet wie beim Vergleich (4,49 bleibt 4,49 und wird nicht 4,5)
const ruf2Text = (n) => ruf2(n).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "ist von soll" mit dem echten Wert, auch wenn er über dem Soll liegt (Übererfüllung sichtbar). */
export function zielText(z) {
  switch (z.art) {
    case 'ruf': return `${ruf2Text(Math.min(z.ist, 5))} von ${ruf2Text(z.soll)}`;
    case 'einnahmen': return `${euro(z.ist)} von ${euro(z.soll)}`;
    default: return `${ganz(z.ist)} von ${ganz(z.soll)}`;
  }
}

/** Soll in Worten (Vorschau im Winter, Kartenwahl). */
export function sollText(z) {
  switch (z.art) {
    case 'gaeste': return `${ganz(z.soll)} Gäste`;
    case 'ruf': return `Ruf ${ruf2Text(z.soll)} am Saisonende`;
    case 'grossschiffe': return `${ganz(z.soll)} Kreuzfahrt- und Flottenbesuche`;
    case 'einnahmen': return `${euro(z.soll)} einnehmen`;
    case 'xl': return `${ganz(z.soll)} Gäste der Größe XL`;
    case 'ohneAbweisung': return `${ganz(z.soll)} Tage ohne abgewiesenen Gast`;
    default: return String(z.soll);
  }
}

// Kamerafahrt: dreht langsam um den Hafen, solange die Feier offen ist, und fährt danach zurück.
// Steuert nur die öffentlichen Felder des Kamera-Rigs (target, viewWidth, yaw, pitch) wie ui/bauen/.
function kamerafahrt(game, { dauer = 7, drehung = 0.7, zoom = 0.85 } = {}) {
  const rig = game.camera;
  if (!rig?.target) return { ende() {} };
  const ruhig = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hatPitch = typeof rig.pitch === 'number';
  const pose = () => ({ x: rig.target.x, z: rig.target.z, w: rig.viewWidth, yaw: rig.yaw || 0, pitch: hatPitch ? rig.pitch : null });
  const setze = (p) => {
    rig.target.x = p.x; rig.target.z = p.z; rig.viewWidth = p.w; rig.yaw = p.yaw;
    if (hatPitch && p.pitch != null) rig.pitch = p.pitch;
    rig._clamp?.();
    rig._apply?.();
  };
  rig.stop?.();
  const alt = pose();
  // Startansicht (ganzer Hafen) als Ziel: einmal ausrechnen lassen, dann zurück auf die alte Pose
  let heim = alt;
  try {
    rig.reset();
    // Die Karte der Feier liegt unten (quer: rechts). Den Hafen in den freien Teil darüber
    // (quer: links daneben) schieben, damit die Fahrt nicht hinter der Karte verschwindet.
    const w = rig.screenW || innerWidth, h = rig.screenH || innerHeight;
    const quer = h <= 500 && w > h;
    if (quer) rig.panBy?.(-w * 0.22, 0);
    else rig.panBy?.(0, -h * 0.24);
    heim = pose();
  } catch { /* alte Pose bleibt Ziel */ }
  setze(alt);
  if (ruhig) {
    setze(heim);
    return { ende() { setze(alt); } };
  }
  const deg = Math.PI / 180;
  const ziel = { ...heim, w: heim.w * 1.05 };
  if (hatPitch) ziel.pitch = Math.max(rig.pitchMin?.(ziel.w) ?? 30 * deg, 38 * deg);
  // kürzester Weg zur Drehung der Startansicht
  const zwei = 2 * Math.PI;
  ziel.yaw = alt.yaw + ((((heim.yaw - alt.yaw) % zwei) + zwei + Math.PI) % zwei - Math.PI);
  const sanft = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const mische = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, w: a.w + (b.w - a.w) * t, yaw: a.yaw + (b.yaw - a.yaw) * t, pitch: a.pitch == null ? null : a.pitch + (b.pitch - a.pitch) * t });
  let t0 = performance.now();
  let modus = 'hin';
  let von = alt;
  let laeuft = true;
  let rueck = null;
  const anfahrt = 1.6;
  const frame = (jetzt) => {
    if (!laeuft) return;
    const t = (jetzt - t0) / 1000;
    if (modus === 'hin') {
      const k = Math.min(1, t / anfahrt);
      setze(mische(von, ziel, sanft(k)));
      if (k >= 1) { modus = 'kreisen'; t0 = jetzt; }
    } else if (modus === 'kreisen') {
      // in der eigentlichen Fahrt dreht und zoomt die Kamera, danach treibt sie ganz langsam weiter
      const k = Math.min(1, t / dauer);
      const drift = Math.max(0, t - dauer) * 0.03;
      setze({ ...ziel, yaw: ziel.yaw + drehung * sanft(k) + drift, w: ziel.w * (1 + (zoom - 1) * sanft(k)) });
    } else if (modus === 'zurueck') {
      const k = Math.min(1, t / 1.2);
      setze(mische(rueck, alt, sanft(k)));
      if (k >= 1) { laeuft = false; return; }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // Greift der Spieler selbst zur Kamera, hört die Fahrt auf und er behält seine Ansicht
  const abbruch = () => { if (modus !== 'zurueck') { laeuft = false; } };
  game.canvas?.addEventListener('pointerdown', abbruch, { once: true });
  game.canvas?.addEventListener('wheel', abbruch, { once: true, passive: true });
  return {
    ende() {
      game.canvas?.removeEventListener('pointerdown', abbruch);
      game.canvas?.removeEventListener('wheel', abbruch);
      if (!laeuft) return;
      rueck = pose();
      modus = 'zurueck';
      t0 = performance.now();
    },
  };
}

function wimpelKette(anzahl = 18) {
  const farben = ['#ee6454', '#f2c14e', '#23897d', '#fffaf0', '#2e4560'];
  const kette = el('div', { class: 'hm-feier-wimpel', 'aria-hidden': 'true' });
  for (let i = 0; i < anzahl; i++) {
    kette.append(el('i', { style: `--f:${farben[i % farben.length]};--i:${i}` }));
  }
  return kette;
}

function feuerwerk(anzahl = 5) {
  const box = el('div', { class: 'hm-feier-feuerwerk', 'aria-hidden': 'true' });
  const farben = ['#f2c14e', '#ee6454', '#3fae9f', '#fffaf0'];
  for (let i = 0; i < anzahl; i++) {
    const b = el('span', { class: 'hm-funke', style: `--x:${10 + ((i * 37) % 80)}%;--y:${12 + ((i * 23) % 30)}%;--f:${farben[i % farben.length]};--d:${(i * 0.7).toFixed(1)}s` });
    for (let k = 0; k < 8; k++) b.append(el('i', { style: `--k:${k}` }));
    box.append(b);
  }
  return box;
}

export async function init(game) {
  if (typeof document === 'undefined') return null;
  await regelnBereit(game);
  if (!document.getElementById('hm-aufstieg-css')) {
    const link = document.createElement('link');
    link.id = 'hm-aufstieg-css';
    link.rel = 'stylesheet';
    link.href = new URL('../../css/aufstieg.css', import.meta.url).href;
    document.head.append(link);
  }

  const st = () => game.sim.state;
  const ctx = () => game.sim.ctx;

  // Regeln einhängen
  game.sim.addHook('night', nacht);
  game.sim.addHook('stageUp', ({ state, from, to }) => {
    const e = stufeAbschliessen(state, from, to);
    letzterAbschluss = { eintrag: e, from, to };
  });
  let letzterAbschluss = null;
  sichereChronik(st());
  // Endlosspiel nur, wenn kein Ausbau mehr wartet; alte Spielstände mit Saisonzielen in Stufe 6 bis 8 ruhen (W2-25)
  pruefeEndlos(st(), ctx());
  // Neuer oder anderer Spielstand ohne Neuladen der Seite (game.sim.newGame meldet sim:change mit reason 'load').
  // Ein Wechsel über das Spielstand-Menü lädt die Seite neu, dann beginnt alles von vorn.
  const neuerStand = () => { sichereChronik(st()); pruefeEndlos(st(), ctx()); };
  // Letzter Ausbau fertig (Stufe 9): Saisonziele gleich zeigen, nicht erst in der Nacht (vorher stand kurz "Geschafft")
  game.on('sim:stageUp', () => {
    const vorher = aufstiegState(st()).endlos;
    if (!vorher && pruefeEndlos(st(), ctx())) game.emit('sim:seasonStart', { type: 'seasonStart', ...saisonStand(st(), ctx()) });
  });
  game.on('sim:change', (e) => { if (e?.reason === 'load') neuerStand(); });

  // ------------------------------------------------------------------ Feier-Fenster
  const schicht = el('div', { id: 'hm-feier', class: 'hm-feier', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'hm-feier-titel' });
  document.body.append(schicht);
  const warteschlange = [];
  let offen = null;
  let schliesse = null;
  // Anderer Spielstand geladen: offene Feier gehört zum alten Stand
  const standWeg = () => { warteschlange.length = 0; schliesse?.(); };
  game.on('sim:change', (e) => { if (e?.reason === 'load') standWeg(); });

  function zeige(feier) {
    if (offen) { warteschlange.push(feier); return; }
    offen = feier;
    zahlNr = 0;
    game.bauen?.offen && game.bauen.schliessen?.();
    game.emit('ui:cancel');
    const warPause = !!game.paused;
    if (!warPause) game.setPaused?.(true);
    const fahrt = feier.fahrt ? kamerafahrt(game, feier.fahrt) : null;
    document.body.classList.add('hm-feier-an');
    const knopf = el('button', { type: 'button', class: 'hm-px hm-knopf hm-primaer hm-feier-weiter' }, feier.knopf || 'Weiter');
    // Kopf und Knopf bleiben immer sichtbar, nur der Inhalt dazwischen scrollt (Handy quer)
    const inhalt = el('div', { class: 'hm-feier-inhalt' }, feier.inhalt);
    const karte = el('div', { class: `hm-px hm-feier-karte ${feier.art}` },
      el('div', { class: 'hm-feier-kopfteil' },
        el('p', { class: 'hm-feier-ober' }, feier.ober),
        el('h2', { id: 'hm-feier-titel', class: 'hm-feier-titel' }, feier.titel),
        feier.unter ? el('p', { class: 'hm-feier-unter' }, feier.unter) : null),
      inhalt);
    // "Hafen ansehen": Karte klein machen, damit man die Kamerafahrt in Ruhe sieht
    const ansehen = feier.fahrt ? el('button', { type: 'button', class: 'hm-px hm-knopf hm-feier-ansehen', 'aria-pressed': 'false' }, 'Hafen ansehen') : null;
    ansehen?.addEventListener('click', () => {
      const klein = !karte.classList.contains('klein');
      karte.classList.toggle('klein', klein);
      ansehen.setAttribute('aria-pressed', String(klein));
      ansehen.textContent = klein ? 'Zahlen zeigen' : 'Hafen ansehen';
    });
    karte.append(el('div', { class: 'hm-feier-fuss' }, ansehen, knopf));
    schicht.replaceChildren(...[
      feier.art !== 'saison' ? wimpelKette() : null,
      feier.art === 'region' ? feuerwerk(6) : null,
      karte].filter(Boolean));
    schicht.dataset.art = feier.art;
    schicht.hidden = false;
    game.emit('feier:auf', { art: feier.art });
    const zu = () => {
      if (offen !== feier) return;
      document.removeEventListener('keydown', taste, true);
      schicht.classList.add('zu');
      fahrt?.ende();
      setTimeout(() => {
        schicht.hidden = true;
        schicht.classList.remove('zu');
        schicht.replaceChildren();
        document.body.classList.remove('hm-feier-an');
        offen = null;
        schliesse = null;
        if (!warPause) game.setPaused?.(false);
        game.emit('feier:zu', { art: feier.art });
        feier.danach?.();
        if (warteschlange.length) zeige(warteschlange.shift());
      }, 260);
    };
    const taste = (e) => {
      if (e.key === 'Escape' || ((e.key === 'Enter' || e.key === ' ') && document.activeElement !== ansehen)) { e.preventDefault(); e.stopPropagation(); zu(); }
    };
    schliesse = zu;
    knopf.addEventListener('click', zu);
    document.addEventListener('keydown', taste, true);
    setTimeout(() => knopf.focus({ preventScroll: true }), 50);
  }

  let zahlNr = 0;
  function zahl(name, wert) {
    return el('div', { class: 'hm-feier-zahl', style: `--n:${zahlNr++ % 8}` }, el('b', {}, wert), el('span', {}, name));
  }

  function stufenName(n) {
    return kuestenStufenName(n);
  }

  function naechstesZiel(to) {
    const r = ctx().rules;
    const g = r.stageGoals?.[to];
    // In der Abschlussstufe der Region zählt zuerst deren Ziel (P67), auch wenn die Daten danach weitere Stufen kennen
    if (g && !(r.regionGoal && to === sim.regionStage(ctx()))) return `Nächstes Ziel: ${ganz(g.guests)} Gäste in dieser Stufe, Ruf ${num1(g.reputation)}, dann ${g.name} für ${euro(g.cost)}.`;
    const rg = r.regionGoal;
    if (rg && to === sim.regionStage(ctx())) {
      const teile = [];
      if (rg.bigVisits) teile.push(`${rg.bigVisits} Besuche großer Schiffe`);
      if (rg.reputation) teile.push(`Ruf ${num1(rg.reputation)}`);
      if (rg.allBerths) teile.push('alle Plätze gebaut');
      return `Letztes Ziel der Region: ${teile.join(', ')}.`;
    }
    // Letzter Ausbau (W2-25, I9): ab jetzt Saisonziele und Hafenprojekte statt eines weiteren Ausbaus
    if (endlosDran(st(), ctx())) return 'Letzte Ausbaustufe erreicht. Ab jetzt wächst dein Hafen mit Saisonzielen (oben links) und Hafenprojekten im Baumenü.';
    return null;
  }

  // Stufenaufstieg
  game.on('sim:stageUp', ({ stage }) => {
    const ab = letzterAbschluss && letzterAbschluss.to === stage ? letzterAbschluss : null;
    letzterAbschluss = null;
    const from = ab?.from ?? stage - 1;
    const e = ab?.eintrag;
    const zahlen = el('div', { class: 'hm-feier-zahlen' });
    if (e) {
      const tage = e.abTag != null ? e.bisTag - e.abTag + 1 : null;
      if (tage != null) zahlen.append(zahl(tage === 1 ? 'Tag' : 'Tage', ganz(tage)));
      if (e.gaeste != null) zahlen.append(zahl('Gäste', ganz(e.gaeste)));
      if (e.einnahmen != null) zahlen.append(zahl('Einnahmen', euro(e.einnahmen)));
      if (e.besterTag) zahlen.append(zahl('Bester Tag', euro(e.besterTag)));
      zahlen.append(zahl('Ruf', num1(e.ruf)));
    }
    const neu = neuInStufe(ctx(), from, stage);
    const ziel = naechstesZiel(stage);
    zeige({
      art: 'stufe',
      ober: `Stufe ${stage} erreicht`,
      titel: stufenName(stage),
      unter: e ? `So lief ${stufenName(from)}${e.abTag != null ? ` (Tag ${ganz(e.abTag)} bis ${ganz(e.bisTag)})` : ''}:` : null,
      inhalt: [
        // Vorher-Nachher (P104, V67): Hafen am ersten Tag gegen heute, aus derselben Sicht
        game.momente?.vorherNachher?.() ?? null,
        e ? zahlen : null,
        neu.length ? el('div', { class: 'hm-feier-neu' }, el('p', { class: 'hm-feier-kopf' }, 'Neu im Hafen'), el('ul', {}, neu.map((t) => el('li', {}, t)))) : null,
        ziel ? el('p', { class: 'hm-feier-ziel' }, ziel) : null,
      ],
      knopf: 'Weiter',
      fahrt: { dauer: 7, drehung: 0.6, zoom: 0.9 },
    });
  });

  // Abschluss der Region
  game.on('sim:regionDone', (ev) => {
    const s = st();
    if (!ev?.vorschau) pruefeEndlos(s, ctx());
    merkeTag(s);
    const m = aufstiegState(s);
    const region = REGION_NAMEN[s.region] || 'Ostsee';
    const logbuch = Object.values(s.logbook || {}).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0);
    const plaetze = sim.availableBerths(s, ctx()).length;
    const zahlen = el('div', { class: 'hm-feier-zahlen' },
      zahl('Spieltage', ganz(s.day)),
      zahl('Gäste', ganz(s.guests || 0)),
      zahl('Einnahmen', euro(s.stats?.totalIncome || 0)),
      zahl('Große Schiffe', ganz(s.bigVisits || 0)),
      zahl('Liegeplätze', ganz(plaetze)),
      zahl('Ruf', num1(sim.reputation(s))),
      logbuch ? zahl('Bootsmodelle', ganz(logbuch)) : null,
    );
    const chronik = m.stufen.length ? el('div', { class: 'hm-feier-chronik' },
      el('p', { class: 'hm-feier-kopf' }, 'Chronik'),
      el('ol', {}, [...m.stufen, { stufe: s.stage, abTag: m.chronik[s.stage]?.abTag, bisTag: s.day, gaeste: (s.guests || 0) - (m.chronik[s.stage]?.gaeste ?? 0) }].map((x) =>
        el('li', {},
          el('span', { class: 'hm-feier-stufe' }, `${x.stufe}. ${stufenName(x.stufe)}`),
          el('span', { class: 'hm-feier-wert' }, x.abTag != null ? `Tag ${ganz(x.abTag)}` : ''),
          el('span', { class: 'hm-feier-wert' }, x.gaeste != null ? `${ganz(x.gaeste)} Gäste` : ''))))) : null;
    const endlos = saisonStand(s, ctx());
    // Saisonziele erst, wenn kein Ausbau mehr wartet (W2-25): vorher sagt die Feier, wann sie kommen
    const weiter = !endlos.aktiv
      ? `Der Hafen läuft weiter. Saisonziele mit Sternen und Rang beginnen, wenn dein Hafen ganz ausgebaut ist (Stufe ${ctx().rules.maxStage}). Bis dahin zeigt das Hafenziel oben links den nächsten Ausbau.`
      : endlos.wartet
        ? 'Der Hafen läuft weiter. Mit der nächsten Saison beginnen die Saisonziele: Erreichte Ziele bringen Sterne, Geld und einen höheren Rang.'
        : `Der Hafen läuft weiter. Ab jetzt gibt es jede Saison neue Saisonziele (oben links unter "Saison ${endlos.saison}"). Erreichte Ziele bringen Sterne, Geld und einen höheren Rang.`;
    const projekte = game.hafenprojekte?.feierText?.() ?? null;
    // Nach der Regionsfeier wartet noch ein Ausbau (Stufe 7 Hafenstadt, P70): er steht vor den Saisonzielen
    const nach = ctx().rules.stageGoals?.[s.stage];
    const ausbauText = nach?.project
      ? `Neu im Baumenü: ${nach.name} für ${euro(nach.cost)}${nach.reputation ? ` (ab Ruf ${num1(nach.reputation)})` : ''}. Er macht deinen Hafen zur ${stufenName(s.stage + 1)}.`
      : null;
    zeige({
      art: 'region',
      ober: `${stufenName(s.stage)} fertig ausgebaut`,
      titel: `Hafenmeister der ${region}`,
      unter: `Vom Badesteg zum Seehafen in ${ganz(s.day)} ${s.day === 1 ? 'Tag' : 'Tagen'}.`,
      inhalt: [zahlen, chronik, ausbauText ? el('p', { class: 'hm-feier-ziel' }, ausbauText) : null,
        projekte ? el('p', { class: 'hm-feier-ziel' }, projekte) : null, el('p', { class: 'hm-feier-ziel' }, weiter)],
      knopf: 'Weiterspielen',
      fahrt: { dauer: 12, drehung: 1.6, zoom: 0.8 },
    });
  });

  // Saisonende im Endlosspiel
  game.on('sim:seasonEnd', (ev) => {
    const liste = el('ul', { class: 'hm-feier-ziele' }, ev.ziele.map((z) =>
      el('li', { class: z.ok ? 'ok' : 'nein' },
        el('i', { class: 'hm-feier-haken', 'aria-hidden': 'true' }, pixelBild(z.ok ? 'haken' : 'zu', 12)),
        el('span', {}, ZIEL_NAMEN[z.art] || z.art),
        el('span', { class: 'hm-feier-wert' }, zielText(z)),
        el('span', { class: 'hm-leise' }, z.ok ? (ev.neueBeste?.includes(z.art) ? 'Bestwert' : 'erreicht') : 'nicht erreicht'))));
    const neu = saisonStand(st(), ctx());
    zeige({
      art: 'saison',
      ober: `Saison ${ev.saison} vorbei${ev.karte && KARTEN[ev.karte] ? ` · ${KARTEN[ev.karte].titel}` : ''}`,
      titel: ev.neuerRang ? `Neuer Rang: ${ev.neuerRang}` : `${ev.erreicht} von ${ev.ziele.length} Zielen`,
      unter: ev.belohnung ? `Belohnung: ${euro(ev.belohnung)} · ${ev.erreicht === 1 ? 'ein Stern' : `${ev.erreicht} Sterne`} dazu, ${ev.sterne} insgesamt` : `Keine Sterne dazu, ${ev.sterne} insgesamt`,
      inhalt: [
        liste,
        el('p', { class: 'hm-feier-ziel' }, `Rang: ${ev.rang}.${neu.naechsterRang ? ` Nächster Rang "${neu.naechsterRang.titel}" ab ${neu.naechsterRang.sterne} Sternen.` : ''} Die neuen Ziele wachsen mit diesem Ergebnis.`),
      ],
      knopf: 'Weiter',
      fahrt: null,
    });
  });

  // ------------------------------------------------------------------ Ziel-Schild (#hm-ziel)
  // ui/oberflaeche.js fragt game.aufstieg.zielDaten(), sobald das Endlosspiel läuft.
  function zielDaten() {
    const s = saisonStand(st(), ctx());
    if (!s.aktiv) return null;
    const kopfRang = `Rang ${s.rang}, ${s.sterne} ${s.sterne === 1 ? 'Stern' : 'Sterne'}`;
    if (s.wartet) {
      // Winter (C3, I7): Ergebnis der letzten Saison mit Namen, dazu die Ziele der nächsten als Vorschau
      const l = s.letzte;
      const bis = `${s.tageBisStart} ${s.tageBisStart === 1 ? 'Tag' : 'Tagen'}`;
      return {
        titel: l ? `Saison ${l.saison}` : 'Saisonziele',
        kopf: l ? `Saison ${l.saison} vorbei: ${l.erreicht} von ${l.von} Zielen. ${kopfRang}.` : `Die Saisonziele beginnen mit der nächsten Saison. ${kopfRang}.`,
        zeilen: [
          { name: s.winter ? 'Nächste Saison' : 'Erste Saison', text: `in ${bis}`, ohneBalken: true },
          ...(s.vorschau || []).map((z) => ({ name: 'Dann', text: sollText(z), ohneBalken: true })),
          { name: 'Dazu', text: 'eine Saisonkarte zur Wahl', ohneBalken: true },
        ],
        fertig: false, aktion: null,
        zahl: l ? `${l.erreicht}/${l.von}` : '–',
        zahlText: l ? `Saison ${l.saison}: ${l.erreicht} von ${l.von} Zielen erreicht, nächste Saison in ${bis}` : `Saisonziele ab der nächsten Saison, in ${bis}`,
      };
    }
    const karte = s.karte && KARTEN[s.karte];
    const zeilen = s.ziele.map((z) => ({ name: ZIEL_NAMEN[z.art] || z.art, ist: z.art === 'ruf' ? ruf2(z.ist) : Math.min(z.ist, z.soll), soll: z.soll, text: zielText(z), ok: z.ok }));
    const wahl = s.wahlOffen ? {
      titel: `Saisonkarte wählen (bis Saisontag ${wahlBisTag()})`,
      karten: s.karten.map((id) => ({
        id, titel: KARTEN[id]?.titel ?? id, text: KARTEN[id]?.text ?? '',
        soll: sollText({ art: id, soll: game.aufstieg?.sollKarte?.(id) ?? 0 }),
        tun: () => karteWaehlen(id),
      })),
    } : null;
    const alle = s.ziele.length >= 3 && s.ziele.every((z) => z.ok);
    return {
      titel: `Saison ${s.saison}`,
      kopf: `${karte ? `${karte.titel}. ` : ''}Noch ${s.tageRest} ${s.tageRest === 1 ? 'Tag' : 'Tage'} in dieser Saison. ${kopfRang}.`,
      zeilen, wahl,
      fertig: alle, aktion: null,
      zahl: wahl ? 'Karte' : alle ? 'alle' : undefined,
      zahlText: wahl ? 'Saisonkarte wählen' : undefined,
    };
  }

  function karteWaehlen(id) {
    const r = waehleKarte(st(), ctx(), id);
    if (r.ok) {
      game.audio?.sfx?.('klick');
      game.emit('aufstieg:karte', { karte: id });
      game.emit('sim:change', { reason: 'saisonkarte' });
    }
    return r;
  }

  const api = {
    zielDaten,
    saisonStand: () => saisonStand(st(), ctx()),
    get offen() { return !!offen; },
    // zum Ausprobieren: game.aufstieg.zeigeStufe(3), game.aufstieg.zeigeRegion()
    zeigeStufe: (n) => game.emit('sim:stageUp', { type: 'stageUp', stage: n ?? st().stage }),
    zeigeRegion: () => game.emit('sim:regionDone', { type: 'regionDone', region: st().region, day: st().day, vorschau: true }),
    sollTexte: (ziele) => ziele.map(sollText),
    // Saisonkarten (W2-25): Soll einer Karte für die laufende Saison, Karte wählen
    sollKarte: (id) => { const e = aufstiegState(st()).endlos; return e ? sollFuer(st(), ctx(), id, e.vorsaison, e.anteil) : 0; },
    waehleKarte: karteWaehlen,
  };
  game.aufstieg = api;
  return api;
}

export default init;
