// Clip und Tages-Zeitraffer im Fotomodus (Paket P104, docs/momente.md, V65, V66 aus docs/verbesserungen.md).
//
// Clip (V65): Knopf "Clip" im Fotomodus nimmt die nächsten CLIP_S Sekunden des Bildes als Video auf (ohne
//   Leisten, mit kleinem Hafennamen unten rechts). Ein zweites Tippen beendet früher. Abweichung vom Plan
//   ("die letzten 15 Sekunden"): Rückwärts aufnehmen hieße, ständig im Hintergrund ein Video mitzuschreiben;
//   das kostet am Handy Akku und Wärme für einen Knopf, den man selten drückt. Darum nach vorn, mit
//   sichtbarem Countdown, und der Fotomodus bleibt dabei bedienbar (Rundflug, Hafen schauen).
// Tages-Zeitraffer (V66): Knopf "Tag" nimmt einen ganzen Spieltag aus der Sicht auf, die gerade eingestellt ist:
//   morgens leer, mittags voll, abends Lichterketten, in RAFFER_S Sekunden. Wer mittags drückt, bekommt den
//   nächsten ganzen Tag. Während der Aufnahme spielt man normal weiter; ein kleines Schild oben zeigt den Stand.
//   Gespeichert werden nur kleine Einzelbilder (JPEG), das Video entsteht am Ende des Tages.
// Fertige Videos: am PC direkt als Datei, am Handy über "Teilen" (das braucht ein eigenes Tippen).
// Ohne MediaRecorder oder canvas.captureStream (alte Browser) gibt es die Knöpfe nicht.
//
// Schnittstelle: game.clip = { geht, clip(), zeitraffer(), stand(), abbrechen() } (auch für Tests)
// Ereignisse: 'clip:start' { art }, 'clip:fertig' { art, groesse, typ }

import { haptic } from './touch-view.js';

export const CLIP_S = 15;
export const CLIP_MIN_BILDER = 24;                       // früher Stopp: so viele Bilder kommen mindestens ins Video
export const RAFFER_S = 20;
export const RAFFER_FPS = 12;
export const RAFFER_BILDER = RAFFER_S * RAFFER_FPS;     // 240 Bilder je Spieltag
export const MORGEN_BIS = 0.06;                          // Anteil des Tages: bis hierhin startet der Zeitraffer sofort

/** Bestes Videoformat, das der Browser aufnehmen kann (iPhone: mp4, Chrome/Firefox: webm). */
export function videoTyp(geht = (t) => globalThis.MediaRecorder?.isTypeSupported?.(t)) {
  for (const t of ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']) {
    try { if (geht(t)) return t; } catch { /* weiter */ }
  }
  return null;
}

/** Größe des Videos: Bildformat wie das Spiel, lange Seite höchstens max, gerade Zahlen (für H.264). */
export function videoMass(w, h, max) {
  if (!(w > 0) || !(h > 0)) return { w: 0, h: 0 };
  const f = Math.min(1, max / Math.max(w, h));
  const gerade = (n) => Math.max(2, Math.round((n * f) / 2) * 2);
  return { w: gerade(w), h: gerade(h) };
}

/** Welches Einzelbild des Zeitraffers gehört zu dieser Uhrzeit? Uhr in Spielsekunden seit Tagesbeginn. */
export function rafferBild(uhr, tagesLaenge, n = RAFFER_BILDER) {
  if (!(tagesLaenge > 0) || !(uhr >= 0)) return 0;
  return Math.min(n - 1, Math.floor((uhr / tagesLaenge) * n));
}

