// Kamera-Rig: frei dreh- und neigbare Kamera ueber dem Hafen.
// Welt-Koordinaten in Metern: x nach Osten, z nach Sueden (Norden ist -z), y nach oben.
//
// Die Kamera umkreist einen Blickpunkt (target) auf dem Wasser:
//   yaw        Drehung um den Blickpunkt, 0 = Norden oben (frei, kein Einrasten mehr)
//   pitch      Neigung: 90 Grad waere senkrecht von oben, flach bis knapp ueber das Wasser
//   viewWidth  sichtbare Breite in Metern am Blickpunkt (Zoom). Bei der Perspektive ergibt sich
//              daraus der Abstand der Kamera zum Blickpunkt, also wie nah sie am Grund ist.
//
// Projektion: 'perspektive' (Standard, mit Horizont bei flachem Blick) oder 'ortho'
// (orthografisch, nutzt die Pixel-Fassung unter pixel/). rig.camera liefert die aktive Kamera.
//
// Grenzen: Je weiter herausgezoomt, desto steiler muss der Blick sein (sonst sieht man den
// Rand der Landschaft). Die Kamera bleibt immer ueber Wasser und Gelaende (rig.boden).
// Bewegungen: Ziehen wirkt sofort, beim Loslassen laeuft die Bewegung weich aus.
import * as THREE from 'three';

const DEG = Math.PI / 180;
export const PITCH_STANDARD = 50 * DEG;   // Neigung der Startansicht
const PITCH_MAX = 86 * DEG;               // fast senkrecht von oben
const PITCH_MIN_NAH = 9 * DEG;            // ganz hineingezoomt: knapp ueber dem Wasser
const PITCH_MIN_FERN = 32 * DEG;          // ganz herausgezoomt: noch Ueberblick, kein Landschaftsrand
const PITCH_MIN_ORTHO = 20 * DEG;         // Pixel-Fassung (orthografisch)
const STEP = Math.PI / 4;                 // Tasten Q und E drehen um 45 Grad
const FOV = 34;                           // senkrechter Bildwinkel der Perspektive in Grad
const ORTHO_DISTANCE = 600;
const BODEN_ABSTAND = 2.5;                // Meter, die die Kamera mindestens ueber Grund bleibt
const TRAEGHEIT = 4.5;                    // wie schnell eine losgelassene Bewegung auslaeuft (1/s)
// Drehen mit Schwung nur bei einem echten Schubser (W2-14, Welle 1 kamera B3): wer gezielt dreht, will
// dort stehen bleiben, wo er loslaesst. Darueber hoechstens DREH_SCHWUNG_MAX rad/s, also rund 8 Grad Nachlauf.
const DREH_SCHWUNG_AB = 6;                // rad/s
const DREH_SCHWUNG_ANTEIL = 0.15;
const DREH_SCHWUNG_MAX = 0.6;             // rad/s
const SCHWUNG_FENSTER = 100;              // ms, ueber die das Tempo beim Loslassen gemessen wird
// Bauten (Haeuser, Muehle, Dienste, Hafensignal): die Kamera faehrt nicht hinein und nicht hinter eine Wand
// (W2-14, Welle 1 kamera C1). Gruppen der Szene, deren direkte Kinder als Bau zaehlen:
const BAU_GRUPPEN = ['gebaeude', 'services', 'services-besuche', 'services-wirkung', 'hafensignal', 'hafenglocke', 'stufe0'];
// Dazu die gebackenen Dorfhaeuser der Landschaft (render/landschaft/bewuchs.js, Liste in userData.liste) und die
// Muehlenfluegel.
const DORF_NETZE = new Set(['dorf-waende', 'dorf-daecher', 'dorf-spitzen']);
const EINZELN = new Set(['muehle-fluegel']);
const BAU_NAH = 160;                      // Meter Kameraabstand, ab dem Bauten zaehlen (weiter weg reicht das Gelaende)
const BAU_NEU_MS = 1500;                  // so oft wird die Liste der Bauten neu gelesen (Ausbau, Stufe)

