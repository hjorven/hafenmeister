// Momente feiern (Paket P104, docs/momente.md, V63, V64, V67 aus docs/verbesserungen.md).
//
// Momente: "Voll bis zur letzten Box", "Stirnplatz frei gehalten", "Regatta im Päckchen", "9 passgenau in
//   Folge". Erkannt beim Zuweisen (Regeln in momente-regeln.js), gefeiert erst, wenn das Boot sichtbar fest
//   ist ('boat:moored'), kurz nach dem "Passt!" von P96: ein Pixel-Band über dem Boot, ein paar Sterne, ein
//   eigener Klang ('moment'). Danach steht der Moment als Satz in der Chronik des Logbuchs.
//   Keine Meldung im Meldeplatz (Meldungsbudget P94), kein Geld, kein Ruf.
// Vorher-Nachher (V67): Beim ersten Spielen merkt sich das Spiel ein kleines Bild des Hafens aus fester Sicht
//   (state.modules.momente.bild). Beim Aufstieg zeigt die Feier dasselbe Bild aus derselben Sicht von heute
//   daneben: "Tag 1" gegen "Heute" (features/aufstieg.js fragt game.momente.vorherNachher()).
//
// Schnittstelle: game.momente = { feiere(art, daten, boatId?), liste(), vorherNachher(), bildJetzt(), startBild() }
// Ereignis: 'moment' { art, tag, titel, text, boatId }

