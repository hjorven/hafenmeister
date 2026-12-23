// Anlegen, das sich gut anfühlt (Paket P96, docs/anlegen.md, Punkte V05 bis V11 aus docs/verbesserungen.md).
//
// Was der Spieler im Moment des Anlegens sieht und hört (Bewegung des Boots selbst in render/boat-anim.js):
//   Gischt    beim kräftigen Abbremsen vor dem Platz spritzt Wasser am Bug (V07)
//   Kontakt   'boat:kontakt': Wasser schwappt zwischen Rumpf und Steg (Ring, Tropfen), dumpfer Fenderstoß (V05)
//   Leinen    'boat:leine-straff': eine lose Leine kommt beim Dichtholen aus dem Wasser und tropft (V07)
//   Passt!    hat der Spieler ein Boot in eine Box gelegt, in die es auf wenige Zentimeter passt: eigener Klang
//             und Schild "Passt! 20 cm je Seite", in der letzten freien Box "Passt! Letzte Box" (V10)
//   Nah       Einstellung "Nah beim Anlegen" (Aus, Große Schiffe, Alle): die Kamera fährt kurz heran, wenn ein
//             Boot im Bild gleich festmacht, und danach zurück. Nur wenn der Spieler nichts tut (V11)
// Die kurze Ruhe von 0,1 s vor Münze und Klang (V06) macht boat-anim.js (RuheTask).
//
// Alle Effekte nur für Boote im Bild, Teilchen in echter Zeit (Pause hält sie an). Bei "Weniger Bewegung"
// weniger Teilchen und keine Kamerafahrt. Das Tempo ändert sich nie von selbst.
// Schnittstelle: game.anlegenGefuehl = { passt(id), nah: { laeuft, lage() }, teilchen() } (für Tests).

// Höchstens so viel Luft (Box breiter als das Boot, beide Seiten zusammen), damit es "Passt!" heißt. Gemessen
// 14.12.2026: Stufe 3 und 5 haben bei 51 Boxen-Anlegern 6 unter 50 cm, der knappste 40 cm (Fender je Seite 20 cm).
export const PASST_CM = 50;
export const NAH_RUHE_S = 4;            // so lange nichts angefasst, bevor die Kamera von selbst fährt
export const NAH_ABSTAND_S = 40;        // höchstens eine Kamerafahrt je so viele Sekunden
export const NAH_HIN_S = 1.4;           // weich hin
export const NAH_NACH_S = 1.6;          // nach dem Festmachen noch so lange zusehen
export const NAH_MAX_S = 10;            // ab dem Kontakt mit dem Steg spätestens dann zurück (Leinen dauern bei L/XL rund 3,5 s)
export const NAH_ANFAHRT_MAX_S = 30;    // Sicherung, falls ein Boot den Steg nie berührt
export const NAH_RUECK_S = 1.3;         // weich zurück
const GROSS = new Set(['XL', 'XXL']);

/**
 * Passt das Boot auf wenige Zentimeter in die Box? Liefert den Platz in cm (0 bis PASST_CM) oder null.
 * berth: { kind, width } in m, info: { beam } in m. Nur Boxen und Fingerstege, nur wenn es wirklich passt.
 */
export function passtKnapp(berth, info) {
  if (!berth || !info || (berth.kind !== 'box' && berth.kind !== 'finger')) return null;
  const luft = Number(berth.width) - Number(info.beam);
  if (!Number.isFinite(luft) || luft < 0) return null;
  const cm = Math.round(luft * 100);
  return cm <= PASST_CM ? cm : null;
}

/** Soll die Kamera für dieses Boot heranfahren? wahl: 'aus' | 'gross' | 'alle'. */
export function nahFuer(wahl, size) {
  if (wahl === 'alle') return true;
  if (wahl === 'gross') return GROSS.has(size);
  return false;
}

/**
 * Soll die Nah-Fahrt jetzt zurückfahren? Zeiten in Sekunden seit Start der Fahrt (s), seit dem Kontakt mit dem
 * Steg (kontaktS, null = noch keiner) und seit dem Festmachen (festS, null = noch nicht fest).
 * Die Höchstdauer zählt ab dem Kontakt (W2-14, Welle 1 anlegen B4): langsame L-Boote liegen sonst bei der
 * Rückfahrt noch nicht fest.
 */
