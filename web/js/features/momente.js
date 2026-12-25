// Momente feiern (Paket P104, docs/momente.md, V63, V64, V67 aus docs/verbesserungen.md).
//
// Momente: "Voll bis zur letzten Box", "Stirnplatz frei gehalten", "Regatta im Päckchen", "9 passgenau in
//   Folge". Erkannt beim Zuweisen (Regeln in momente-regeln.js), gefeiert erst, wenn das Boot sichtbar fest
//   ist ('boat:moored'), kurz nach dem "Passt!" von P96: ein Pixel-Band über dem Boot, ein paar Sterne, ein
//   eigener Klang ('moment'). Danach steht der Moment als Satz in der Chronik des Logbuchs.
//   Keine Meldung im Meldeplatz (Meldungsbudget P94), kein Geld, kein Ruf.
// Vorher-Nachher (V67, W2-27): Am ersten Tag merkt sich das Spiel Bilder des Hafens aus fester Sicht, mittags bei
//   klarem Himmel (state.modules.momente.bild nah, .bildWeit bis zur Abschlussstufe, .bildSpaet ab der
//   Abschlussstufe bis zur letzten Stufe). Beim Aufstieg zeigt die Feier aus dem passenden Bild den Ausschnitt um
//   die neuen Plätze und denselben Ausschnitt von heute, groß, mit Schieber: "Tag 1" gegen "Heute"
//   (features/aufstieg.js fragt game.momente.vorherNachher({ stufe })).
//
// Schnittstelle: game.momente = { feiere(art, daten, boatId?), liste(), vorherNachher({ stufe }), vergleichFuer(stufe),
//   bildJetzt(rahmen?, opts?), startBild() }
// Ereignis: 'moment' { art, tag, titel, text, boatId }

import { pixelSvg, PIXEL } from '../ui/pixel-symbole.js';
import { HAFEN } from '../data/harbor.js';
import { bildStufe } from '../data/stufen-grenzen.js';
import {
  momenteState, merkeMoment, istVoll, vollFeiern, belegung, stirnplatzMoment, paeckchenAnzahl,
  serieKette, PAECKCHEN_MIN, BILD_ARTEN, rahmenAus, bildStufen, ausschnittAus, bildWahl,
} from './momente-regeln.js';

export const BAND_S = 3.2;            // so lange steht das Band über dem Boot
export const NACH_FEST_MS = 1100;     // nach dem sichtbaren Festmachen (das "Passt!" von P96 steht zuerst)
export const WARTEN_MAX_MS = 90000;   // kommt das Boot nicht sichtbar an (außerhalb, Laden): trotzdem feiern
export const BILD_B = 240, BILD_H = 160;