import { pixelSvg, PIXEL } from '../ui/pixel-symbole.js';
import {
  momenteState, merkeMoment, istVoll, vollFeiern, belegung, stirnplatzMoment, paeckchenAnzahl,
  serieKette, PAECKCHEN_MIN,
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
.hm-vorher-nachher { display: flex; gap: 8px; justify-content: center; margin: 6px 0 2px; }
.hm-vorher-nachher figure { margin: 0; flex: 1 1 0; max-width: 200px; }
.hm-vorher-nachher img { display: block; width: 100%; height: auto; aspect-ratio: 3 / 2; object-fit: cover; image-rendering: auto; border: 3px solid #24364a; background: #62b4c2; }
@media (max-width: 599px), (max-height: 500px) { .hm-vorher-nachher figure { max-width: 128px; } }
.hm-vorher-nachher figcaption { font: 600 13px "Pixelify Sans", system-ui, sans-serif; text-align: center; margin-top: 3px; }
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

  // ------------------------------------------------------------------ Vorher-Nachher (V67)
  // Feste Sicht: der Ausschnitt der Startansicht beim ersten Bild, etwas weiter, von Süden, normale Neigung.
  // Dieselbe Sicht beim Aufstieg zeigt, wie aus dem Strand ein Hafen geworden ist.
  const bildKamera = new THREE.PerspectiveCamera(34, BILD_B / BILD_H, 1, 4000);
  function rahmenJetzt() {
    // Alle Plätze der aktuellen Stufe (Stege, Bojen, Poller) und etwas Ufer drumherum
    const pts = [];
    try {
      for (const id of Object.keys(game.sim?.platzZustaende?.() ?? {})) {
        const p = game.stege?.platz?.(id);
        if (p && Number.isFinite(p.x + p.z)) pts.push(p);
      }
    } catch { /* ohne Plätze */ }
    if (!pts.length) {
      const t = game.camera?.target;
      if (!t) return null;
      return { x: t.x, z: t.z, w: Math.max(60, Math.min(220, game.camera.viewWidth || 120)) };
    }
    const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 + 6, w: Math.max(80, maxX - minX + 60, (maxZ - minZ + 50) * 1.5) };
  }
  function bildAus(rahmen) {
    const renderer = game.renderer, canvas = game.canvas ?? renderer?.domElement;
    if (!renderer || !canvas?.width || !canvas.height || !rahmen) return null;
    const aspect = canvas.width / canvas.height;
    const pitch = game.camera?.pitchStandard ?? 0.9;
    const tan = Math.tan((34 * Math.PI) / 360);
    // so weit weg, dass die Breite w in einem 3:2-Ausschnitt aus der Mitte des Bildes ganz zu sehen ist
    const breiteImBild = Math.max(rahmen.w, (rahmen.w / 1.5) * aspect);
    const dist = breiteImBild / 2 / (tan * aspect);
    bildKamera.aspect = aspect;
    bildKamera.near = Math.max(0.5, dist * 0.12);
    bildKamera.far = Math.max(1100, dist * 3.2);
    bildKamera.position.set(rahmen.x, Math.sin(pitch) * dist, rahmen.z + Math.cos(pitch) * dist);
    bildKamera.lookAt(rahmen.x, 0, rahmen.z);
    bildKamera.updateProjectionMatrix();
    try {
      renderer.render(game.scene, bildKamera);
      const c = document.createElement('canvas');
      c.width = BILD_B; c.height = BILD_H;
      const g = c.getContext('2d');
      const hh = Math.min(canvas.height, canvas.width / 1.5), ww = hh * 1.5;
      g.drawImage(canvas, (canvas.width - ww) / 2, (canvas.height - hh) / 2, ww, hh, 0, 0, BILD_B, BILD_H);
      return c.toDataURL('image/jpeg', 0.72);
    } catch { return null; }
    // Das nächste Bild der Spielschleife zeichnet wieder mit der Spielkamera (ohne Flackern: wir sind im Tick)
  }
  // licht.zustand.nacht ist ein Anteil (0 = Tag, 1 = tiefe Nacht)
  const nacht = () => Number(game.landscape?.licht?.zustand?.nacht) > 0.35 || st()?.phase === 'evening';

  // Startbild: im ersten Tick am Tag, sobald der Überblick vorbei ist (alte Spielstände: beim ersten Laden)
  let startVersucht = 0;
  game.onTick(() => {
    const s = st();
    if (!s) return;
    const m = momenteState(s);
    if (m.bild?.url) return;
    if (document.body.classList.contains('hm-ueberblick') || nacht() || s.winter) return;
    const jetzt = performance.now();
    if (jetzt - startVersucht < 2000) return;
    startVersucht = jetzt;
    const rahmen = rahmenJetzt();
    const url = bildAus(rahmen);
    if (url) m.bild = { tag: s.day, stufe: s.stage, url, rahmen };
  });

  // Heutiges Bild aus derselben Sicht: wird im Tick gezeichnet (vor dem Bild der Spielschleife)
  let heuteWunsch = null;
  game.onTick(() => {
    if (!heuteWunsch) return;
    const w = heuteWunsch;
    heuteWunsch = null;
    w(bildAus(mstate()?.bild?.rahmen ?? rahmenJetzt()));
  });
  // Erst wenn das neue Gelände steht (W2-36: Neubau nach dem Aufstieg läuft über mehrere Bilder verteilt)
  const bildJetzt = () => Promise.resolve(game.landscape?.fertig?.()).then(() => new Promise((fertig) => { heuteWunsch = fertig; setTimeout(() => { if (heuteWunsch === fertig) { heuteWunsch = null; fertig(null); } }, 1500); }));

  /** Element für die Aufstiegsfeier: Tag 1 gegen heute, oder null ohne Startbild. */
  function vorherNachher() {
    const m = mstate();
    if (!m?.bild?.url) return null;
    const fig = (url, unter) => {
      const f = document.createElement('figure');
      const i = document.createElement('img');
      i.alt = unter;
      if (url) i.src = url;
      const c = document.createElement('figcaption');
      c.textContent = unter;
      f.append(i, c);
      return { f, i };
    };
    const box = document.createElement('div');
    box.className = 'hm-vorher-nachher';
    const vor = fig(m.bild.url, `Tag ${m.bild.tag}`);
    const nach = fig(null, 'Heute');
    box.append(vor.f, nach.f);
    bildJetzt().then((url) => { if (url) nach.i.src = url; else nach.f.remove(); });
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
    bildJetzt,
    startBild: () => mstate()?.bild ?? null,
    get laeuft() { return !!laeuft || reihe.length > 0; },
  };
}
