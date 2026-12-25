// Touch-Ergaenzungen fuer Handy und Tablet. Wird von main.js geladen (init(game)).
//
// core/input.js macht schon das Grundlegende: ein Finger zieht, zwei Finger
// zoomen, kurzer Tipp sendet 'tap'. Dieses Modul legt nur obendrauf, was auf
// Touch-Geraeten fehlt, und sendet dafuer eigene Ereignisse. Spielregeln kennt
// es nicht, die Module, die auf die Ereignisse hoeren, entscheiden, was passiert.
//
// Ereignisse (game.on(name, fn), pick = Ergebnis von game.pick oder null):
//   'doubletap'    { x, y, world, pick, vorher }   zusaetzlich zoomt die Kamera weich hinein,
//                                          ganz hineingezoomt geht es zur Uebersicht.
//                                          Setzt ein Zuhoerer erledigt = true (Fernglas,
//                                          ui/hafengesten.js), bleibt das Zoomen aus.
//   'longpress'    { x, y, world, pick }   Finger ruht 0,5 s; liegt er auf einem Boot,
//                                          hupt es (Ereignis 'horn' an das Ton-Modul)
//
// Boot von der Warteboje ziehen und Kassierstrich stehen
// geraeteuebergreifend in js/ui/gesten.js (Tablet-Thread).
//
// Vibration nur als Zusatz zu Klang oder Bild (P96): langes Druecken vibriert kurz, die Antwort darauf
// (Horn, Leine greifen) gibt es immer auch zu hoeren.

import { haptic } from './touch-view.js';

export { createTouchView, attachMapGestures, pickNearest, boundsOf, haptic } from './touch-view.js';

const DOUBLE_TAP_MS = 350;
const DOUBLE_TAP_PX = 30;
const LONG_PRESS_MS = 500;
const MOVE_SLOP_PX = 10;

const isTouchDevice = () => matchMedia('(pointer: coarse)').matches;
const isPhone = () => matchMedia('(max-width: 599px), (max-height: 499px)').matches;
// Tablet hochkant: die Bootskarte steht als Blatt über Zeit und Bauen (oberflaeche/*.css), Ansicht wie am Handy verschieben
const isBlatt = () => isPhone() || matchMedia('(min-width: 600px) and (max-width: 899px) and (min-height: 500px)').matches;