const CSS = `
#hm-clip-schild {
  position: fixed; z-index: 30;
  right: calc(12px + env(safe-area-inset-right, 0px)); top: calc(72px + env(safe-area-inset-top, 0px));
  display: flex; align-items: center; gap: 8px; padding: 4px 4px 4px 10px;
  background: #24364a; color: #fffcf6; border: 2px solid #f4f7fa; box-shadow: 0 2px 0 rgba(0,0,0,.25);
  font: 600 14px "Pixelify Sans", system-ui, sans-serif; white-space: nowrap;
}
#hm-clip-schild[hidden] { display: none; }
#hm-clip-schild .punkt { width: 10px; height: 10px; background: #ee6454; animation: hm-clip-blink 1.2s steps(2) infinite; }
#hm-clip-schild.fertig .punkt { background: #7fd65a; animation: none; }
#hm-clip-schild button {
  min-height: 36px; min-width: 36px; padding: 0 10px; border: 0; background: #3b6f8f; color: #fff;
  font: 600 14px "Pixelify Sans", system-ui, sans-serif; cursor: pointer;
}
#hm-clip-schild button.zu { background: transparent; font-size: 18px; padding: 0 8px; }
body.foto #hm-clip-schild { top: calc(12px + env(safe-area-inset-top, 0px)); }
@keyframes hm-clip-blink { 50% { opacity: 0.2; } }
@media (max-width: 599px) { #hm-clip-schild { right: 8px; top: calc(66px + env(safe-area-inset-top, 0px)); font-size: 13px; } }
.hm-foto-leiste { flex-wrap: wrap; justify-content: center; max-width: calc(100vw - 16px); box-sizing: border-box; }
.hm-foto-leiste button.hm-clip-an { background: #ee6454; }
`;