const CSS = `
#hm-momente { position: fixed; inset: 0; pointer-events: none; z-index: 12; overflow: hidden; }
.hm-moment-band {
  position: absolute; left: 0; top: 0; will-change: transform, opacity; opacity: 0;
  display: flex; align-items: center; gap: 8px; padding: 6px 12px 6px 8px; white-space: nowrap;
  background: #24364a; color: #fde49a; border: 3px solid #f2c14e; box-shadow: 0 3px 0 #7a5212, 0 0 0 3px #24364a;
  font: 700 18px "Pixelify Sans", system-ui, sans-serif; letter-spacing: 0.02em;
}
.hm-moment-band small { display: block; font-size: 12px; color: #c3ced8; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; }
.hm-moment-band img { width: 22px; height: 22px; image-rendering: pixelated; }
.hm-moment-stern { position: absolute; left: 0; top: 0; width: 14px; height: 14px; image-rendering: pixelated; opacity: 0; will-change: transform, opacity; }
@media (max-width: 599px) { .hm-moment-band { font-size: 16px; } }
.hm-vergleich { position: relative; width: 100%; aspect-ratio: 3 / 2; margin: 4px 0 2px; border: 3px solid #24364a; background: #62b4c2; overflow: hidden; box-sizing: border-box; touch-action: pan-y; }
.hm-vergleich-bild { position: absolute; inset: 0; width: 100%; height: 100%; display: block; background: #62b4c2 center / cover no-repeat; object-fit: cover; }
.hm-vergleich-heute { clip-path: inset(0 0 0 var(--teil, 50%)); opacity: 0; }
.hm-vergleich.heute-da .hm-vergleich-heute { opacity: 1; }
.hm-vergleich-griff { position: absolute; top: 0; bottom: 0; left: var(--teil, 50%); width: 3px; margin-left: -1px; background: #fffaf0; box-shadow: 0 0 0 1px #24364a; pointer-events: none; }
.hm-vergleich-griff::after { content: ""; position: absolute; top: 50%; left: 50%; width: 18px; height: 18px; margin: -11px 0 0 -11px; background: #fffaf0; border: 2px solid #24364a; box-shadow: 0 2px 0 rgba(36, 54, 74, 0.4); }
.hm-vergleich.ohne-heute .hm-vergleich-griff, .hm-vergleich.ohne-heute .rechts, .hm-vergleich:not(.heute-da) .hm-vergleich-griff { display: none; }
.hm-vergleich-name { position: absolute; top: 6px; padding: 2px 6px; background: rgba(36, 54, 74, 0.82); color: #fffaf0; font: 600 13px "Pixelify Sans", system-ui, sans-serif; pointer-events: none; }
.hm-vergleich-name.links { left: 6px; }
.hm-vergleich-name.rechts { right: 6px; }
.hm-vergleich input[type=range] { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; }
`;

const sternBild = `data:image/svg+xml,${encodeURIComponent(pixelSvg(PIXEL.stern))}`;