export function init(game) {
  const el = game.canvas;
  const cam = game.camera;
  const local = (e) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const pick = (p, types) => (typeof game.pick === 'function' ? game.pick(p.x, p.y, types ? { types } : {}) : null);
  const at = (p, types) => ({ x: p.x, y: p.y, world: cam.screenToWorld(p.x, p.y), pick: pick(p, types) });

  // ---------- Doppeltipp: weich hineinzoomen ----------
  let lastTap = null;
  game.on('tap', (t) => {
    const now = t.zeit ?? performance.now();
    if (lastTap && now - lastTap.t < DOUBLE_TAP_MS && Math.hypot(t.x - lastTap.x, t.y - lastTap.y) < DOUBLE_TAP_PX) {
      const erster = lastTap;
      lastTap = null;
      // vorher: was unter dem ersten Tipp lag (die Ansicht kann nach dem ersten Tipp schon rücken, etwa wenn er ein Boot wählt)
      const d = { ...t, pick: t.pick ?? pick(t), vorher: erster.pick ?? null };
      game.emit('doubletap', d);
      if (d.erledigt) return;
      // ganz hineingezoomt: zurueck zur Uebersicht, sonst doppelt so nah
      if (cam.viewWidth !== undefined && cam.viewWidth <= cam.minWidth * 1.05) cam.reset();
      else smoothZoom(cam, 2, t.x, t.y);
      return;
    }
    lastTap = { t: now, x: t.x, y: t.y, pick: t.pick ?? null };
  });

  // ---------- Langes Druecken ----------
  const down = new Map();
  let press = null;
  el.addEventListener('pointerdown', (e) => {
    const p = local(e);
    down.set(e.pointerId, p);
    clearTimeout(press?.timer);
    press = null;
    if (down.size === 1) {
      press = { id: e.pointerId, start: p, timer: setTimeout(() => {
        if (!press) return;
        haptic(30);
        game.emit('longpress', at(press.start));
        press = null;
      }, LONG_PRESS_MS) };
    }
  });

  el.addEventListener('pointermove', (e) => {
    if (!down.has(e.pointerId)) return;
    const p = local(e);
    down.set(e.pointerId, p);
    if (press && press.id === e.pointerId && Math.hypot(p.x - press.start.x, p.y - press.start.y) > MOVE_SLOP_PX) {
      clearTimeout(press.timer);
      press = null;
    }
  });

  const up = (e) => {
    down.delete(e.pointerId);
    if (press && press.id === e.pointerId) { clearTimeout(press.timer); press = null; }
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  // Kein Kontextmenue bei langem Druecken (Android, Desktop-Touchscreens)
  el.addEventListener('contextmenu', (e) => { if (isTouchDevice()) e.preventDefault(); });

  // ---------- Knopfspalte rechts (Handy hochkant) ----------
  // Pause, Uebersicht, Foto, Ton und Spielstand stehen rechts untereinander.
  // Die Startansicht und der Knopf "Uebersicht" lassen diesen Streifen frei,
  // damit keine Warteboje unter einem Knopf liegt.
  const rightColumn = () => {
    if (!isPhone() || innerWidth > innerHeight) return 0;
    const btn = document.getElementById('btn-pause');
    if (!btn) return 0;
    // Aus den CSS-Werten statt aus dem Layout: beim Start ist die Leiste evtl. noch nicht gezeichnet
    const cs = getComputedStyle(btn);
    if (cs.position !== 'absolute') return 0;
    const px = (v) => parseFloat(v) || 0;
    return px(cs.right) + px(cs.width) + 4;
  };
  if (typeof cam.setInsetRight === 'function') {
    const update = () => cam.setInsetRight(rightColumn());
    // Erst wenn alle Module geladen sind, steht die Knopfspalte. Die Kamera zeigt
    // dann noch die Startansicht, also einmal neu einpassen.
    game.on('ready', () => requestAnimationFrame(() => {
      const before = cam.insetRight || 0;
      update();
      if ((cam.insetRight || 0) !== before) cam.reset();
    }));
    game.on('resize', update);
    addEventListener('orientationchange', () => setTimeout(update, 300));
  }

  // ---------- Boot gewaehlt: Boot und Stege frei halten (alle Geraete) ----------
  // Handy und Tablet hochkant: Die Bootskarte liegt unten ueber der Karte. Damit man die Stege
  // darueber antippen kann, wird die Karte knapp (CSS) und die Ansicht um die halbe Kartenhoehe nach
  // oben geschoben, weiter, falls das Boot sonst noch unter der Karte laege.
  // Ueberall (auch PC, Tablet quer, Split View, Handy quer, W2-13): Liegt das Boot danach unter einer
  // Leiste, der Karte, dem Menue oder ausserhalb des Bildes, gleitet die Ansicht so weit, bis es frei
  // in der freien Flaeche steht (naechste Stelle mit genug Abstand zu allen Schildern).
  // Beim Abwaehlen gleitet sie zurueck, solange der Spieler die Kamera nicht selbst bewegt hat.
  // Waehrend einer Schleppleine (gesten.js: ui:tow ... ui:tow-end) bleibt die Ansicht stehen und die
  // Karte verborgen (Klasse hm-leine), sonst wandern die Ringe unter dem Finger weg. Erst nach dem
  // Loslassen geht es weiter.
  let shifted = null;   // { x, z, ziel: { x, z } } Blickpunkt vor und nach dem Verschieben (Weltmeter)
  let towing = false;
  const release = () => {
    document.body.classList.remove('hm-boot-gewaehlt');
    if (!shifted) return;
    const s = shifted;
    shifted = null;
    // Nur zurueck, wenn die Ansicht noch dort steht, wohin sie geglitten ist (oder noch gleitet)
    const ziel = cam._fly ?? cam.target;
    if (Math.hypot(ziel.x - s.ziel.x, ziel.z - s.ziel.z) < 0.5) cam.flyTo(s.x, s.z);
  };
  // Bildschirmpunkt des gewaehlten Boots (Pixel relativ zur Leinwand), auch ausserhalb des Bildes;
  // null, wenn es kein 3D-Boot gibt oder es hinter der Kamera liegt
  const bootPunkt = (boatId) => {
    const T = game.THREE;
    if (!T || !game.scene || !cam.camera) return null;
    const id = String(boatId).replace(/^b/, '');
    let obj = null;
    game.scene.traverse((o) => { const pk = o.userData?.pick; if (!obj && pk?.type === 'boat' && String(pk.id).replace(/^b/, '') === id) obj = o; });
    if (!obj) return null;
    const welt = obj.getWorldPosition(new T.Vector3());
    const v = welt.clone().project(cam.camera);
    if (v.z > 1) return null;
    const c = el.getBoundingClientRect();
    return { x: (v.x + 1) / 2 * c.width, y: (1 - v.y) / 2 * c.height, links: c.left, oben: c.top, welt };
  };
  // Was ueber der Karte liegt (Leisten, Bootskarte, Schilder, Menue, Meldungen), als Rechtecke relativ
  // zur Leinwand. Schilder in der Welt (Stegschilder, Wuensche am Boot) zaehlen nicht.
  const DECKEL = ['card', 'hm-funk', 'hm-funk-anmeldung', 'btn-kompass', 'hm-werkzeuge'];
  const GRUPPEN = ['hud-top', 'hud-bottom', 'hm-seite', 'hm-zielbrett', 'hm-zeit', 'hm-meldeplatz'];
  const deckel = () => {
    const c = el.getBoundingClientRect();
    const liste = [];
    const nimm = (e) => {
      if (!e || e.hidden) return;
      const r = e.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.display === 'none') return;
      liste.push({ x0: r.left - c.left, y0: r.top - c.top, x1: r.right - c.left, y1: r.bottom - c.top });
    };
    for (const id of DECKEL) nimm(document.getElementById(id));
    for (const id of GRUPPEN) for (const k of document.getElementById(id)?.children ?? []) if (!GRUPPEN.includes(k.id)) nimm(k);
    return { liste, w: c.width, h: c.height };
  };
  // Freie Flaeche als Raster (16 px): je Zelle der Abstand zum naechsten Deckel oder Bildrand in Pixeln.
  // Liefert fuer einen Punkt seinen Abstand und die naechste Stelle mit mindestens `noetig` Abstand.
  const ZELLE = 16;
  const freieStelle = (p) => {
    const { liste, w, h } = deckel();
    const nx = Math.max(1, Math.floor(w / ZELLE)), ny = Math.max(1, Math.floor(h / ZELLE));
    const d = new Float32Array(nx * ny).fill(Infinity);
    const offen = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = (i + 0.5) * ZELLE, y = (j + 0.5) * ZELLE;
      const zu = liste.some((r) => x > r.x0 - 6 && x < r.x1 + 6 && y > r.y0 - 6 && y < r.y1 + 6);
      if (zu) { d[j * nx + i] = 0; offen.push(j * nx + i); } else d[j * nx + i] = Math.min(x, y, w - x, h - y);
    }
    // Abstand zu den Deckeln: Chamfer-Abstand (zwei Durchlaeufe), reicht fuer die Wahl der Stelle
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      if (i > 0) d[k] = Math.min(d[k], d[k - 1] + ZELLE);
      if (j > 0) d[k] = Math.min(d[k], d[k - nx] + ZELLE);
      if (i > 0 && j > 0) d[k] = Math.min(d[k], d[k - nx - 1] + ZELLE * 1.41);
      if (i < nx - 1 && j > 0) d[k] = Math.min(d[k], d[k - nx + 1] + ZELLE * 1.41);
    }
    for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
      const k = j * nx + i;
      if (i < nx - 1) d[k] = Math.min(d[k], d[k + 1] + ZELLE);
      if (j < ny - 1) d[k] = Math.min(d[k], d[k + nx] + ZELLE);
      if (i < nx - 1 && j < ny - 1) d[k] = Math.min(d[k], d[k + nx + 1] + ZELLE * 1.41);
      if (i > 0 && j < ny - 1) d[k] = Math.min(d[k], d[k + nx - 1] + ZELLE * 1.41);
    }
    let max = 0;
    for (const v of d) max = Math.max(max, v);
    // Genug Abstand: 70 px (Boot samt Wunschleiste und Ring), auf kleinen Bildern weniger
    const noetig = Math.min(70, max * 0.6);
    const zelle = (x, y) => {
      const i = Math.floor(x / ZELLE), j = Math.floor(y / ZELLE);
      return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : d[j * nx + i];
    };
    const hier = zelle(p.x, p.y);
    if (hier >= noetig) return { frei: true };
    let best = null, bestWeg = Infinity;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (d[j * nx + i] < noetig) continue;
      const x = (i + 0.5) * ZELLE, y = (j + 0.5) * ZELLE;
      // etwas weiter in die freie Flaeche als noetig, damit das Boot nicht am Rand klebt
      const weg = Math.hypot(x - p.x, y - p.y) - (d[j * nx + i] - noetig) * 0.5;
      if (weg < bestWeg) { bestWeg = weg; best = { x, y }; }
    }
    return { frei: false, ziel: best };
  };
  // Blickpunkt so verschieben, dass der Weltpunkt `welt` an der Bildschirmstelle `ziel` liegt (weich)
  const gleite = (welt, ziel) => {
    const a = cam.screenToWorld(ziel.x, ziel.y);
    if (!a) return false;
    const neu = { x: cam.target.x + welt.x - a.x, z: cam.target.z + welt.z - a.z };
    if (!shifted) shifted = { x: cam.target.x, z: cam.target.z, ziel: neu };
    else shifted.ziel = neu;
    cam.flyTo(neu.x, neu.z);
    return true;
  };
  // Nach dem Zuweisen kommt kein sim:select mehr, die Karte schliesst sich aber
  const cardEl = document.getElementById('card');
  if (cardEl) new MutationObserver(() => { if (cardEl.hidden) release(); })
    .observe(cardEl, { attributes: true, attributeFilter: ['hidden'] });
  const onSelect = (boatId) => {
    if (towing) return;
    if (boatId == null) { release(); return; }
    const blatt = isBlatt();
    if (blatt) document.body.classList.add('hm-boot-gewaehlt');
    if (shifted) return;
    // Erst nach dem Rendern der Karte messen (sie erscheint ein paar Bilder nach der Wahl; kurz nachfragen,
    // keine eigene Bildschleife, tests/code-gesundheit.test.mjs)
    let versuche = 0;
    const messen = () => {
      if (towing || shifted || game.sim?.selected == null) return;
      const offen = document.getElementById('card');
      if ((!offen || offen.hidden || offen.getBoundingClientRect().width < 4) && versuche++ < 12) { setTimeout(messen, 40); return; }
      if (blatt && !document.body.classList.contains('hm-boot-gewaehlt')) return;
      const card = document.getElementById('card');
      const p = bootPunkt(boatId);
      if (!p) return;
      let ziel = { x: p.x, y: p.y };
      if (blatt && innerHeight >= innerWidth && card && !card.hidden) {
        // Hochkant: Stege ueber der Karte frei, wie bisher um die halbe Kartenhoehe nach oben
        const r = card.getBoundingClientRect();
        let dy = Math.round(r.height / 2);
        const oben = r.top - p.oben;   // Oberkante der Karte relativ zur Leinwand
        if (p.y - dy > oben - 50) dy = Math.round(p.y - oben * 0.55);
        ziel = { x: p.x, y: p.y - dy };
      }
      // Liegt das Boot dann (oder ohne Karte unten) noch unter etwas oder ausserhalb: in die freie Flaeche
      const f = freieStelle(ziel);
      if (!f.frei && f.ziel) ziel = f.ziel;
      if (Math.hypot(ziel.x - p.x, ziel.y - p.y) < 4) return;
      gleite(p.welt, ziel);
    };
    requestAnimationFrame(() => requestAnimationFrame(messen));
  };
  game.on('sim:select', ({ boatId } = {}) => onSelect(boatId));
  game.on('ui:tow', () => {
    if (towing) return;
    towing = true;
    document.body.classList.add('hm-leine');
  });
  game.on('ui:tow-end', () => {
    if (!towing) return;
    towing = false;
    document.body.classList.remove('hm-leine');
    // Zugewiesen: Auswahl ist leer. Abgebrochen: Boot bleibt gewaehlt, Karte kommt jetzt.
    onSelect(game.sim?.selected ?? null);
  });

  // Genau ein Einfahren-Knopf: Am Handy steht "Automatisch einfahren" gross in
  // der Bootskarte (hud.js), der kleine Knopf am Boot (gesten.js) ist per CSS aus.
  // hud.js fragt game.gesten.einfahrenAmBoot, das ist am Handy deshalb false.
  game.on('ready', () => {
    const g = game.gesten;
    if (!g) return;
    let amBoot = g.einfahrenAmBoot;
    Object.defineProperty(g, 'einfahrenAmBoot', {
      configurable: true,
      enumerable: true,
      get: () => (isPhone() ? false : amBoot),
      set: (v) => { amBoot = v; },
    });
  });

  // Boot im Hafen gedrueckt halten: es antwortet mit seinem Horn
  game.on('longpress', ({ pick: p }) => {
    if (p?.type !== 'boat' || !game.sim) return;
    const sim = game.sim;
    const all = [...(sim.mooredBoats?.() ?? []), ...(sim.waitingBoats?.() ?? [])];
    const boat = all.find((b) => String(b.id) === String(p.id));
    if (boat) game.emit('horn', { groesse: boat.size, stoesse: 1 });
  });

  // Die frueheren Vibrationen auf 'boat-docked', 'coin', 'built' und 'no-berth' sind entfallen (P96, V85):
  // diese Ereignisse sendet niemand. Muenzen, Bauen und Anlegen haben ihre Klaenge in gesten.js,
  // render/anlegen-gefuehl.js und ui/bauen/.
}

// Mehrere kleine Zoomschritte statt eines Sprungs. Laeuft auch in der Pause.
// Zeit aus performance.now() im Schritt, nicht aus dem rAF-Zeitstempel: der liegt am Bildanfang und damit oft
// vor t0, k wurde negativ und der erste Schritt zoomte ganz heraus, der naechste ganz hinein (W2-14, Welle 1 kamera B1).
export function smoothZoom(cam, factor, x, y, ms = 220, uhr = () => performance.now(), naechstes = requestAnimationFrame) {
  const t0 = uhr();
  let done = 0; // bereits angewendeter Anteil (logarithmisch)
  const step = () => {
    const k = Math.min(1, Math.max(0, (uhr() - t0) / ms));
    const e = 1 - Math.pow(1 - k, 3);
    cam.zoomAt(Math.pow(factor, e - done), x, y);
    done = e;
    if (k < 1) naechstes(step);
  };
  naechstes(step);
}
