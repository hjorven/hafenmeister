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

  // ---------- Boot gewaehlt: Stege frei halten (Handy, Tablet hochkant) ----------
  // Die Bootskarte liegt unten ueber der Karte. Damit man die Stege darueber
  // antippen kann, wird die Karte knapp (CSS) und die Ansicht um die halbe
  // Kartenhoehe nach oben geschoben; beim Abwaehlen geht sie zurueck.
  // Waehrend einer Schleppleine (gesten.js: ui:tow ... ui:tow-end) bleibt die
  // Ansicht stehen und die Karte verborgen (Klasse hm-leine), sonst wandern die
  // Ringe unter dem Finger weg. Erst nach dem Loslassen geht es weiter.
  // Hochkant: um die halbe Kartenhöhe nach oben, und weiter, falls das Boot sonst noch unter der Karte
  // läge. Quer (Karte rechts daneben): nur wenn das Boot unter der Karte liegt, so weit nach links,
  // dass es mitten in der freien Fläche steht (früher blieb es dort halb verdeckt).
  let shifted = null;   // { x, y } in Pixeln, um die die Ansicht verschoben wurde
  let towing = false;
  const release = () => {
    document.body.classList.remove('hm-boot-gewaehlt');
    if (shifted) { cam.panBy(shifted.x, shifted.y); shifted = null; }
  };
  // Bildschirmpunkt des gewählten Boots (Pixel relativ zur Leinwand), null wenn nicht im Bild
  const bootPunkt = (boatId) => {
    const T = game.THREE;
    if (!T || !game.scene || !cam.camera) return null;
    const id = String(boatId).replace(/^b/, '');
    let obj = null;
    game.scene.traverse((o) => { const pk = o.userData?.pick; if (!obj && pk?.type === 'boat' && String(pk.id).replace(/^b/, '') === id) obj = o; });
    if (!obj) return null;
    const v = obj.getWorldPosition(new T.Vector3()).project(cam.camera);
    if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) return null;
    const c = el.getBoundingClientRect();
    return { x: (v.x + 1) / 2 * c.width, y: (1 - v.y) / 2 * c.height, links: c.left, oben: c.top };
  };
  // Nach dem Zuweisen kommt kein sim:select mehr, die Karte schliesst sich aber
  const cardEl = document.getElementById('card');
  if (cardEl) new MutationObserver(() => { if (cardEl.hidden) release(); })
    .observe(cardEl, { attributes: true, attributeFilter: ['hidden'] });
  const onSelect = (boatId) => {
    if (towing) return;
    const on = boatId != null && isBlatt();
    if (!on) { release(); return; }
    document.body.classList.add('hm-boot-gewaehlt');
    if (shifted) return;
    // Erst nach dem Rendern der Karte messen
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const card = document.getElementById('card');
      if (towing || shifted || !card || card.hidden || !document.body.classList.contains('hm-boot-gewaehlt')) return;
      const r = card.getBoundingClientRect();
      const p = bootPunkt(boatId);
      const portrait = innerHeight >= innerWidth;
      let dx = 0, dy = 0;
      if (portrait) {
        dy = Math.round(r.height / 2);
        const oben = p ? r.top - p.oben : 0;   // Oberkante der Karte relativ zur Leinwand
        if (p && p.y - dy > oben - 50) dy = Math.round(p.y - oben * 0.55);
      } else if (p) {
        const links = r.left - p.links;       // linke Kante der Karte relativ zur Leinwand
        if (p.x > links - 40 && r.top - p.oben < p.y + 30) dx = Math.round(p.x - links / 2);
      }
      if (!dx && !dy) return;
      shifted = { x: dx, y: dy };
      cam.panBy(-dx, -dy);
    }));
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
function smoothZoom(cam, factor, x, y, ms = 220) {
  const t0 = performance.now();
  let done = 0; // bereits angewendeter Anteil (logarithmisch)
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    cam.zoomAt(Math.pow(factor, e - done), x, y);
    done = e;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