export function init(game) {
  const { THREE } = game;
  if (!THREE || typeof document === 'undefined') return;
  const st = () => game.sim?.state;
  const ctx = () => game.sim?.ctx;
  const ruhig = () => document.body.classList.contains('hm-ruhig');
  const mstate = () => (st() ? momenteState(st()) : null);
  const zustaende = () => { try { return game.sim?.platzZustaende?.() ?? {}; } catch { return {}; } };

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const ebene = document.createElement('div');
  ebene.id = 'hm-momente';
  ebene.setAttribute('aria-hidden', 'true');
  document.body.appendChild(ebene);

  // ------------------------------------------------------------------ Erkennen
  // Erkannt wird beim Zuweisen ('sim:moored'), gefeiert, wenn das Boot sichtbar fest ist.
  const wartend = new Map();   // boatId -> [{ eintrag, seit }]
  function vormerken(eintrag, boatId) {
    if (boatId == null) { spaeter(eintrag, null, 0); return; }
    const l = wartend.get(boatId) ?? [];
    l.push({ eintrag, seit: performance.now() });
    wartend.set(boatId, l);
  }

  function erkenne(e) {
    const s = st(), c = ctx();
    if (!s || !c || e?.boatId == null) return;
    const m = momenteState(s);
    const boot = s.boats[e.boatId];
    if (!boot || boot.stationed) return;
    const z = zustaende();
    // Stirnplatz frei gehalten, dann kommt die Yacht
    const berth = c.berthById?.[e.berthId];
    if (stirnplatzMoment({ hand: !!e.hand, boot, berth, zustaende: z, berthId: e.berthId })) {
      const ein = merkeMoment(m, 'stirnplatz', { name: boot.name }, s.day, s.stage);
      if (ein) vormerken(ein, e.boatId);
    }
    // Regatta im Päckchen
    if (e.paeckchen && game.events?.current?.id === 'regatta') {
      const n = paeckchenAnzahl(s);
      if (n >= PAECKCHEN_MIN) {
        const ein = merkeMoment(m, 'paeckchen', { anzahl: n }, s.day, s.stage);
        if (ein) vormerken(ein, e.boatId);
      }
    }
    // Voll bis zur letzten Box
    if (istVoll(z) && vollFeiern(m, s.day, s.stage)) {
      const ein = merkeMoment(m, 'voll', { plaetze: belegung(z).plaetze }, s.day, s.stage);
      if (ein) vormerken(ein, e.boatId);
    }
  }
  game.on('sim:moored', erkenne);

  // Serie über mehrere Akkorde (V64): die Noten und der Akkord kommen aus P46 (features/stimmung.js)
  // Ein eigener Griff, der nicht passgenau ist, fängt die Kette neu an (P46 zählt dann leise neu, ohne Ereignis)
  const fehlgriff = (e) => {
    const selbst = (e?.type === 'moored' && e.hand === true) || (e?.type === 'relocated' && e.grund === 'hand');
    const m = mstate();
    if (selbst && !e.passgenau && m) serieKette(m, { art: 'serie', schritt: 0 });
  };
  game.on('sim:moored', fehlgriff);
  game.on('sim:relocated', fehlgriff);
  game.on('stimmung:akkord', (e) => {
    const s = st(), m = mstate();
    if (!m) return;
    const n = serieKette(m, { art: 'akkord' });
    if (n == null) return;
    const ein = merkeMoment(m, 'serie', { anzahl: n }, s.day, s.stage);
    // Der Akkord klingt schon: das Band kommt danach, ohne zweiten großen Klang
    if (ein) spaeter(ein, e?.boatId ?? null, 1400, { leise: true });
  });

  game.on('boat:moored', (d) => {
    const l = wartend.get(d?.id);
    if (!l) return;
    wartend.delete(d.id);
    for (const w of l) spaeter(w.eintrag, d.id, NACH_FEST_MS);
  });
  // Abgefahren, bevor es fest war (Laden, Umlegen in der Pause): nicht ewig warten
  game.onTick(() => {
    if (!wartend.size) return;
    const jetzt = performance.now();
    for (const [id, l] of wartend) {
      if (jetzt - l[0].seit < WARTEN_MAX_MS) continue;
      wartend.delete(id);
      for (const w of l) spaeter(w.eintrag, id, 0);
    }
  });

  // ------------------------------------------------------------------ Feiern
  const reihe = [];         // Momente nacheinander, nie zwei Bänder zugleich
  let laeuft = null;
  function spaeter(eintrag, boatId, ms, opts = {}) {
    setTimeout(() => { reihe.push({ eintrag, boatId, opts }); weiter(); }, ms);
  }
  function weiter() {
    if (laeuft || !reihe.length) return;
    laeuft = reihe.shift();
    zeige(laeuft, () => { laeuft = null; setTimeout(weiter, 400); });
  }

  const _v = new THREE.Vector3();
  function bildschirm(boatId) {
    const a = boatId != null ? game.boatView?.boot?.(boatId) : null;
    const cam = game.camera?.camera;
    const W = game.camera?.screenW ?? innerWidth, H = game.camera?.screenH ?? innerHeight;
    if (!a?.model || !cam) return { x: W / 2, y: H * 0.32, sichtbar: true, mitte: true };
    a.model.getWorldPosition(_v);
    _v.y += Math.max(2.5, (a.info?.length ?? 8) * 0.18);
    _v.project(cam);
    const sichtbar = _v.z <= 1 && _v.z >= -1 && Math.abs(_v.x) <= 1.1 && Math.abs(_v.y) <= 1.1;
    // Boot außerhalb des Bildes: Band oben in der Mitte statt am Rand
    if (!sichtbar) return { x: W / 2, y: H * 0.32, sichtbar: false, mitte: true };
    return { x: (_v.x + 1) / 2 * W, y: (1 - _v.y) / 2 * H, sichtbar };
  }

  function zeige({ eintrag, boatId, opts }, fertig) {
    const s = st();
    // Spielstand gewechselt oder Winter: nichts mehr zeigen, die Chronik hat ihn trotzdem
    if (!s) { fertig(); return; }
    chronik(eintrag);
    game.emit('moment', { art: eintrag.art, tag: eintrag.tag, titel: eintrag.titel, text: eintrag.text, boatId });
    const band = document.createElement('div');
    band.className = 'hm-moment-band';
    band.dataset.art = eintrag.art;
    const img = document.createElement('img');
    img.src = sternBild;
    img.alt = '';
    const text = document.createElement('div');
    const klein = document.createElement('small');
    klein.textContent = 'Moment';
    text.append(klein, document.createTextNode(eintrag.titel));
    band.append(img, text);
    ebene.appendChild(band);
    const sterne = [];
    const n = ruhig() ? 0 : 9;
    for (let i = 0; i < n; i++) {
      const el = document.createElement('img');
      el.className = 'hm-moment-stern';
      el.src = sternBild;
      el.alt = '';
      ebene.insertBefore(el, band);   // hinter dem Band, damit der Text lesbar bleibt
      // Zufall nur fürs Bild (keine Spielregel)
      sterne.push({ el, w: (i / n) * Math.PI * 2 + Math.random() * 0.5, v: 60 + Math.random() * 60, s: 0.7 + Math.random() * 0.6 });
    }
    const start = bildschirm(boatId);
    if (start.sichtbar || start.mitte) {
      try { game.audio?.sfx?.(opts.leise ? 'eintrag' : 'moment', { art: eintrag.art }); } catch { /* ohne Ton */ }
    }
    const t0 = performance.now();
    let frame = 0, versatz = 0;
    const r = () => game.renderer?.domElement?.getBoundingClientRect?.() ?? { left: 0, top: 0 };
    const W = () => game.camera?.screenW ?? innerWidth;
    const bild = () => {
      const f = (performance.now() - t0) / (BAND_S * 1000);
      if (f >= 1 || !band.isConnected) {
        band.remove();
        for (const x of sterne) x.el.remove();
        fertig();
        return;
      }
      const p = bildschirm(boatId);
      const rr = r();
      const bw = band.offsetWidth || 200, bh = band.offsetHeight || 40;
      // Band ganz im Bild halten, nicht unter die Leisten (oben 70 px, unten 110 px wie die Texte am Boot)
      const x = Math.min(Math.max(8, p.x - bw / 2), W() - bw - 8);
      const hoch = ruhig() ? 0 : Math.min(1, f * 4) * 14;
      const H = game.camera?.screenH ?? innerHeight;
      const y0 = Math.min(Math.max(72, p.y - bh - 20 - hoch), H - 110 - bh);
      // Nicht über Leisten und Schildern: alle paar Bilder eine freie Höhe darunter suchen
      if (frame++ % 6 === 0) versatz = freiAb(rr.left + x, rr.top + y0, bw, bh, rr.top + H - 110 - bh) - (rr.top + y0);
      const y = y0 + versatz;
      const alpha = f < 0.08 ? f / 0.08 : f > 0.8 ? (1 - f) / 0.2 : 1;
      const zoom = ruhig() ? 1 : f < 0.1 ? 0.7 + 3 * f : 1;
      band.style.opacity = String(alpha);
      band.style.transform = `translate(${Math.round(rr.left + x)}px, ${Math.round(rr.top + y)}px) scale(${zoom.toFixed(3)})`;
      const cx = rr.left + x + bw / 2, cy = rr.top + y + bh / 2;
      const t = (performance.now() - t0) / 1000;
      for (const z of sterne) {
        const g = Math.min(1, t / 1.2);
        const d = z.v * (1 - (1 - g) * (1 - g));
        z.el.style.opacity = String(t < 1.2 ? 1 - g * 0.9 : 0);
        z.el.style.transform = `translate(${Math.round(cx + Math.cos(z.w) * d * 1.6 - 7)}px, ${Math.round(cy + Math.sin(z.w) * d * 0.8 - 7 + 30 * g * g)}px) scale(${z.s})`;
      }
      requestAnimationFrame(bild);
    };
    requestAnimationFrame(bild);
  }

  // Liegt an dieser Stelle etwas anderes als das Spielbild (Leiste, Schild, Karte)? Dann tiefer, höchstens bis unten.
  function frei(x, y, bw, bh) {
    for (const [px, py] of [[x + 4, y + 4], [x + bw - 4, y + 4], [x + bw / 2, y + bh / 2], [x + 4, y + bh - 4], [x + bw - 4, y + bh - 4]]) {
      const el = document.elementFromPoint(px, py);
      if (el && el !== document.body && el !== document.documentElement && el.id !== 'stage' && el.tagName !== 'CANVAS') return false;
    }
    return true;
  }
  function freiAb(x, y, bw, bh, unten) {
    for (let yy = y; yy <= Math.max(y, unten); yy += 10) if (frei(x, yy, bw, bh)) return yy;
    return y;
  }

  function chronik(eintrag) {
    try { game.logbuch?.merken?.({ a: 'text', art: 'moment', text: eintrag.text }); } catch { /* ohne Logbuch */ }
  }

  // ------------------------------------------------------------------ Vorher-Nachher (V67, W2-27)
  // Feste Sicht: Kamera von Süden, Neigung wie die Startansicht, Bild 3:2. Die Breite des Rahmens ist im
  // 3:2-Bild genau zu sehen, auf jedem Gerät gleich (alte Bilder vor W2-27 hatten dieselbe Sicht).
  // Gezeichnet wird immer mittags bei klarem Himmel, ohne Bau-Geister, Markierungen, Hilfsringe und Wetterschleier.
  const bildKamera = new THREE.PerspectiveCamera(34, 1.5, 1, 4000);
  const U = HAFEN.einheiten?.meterProEinheit ?? 0.62;
  const regionStufe = () => ctx()?.rules?.regionStage ?? 6;
  const maxStufe = () => ctx()?.rules?.maxStage ?? 9;

  /** Plätze einer Stufe aus den Hafendaten (Weltmeter), auch für Stufen, die noch nicht gebaut sind. */
  function plaetzeBei(stufe) {
    const s = String(bildStufe(stufe));
    return HAFEN.plaetze.filter((p) => p.lage?.[s]).map((p) => ({ x: p.lage[s][0] * U, z: -p.lage[s][1] * U }));
  }
  function rahmenFuer(art) {
    const pts = bildStufen(art, regionStufe(), maxStufe()).flatMap(plaetzeBei);
    return rahmenAus(pts) ?? rahmenJetzt();
  }
  function rahmenJetzt() {
    const pts = [];
    try {
      for (const id of Object.keys(game.sim?.platzZustaende?.() ?? {})) {
        const p = game.stege?.platz?.(id);
        if (p && Number.isFinite(p.x + p.z)) pts.push(p);
      }
    } catch { /* ohne Plätze */ }
    const r = rahmenAus(pts);
    if (r) return r;
    const t = game.camera?.target;
    return t ? { x: t.x, z: t.z, w: Math.max(60, Math.min(220, game.camera.viewWidth || 120)) } : null;
  }
  function stelleKamera(rahmen) {
    const pitch = game.camera?.pitchStandard ?? 0.9;
    const dist = rahmen.w / 2 / (Math.tan((34 * Math.PI) / 360) * 1.5);
    bildKamera.aspect = 1.5;
    bildKamera.near = Math.max(0.5, dist * 0.12);
    bildKamera.far = Math.max(1100, dist * 3.2);
    bildKamera.position.set(rahmen.x, Math.sin(pitch) * dist, rahmen.z + Math.cos(pitch) * dist);
    bildKamera.lookAt(rahmen.x, 0, rahmen.z);
    bildKamera.clearViewOffset();
    bildKamera.updateProjectionMatrix();
    bildKamera.updateMatrixWorld();
  }
  // Ausschnitt um die Plätze einer Stufe in einem Bild mit diesem Rahmen
  const _p = new THREE.Vector3();
  function ausschnittFuer(rahmen, stufe) {
    stelleKamera(rahmen);
    const pts = plaetzeBei(stufe).map((p) => {
      _p.set(p.x, 0, p.z).project(bildKamera);
      return { u: (_p.x + 1) / 2, v: (1 - _p.y) / 2 };
    });
    return ausschnittAus(pts);
  }

  // Was im Bild nicht zum Hafen gehört: Bau-Geister, gelbe Markierungen, Bauplatz-Umrisse, Ringe, Wetterschleier
  const HILFSFARBEN = new Set([0xffd23f, 0x7fe0c4]);
  function hilfsteil(o) {
    if (o.name === 'bauen-geist' || o.name === 'wetter-effekte' || o.userData?.bauplatz || o.userData?.ring) return true;
    const m = o.material;
    return !!(o.isMesh && m && !Array.isArray(m) && m.transparent && m.color && HILFSFARBEN.has(m.color.getHex()));
  }
  function ohneHilfen(fn) {
    const weg = [];
    game.scene?.traverse((o) => { if (o.visible && hilfsteil(o)) { o.visible = false; weg.push(o); } });
    const licht = game.landscape?.licht;
    const z = licht?.zustand;
    const alt = z ? { uhr: z.uhrzeit, wolke: z.wetter?.bewoelkung } : null;
    const fog = game.scene?.fog;
    const nebel = fog ? { near: fog.near, far: fog.far } : null;
    try {
      if (alt) {
        licht.setzeWetter?.({ bewoelkung: Math.min(alt.wolke ?? 0, 0.15) });
        licht.setzeUhrzeit?.(13);
      }
      if (fog) { fog.near = 1e5; fog.far = 2e5; }
      return fn();
    } finally {
      for (const o of weg) o.visible = true;
      if (nebel) { fog.near = nebel.near; fog.far = nebel.far; }
      if (alt) {
        licht.setzeWetter?.({ bewoelkung: alt.wolke ?? 0 });
        licht.setzeUhrzeit?.(alt.uhr);
      }
    }
  }

  /**
   * Bild aus der festen Sicht zeichnen. ausschnitt { x, y, f } (Bildanteile) zeichnet nur diesen Teil, in voller
   * Größe b x h. Gezeichnet wird in einen 3:2-Teil der Spielfläche, gleich danach zeichnet die Spielschleife
   * wieder mit der Spielkamera darüber (wir sind im Tick, es flackert nichts).
   */
  function bildAus(rahmen, { b = BILD_B, h = BILD_H, ausschnitt = null } = {}) {
    const renderer = game.renderer, canvas = game.canvas ?? renderer?.domElement;
    if (!renderer || !canvas?.width || !canvas.height || !rahmen) return null;
    const pr = renderer.getPixelRatio?.() ?? 1;
    // 3:2-Teil der Leinwand in Gerätepixeln, höchstens b x h
    const k = Math.min(1, canvas.width / b, canvas.height / h);
    const vw = Math.max(3, Math.floor(b * k)), vh = Math.max(2, Math.floor(vw / 1.5));
    stelleKamera(rahmen);
    if (ausschnitt && ausschnitt.f < 1) {
      bildKamera.setViewOffset(1000, 1000 / 1.5, ausschnitt.x * 1000, (ausschnitt.y * 1000) / 1.5, ausschnitt.f * 1000, (ausschnitt.f * 1000) / 1.5);
      bildKamera.updateProjectionMatrix();
    }
    const groesse = renderer.getSize?.(new THREE.Vector2());
    try {
      return ohneHilfen(() => {
        renderer.setViewport(0, 0, vw / pr, vh / pr);
        renderer.setScissor(0, 0, vw / pr, vh / pr);
        renderer.setScissorTest(true);
        renderer.render(game.scene, bildKamera);
        const c = document.createElement('canvas');
        c.width = b; c.height = h;
        // WebGL zählt von unten: der Teil liegt unten links in der Leinwand
        c.getContext('2d').drawImage(canvas, 0, canvas.height - vh, vw, vh, 0, 0, b, h);
        return c.toDataURL('image/jpeg', 0.72);
      });
    } catch { return null; } finally {
      renderer.setScissorTest(false);
      if (groesse) renderer.setViewport(0, 0, groesse.x, groesse.y);
      bildKamera.clearViewOffset();
    }
  }
  // licht.zustand.nacht ist ein Anteil (0 = Tag, 1 = tiefe Nacht)
  const nacht = () => Number(game.landscape?.licht?.zustand?.nacht) > 0.35 || st()?.phase === 'evening';

  // Gespeicherte Bilder: nah am ersten Tag, weit am ersten Tag (alte Spielstände: beim ersten Laden), spät beim
  // Erreichen der Abschlussstufe. Nur am Tag, ohne Überblick, ohne offene Feier und nicht im Winter.
  const GROESSE = { bild: [480, 320], bildWeit: [600, 400], bildSpaet: [600, 400] };
  function fehlendesBild(s, m) {
    if (!m.bild?.url) return 'bild';
    if (!m.bildWeit?.url && s.stage < regionStufe()) return 'bildWeit';
    if (!m.bildSpaet?.url && s.stage >= regionStufe() && maxStufe() > regionStufe()) return 'bildSpaet';
    return null;
  }
  let startVersucht = 0;
  game.onTick(() => {
    const s = st();
    if (!s) return;
    const m = momenteState(s);
    const art = fehlendesBild(s, m);
    if (!art) return;
    const body = document.body.classList;
    if (body.contains('hm-ueberblick') || body.contains('hm-feier-an') || nacht() || s.winter) return;
    const jetzt = performance.now();
    if (jetzt - startVersucht < 2000) return;
    startVersucht = jetzt;
    const rahmen = rahmenFuer(art);
    const [b, h] = GROESSE[art];
    const url = bildAus(rahmen, { b, h });
    if (url) m[art] = { tag: s.day, stufe: s.stage, url, rahmen, b, h };
  });

  // Heutiges Bild: wird im Tick gezeichnet (vor dem Bild der Spielschleife)
  let heuteWunsch = null;
  game.onTick(() => {
    if (!heuteWunsch) return;
    const w = heuteWunsch;
    heuteWunsch = null;
    w.fertig(bildAus(w.rahmen ?? mstate()?.bild?.rahmen ?? rahmenJetzt(), w.opts));
  });
  // Erst wenn das neue Gelände steht (W2-36: Neubau nach dem Aufstieg läuft über mehrere Bilder verteilt)
  const bildJetzt = (rahmen = null, opts = {}) => Promise.resolve(game.landscape?.fertig?.()).then(() => new Promise((fertig) => {
    const w = { fertig, rahmen, opts };
    heuteWunsch = w;
    setTimeout(() => { if (heuteWunsch === w) { heuteWunsch = null; fertig(null); } }, 4000);
  }));

  /** Welches gespeicherte Bild und welcher Ausschnitt zum Aufstieg auf diese Stufe passen. */
  function vergleichFuer(stufe) {
    const m = mstate();
    if (!m) return null;
    const kand = BILD_ARTEN.filter((a) => m[a]?.url && m[a].rahmen).map((a) => ({ art: a, bild: m[a], ausschnitt: ausschnittFuer(m[a].rahmen, stufe) }));
    return bildWahl(kand);
  }

  /**
   * Element für die Aufstiegsfeier: großer Vergleich "Tag n" gegen "Heute" mit Schieber, oder null ohne Bild.
   * stufe: die neue Stufe (Ausschnitt um ihre Plätze).
   */
  function vorherNachher({ stufe } = {}) {
    const s = st();
    const wahl = vergleichFuer(stufe ?? s?.stage ?? 1);
    if (!wahl) return null;
    const { bild, ausschnitt: a } = wahl;
    const box = document.createElement('div');
    box.className = 'hm-vergleich';
    box.style.setProperty('--teil', '100%');
    const vor = document.createElement('div');
    vor.className = 'hm-vergleich-bild hm-vergleich-vorher';
    vor.style.backgroundImage = `url("${bild.url}")`;
    if (a.f < 0.999) {
      vor.style.backgroundSize = `${(100 / a.f).toFixed(2)}% auto`;
      vor.style.backgroundPosition = `${((a.x / (1 - a.f)) * 100).toFixed(2)}% ${((a.y / (1 - a.f)) * 100).toFixed(2)}%`;
    }
    vor.setAttribute('role', 'img');
    vor.setAttribute('aria-label', `Der Hafen an Tag ${bild.tag}`);
    const nach = document.createElement('img');
    nach.className = 'hm-vergleich-bild hm-vergleich-heute';
    nach.alt = 'Der Hafen heute';
    const name = (t, k) => { const e = document.createElement('span'); e.className = `hm-vergleich-name ${k}`; e.textContent = t; return e; };
    const griff = document.createElement('i');
    griff.className = 'hm-vergleich-griff';
    griff.setAttribute('aria-hidden', 'true');
    const schieber = document.createElement('input');
    schieber.type = 'range';
    schieber.min = '0'; schieber.max = '100'; schieber.value = '100';
    schieber.setAttribute('aria-label', `Vergleich: links Tag ${bild.tag}, rechts heute`);
    const setze = (v) => { box.style.setProperty('--teil', `${v}%`); };
    schieber.addEventListener('input', () => { box.dataset.gezogen = '1'; setze(Number(schieber.value)); });
    box.append(vor, nach, name(`Tag ${bild.tag}`, 'links'), name('Heute', 'rechts'), griff, schieber);
    box.dataset.bild = wahl.art;
    // Heute gleich groß wie das Bild (am Handy mit doppelter Pixeldichte schärfer, mehr braucht es nicht)
    const [b, h] = [720, 480];
    // Kurz warten: Bauen schließt sich, Markierungen sind weg
    setTimeout(() => {
      bildJetzt(bild.rahmen, { b, h, ausschnitt: a }).then((url) => {
        if (!url) { box.classList.add('ohne-heute'); setze(100); return; }
        nach.src = url;
        box.classList.add('heute-da');
        // Aufdecken: von Tag n zu heute, dann bleibt der Schieber in der Mitte stehen
        if (game.ruhig?.() ?? ruhig()) { schieber.value = '50'; setze(50); return; }
        // im gemeinsamen UI-Takt (W2-03), keine eigene Bildschleife
        const t0 = performance.now();
        const ab = game.uiTakt(() => {
          if (box.dataset.gezogen || !box.isConnected) { ab(); return; }
          const k = Math.min(1, (performance.now() - t0) / 1400);
          // leicht über die Mitte hinaus und zurück (ease-out-back)
          const z = k - 1;
          const w = k < 1 ? 100 - 50 * (1 + 2.2 * z * z * z + 1.2 * z * z) : 50;
          schieber.value = String(Math.round(w));
          setze(w);
          if (k >= 1) ab();
        });
      });
    }, 350);
    return box;
  }

  game.momente = {
    feiere: (art, daten = {}, boatId = null) => {
      const s = st(), m = mstate();
      if (!s || !m) return null;
      const ein = merkeMoment(m, art, daten, s.day, s.stage);
      if (ein) spaeter(ein, boatId, 0);
      return ein;
    },
    liste: () => [...(mstate()?.liste ?? [])],
    vorherNachher,
    vergleichFuer,
    bildJetzt,
    startBild: () => mstate()?.bild ?? null,
    get laeuft() { return !!laeuft || reihe.length > 0; },
  };
}