export function nahZurueck({ s, kontaktS = null, festS = null }) {
  if (festS != null) return festS > NAH_NACH_S;
  if (kontaktS != null) return kontaktS > NAH_MAX_S;
  return s > NAH_ANFAHRT_MAX_S;
}

/** Darf die Kamera jetzt von selbst heranfahren? null = ja, sonst der Grund. */
export function nahGrund(l) {
  if (l.wahl === 'aus') return 'einstellung';
  if (l.ruhig) return 'weniger-bewegung';
  if (l.versteckt) return 'versteckt';
  if (l.pause) return 'pause';
  if (l.tempo > 1) return 'tempo';
  if (l.gedrueckt) return 'beruehrt';
  if (!(l.ruhe >= NAH_RUHE_S)) return 'beschaeftigt';
  if (l.bauen || l.karte || l.foto || l.einstieg || l.gewaehlt || l.schauen) return 'oberflaeche';
  if (l.fliegt || l.ankunft) return 'fliegt';
  if (l.seitLetzter != null && l.seitLetzter < NAH_ABSTAND_S) return 'abstand';
  return null;
}

const glatt = (u) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };

export function init(game) {
  const { THREE } = game;
  if (!THREE || !game.scene || typeof document === 'undefined') return;
  const ruhig = () => document.body.classList.contains('hm-ruhig');
  const imBild = (x, z, r = 4) => game.boatAnim?.imBild?.(x, z, r) !== false;
  const sfx = (name, opts) => { try { game.audio?.sfx?.(name, opts); } catch { /* ohne Ton weiter */ } };
  const cam = () => game.camera;
  // Links/rechts und Nähe für den Klang: { pan, nah } oder null, wenn außerhalb des Bilds
  const _p = new THREE.Vector3();
  function lageImBild(x, z) {
    const c = cam()?.camera;
    if (!c) return null;
    _p.set(x, 0, z).project(c);
    if (Math.abs(_p.x) > 1.05 || Math.abs(_p.y) > 1.05 || _p.z > 1) return null;
    const w = cam().viewWidth || 100;
    return { pan: Math.max(-1, Math.min(1, _p.x)) * 0.7, nah: Math.max(0, Math.min(1, 1 - w / 400)) };
  }
  const wasserY = () => (game.landscape?.pegel ?? 0) + 0.04;

  // ------------------------------------------------------------------ Teilchen (Gischt, Tropfen)
  // Pixelige weiße Punkte mit eigener Deckkraft (Farbe mit vier Werten), ein Zeichenaufruf für alle.
  const N = game.boatAnim && matchMedia?.('(pointer: coarse)').matches ? 160 : 280;
  const pos = new Float32Array(N * 3);
  const farbe = new Float32Array(N * 4);
  const vel = new Float32Array(N * 3);
  const leben = new Float32Array(N);       // Restzeit in s, 0 = frei
  const dauer = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(farbe, 4));
  const mat = new THREE.PointsMaterial({ size: N < 200 ? 3 : 4, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false });
  const punkte = new THREE.Points(geo, mat);
  punkte.name = 'anlegen-gischt';
  punkte.frustumCulled = false;
  punkte.renderOrder = 4;
  game.scene.add(punkte);
  let naechster = 0;
  let aktiv = 0;
  let naechsterSpritzer = false;     // neue Tropfen seit dem letzten Bild: Puffer neu hochladen
  function spritzer(x, y, z, vx, vy, vz, t = 0.7) {
    // freien Platz suchen, sonst den ältesten überschreiben (Ring)
    let i = naechster;
    for (let n = 0; n < N; n++) { const j = (naechster + n) % N; if (leben[j] <= 0) { i = j; break; } }
    naechster = (i + 1) % N;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    leben[i] = dauer[i] = t;
    naechsterSpritzer = true;
  }
  // Zufall nur fürs Bild (keine Spielregel)
  const zz = (a, b) => a + Math.random() * (b - a);

  // ------------------------------------------------------------------ Wasserringe (Schwappen)
  const ringGeo = new THREE.RingGeometry(0.72, 1, 28).rotateX(-Math.PI / 2);
  const ringe = [];
  function ring(x, z, r, { heading = 0, laenglich = 1, staerke = 1 } = {}) {
    let e = ringe.find((q) => q.t >= q.dauer);
    if (!e) {
      if (ringe.length >= 10) return;
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false }));
      m.name = 'anlegen-ring';
      m.renderOrder = 3;
      game.scene.add(m);
      e = { m };
      ringe.push(e);
    }
    Object.assign(e, { t: 0, dauer: 1.1, r, laenglich, staerke });
    e.m.position.set(x, wasserY(), z);
    e.m.rotation.y = heading;
    e.m.visible = true;
  }

  // ------------------------------------------------------------------ Gischt am Bug beim Abbremsen (V07)
  const vorher = new WeakMap();        // Boot -> letzte Fahrt (m/s)
  const _cooldown = new WeakMap();
  function bugGischt(b, dtSpiel, dtEcht) {
    if (b.state !== 'docking' || b.model?.visible === false || b.reverse) { vorher.set(b, b.speed); return; }
    const v0 = vorher.get(b) ?? b.speed;
    vorher.set(b, b.speed);
    if (!(dtSpiel > 0)) return;
    const brems = (v0 - b.speed) / dtSpiel;           // m/s² Verzögerung
    if (brems < 0.18 || b.speed < 0.35) return;
    const L = b.info.length, B = b.info.beam;
    if (!imBild(b.x, b.z, L)) return;
    // so viele Tropfen je echter Sekunde, wie stark gebremst wird; große Schiffe mehr, Ruderboote kaum
    const groesse = { S: 0.6, M: 1, L: 1.4, XL: 2.2, XXL: 3 }[b.info.size] ?? 1;
    const rate = Math.min(90, brems * 70 * groesse * (ruhig() ? 0.4 : 1));
    let n = rate * dtEcht + (_cooldown.get(b) ?? 0);
    const ganz = Math.floor(n);
    _cooldown.set(b, n - ganz);
    const ch = Math.cos(b.heading), sh = Math.sin(b.heading);
    const bug = L * 0.47;
    const y = wasserY();
    for (let k = 0; k < ganz; k++) {
      const s = k % 2 ? 1 : -1;            // abwechselnd Backbord und Steuerbord
      const quer = B * 0.35 * s;
      const x = b.x + ch * bug + sh * quer, z = b.z - sh * bug + ch * quer;
      const aus = zz(0.6, 1.4) * s, vor = zz(0.3, 0.9) * Math.min(2, b.speed);
      spritzer(x, y + 0.1, z, ch * vor + sh * aus, zz(1.4, 2.6) * Math.min(1.6, 0.6 + groesse * 0.3), -sh * vor + ch * aus, zz(0.5, 0.9));
    }
  }

  // ------------------------------------------------------------------ Kontakt mit dem Steg (V05)
  let letzterStoss = -1e9;
  game.on('boat:kontakt', (d) => {
    const b = d?.boat;
    if (fahrt && b && b === fahrt.b && fahrt.kontaktSeit == null) fahrt.kontaktSeit = performance.now();
    if (!b || !Number.isFinite(d.x) || b.model?.visible === false) return;
    const L = b.info.length, B = b.info.beam;
    if (!imBild(b.x, b.z, L)) return;
    const ch = Math.cos(b.heading), sh = Math.sin(b.heading);
    const box = d.art === 'box' || d.art === 'finger';
    // Stelle, an der das Wasser zwischen Rumpf und Steg gedrückt wird: Bug (Box) oder Bordwand (längsseits)
    let x, z, r, laenglich;
    if (box) { x = b.x + ch * L * 0.5; z = b.z - sh * L * 0.5; r = B * 0.7; laenglich = 1.4; }
    else { const s = d.side || 1; x = b.x + sh * s * B * 0.55; z = b.z + ch * s * B * 0.55; r = Math.max(1, L * 0.35); laenglich = 2.2; }
    const st = Math.min(1.6, 0.5 + B / 4);
    ring(x, z, r, { heading: b.heading, laenglich, staerke: st });
    const zahl = Math.round((ruhig() ? 5 : 16) * Math.min(2.5, 0.7 + B / 3));
    for (let k = 0; k < zahl; k++) {
      const a = zz(0, Math.PI * 2);
      spritzer(x + Math.cos(a) * r * 0.4, wasserY() + 0.05, z + Math.sin(a) * r * 0.4,
        Math.cos(a) * zz(0.3, 0.9), zz(1.0, 2.0), Math.sin(a) * zz(0.3, 0.9), zz(0.45, 0.8));
    }
    // Fenderstoß: dumpf, Wasser schwappt, Leine knarzt. Höchstens alle 0,6 s, laut nach Nähe.
    const jetzt = performance.now();
    const l = lageImBild(b.x, b.z);
    if (l && jetzt - letzterStoss > 600 && !(game.speed > 3)) {
      letzterStoss = jetzt;
      sfx('anlegen', { pan: l.pan, volume: (0.3 + 0.55 * l.nah) * Math.min(1.3, 0.6 + B / 5) });
    }
  });

  // ------------------------------------------------------------------ Leine kommt aus dem Wasser (V07)
  game.on('boat:leine-straff', (d) => {
    if (!Number.isFinite(d?.lx) || !imBild(d.lx, d.lz, 2)) return;
    const n = ruhig() ? 2 : 5;
    for (let k = 0; k < n; k++) spritzer(d.lx + zz(-0.4, 0.4), wasserY() + 0.15, d.lz + zz(-0.4, 0.4), zz(-0.2, 0.2), zz(0.4, 1.1), zz(-0.2, 0.2), zz(0.35, 0.6));
    ring(d.lx, d.lz, 0.6, { staerke: 0.5 });
  });

  // ------------------------------------------------------------------ "Passt!" (V10)
  const passtMerk = new Map();   // Boot-id -> cm (für Tests)
  const vonHand = new Set();     // Boote, die der Spieler selbst in die Box gelegt hat (Ziehen, Ring, Umlegen)
  game.on('sim:moored', (e) => { if (e?.boatId != null) { if (e.hand) vonHand.add(e.boatId); else vonHand.delete(e.boatId); } });
  game.on('sim:departed', (e) => vonHand.delete(e?.boatId));
  game.on('sim:relocated', (e) => { if (e?.boatId != null && e.grund === 'hand') vonHand.add(e.boatId); });
  game.on('boat:moored', (d) => {
    const b = d?.boat;
    if (!b?.berth || d.berth == null || String(d.berth).startsWith('boje') || String(d.berth).startsWith('anker')) return;
    const hand = vonHand.delete(d.id);
    const cm = passtKnapp(b.berth, b.info);
    if (cm == null || !hand) return;
    // nur echte Gäste in ihrer Box (nicht Laden eines Spielstands, das geht über moorAt ohne Ereignis)
    passtMerk.set(d.id, cm);
    if (!imBild(b.x, b.z, b.info.length)) return;
    let frei = null;
    try {
      const z = game.sim?.platzZustaende?.() ?? null;
      if (z) frei = Object.entries(z).filter(([id, s]) => s === 'frei' && !/^(boje|anker|BF)/.test(id)).length;
    } catch { frei = null; }
    const letzte = frei === 0;
    const text = letzte ? 'Passt! Letzte Box' : `Passt! ${Math.max(1, Math.round(cm / 2))} cm je Seite`;
    game.gesten?.textAmBoot?.(d.id, text, '#ffd76a', { gross: true });
    const l = lageImBild(b.x, b.z);
    sfx('passt', { pan: l?.pan ?? 0, volume: letzte ? 0.9 : 0.7, letzte });
    game.emit('anlegen:passt', { boot: d.id, platz: d.berth, cm, letzte });
  });

  // ------------------------------------------------------------------ Nah beim Anlegen (V11)
  const wahl = () => game.einstellungen?.wert?.('nahAnlegen') ?? 'gross';
  let letzteEingabe = performance.now();
  const zeiger = new Set();
  // Jede Eingabe beendet die Fahrt, auch die Rückfahrt: sonst zieht die Kamera den Spieler 1,3 s lang zurück (W2-14)
  const eingabe = () => { letzteEingabe = performance.now(); if (fahrt) abbrechen(); };
  addEventListener('pointerdown', (e) => { zeiger.add(e.pointerId); eingabe(); }, true);
  addEventListener('pointerup', (e) => zeiger.delete(e.pointerId), true);
  addEventListener('pointercancel', (e) => zeiger.delete(e.pointerId), true);
  addEventListener('wheel', eingabe, { capture: true, passive: true });
  addEventListener('keydown', (e) => { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) eingabe(); }, true);
  addEventListener('blur', () => zeiger.clear());

  let fahrt = null;      // { b, t0, von: {x,z,w}, breite, kontaktSeit, festSeit, zurueck, tz, ab }
  let letzteFahrt = null;
  const gesehen = new WeakSet();
  function lage() {
    const k = document.body.classList;
    return {
      wahl: wahl(), ruhig: ruhig(), versteckt: document.hidden, pause: !!game.paused, tempo: game.speed ?? 1,
      gedrueckt: zeiger.size > 0, ruhe: (performance.now() - letzteEingabe) / 1000,
      bauen: k.contains('building'), karte: k.contains('card-open'), foto: k.contains('foto'),
      einstieg: !!game.einstieg?.schritt?.(), gewaehlt: game.sim?.selected != null, schauen: !!game.hafenSchauen?.aktiv,
      fliegt: !!cam()?._fly, ankunft: !!game.ankunft?.laeuft,
      seitLetzter: letzteFahrt == null ? null : (performance.now() - letzteFahrt) / 1000,
    };
  }
  function zoomAuf(w) {
    const c = cam();
    if (!(w > 0) || !(c.viewWidth > 0) || Math.abs(w - c.viewWidth) < 0.05) return;
    c.zoomAt(c.viewWidth / w);
  }
  function starte(b) {
    const c = cam();
    if (!c?.flyTo || !c.target) return;
    const L = b.info.length;
    // Nah, aber das ganze Boot und ein Stück Steg im Bild; nie weiter weg, als die Kamera schon ist
    const breite = Math.min(c.viewWidth, Math.max(c.minWidth ?? 10, L * 3 + 14));
    if (breite > c.viewWidth * 0.85) return;     // schon nah genug
    fahrt = { b, t0: performance.now(), von: { x: c.target.x, z: c.target.z, w: c.viewWidth }, breite, kontaktSeit: null, festSeit: null, zurueck: false };
    letzteFahrt = performance.now();
    game.emit('anlegen:nah', { boot: b.id, an: true });
  }
  function ende() {
    const f = fahrt;
    fahrt = null;
    if (f) game.emit('anlegen:nah', { boot: f.b.id, an: false });
  }
  // Spieler fasst an: Fahrt aus, Kamera bleibt, wo sie ist (auch kein Rest einer flyTo-Fahrt)
  function abbrechen() { if (fahrt) cam()?.stopFahrt?.(); ende(); }
  function zurueck() {
    if (!fahrt || fahrt.zurueck) return;
    fahrt.zurueck = true;
    fahrt.tz = performance.now();
    fahrt.ab = { x: cam().target.x, z: cam().target.z, w: cam().viewWidth };
  }
  function fahrtTick() {
    if (!fahrt) return;
    const c = cam();
    const k = document.body.classList;
    if (k.contains('building') || k.contains('card-open') || k.contains('foto') || game.sim?.selected != null || game.ankunft?.laeuft) { abbrechen(); return; }
    // Kamera vom Spieler bewegt (auch ohne Zeiger, etwa Tasten über ein anderes Modul): Fahrt endet hier
    if (c.eingriffSeit?.(fahrt.t0)) { abbrechen(); return; }
    const jetzt = performance.now();
    if (fahrt.zurueck) {
      const u = glatt((jetzt - fahrt.tz) / 1000 / NAH_RUECK_S);
      const { ab, von } = fahrt;
      c.flyTo(ab.x + (von.x - ab.x) * u, ab.z + (von.z - ab.z) * u);
      zoomAuf(ab.w + (von.w - ab.w) * u);
      if (u >= 1) ende();
      return;
    }
    const b = fahrt.b;
    const s = (jetzt - fahrt.t0) / 1000;
    if (!b.berth || b.model?.visible === false || !game.boatAnim?.boats?.includes?.(b)) { zurueck(); return; }
    const u = glatt(s / NAH_HIN_S);
    const { von } = fahrt;
    // Blick zwischen Boot und Platz, damit man beides sieht
    const zx = (b.x + b.berth.x) / 2, zzz = (b.z + b.berth.z) / 2;
    c.flyTo(von.x + (zx - von.x) * u, von.z + (zzz - von.z) * u);
    zoomAuf(von.w + (fahrt.breite - von.w) * u);
    if (b.moored && fahrt.festSeit == null) fahrt.festSeit = jetzt;
    // Vor dem Kontakt: Boot fährt woanders hin (umgelegt, abgewiesen), dann zurück
    if (fahrt.kontaktSeit == null && !b.moored && b.state !== 'docking') { zurueck(); return; }
    const seit = (t) => (t == null ? null : (jetzt - t) / 1000);
    if (nahZurueck({ s, kontaktS: seit(fahrt.kontaktSeit), festS: seit(fahrt.festSeit) })) zurueck();
  }
  // Kandidat: Boot legt gerade an, ist im Bild und nur noch kurz vor seinem Platz
  let pruef = 0;
  function suche() {
    if (fahrt) return;
    const l = lage();
    if (nahGrund(l)) return;
    let best = null;
    game.boatAnim?.jedesBoot?.((b) => {
      if (best || b.state !== 'docking' || !b.berth || b.berth.kind === 'buoy' || gesehen.has(b)) return;
      if (!nahFuer(l.wahl, b.info.size)) return;
      const d = Math.hypot(b.x - b.berth.x, b.z - b.berth.z);
      if (d > Math.max(20, b.info.length * 2.5)) return;
      if (!imBild(b.berth.x, b.berth.z, 2) || !imBild(b.x, b.z, 2)) return;
      best = b;
    });
    if (best) { gesehen.add(best); starte(best); }
  }
  game.on('einstellungen', (d) => { if (d?.name === 'nahAnlegen' && d.an === 'aus') abbrechen(); if (d?.name === 'ruhig' && d.an) abbrechen(); });

  // ------------------------------------------------------------------ Takt
  let letzt = performance.now();
  game.onTick((dt) => {
    const jetzt = performance.now();
    const echt = game.paused ? 0 : Math.min(0.1, (jetzt - letzt) / 1000);
    letzt = jetzt;
    fahrtTick();
    pruef += echt;
    if (pruef > 0.25) { pruef = 0; suche(); }
    // Gischt: alle Boote, die gerade anlegen
    if (dt > 0) game.boatAnim?.jedesBoot?.((b) => bugGischt(b, dt, echt));
    // Teilchen fliegen und fallen zurück ins Wasser
    const g = 9.8, wy = wasserY() - 0.02;
    const vorherAktiv = aktiv;
    aktiv = 0;
    if (vorherAktiv > 0 || naechsterSpritzer) {
      naechsterSpritzer = false;
      for (let i = 0; i < N; i++) {
        if (leben[i] <= 0) { farbe[i * 4 + 3] = 0; continue; }
        leben[i] -= echt;
        vel[i * 3 + 1] -= g * echt;
        pos[i * 3] += vel[i * 3] * echt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * echt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * echt;
        if (pos[i * 3 + 1] < wy && vel[i * 3 + 1] < 0) leben[i] = 0;
        const u = Math.max(0, leben[i] / (dauer[i] || 1));
        farbe[i * 4] = 1; farbe[i * 4 + 1] = 1; farbe[i * 4 + 2] = 1;
        farbe[i * 4 + 3] = leben[i] > 0 ? 0.9 * Math.min(1, u * 2.5) : 0;
        if (leben[i] > 0) aktiv++;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    }
    punkte.visible = aktiv > 0;
    for (const e of ringe) {
      if (e.t >= e.dauer) { e.m.visible = false; continue; }
      e.t += echt;
      const u = Math.min(1, e.t / e.dauer);
      const r = e.r * (0.5 + 1.1 * (1 - (1 - u) * (1 - u)));
      e.m.scale.set(r * e.laenglich, 1, r);
      e.m.material.opacity = 0.7 * Math.min(1, e.staerke) * (1 - u) * (1 - u);
      e.m.position.y = wasserY();
    }
  });
  // Nachts leuchtet Gischt nicht: Teilchen und Ringe dunkler
  game.on('licht', (z) => {
    const nacht = Math.max(0, Math.min(1, Number(z?.nacht) || 0));
    const k = 1 - 0.6 * nacht;
    mat.color.setRGB(k, k, k * 1.05);
    for (const e of ringe) e.m.material.color.setRGB(k, k, k * 1.05);
  });

  game.anlegenGefuehl = {
    passt: (id) => passtMerk.get(id) ?? null,
    nah: { get laeuft() { return !!fahrt; }, lage: () => ({ ...lage(), grund: nahGrund(lage()) }), zurueck },
    teilchen: () => aktiv,
  };
}

export default init;