export function init(game) {
  if (typeof document === 'undefined') return;
  const typ = videoTyp();
  const geht = !!typ && typeof HTMLCanvasElement !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function';
  const touch = () => matchMedia?.('(pointer: coarse)').matches;
  const st = () => game.sim?.state;

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  // Schild oben: Zeitraffer läuft, Clip fertig zum Teilen
  const schild = document.createElement('div');
  schild.id = 'hm-clip-schild';
  schild.hidden = true;
  schild.setAttribute('role', 'status');
  const punkt = document.createElement('i');
  punkt.className = 'punkt';
  const schildText = document.createElement('span');
  const teilenKnopf = document.createElement('button');
  teilenKnopf.type = 'button';
  teilenKnopf.textContent = 'Teilen';
  teilenKnopf.hidden = true;
  const zuKnopf = document.createElement('button');
  zuKnopf.type = 'button';
  zuKnopf.className = 'zu';
  zuKnopf.textContent = '×';
  zuKnopf.setAttribute('aria-label', 'Aufnahme verwerfen');
  schild.append(punkt, schildText, teilenKnopf, zuKnopf);
  document.body.appendChild(schild);

  // Aufnahme-Leinwand (2D): kopiert das 3D-Bild direkt nach dem Zeichnen (game.nachBild), plus Hafenname
  const leinwand = document.createElement('canvas');
  const g2 = leinwand.getContext('2d');
  const hafenName = () => String(game.state?.harborName || st()?.harborName || '').trim();
  function stempel(g, w, h) {
    const name = hafenName();
    const text = name ? `${name} · Hafenmeister` : 'Hafenmeister';
    const gr = Math.max(11, Math.round(h * 0.03));
    g.font = `600 ${gr}px "Pixelify Sans", system-ui, sans-serif`;
    g.textAlign = 'right';
    g.textBaseline = 'bottom';
    g.lineWidth = Math.max(2, gr * 0.22);
    g.strokeStyle = 'rgba(36,54,74,0.8)';
    g.fillStyle = 'rgba(255,252,246,0.92)';
    g.strokeText(text, w - gr * 0.6, h - gr * 0.5);
    g.fillText(text, w - gr * 0.6, h - gr * 0.5);
  }

  let fertig = null;        // { blob, art, name }
  let letzter = null;       // zuletzt fertiges Video (für Tests, auch nach dem Herunterladen)
  let clip = null;          // { recorder, ende, abmelden, teile }
  let raffer = null;        // { phase: 'wartet'|'laeuft'|'baut', tag, kamera, bilder: [Promise<Blob>], letztes }

  function dateiName(art, t) {
    const d = new Date();
    const z = (n) => String(n).padStart(2, '0');
    const end = t.includes('mp4') ? 'mp4' : 'webm';
    return `hafenmeister-${art}-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.${end}`;
  }

  function aufnehmen(stream, fps) {
    const teile = [];
    const rec = new MediaRecorder(stream, { mimeType: typ, videoBitsPerSecond: touch() ? 3_000_000 : 6_000_000 });
    rec.ondataavailable = (e) => { if (e.data?.size) teile.push(e.data); };
    // Die Spuren erst schließen, wenn der Recorder alles abgegeben hat: sonst fehlen auf langsamen Geräten die letzten Bilder
    const fertigP = new Promise((ok) => {
      rec.onstop = () => {
        for (const t of stream.getTracks()) t.stop();
        ok(new Blob(teile, { type: typ.split(';')[0] }));
      };
    });
    rec.start(1000);
    return { rec, fertigP, fps };
  }

  function bereit(blob, art) {
    fertig = { blob, art, name: dateiName(art, blob.type || typ) };
    letzter = fertig;
    game.emit('clip:fertig', { art, groesse: blob.size, typ: blob.type });
    // PC: gleich als Datei. Handy: Teilen braucht ein eigenes Tippen (Sicherheitsregel der Browser)
    if (!touch()) { herunterladen(); return; }
    zeigeSchild();
  }

  function herunterladen() {
    if (!fertig) return;
    const url = URL.createObjectURL(fertig.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fertig.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    fertig = null;
    zeigeSchild();
  }

  async function teilen() {
    if (!fertig) return;
    const datei = new File([fertig.blob], fertig.name, { type: fertig.blob.type || 'video/mp4' });
    if (navigator.canShare?.({ files: [datei] })) {
      try {
        await navigator.share({ files: [datei] });
        fertig = null;
        zeigeSchild();
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;   // abgebrochen: Video bleibt zum nächsten Versuch
      }
    }
    herunterladen();
  }

  // ------------------------------------------------------------------ Clip (V65)
  function clipStart() {
    if (!geht || clip || raffer?.phase === 'baut') return false;
    const c = game.canvas ?? game.renderer?.domElement;
    const { w, h } = videoMass(c?.width, c?.height, touch() ? 1280 : 1920);
    if (!w) return false;
    leinwand.width = w; leinwand.height = h;
    // Gleich ein erstes Bild (Wasserfarbe mit Stempel): Die Spur hat damit sofort ein Bild, auch wenn das nächste
    // Bild der Spielschleife auf sich warten lässt
    g2.fillStyle = '#2b5f7a';
    g2.fillRect(0, 0, w, h);
    stempel(g2, w, h);
    const stream = leinwand.captureStream(30);
    const a = aufnehmen(stream, 30);
    const abmelden = game.nachBild(() => {
      g2.drawImage(c, 0, 0, w, h);
      stempel(g2, w, h);
      if (clip) clip.bilder++;
    });
    clip = { ...a, abmelden, ende: performance.now() + CLIP_S * 1000, stream, bilder: 0, stoppGewuenscht: false };
    fertig = null;
    game.emit('clip:start', { art: 'clip' });
    try { game.audio?.sfx?.('fernglas'); } catch { /* ohne Ton */ }
    haptic(12);
    zeigeKnopf();
    zeigeSchild();
    return true;
  }
  // Früher Stopp: erst, wenn genug Bilder gezeichnet sind. Auf einem stark ausgelasteten Gerät kommen sonst in
  // 1-2 Sekunden gar keine Bilder beim Recorder an und das Video bleibt leer. Spätestens nach CLIP_S ist Schluss.
  function clipStopp() {
    if (!clip) return;
    if (clip.bilder < CLIP_MIN_BILDER && performance.now() < clip.ende) {
      clip.stoppGewuenscht = true;
      zeigeKnopf();
      return;
    }
    const c = clip;
    clip = null;
    c.abmelden();
    try { c.rec.stop(); } catch { /* schon zu */ }
    c.fertigP.then((blob) => { if (blob.size > 0) bereit(blob, 'clip'); else zeigeSchild(); });
    zeigeKnopf();
  }
  game.onTick(() => {
    if (clip && (performance.now() >= clip.ende || (clip.stoppGewuenscht && clip.bilder >= CLIP_MIN_BILDER))) clipStopp();
    if (clip) zeigeKnopf();
  });

  // ------------------------------------------------------------------ Tages-Zeitraffer (V66)
  const bildB = () => (touch() ? 640 : 960);
  const tagesLaenge = () => { const r = game.sim?.ctx?.rules; return r ? r.dayLength + r.eveningLength : 300; };
  function rafferStart() {
    if (!geht || raffer || clip) return false;
    const s = st();
    const cam = game.camera?.camera;
    if (!s || !cam || s.winter) return false;
    const c = game.canvas ?? game.renderer?.domElement;
    const { w, h } = videoMass(c?.width, c?.height, bildB());
    if (!w) return false;
    // Feste Sicht: die Kamera, wie sie jetzt steht (der Spieler kann danach frei weiterspielen)
    const kamera = cam.clone();
    const sofort = s.phase === 'day' && s.clock <= MORGEN_BIS * (game.sim.ctx.rules.dayLength || 300);
    raffer = { phase: sofort ? 'laeuft' : 'wartet', tag: sofort ? s.day : null, kamera, w, h, bilder: [], letztes: -1 };
    game.emit('clip:start', { art: 'tag' });
    try { game.audio?.sfx?.('fernglas'); } catch { /* ohne Ton */ }
    haptic(12);
    zeigeKnopf();
    zeigeSchild();
    return true;
  }
  function rafferAbbrechen() {
    raffer = null;
    zeigeKnopf();
    zeigeSchild();
  }
  const bildLeinwand = document.createElement('canvas');
  const bg = bildLeinwand.getContext('2d');
  game.onTick(() => {
    const r = raffer;
    if (!r || r.phase === 'baut') return;
    const s = st();
    if (!s) return;
    if (r.phase === 'wartet') {
      if (s.phase === 'day' && !s.winter && s.clock <= MORGEN_BIS * game.sim.ctx.rules.dayLength) { r.phase = 'laeuft'; r.tag = s.day; zeigeSchild(); }
      return;
    }
    if (s.day !== r.tag) { rafferFertig(); return; }
    const i = rafferBild(s.clock, tagesLaenge());
    if (i <= r.letztes) return;
    r.letztes = i;
    // Aus der festen Sicht zeichnen und sofort abgreifen (wir sind im Tick, die Spielschleife zeichnet danach neu)
    const renderer = game.renderer, c = game.canvas ?? renderer?.domElement;
    if (!renderer || !c?.width) return;
    r.kamera.aspect = c.width / c.height;
    r.kamera.updateProjectionMatrix();
    try {
      renderer.render(game.scene, r.kamera);
      bildLeinwand.width = r.w; bildLeinwand.height = r.h;
      bg.drawImage(c, 0, 0, r.w, r.h);
      r.bilder.push(new Promise((ok) => bildLeinwand.toBlob((b) => ok(b), 'image/jpeg', 0.82)));
    } catch { /* Bild fehlt, weiter */ }
    if (r.bilder.length % 12 === 0) zeigeSchild();
  });
  game.on('sim:dayEnd', () => { if (raffer?.phase === 'laeuft') rafferFertig(); });
  game.on('sim:change', (e) => { if (e?.reason === 'load' && raffer) rafferAbbrechen(); });

  async function rafferFertig() {
    const r = raffer;
    if (!r || r.phase !== 'laeuft') return;
    r.phase = 'baut';
    zeigeSchild();
    zeigeKnopf();
    const blobs = (await Promise.all(r.bilder)).filter(Boolean);
    if (blobs.length < 10 || raffer !== r) { if (raffer === r) rafferAbbrechen(); return; }
    // Video aus den Einzelbildern: jedes Bild 1/RAFFER_FPS s lang (dauert so lange wie das Video)
    const lw = document.createElement('canvas');
    lw.width = r.w; lw.height = r.h;
    lw.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;pointer-events:none';
    document.body.appendChild(lw);
    const g = lw.getContext('2d');
    const stream = lw.captureStream(RAFFER_FPS);
    const a = aufnehmen(stream, RAFFER_FPS);
    const gesamt = RAFFER_S * 1000;
    const t0 = performance.now();
    let zuletzt = -1;
    await new Promise((ok) => {
      const schritt = async () => {
        if (raffer !== r) { ok(); return; }
        const t = performance.now() - t0;
        const i = Math.min(blobs.length - 1, Math.floor((t / gesamt) * blobs.length));
        if (i !== zuletzt) {
          zuletzt = i;
          try {
            const bild = await createImageBitmap(blobs[i]);
            g.drawImage(bild, 0, 0, r.w, r.h);
            bild.close?.();
            stempel(g, r.w, r.h);
          } catch { /* Bild fehlt */ }
        }
        if (t >= gesamt + 200) { ok(); return; }
        setTimeout(schritt, 1000 / (RAFFER_FPS * 2));
      };
      schritt();
    });
    try { a.rec.stop(); } catch { /* schon zu */ }
    const blob = await a.fertigP;
    lw.remove();
    if (raffer !== r) return;
    raffer = null;
    zeigeKnopf();
    if (blob.size > 0) bereit(blob, 'tag'); else zeigeSchild();
  }

  // ------------------------------------------------------------------ Knöpfe und Schild
  let knopfClip = null, knopfTag = null;
  function zeigeKnopf() {
    if (knopfClip) {
      const rest = clip ? Math.max(0, Math.ceil((clip.ende - performance.now()) / 1000)) : 0;
      knopfClip.textContent = clip ? (clip.stoppGewuenscht ? 'Speichert …' : `Stopp ${rest} s`) : 'Clip';
      knopfClip.classList.toggle('hm-clip-an', !!clip);
      knopfClip.setAttribute('aria-pressed', String(!!clip));
      knopfClip.disabled = !clip && raffer?.phase === 'baut';
    }
    if (knopfTag) {
      knopfTag.textContent = raffer ? 'Tag läuft' : 'Tag';
      knopfTag.classList.toggle('hm-clip-an', !!raffer);
      knopfTag.setAttribute('aria-pressed', String(!!raffer));
      knopfTag.disabled = !!clip || !!st()?.winter;
    }
  }
  const schmal = () => innerWidth < 600;
  function zeigeSchild() {
    const r = raffer;
    let text = '';
    if (r?.phase === 'wartet') text = schmal() ? 'Zeitraffer ab morgen' : 'Zeitraffer beginnt morgen früh';
    else if (r?.phase === 'laeuft') text = `${schmal() ? 'Tag' : 'Zeitraffer Tag'} ${r.tag} · ${Math.round((r.bilder.length / RAFFER_BILDER) * 100)} %`;
    else if (r?.phase === 'baut') text = 'Zeitraffer wird gebaut …';
    else if (clip) text = 'Clip läuft';
    else if (fertig) text = schmal() ? (fertig.art === 'tag' ? 'Tag' : 'Clip') : fertig.art === 'tag' ? 'Zeitraffer fertig' : 'Clip fertig';
    schild.hidden = !text;
    schildText.textContent = text;
    schild.classList.toggle('fertig', !!fertig && !r && !clip);
    teilenKnopf.hidden = !(fertig && !r && !clip);
    zuKnopf.hidden = !!clip;
  }
  teilenKnopf.addEventListener('click', teilen);
  zuKnopf.addEventListener('click', () => {
    if (raffer) rafferAbbrechen();
    fertig = null;
    zeigeSchild();
  });

  // Knöpfe in die Leiste des Fotomodus (vor "Zurück"), sobald es sie gibt
  (async () => {
    const start = Date.now();
    while (!game.foto?.leiste && Date.now() - start < 30000) await new Promise((r) => setTimeout(r, 100));
    const leiste = game.foto?.leiste;
    if (!leiste || !geht) return;
    const mk = (text, label, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.setAttribute('aria-label', label);
      b.addEventListener('click', fn);
      leiste.insertBefore(b, leiste.lastElementChild);
      return b;
    };
    knopfClip = mk('Clip', `Die nächsten ${CLIP_S} Sekunden als Video aufnehmen`, () => (clip ? clipStopp() : clipStart()));
    knopfTag = mk('Tag', `Einen ganzen Spieltag als Zeitraffer in ${RAFFER_S} Sekunden aufnehmen`, () => (raffer ? rafferAbbrechen() : rafferStart()));
    zeigeKnopf();
  })();

  game.clip = {
    geht,
    typ,
    clip: () => (clip ? (clipStopp(), false) : clipStart()),
    zeitraffer: () => (raffer ? (rafferAbbrechen(), false) : rafferStart()),
    stopp: clipStopp,
    abbrechen: rafferAbbrechen,
    stand: () => ({
      clip: !!clip,
      raffer: raffer ? { phase: raffer.phase, tag: raffer.tag, bilder: raffer.bilder.length } : null,
      fertig: fertig ? { art: fertig.art, groesse: fertig.blob.size, typ: fertig.blob.type, name: fertig.name } : null,
    }),
    // nur für Tests: fertiges Video als Blob (ohne Teilen)
    _blob: () => letzter?.blob ?? null,
    _letzter: () => (letzter ? { art: letzter.art, groesse: letzter.blob.size, typ: letzter.blob.type, name: letzter.name } : null),
  };
}