export class CameraRig {
  constructor({ bounds, minWidth = 15, maxWidth = 420 }) {
    this.perspektive = new THREE.PerspectiveCamera(FOV, 1, 1, 4000);
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2000);
    this.projektion = 'perspektive';
    this.bounds = bounds;                     // { minX, maxX, minZ, maxZ } in Metern
    this.rand = null;                         // Rand der Landschaft { minX, maxX, ... }, setzt main.js
    this.minWidth = minWidth;                 // kleinster sichtbarer Ausschnitt in Metern (ganz hineingezoomt)
    this.maxWidth = maxWidth;
    this.target = new THREE.Vector3();
    this.viewWidth = maxWidth;
    this.aspect = 1;
    this.screenW = 1;
    this.screenH = 1;
    this.home = { x: 0, z: 0, width: maxWidth };
    this._plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._ray = new THREE.Raycaster();
    this.yaw = 0;
    this.pitch = PITCH_STANDARD;
    this.pitchStandard = PITCH_STANDARD;
    this._yawTarget = null;
    this._pitchTarget = null;
    this._fly = null;
    this._schwung = { yaw: 0, pitch: 0, x: 0, y: 0 };   // Nachlauf nach dem Loslassen
    this._letzt = { yaw: 0, pitch: 0, t: 0 };
    this._proben = [];                        // letzte Dreh- und Neigeschritte { t, art, rad } fuer den Schwung
    this._eingriff = 0;                       // performance.now() der letzten Kamerabewegung des Spielers
    this.szene = null;                        // THREE.Scene fuer die Bauten, setzt core/input.js
    this.ruhig = null;                        // () => true bei "Weniger Bewegung", setzt core/input.js
    this._bauten = null;
    this.nebel = 0;                           // 0..1 aus dem Wetter, setzt core/game.js
    this.boden = null;                        // (x, z) -> Bodenhoehe in Metern, setzt core/game.js
    this.onChange = null;
  }

  // Aktive Kamera fuer renderer.render, project() und Raycaster
  get camera() {
    return this.projektion === 'ortho' ? this.ortho : this.perspektive;
  }

  // 'perspektive' oder 'ortho' (Pixel-Fassung)
  setProjektion(art) {
    this.projektion = art === 'ortho' ? 'ortho' : 'perspektive';
    this._apply();
  }

  // Startansicht als Mittelpunkt und Breite in Metern (einfach) ...
  setHome(x, z, width) {
    this.home = { x, z, width };
  }

  // ... oder als Rechteck auf dem Wasser, das ganz zu sehen sein soll.
  // rect = { minX, maxX, minZ, maxZ } in Metern. Besser fuer Hoch- und Querformat.
  // rect darf auch eine Funktion sein, die das Rechteck erst beim reset() liefert
  // (z. B. damit Bauplaetze, die Module spaeter anlegen, mit ins Bild kommen).
  setHomeRect(rect) {
    this.home = typeof rect === 'function' ? { rectFn: rect } : { rect };
  }

  // Bildschirmraender in CSS-Pixeln, die von Leisten verdeckt sind (oben, unten).
  // Die Startansicht passt das Rechteck in den freien Bereich dazwischen.
  setInsets(top, bottom) {
    this.insets = { top, bottom };
  }

  // Rechter Rand in CSS-Pixeln, den eine Knopfspalte verdeckt (Handy hochkant, ui/input-touch.js).
  // Die Startansicht passt das Rechteck in den freien Bereich links davon.
  setInsetRight(px) {
    this.insetRight = Math.max(0, px || 0);
  }

  // ---- Drehen ----
  // rotateFree: sofort um rad drehen (Ziehen mit Maus oder zwei Fingern). Danach release().
  rotateFree(rad) {
    this.eingriff();
    this._yawTarget = null;
    this._merke('yaw', rad);
    this.yaw += rad;
    this._apply();
  }

  // rotateBy: weich um rad drehen, ausgehend vom naechsten 45-Grad-Schritt (Tasten Q und E)
  rotateBy(rad) {
    this.eingriff();
    this._schwung.yaw = 0;
    const base = this._yawTarget ?? Math.round(this.yaw / STEP) * STEP;
    this._yawTarget = base + rad;
  }

  // Frueher: auf 45 Grad einrasten. Die Kamera dreht jetzt frei, beim Loslassen laeuft sie weich aus.
  snapRotation() {
    this.release();
  }

  // ---- Neigen ----
  // tiltFree: sofort um rad neigen, positiv = steiler (mehr von oben), negativ = flacher
  tiltFree(rad) {
    this.eingriff();
    this._pitchTarget = null;
    this._merke('pitch', rad);
    this.pitch += rad;
    this._apply();
  }

  // tiltBy: weich um rad neigen (Tasten, Knoepfe)
  tiltBy(rad) {
    this.eingriff();
    this._schwung.pitch = 0;
    this._pitchTarget = THREE.MathUtils.clamp((this._pitchTarget ?? this.pitch) + rad, this.pitchMin(), PITCH_MAX);
  }

  // setPitch: Neigung in Grad setzen, weich (Standard) oder sofort
  setPitch(grad, { sofort = false } = {}) {
    const rad = THREE.MathUtils.clamp(grad * DEG, this.pitchMin(), PITCH_MAX);
    if (sofort) { this._pitchTarget = null; this.pitch = rad; this._apply(); } else this._pitchTarget = rad;
  }

  // Weich zurueck: Norden oben und Standardneigung, Ort und Zoom bleiben (Kompass-Knopf)
  ausrichten() {
    this.stop();
    const runde = Math.round(this.yaw / (2 * Math.PI)) * 2 * Math.PI;
    this._yawTarget = runde;
    this._pitchTarget = Math.max(this.pitchStandard, this.pitchMin());
    if (this._istRuhig()) this._zielSofort();
  }

  get pitchGrad() { return this.pitch / DEG; }
  get yawGrad() { return this.yaw / DEG; }

  // Flachste erlaubte Neigung beim aktuellen (oder angegebenen) Zoom
  pitchMin(width = this.viewWidth) {
    if (this.projektion === 'ortho') return PITCH_MIN_ORTHO;   // ohne Horizont: feste Grenze
    const lo = Math.log(this.minWidth), hi = Math.log(this.maxWidth);
    const t = THREE.MathUtils.clamp((Math.log(Math.max(width, 1)) - lo) / (hi - lo), 0, 1);
    return PITCH_MIN_NAH + (PITCH_MIN_FERN - PITCH_MIN_NAH) * Math.pow(t, 1.5);
  }

  // Finger oder Maus losgelassen: Drehen und Neigen laufen mit dem letzten Schwung weich aus
  // Drehen schwingt nur bei einem schnellen Schubser nach (DREH_SCHWUNG_*), Neigen wie bisher.
  release() {
    const jetzt = performance.now();
    if (jetzt - this._letzt.t > 80) { this._schwung.yaw = 0; this._schwung.pitch = 0; this._proben.length = 0; return; }
    const v = this._tempo(jetzt);
    const max = 3;   // rad pro Sekunde
    this._schwung.yaw = Math.abs(v.yaw) < DREH_SCHWUNG_AB ? 0
      : THREE.MathUtils.clamp(v.yaw * DREH_SCHWUNG_ANTEIL, -DREH_SCHWUNG_MAX, DREH_SCHWUNG_MAX);
    this._schwung.pitch = THREE.MathUtils.clamp(v.pitch * 0.5, -max, max);
    if (this._istRuhig()) this._schwung.yaw = this._schwung.pitch = 0;
    this._proben.length = 0;
  }

  // Tempo (rad/s) von Drehen und Neigen ueber die letzten SCHWUNG_FENSTER ms. Frueher je Ereignis gerechnet:
  // zwei Finger melden sich im selben Bild nacheinander, der zweite mit fast 0 ms Abstand, das blies das Tempo auf.
  _tempo(jetzt = performance.now()) {
    const ab = jetzt - SCHWUNG_FENSTER;
    let yaw = 0, pitch = 0, aeltester = null, davor = null;
    for (const p of this._proben) {
      if (p.t < ab) { davor = p; continue; }
      if (p.art === 'yaw') yaw += p.rad; else pitch += p.rad;
      if (!aeltester) aeltester = p;
    }
    if (!aeltester) return { yaw: 0, pitch: 0 };
    // Die Bewegung des aeltesten Schritts im Fenster lief seit dem Schritt davor (sonst ein Bild, 16 ms)
    const beginn = davor ? Math.max(davor.t, ab - SCHWUNG_FENSTER) : aeltester.t - 16;
    const dauer = Math.max(16, jetzt - beginn) / 1000;
    return { yaw: yaw / dauer, pitch: pitch / dauer };
  }

  // Verschieben losgelassen: vx, vy in Bildschirm-Pixeln pro Sekunde (Wischen mit Schwung)
  fling(vx, vy) {
    const max = 2500;
    const v = Math.hypot(vx, vy);
    if (v < 120) return;
    const k = Math.min(1, max / v);
    this._schwung.x = vx * k;
    this._schwung.y = vy * k;
  }

  // Jede Bewegung von aussen (neuer Finger, Klick) haelt den Nachlauf an
  stop() {
    this._schwung.yaw = this._schwung.pitch = this._schwung.x = this._schwung.y = 0;
  }

  _merke(art, rad) {
    const jetzt = performance.now();
    if (jetzt - this._letzt.t > 80) this._proben.length = 0;
    this._proben.push({ t: jetzt, art, rad });
    while (this._proben.length > 1 && this._proben[0].t < jetzt - 2 * SCHWUNG_FENSTER) this._proben.shift();
    this._letzt.t = jetzt;
    this._schwung.yaw = this._schwung.pitch = 0;
  }

  // ---- Eingriff des Spielers ----
  // Jede Kamerabewegung des Spielers (Schieben, Drehen, Neigen, Zoomen zum Finger, Tasten) merkt sich die Zeit.
  // Kamerafahrten (Grosse Ankunft, Nah beim Anlegen, Rueckfahrten) fragen eingriffSeit(t) und enden dann,
  // statt den Spieler zurueckzuziehen (W2-14, Welle 1 kamera B2). Eine laufende flyTo-Fahrt endet sofort.
  eingriff() {
    this._eingriff = performance.now();
    this._fly = null;
  }

  // Hat der Spieler die Kamera seit t (performance.now()) selbst bewegt?
  eingriffSeit(t) {
    return this._eingriff > t;
  }

  // Laufende flyTo-Fahrt anhalten, die Kamera bleibt, wo sie ist
  stopFahrt() {
    this._fly = null;
  }

  // "Weniger Bewegung" (game.ruhig(), W2-03): Fahrten springen sofort ans Ziel
  _istRuhig() {
    try { return typeof this.ruhig === 'function' && !!this.ruhig(); } catch { return false; }
  }

  _breiteErlaubt(breite) {
    return THREE.MathUtils.clamp(breite, this.minWidth, Math.max(this.maxWidth, this._homeWidth || 0));
  }

  // flyTo: Blickpunkt weich zu (x, z) fahren. breite (Meter, optional) zieht den Zoom in derselben
  // Fahrt mit (P69: Zeiger und Stegschilder). Schieben oder Zoomen zum Finger bricht beides ab.
  // Bei "Weniger Bewegung" springt die Kamera ohne Fahrt ans Ziel (W2-14, Welle 1 barriere B1).
  flyTo(x, z, breite) {
    const w = Number.isFinite(breite) ? this._breiteErlaubt(breite) : null;
    this._fly = { x, z, w };
    if (this._istRuhig()) this._zielSofort();
  }

  // Weich zu einer ganzen Ansicht { x, z, w, yaw, pitch } (Werte duerfen fehlen), z. B. zurueck zur Ansicht vor
  // dem Rundflug. yaw nimmt den kuerzeren Weg.
  fahreZu(a) {
    if (!a) return;
    if (Number.isFinite(a.yaw)) {
      let d = (a.yaw - this.yaw) % (2 * Math.PI);
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      this._yawTarget = this.yaw + d;
    }
    if (Number.isFinite(a.pitch)) this._pitchTarget = THREE.MathUtils.clamp(a.pitch, this.pitchMin(a.w ?? this.viewWidth), PITCH_MAX);
    if (Number.isFinite(a.x) && Number.isFinite(a.z)) this.flyTo(a.x, a.z, a.w);
    else if (this._istRuhig()) this._zielSofort();
  }

  // Aktuelle Ansicht zum Merken (fahreZu bringt sie zurueck)
  ansicht() {
    return { x: this.target.x, z: this.target.z, w: this.viewWidth, yaw: this.yaw, pitch: this.pitch };
  }

  // Ansicht sofort setzen, ohne Fahrt und ohne als Eingriff zu zaehlen (Rundflug im Fotomodus). Fehlende Werte bleiben.
  blick({ x, z, w, yaw, pitch } = {}) {
    if (Number.isFinite(x) && Number.isFinite(z)) { this.target.x = x; this.target.z = z; }
    if (Number.isFinite(w)) this.viewWidth = this._breiteErlaubt(w);
    if (Number.isFinite(yaw)) { this.yaw = yaw; this._yawTarget = null; }
    if (Number.isFinite(pitch)) { this.pitch = pitch; this._pitchTarget = null; }
    this._apply();
  }

  // Alle laufenden Ziele (Fahrt, Drehen, Neigen) sofort erreichen
  _zielSofort() {
    if (this._fly) {
      this.target.x = this._fly.x; this.target.z = this._fly.z;
      if (this._fly.w != null) this.viewWidth = this._fly.w;
      this._fly = null;
    }
    if (this._yawTarget !== null) { this.yaw = this._yawTarget; this._yawTarget = null; }
    if (this._pitchTarget !== null) { this.pitch = this._pitchTarget; this._pitchTarget = null; }
    this._apply();
  }

  // Jedes Bild aus der Spielschleife, dt in Sekunden (laeuft auch in der Pause)
  update(dt) {
    const k = 1 - Math.exp(-dt * 10);
    let changed = false;
    if (this._yawTarget !== null) {
      const d = this._yawTarget - this.yaw;
      if (Math.abs(d) < 0.001) { this.yaw = this._yawTarget; this._yawTarget = null; }
      else this.yaw += d * k;
      changed = true;
    }
    if (this._pitchTarget !== null) {
      const d = this._pitchTarget - this.pitch;
      if (Math.abs(d) < 0.001) { this.pitch = this._pitchTarget; this._pitchTarget = null; }
      else this.pitch += d * k;
      changed = true;
    }
    if (this._fly) {
      const dx = this._fly.x - this.target.x;
      const dz = this._fly.z - this.target.z;
      const f = this._fly;
      const dw = f.w != null ? f.w - this.viewWidth : 0;
      // Steht der Blickpunkt am Rand fest (rig.rand klemmt ihn jedes Bild zurück), endet die Fahrt dort
      const fest = k > 0 && f.px === this.target.x && f.pz === this.target.z;
      if (k > 0) { f.px = this.target.x; f.pz = this.target.z; }
      if ((Math.hypot(dx, dz) < 0.05 || fest) && Math.abs(dw) < 0.05) {
        this.target.x = f.x; this.target.z = f.z;
        if (f.w != null) this.viewWidth = f.w;
        this._fly = null;
      } else { this.target.x += dx * k; this.target.z += dz * k; if (f.w != null) this.viewWidth += dw * k; }
      changed = true;
    }
    const s = this._schwung;
    const abkling = Math.exp(-dt * TRAEGHEIT);
    if (s.yaw || s.pitch) {
      this.yaw += s.yaw * dt;
      this.pitch += s.pitch * dt;
      s.yaw *= abkling; s.pitch *= abkling;
      if (Math.abs(s.yaw) < 0.01) s.yaw = 0;
      if (Math.abs(s.pitch) < 0.01) s.pitch = 0;
      changed = true;
    }
    if (s.x || s.y) {
      this._pan(s.x * dt, s.y * dt);
      s.x *= abkling; s.y *= abkling;
      if (Math.hypot(s.x, s.y) < 15) s.x = s.y = 0;
      changed = true;
    }
    if (changed) this._apply();
  }

  // Startansicht: Drehung 0, Standardneigung, Rechteck passend in den freien Bereich
  reset() {
    this._yawTarget = null;
    this._pitchTarget = null;
    this._fly = null;
    this.stop();
    this.yaw = 0;
    this.pitch = this.pitchStandard;
    const h = this.home;
    if (this.insetsFn) {
      try { const [top, bottom] = this.insetsFn(); this.insets = { top, bottom }; } catch (err) { /* alte Werte behalten */ }
    }
    const ins = this.insets || { top: 0, bottom: 0 };
    let rect = h.rect;
    if (h.rectFn) {
      try { rect = h.rectFn(); } catch (err) { console.warn('Startansicht nicht berechenbar', err); }
    }
    if (!rect) {
      this.target.set(h.x, 0, h.z);
      this.viewWidth = h.width;
      this._homeWidth = this.viewWidth;
      this._apply();
      const shift = (ins.top - ins.bottom) / 2;
      if (shift) this.panBy(0, shift);
      this._merkeStart();
      return;
    }
    this._passeEin(rect, {
      left: this.insetLeft || 0,   // Schilderspalte links (Handy quer), setzt main.js
      right: Math.max((this.insetLeft || 0) + 1, this.screenW - (this.insetRight || 0)),
      top: ins.top,
      bottom: Math.max(ins.top + 1, this.screenH - ins.bottom),
    });
    this._merkeStart();
  }

  _merkeStart() {
    this._start = { x: this.target.x, z: this.target.z, w: this.viewWidth, sw: this.screenW, sh: this.screenH };
  }

  // Steht die Kamera noch genau in der letzten Startansicht (niemand hat sie seit reset() bewegt)?
  // main.js passt dann neu ein, wenn sich die Stege aendern (W2-13).
  istStart() {
    const s = this._start;
    if (!s || this._fly || this._yawTarget !== null || this._pitchTarget !== null) return false;
    if (s.sw !== this.screenW || s.sh !== this.screenH) return false;
    return Math.abs(this.yaw) < 1e-3 && Math.abs(this.pitch - this.pitchStandard) < 0.02
      && Math.hypot(this.target.x - s.x, this.target.z - s.z) < 0.5 && Math.abs(this.viewWidth - s.w) < 0.5;
  }

  // Rechteck (Weltmeter, y = 0) so einpassen, dass es ganz im Bildschirmbereich frei liegt.
  // Ist im Hochformat mehr Hoehe frei als noetig, liegt das Rechteck unten (Ufer unten,
  // darueber Wasser), damit nicht der halbe Bildschirm Land zeigt.
  _passeEin(r, frei) {
    const ecken = [[r.minX, r.minZ], [r.maxX, r.minZ], [r.minX, r.maxZ], [r.maxX, r.maxZ]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const availW = frei.right - frei.left;
    const availH = frei.bottom - frei.top;
    const maxW = this.maxWidth * 1.6;   // Handy quer: der ganze Hafen darf weiter heraus als maxWidth
    // Startwert wie bei der orthografischen Sicht
    const sinP = Math.sin(this.pitch);
    this.viewWidth = THREE.MathUtils.clamp(Math.max((r.maxX - r.minX) * this.screenW / availW, (r.maxZ - r.minZ) * sinP * this.screenW / availH), this.minWidth, maxW);
    this.target.set((r.minX + r.maxX) / 2, 0, (r.minZ + r.maxZ) / 2);
    const _v = new THREE.Vector3();
    for (let i = 0; i < 24; i++) {
      this._apply();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const e of ecken) {
        _v.copy(e).project(this.camera);
        const sx = (_v.x + 1) / 2 * this.screenW, sy = (1 - _v.y) / 2 * this.screenH;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      const s = Math.max((x1 - x0) / availW, (y1 - y0) / availH);
      // Bildmitte des Rechtecks auf die Mitte des freien Bereichs (bzw. unten anlegen)
      const zielX = (frei.left + frei.right) / 2;
      const rectH = (y1 - y0) / s;
      // Handy quer: mittig, unten anlegen wuerde den Hafen unter die Schilder oben schieben
      const unten = rectH < availH - 1 && !this.handyQuer;
      const zielY = unten ? frei.bottom - rectH / 2 : (frei.top + frei.bottom) / 2;
      const a = this.screenToWorld((x0 + x1) / 2, (y0 + y1) / 2);
      const b = this.screenToWorld(this.screenW / 2 + (zielX - this.screenW / 2) * s, this.screenH / 2 + (zielY - this.screenH / 2) * s);
      const c = this.screenToWorld(this.screenW / 2, this.screenH / 2);
      this.viewWidth = THREE.MathUtils.clamp(this.viewWidth * s, this.minWidth, maxW);
      if (a && b && c) {
        this.target.x += a.x - this.target.x - (b.x - c.x);
        this.target.z += a.z - this.target.z - (b.z - c.z);
      }
      if (Math.abs(s - 1) < 1e-6 && i > 1) break;   // ganz auskonvergieren, sonst springt das Ergebnis je nach Abbruchschritt
    }
    this._homeWidth = this.viewWidth;
    this._apply();
  }

  // Handy im Querformat: wenig Hoehe (unter 500 CSS-Pixel), Schilderspalte links.
  // Startansicht dort enger um den Hafen (main.js startRect, polstern).
  get handyQuer() {
    return this.screenW > this.screenH && this.screenH < 500;
  }

  resize(width, height) {
    this.screenW = Math.max(1, width);
    this.screenH = Math.max(1, height);
    this.aspect = this.screenW / this.screenH;
    this._apply();
  }

  // Bildschirmpunkt (CSS-Pixel) auf die Wasserflaeche y = 0 projizieren.
  // Liefert null, wenn der Punkt ueber dem Horizont liegt (Himmel).
  screenToWorld(sx, sy, out = new THREE.Vector3()) {
    const ndc = new THREE.Vector2((sx / this.screenW) * 2 - 1, -(sy / this.screenH) * 2 + 1);
    this._ray.setFromCamera(ndc, this.camera);
    return this._ray.ray.intersectPlane(this._plane, out);
  }

  // Um einen Bildschirmpunkt zoomen. factor > 1 zoomt hinein.
  zoomAt(factor, sx = this.screenW / 2, sy = this.screenH / 2) {
    // Zoomen zum Finger oder Mauszeiger verschiebt den Blickpunkt: eine laufende Fahrt (flyTo) bricht
    // ab wie beim Schieben. Drehen und Neigen lassen den Blickpunkt stehen, dort laeuft sie weiter.
    if (sx !== this.screenW / 2 || sy !== this.screenH / 2) this.eingriff();
    let before = this.screenToWorld(sx, sy);
    if (!before) { sx = this.screenW / 2; sy = this.screenH / 2; before = this.screenToWorld(sx, sy); }
    this.viewWidth = THREE.MathUtils.clamp(this.viewWidth / factor, this.minWidth, Math.max(this.maxWidth, this._homeWidth || 0));
    this._apply();   // beim Herauszoomen wird die Kamera dabei steiler, wenn sie sonst zu flach waere
    const after = this.screenToWorld(sx, sy);
    if (before && after) {
      this.target.x += before.x - after.x;
      this.target.z += before.z - after.z;
    }
    this._apply();
  }

  // Um Bildschirm-Pixel verschieben (Finger zieht die Karte mit).
  panBy(dx, dy) {
    // Wer selbst schiebt, bricht eine laufende Kamerafahrt (flyTo) ab, sonst zieht sie das Bild zurück
    this.eingriff();
    this._schwung.x = this._schwung.y = 0;
    this._pan(dx, dy);
  }

  _pan(dx, dy) {
    // Bezugspunkt ist der Blickpunkt (Bildmitte): so bleibt das Tempo auch bei flachem Blick,
    // wo Punkte am Horizont sonst unendlich weit weg waeren, gleichmaessig.
    const cx = this.screenW / 2, cy = this.screenH / 2;
    const a = this.screenToWorld(cx, cy);
    let b = this.screenToWorld(cx + dx, cy + dy);
    if (!a) return;
    if (!b) {
      // Ziel ueber dem Horizont: in der Bodenebene mit dem Massstab der Bildmitte rechnen
      const m = this._meterProPixel();
      const f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));   // nach oben im Bild
      const r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));    // nach rechts im Bild
      b = a.clone().addScaledVector(r, dx * m).addScaledVector(f, -dy * m / Math.max(0.2, Math.sin(this.pitch)));
    }
    this.target.x -= b.x - a.x;
    this.target.z -= b.z - a.z;
    this._apply();
  }

  _meterProPixel() {
    return this.viewWidth / this.screenW;
  }

  _clamp() {
    const b = this.bounds;
    this.target.x = THREE.MathUtils.clamp(this.target.x, b.minX, b.maxX);
    this.target.z = THREE.MathUtils.clamp(this.target.z, b.minZ, b.maxZ);
    // Rand der Landschaft (rig.rand, Weltmeter): seitlich nie ins Bild. Nach Norden und Sueden
    // laeuft die Landschaft in Wasser bzw. Land aus und verschwindet im Dunst.
    const r = this.rand;
    if (r) {
      const m = this.viewWidth * 0.55;
      const lo = r.minX + m, hi = r.maxX - m;
      this.target.x = lo <= hi ? THREE.MathUtils.clamp(this.target.x, lo, hi) : (r.minX + r.maxX) / 2;
    }
    this.pitch = Math.min(PITCH_MAX, Math.max(this.pitch, this.pitchMin()));
  }

  // Abstand der perspektivischen Kamera zum Blickpunkt, damit viewWidth am Blickpunkt passt
  get distance() {
    const tan = Math.tan(FOV * DEG / 2);
    return (this.viewWidth / 2) / (tan * this.aspect);
  }

  // Dunst zum Horizont (core/game.js setzt scene.fog danach): erst weit hinter dem Blickpunkt,
  // von oben nicht zu sehen. rig.nebel (0..1, Wetter) zieht ihn naeher heran.
  get dunst() {
    const d = this.distance, n = Math.min(1, Math.max(0, this.nebel || 0));
    return { nah: Math.max(d * 1.5, 380) * (1 - 0.65 * n), fern: Math.max(d * 3.2, 1100) * (1 - 0.55 * n) };
  }

  // Richtung vom Blickpunkt zur Kamera
  _richtung(out = new THREE.Vector3()) {
    return out.set(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );
  }

  // Bleibt die Sichtlinie vom Blickpunkt zur Kamera ueber dem Gelaende? Sonst steiler.
  // Ab W2-14 zaehlen nah auch Bauten (_bauHoehe): die Kamera steht nie in einem Haus und schaut nicht durch eine Wand.
  _ueberGrund(dist) {
    const bauten = dist < BAU_NAH ? this._bautenListe() : null;
    if (typeof this.boden !== 'function' && !bauten?.length) return;
    const dir = this._richtung();
    const rand = Math.max(0.5, dist * 0.12) + 0.5;   // nahe Ebene der Kamera plus etwas Luft
    for (let n = 0; n < 40; n++) {
      let frei = true;
      for (const t of [0.15, 0.3, 0.5, 0.7, 0.85, 1]) {
        const x = this.target.x + dir.x * dist * t;
        const z = this.target.z + dir.z * dist * t;
        let h = 0;
        try { h = typeof this.boden === 'function' ? this.boden(x, z) || 0 : 0; } catch { h = 0; }
        // Bauten erst ab der Haelfte zur Kamera: ein Haus am Blickpunkt selbst darf man von der Seite ansehen
        const b = bauten?.length && t >= 0.5 ? this._bauHoehe(bauten, x, z, t > 0.8 ? rand : 0.3) : 0;
        if (dir.y * dist * t < Math.max(0, h) + BODEN_ABSTAND * t || (b > 0 && dir.y * dist * t < b + 0.5)) { frei = false; break; }
      }
      if (frei || this.pitch >= PITCH_MAX) return;
      this.pitch = Math.min(PITCH_MAX, this.pitch + 2 * DEG);
      this._richtung(dir);
    }
  }

  // Hoechste Oberkante eines Baus an (x, z), rand Meter um den Grundriss mitgezaehlt; 0 = kein Bau
  _bauHoehe(liste, x, z, rand) {
    let h = 0;
    for (const b of liste) {
      if (x < b.minX - rand || x > b.maxX + rand || z < b.minZ - rand || z > b.maxZ + rand) continue;
      if (b.maxY > h) h = b.maxY;
    }
    return h;
  }

  // Hüllquader der sichtbaren Bauten (BAU_GRUPPEN), hoechstens alle BAU_NEU_MS neu gelesen (rund 2 ms).
  _bautenListe() {
    const s = this.szene;
    if (!s?.children) return null;
    const jetzt = performance.now();
    if (this._bauten && jetzt - this._bauten.t < BAU_NEU_MS) return this._bauten.liste;
    const liste = [];
    const box = new THREE.Box3();
    for (const name of BAU_GRUPPEN) {
      const g = s.children.find((c) => c.name === name);
      if (!g || !g.visible) continue;
      // Je Netz (nicht je Bau): ein Faehranleger mit langem Steg und Haus bleibt so ein Haus, kein 80-m-Klotz
      g.traverseVisible((o) => {
        if (!o.isMesh || o.isInstancedMesh || !o.geometry) return;
        box.setFromObject(o);
        if (box.isEmpty()) return;
        const hoch = box.max.y - Math.max(0, box.min.y);
        const sx = box.max.x - box.min.x, sz = box.max.z - box.min.z;
        if (hoch < 2.5 || sx > 60 || sz > 60) return;   // flache Teile (Wege, Plaetze) und ganze Flaechen nicht
        liste.push({ minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z, maxY: box.max.y });
      });
    }
    const land = s.children.find((c) => c.name === 'landschaft');
    if (land?.visible) {
      land.traverseVisible((o) => {
        if (EINZELN.has(o.name)) {
          box.setFromObject(o);
          if (!box.isEmpty()) liste.push({ minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z, maxY: box.max.y });
          return;
        }
        if (!o.isMesh || !DORF_NETZE.has(o.name) || !Array.isArray(o.userData?.liste)) return;
        for (const it of o.userData.liste) {
          // Einheitskoerper ab y, um rot gedreht: Huellrechteck des gedrehten Grundrisses
          const sx = it.sx ?? it.s ?? 1, sy = it.sy ?? it.s ?? 1, sz = it.sz ?? it.s ?? 1;
          const c = Math.abs(Math.cos(it.rot || 0)), n = Math.abs(Math.sin(it.rot || 0));
          const hx = (c * sx + n * sz) / 2, hz = (n * sx + c * sz) / 2;
          if (!Number.isFinite(it.x + it.y + it.z + hx + hz + sy)) continue;
          liste.push({ minX: it.x - hx, maxX: it.x + hx, minZ: it.z - hz, maxZ: it.z + hz, maxY: it.y + sy });
        }
      });
    }
    this._bauten = { t: jetzt, liste };
    return liste;
  }

  _apply() {
    this._clamp();
    const w = this.viewWidth;
    const halfW = w / 2;
    const halfH = halfW / this.aspect;
    if (this.projektion === 'ortho') {
      const cam = this.ortho;
      cam.left = -halfW; cam.right = halfW; cam.top = halfH; cam.bottom = -halfH;
      cam.position.copy(this.target).addScaledVector(this._richtung(), ORTHO_DISTANCE);
      cam.lookAt(this.target);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();   // sonst rechnen screenToWorld und panBy bis zum naechsten Bild mit der alten Lage
    } else {
      const cam = this.perspektive;
      const dist = this.distance;
      this._ueberGrund(dist);
      cam.fov = FOV;
      cam.aspect = this.aspect;
      // Nahe Ebene so weit weg wie moeglich (bessere Tiefengenauigkeit), ferne bis zum Horizont
      cam.near = Math.max(0.5, dist * 0.12);
      // Hinter dem Ende des Dunsts ist alles Himmelfarbe: dort muss nichts mehr gezeichnet werden
      cam.far = this.dunst.fern * 1.02;
      cam.position.copy(this.target).addScaledVector(this._richtung(), dist);
      // Steilufer, Duenen: reicht auch die steilste Neigung nicht, hebt sich die Kamera selbst an
      if (typeof this.boden === 'function') {
        let h = 0;
        try { h = this.boden(cam.position.x, cam.position.z) || 0; } catch { h = 0; }
        if (cam.position.y < h + BODEN_ABSTAND) cam.position.y = h + BODEN_ABSTAND;
      }
      // Bau unter der Kamera (auch die steilste Neigung reichte nicht): ueber das Dach heben
      const bauten = dist < BAU_NAH ? this._bauten?.liste : null;
      if (bauten?.length) {
        const b = this._bauHoehe(bauten, cam.position.x, cam.position.z, cam.near + 0.5);
        if (b > 0 && cam.position.y < b + cam.near + 0.5) cam.position.y = b + cam.near + 0.5;
      }
      cam.lookAt(this.target);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
    }
    if (this.onChange) this.onChange();
  }
}
