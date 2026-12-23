// Kasse zum Anfassen (Paket P97, docs/kasse.md, Punkte V12 bis V15 aus docs/verbesserungen.md).
//
// Die Kasse ist ein Ding im Hafen: in Stufe 1 eine Blechdose auf einer Kiste an der Wurzel der Stege,
// mit dem Hafenmeister eine Geldkassette auf einem Tisch vor seiner Bude, mit dem Hafenbüro ein Tresor
// mit offener Tür. Sie wird sichtbar voller mit dem Geld: Die Dose fasst 1.500 €, die Kassette 20.000 €,
// der Tresor 250.000 € (KASSE.fasst); ist ein Sparziel angeheftet, ist sie voll, sobald es bezahlbar ist.
// Ist mehr drin, läuft sie über und Münzen liegen davor.
//
//   V12  Liegegeld fliegt als Münzen vom Boot in die Kasse (Strich, Kassenautomat, Rundgang, Leitstelle).
//        Andere Einnahmen (Dienste, Tagesziele, Trinkgeld) fallen als Münze von oben hinein.
//   V13  Blechdose, Geldkassette, Tresor; Münzstapel zeigen die Füllung.
//   V14  Beim Bauen fliegen Münzen aus der Kasse zur Baustelle.
//   V15  Kleine Figuren vor der Kasse: eine je fünf Gäste heute (keine Zahl). Nachts gehen sie heim.
//
// Antippen: Die Kasse klimpert, wackelt und zeigt kurz, wie viel darin ist.
// Ändert kein Geld und keine Regel. Läuft in echter Zeit (auch in der Pause und im Baumodus).
//
// Schnittstelle: game.kasse = { ort(), art, fuellung, figuren, fluege, setzeOrt(fn), klimpern() }
//   setzeOrt(fn): fn() liefert { x, y, z, gebaeude } oder null (zum Beispiel für Stufe 0 aus P98).
// Sendet 'kasse:tipp' { geld }.
import * as THREE from 'three';
import { HAFEN } from '../data/harbor.js';
import { kassenArt, fuellung, muenzenFuer, bauMuenzenFuer, figurenFuer, flugDauer, flugPunkt, KASSE } from './kasse-regeln.js';

const U = HAFEN.einheiten?.meterProEinheit ?? 0.62;
const GROESSE = 1.6;           // die Kasse ist ein Spielzeug im Hafen: größer als echt, damit man sie sieht
const FLUG_MAX = 48;           // so viele Münzen fliegen höchstens gleichzeitig
const FLUG_R = 0.42;           // Halbmesser einer fliegenden Münze in Metern
const MUENZE_PX = 15;          // so viele Bildpunkte breit ist eine fliegende Münze mindestens
const jetzt = () => performance.now() / 1000;
const KASSE_WEG_ABSTAND = 1.6;   // so viele Meter bleiben Kasse und Schlange vom Rand eines Wegs weg

// Abstand eines Punkts (x, z) zur Strecke w.a - w.b (Weltmeter)
function abstandStrecke(x, z, w) {
  const ax = w.a.x, az = w.a.z, dx = w.b.x - ax, dz = w.b.z - az;
  const l2 = dx * dx + dz * dz;
  const k = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
  return Math.hypot(x - ax - k * dx, z - az - k * dz);
}

// Meter je Bildpunkt an einem Weltpunkt (orthografisch: überall gleich, Perspektive: nach Abstand)
function meterJePixel(cam, p, bildH) {
  if (!cam || !(bildH > 0)) return 0;
  if (cam.isOrthographicCamera) return (cam.top - cam.bottom) / (cam.zoom || 1) / bildH;
  const d = Math.hypot(p.x - cam.position.x, p.y - cam.position.y, p.z - cam.position.z);
  return (2 * d * Math.tan(THREE.MathUtils.degToRad(cam.fov || 45) / 2)) / (cam.zoom || 1) / bildH;
}

// ------------------------------------------------------------------ Modelle
function mat(color, extra = {}) { return new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra }); }
const M = {
  holz: mat('#8a5a32'), holzDunkel: mat('#6b4325'), blech: mat('#b9c3c9'), band: mat('#2f6f9f'),
  gruen: mat('#2f5d46'), gruenHell: mat('#3d7a5c'), innen: mat('#1d2226'), stahl: mat('#5a6168'),
  stahlHell: mat('#7c858d'), messing: mat('#d9a93a'),
  gold: mat('#f5c542', { emissive: '#6b4a00' }), haut: mat('#e8b996'),
};
const box = (b, h, t, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(b, h, t), m); o.position.set(x, y, z); return o; };
const zyl = (r1, r2, h, m, x = 0, y = 0, z = 0, offen = false) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 14, 1, offen), m); o.position.set(x, y, z); return o; };

// Jede Kasse: Gruppe, Plätze der Münzstapel (Boden der Stapel), größte Stapelhöhe, Einwurf (oben).
// Vorderseite zeigt nach -z (zum Wasser, wie die Türen der Gebäude).
function dose() {
  const g = new THREE.Group();
  g.add(box(0.9, 0.7, 0.9, M.holz, 0, 0.35, 0));
  g.add(box(0.92, 0.06, 0.92, M.holzDunkel, 0, 0.71, 0));
  const blech = zyl(0.36, 0.36, 0.62, M.blech, 0, 0.74 + 0.31, 0, true);
  blech.material = M.blech;
  blech.material.side = THREE.DoubleSide;
  g.add(blech);
  g.add(zyl(0.36, 0.36, 0.02, M.innen, 0, 0.75, 0));
  g.add(zyl(0.37, 0.37, 0.2, M.band, 0, 1.03, 0));
  const rand = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.03, 6, 16), M.blech);
  rand.rotation.x = Math.PI / 2; rand.position.y = 1.36; g.add(rand);
  return {
    g, hoehe: 1.36, stapelMax: 0.58, einwurf: new THREE.Vector3(0, 1.4, 0),
    plaetze: [[-0.12, 0.76, -0.12], [0.12, 0.76, 0.12], [0.12, 0.76, -0.12], [-0.12, 0.76, 0.12]],
  };
}
function kassette() {
  const g = new THREE.Group();
  g.add(box(1.3, 0.08, 0.85, M.holz, 0, 0.9, 0));
  for (const [x, z] of [[-0.58, -0.36], [0.58, -0.36], [-0.58, 0.36], [0.58, 0.36]]) g.add(box(0.08, 0.86, 0.08, M.holzDunkel, x, 0.43, z));
  // Kassette: Wanne, innen dunkel, Deckel hinten aufgeklappt
  g.add(box(0.92, 0.32, 0.58, M.gruen, 0, 0.94 + 0.16, 0));
  g.add(box(0.84, 0.02, 0.5, M.innen, 0, 1.27, 0));
  const deckel = new THREE.Group();
  deckel.position.set(0, 1.26, 0.29);
  const d = box(0.94, 0.05, 0.6, M.gruenHell, 0, 0, -0.3);
  deckel.add(d);
  deckel.rotation.x = -1.95;
  g.add(deckel);
  g.add(box(0.14, 0.08, 0.03, M.messing, 0, 1.18, -0.3));
  return {
    g, hoehe: 1.3, stapelMax: 0.34, einwurf: new THREE.Vector3(0, 1.45, 0),
    plaetze: [[-0.27, 1.0, -0.1], [0, 1.0, -0.1], [0.27, 1.0, -0.1], [-0.27, 1.0, 0.12], [0, 1.0, 0.12], [0.27, 1.0, 0.12]],
  };
}
function tresor() {
  const g = new THREE.Group();
  g.add(box(1.3, 1.6, 1.1, M.stahl, 0, 0.82, 0));
  g.add(box(1.36, 0.06, 1.16, M.stahlHell, 0, 1.64, 0));
  g.add(box(1.36, 0.08, 1.16, M.stahlHell, 0, 0.04, 0));
  // Öffnung: dunkles Inneres, zwei Böden, Tür links angeschlagen und weit offen
  g.add(box(1.1, 1.36, 0.02, M.innen, 0, 0.84, -0.5));
  g.add(box(1.1, 0.04, 0.3, M.stahlHell, 0, 0.3, -0.62));
  g.add(box(1.1, 0.04, 0.3, M.stahlHell, 0, 0.9, -0.62));
  const tuer = new THREE.Group();
  tuer.position.set(-0.65, 0.84, -0.56);
  tuer.add(box(1.25, 1.45, 0.12, M.stahlHell, 0.62, 0, 0));
  const rad = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 14), M.messing);
  rad.position.set(0.62, 0, -0.08); tuer.add(rad);
  tuer.rotation.y = 1.95;
  g.add(tuer);
  return {
    g, hoehe: 1.67, stapelMax: 0.48, einwurf: new THREE.Vector3(0, 1.1, -0.65),
    plaetze: [[-0.36, 0.32, -0.64], [0, 0.32, -0.64], [0.36, 0.32, -0.64], [-0.18, 0.32, -0.7],
      [-0.36, 0.92, -0.64], [0, 0.92, -0.64], [0.36, 0.92, -0.64], [0.18, 0.92, -0.7]],
  };
}

// Kleiner Text über der Kasse (Antippen): Pixelschrift wie die Beträge über den Booten
function textSprite(text) {
  const px = 2, font = '700 13px "Pixelify Sans", system-ui, sans-serif';
  const cv = document.createElement('canvas');
  const c = cv.getContext('2d');
  c.font = font;
  const b = Math.ceil(c.measureText(text).width) + 10, h = 18;
  cv.width = b * px; cv.height = h * px;
  c.scale(px, px);
  c.font = font; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.lineWidth = 3; c.strokeStyle = '#1d2733'; c.strokeText(text, 5, 9);
  c.fillStyle = '#ffd75e'; c.fillText(text, 5, 9);
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
  sp.userData.h = window.innerWidth < 700 ? 0.04 : 0.034;
  sp.userData.seiten = b / h;
  sp.center.set(0.5, 0);
  sp.renderOrder = 6;
  return sp;
}

// ------------------------------------------------------------------ Modul
export function init(game) {
  const wurzel = new THREE.Group();
  wurzel.name = 'kasse';
  game.scene.add(wurzel);
  wurzel.visible = false;

  // Die Kasse (eine der drei) hängt in "koerper", der beim Wackeln skaliert wird
  const koerper = new THREE.Group();
  koerper.scale.setScalar(GROESSE);
  // Die Modelle sind mit der Vorderseite nach -z gebaut; gedreht zeigt die offene Seite landeinwärts
  // zur Schlange der Gäste und zur üblichen Blickrichtung
  koerper.rotation.y = Math.PI;
  wurzel.add(koerper);
  const ARTEN = { dose: dose(), kassette: kassette(), tresor: tresor() };
  for (const a of Object.values(ARTEN)) { a.g.visible = false; koerper.add(a.g); }

  // Münzstapel (ein Zylinder je Platz, Höhe = Füllung) und übergelaufene Münzen am Boden
  const stapelGeo = new THREE.CylinderGeometry(0.1, 0.1, 1, 10).translate(0, 0.5, 0);
  const stapel = new THREE.InstancedMesh(stapelGeo, M.gold, 8);
  stapel.count = 0;
  stapel.frustumCulled = false;
  koerper.add(stapel);
  const liegendGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.04, 10);
  const liegend = new THREE.InstancedMesh(liegendGeo, M.gold, 8);
  liegend.count = 0;
  liegend.frustumCulled = false;
  koerper.add(liegend);
  const LIEGEN = [[0.62, 0.02, -0.45], [-0.55, 0.02, -0.52], [0.2, 0.02, -0.66], [-0.15, 0.02, -0.7], [0.7, 0.02, 0.1], [-0.72, 0.02, -0.1], [0.42, 0.02, -0.72], [-0.4, 0.02, -0.78]];

  // Figuren der Gäste von heute: Körper und Kopf, Farbe je Figur
  const figKoerper = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.23, 0.82, 8).translate(0, 0.41, 0), mat('#ffffff'), KASSE.figurenMax);
  const figKopf = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6).translate(0, 0.98, 0), M.haut, KASSE.figurenMax);
  for (const f of [figKoerper, figKopf]) { f.count = 0; f.frustumCulled = false; wurzel.add(f); }
  const FARBEN = ['#d9534f', '#f0ad4e', '#2f6f9f', '#5cb85c', '#ffffff', '#8e5ea2', '#e8d44d', '#1d2733'].map((c) => new THREE.Color(c));
  for (let i = 0; i < KASSE.figurenMax; i++) figKoerper.setColorAt(i, FARBEN[(i * 5 + 3) % FARBEN.length]);
  const figuren = [];   // { t0 } je Figur, t0 = Zeitpunkt des Erscheinens

  // Fliegende Münzen
  // liegend (Achse senkrecht), damit man die Münze von oben als Scheibe sieht; im Flug kippelt sie
  const flugGeo = new THREE.CylinderGeometry(FLUG_R, FLUG_R, 0.09, 12);
  const flugMuenzen = new THREE.InstancedMesh(flugGeo, M.gold, FLUG_MAX);
  flugMuenzen.frustumCulled = false;
  flugMuenzen.count = FLUG_MAX;
  flugMuenzen.renderOrder = 3;
  game.scene.add(flugMuenzen);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
  const nichts = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < FLUG_MAX; i++) flugMuenzen.setMatrixAt(i, nichts);
  const fluege = [];   // { slot, a, b, t0, dauer, spin, nachKasse, erste }
  const freieSlots = Array.from({ length: FLUG_MAX }, (_, i) => FLUG_MAX - 1 - i);

  let art = null;      // 'dose' | 'kassette' | 'tresor'
  let ort = null;      // { x, y, z, gebaeude }
  let ortFn = null;
  let anzeige = 0;     // gezeigte Füllung (läuft der echten weich nach)
  let ziel = 0;
  let wackeln = 0;     // Stärke des Wackelns, klingt ab
  let leuchtet = 0;    // Aufleuchten statt Wackeln bei "Weniger Bewegung"
  const ruhig = () => !!game.ruhig?.();
  // Materialien des Gehäuses (nicht Gold und Haut: Münzen und Figuren leuchten nicht mit)
  const LEUCHT = [M.holz, M.holzDunkel, M.blech, M.band, M.gruen, M.gruenHell, M.stahl, M.stahlHell, M.messing];
  let erscheinen = 1;  // 0 bis 1 beim Wechsel der Kasse
  let text = null;     // { sp, t0 }

  // ---------------------------------------------------------------- Lage
  const hoehe = (x, z) => { const h = game.landschaft?.hoeheBei?.(x, z); return Number.isFinite(h) ? Math.max(0, h) : 0.3; };
  const wasser = (x, z) => game.landschaft?.istWasser?.(x, z) === true;
  const _box = new THREE.Box3();
  function trocken(x, z, versuche) {
    for (const [dx, dz] of versuche) if (!wasser(x + dx, z + dz)) return { x: x + dx, z: z + dz };
    return null;
  }
  // Wegstücke der Landschaft (game.landschaft.wege, Weltmeter) als Strecken mit halber Breite
  function wegStuecke() {
    const liste = [];
    for (const w of game.landschaft?.wege ?? []) {
      if (w?.typ === 'mole' || !Array.isArray(w?.punkte)) continue;
      const r = (w.breite || 2) / 2;
      for (let i = 1; i < w.punkte.length; i++) liste.push({ a: w.punkte[i - 1], b: w.punkte[i], r });
    }
    return liste;
  }
  function ortSuchen() {
    if (ortFn) { try { return ortFn(); } catch { return null; } }
    const items = game.buildings?.items ?? [];
    for (const id of ['hafenbuero', 'hafenmeister']) {
      const it = items.find((i) => i.id === id);
      if (!it?.mesh?.parent || !game.buildings.eingang?.(id)) continue;
      // Neben dem Gebäude an der vorderen Ecke (Tür zum Wasser): von der üblichen Blickrichtung
      // (vom Land her) zu sehen, nicht hinter dem Haus und nicht vor der Tür, wo die Leute hineingehen.
      _box.setFromObject(it.mesh);
      const andere = items.filter((i) => i !== it && i.mesh?.parent && i.p).map((i) => new THREE.Box3().setFromObject(i.mesh).expandByScalar(1.5));
      const frei = (x, z) => !wasser(x, z) && !andere.some((bx) => x > bx.min.x && x < bx.max.x && z > bx.min.z && z < bx.max.z);
      const vorn = _box.min.z + 0.9;
      // Nicht auf einen Weg (Welle 1 buero C3: der Tresor stand mitten auf dem Zugang zwischen Büro und Mast):
      // Kasse samt Schlange der Figuren (landeinwärts bis 7 m) hält Abstand zu jedem Weg der Landschaft.
      const wege = wegStuecke();
      const neben = (x, z) => wege.some((w) => abstandStrecke(x, z, w) < w.r + KASSE_WEG_ABSTAND);
      const passt = (x, z, wegFrei) => frei(x, z) && frei(x, z + 4) && (!wegFrei || (!neben(x, z) && !neben(x - 1.3, z + 3.5)));
      const orte = [[_box.max.x + 1.8, vorn], [_box.min.x - 1.8, vorn], [_box.max.x + 1.8, vorn + 2], [_box.min.x - 1.8, vorn + 2],
        [_box.max.x + 1.8, vorn + 4], [_box.min.x - 1.8, vorn + 4], [_box.max.x + 1.2, _box.min.z - 1.6], [_box.min.x - 1.2, _box.min.z - 1.6]];
      for (const wegFrei of [true, false]) {
        for (const [x, z] of orte) if (passt(x, z, wegFrei)) return { x, z, y: hoehe(x, z), gebaeude: id };
      }
    }
    // Stufe 1 ohne Bude: an der Wurzel der Stege, wo auch der Rundgang des Hafenmeisters beginnt
    const n = game.people?.netz;
    if (n?.nodes?.length && n.zentrum) {
      const k = n.naechster(n.zentrum.x, n.zentrum.y - 10, n.flaechen?.festland ?? null);
      const node = n.nodes[k];
      if (node) {
        const x = node.x * U, z = -node.y * U;
        const p = trocken(x, z, [[2.4, 0], [-2.4, 0], [0, 2.4], [2.4, 2.4], [-2.4, 2.4], [0, 0]]);
        if (p) return { x: p.x, z: p.z, y: hoehe(p.x, p.z), gebaeude: null };
      }
    }
    return null;
  }
  function ortSetzen() {
    const o = ortSuchen();
    ort = o;
    if (!o) { wurzel.visible = false; return; }
    wurzel.visible = true;
    wurzel.position.set(o.x, o.y, o.z);
    const neu = kassenArt(o.gebaeude);
    if (neu !== art) {
      const vorher = art;
      art = neu;
      for (const [k, a] of Object.entries(ARTEN)) a.g.visible = k === art;
      if (vorher) erscheinen = 0;     // neue Kasse wächst aus dem Boden
      stapelSetzen(anzeige, true);
    }
    api.art = art;
  }

  // ---------------------------------------------------------------- Füllung
  function stapelSetzen(f, sofort = false) {
    const a = ARTEN[art];
    if (!a) return;
    const n = a.plaetze.length;
    let sichtbar = 0;
    for (let i = 0; i < n; i++) {
      const teil = Math.min(1, Math.max(0, Math.min(1, f) * n - i));
      // Stapel wachsen nacheinander; der erste zeigt schon die erste Münze
      const h = teil > 0 ? Math.max(0.04, teil * a.stapelMax) : 0;
      if (h <= 0) continue;
      const [x, y, z] = a.plaetze[i];
      _m.compose(_p.set(x, y, z), _q.identity(), _s.set(1, h, 1));
      stapel.setMatrixAt(sichtbar++, _m);
    }
    stapel.count = sichtbar;
    stapel.instanceMatrix.needsUpdate = true;
    // Übergelaufen: Münzen liegen vor der Kasse
    const ueber = f >= 1 ? Math.min(LIEGEN.length, 2 + Math.round(((f - 1) / 0.25) * (LIEGEN.length - 2))) : 0;
    for (let i = 0; i < ueber; i++) {
      const [x, y, z] = LIEGEN[i];
      _e.set(0.1 * Math.sin(i * 3), i * 0.7, 0.08 * Math.cos(i * 5));
      _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(1, 1, 1));
      liegend.setMatrixAt(i, _m);
    }
    liegend.count = ueber;
    liegend.instanceMatrix.needsUpdate = true;
    if (sofort) anzeige = f;
  }

  let zielZeit = -1, sparCache = { key: null, kosten: 0, t: -1 };
  function zielBerechnen() {
    const st = game.sim?.state;
    if (!st) return 0;
    const kreativ = st.modules?.kreativ?.an === true;
    let preis = 0;
    const key = game.bauen?.sparziel?.() ?? null;
    if (key) {
      if (sparCache.key !== key || jetzt() - sparCache.t > 3) {
        const e = game.bauen?.eintraege?.()?.find((x) => x.key === key);
        sparCache = { key, kosten: e?.kosten ?? 0, t: jetzt() };
      }
      preis = sparCache.kosten;
    }
    return fuellung(st.money, art, { sparziel: preis, kreativ });
  }

  // ---------------------------------------------------------------- Flüge
  const einwurf = (out = new THREE.Vector3()) => {
    const a = ARTEN[art];
    if (!a) return out.copy(wurzel.position);
    // um 180 Grad gedreht (koerper.rotation.y): x und z wechseln das Vorzeichen
    return out.set(-a.einwurf.x * GROESSE, a.einwurf.y * GROESSE, -a.einwurf.z * GROESSE).add(wurzel.position);
  };
  function fliegen(a, b, n, { nachKasse = true, abstand = 0.07 } = {}) {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const dauer = flugDauer(d);
    const t = jetzt();
    let gestartet = 0;
    for (let i = 0; i < n; i++) {
      const slot = freieSlots.pop();
      if (slot == null) break;
      // leicht gestreut, damit nicht alle Münzen auf einer Linie fliegen
      const s = (i - (n - 1) / 2) * 0.35;
      fluege.push({ slot, a: { x: a.x + s, y: a.y, z: a.z - s }, b: { x: b.x, y: b.y, z: b.z }, t0: t + i * abstand, dauer, spin: 6 + i, nachKasse, erste: gestartet === 0 });
      gestartet++;
    }
    return gestartet;
  }

  // Erklärte Einnahmen (Liegegeld mit Boot), damit der Rest als Münze von oben fällt
  let erklaert = 0;
  let letztesGeld = null;
  let rest = 0;
  let letzterFall = 0;
  let letzterTon = 0;

  game.on('sim:collected', (d = {}) => {
    const betrag = Number(d.amount) || 0;
    erklaert += betrag;
    if (!wurzel.visible || d.night || !(betrag > 0)) return;
    const boot = d.boatId != null ? game.boatView?.boot?.(d.boatId) : null;
    const p = (boot?.model ?? boot?.group)?.position;
    const kasse = einwurf();
    const start = p ? { x: p.x, y: Math.max(2.2, (boot.model?.userData?.iconHeight ?? 1.8) + 0.8), z: p.z } : { x: kasse.x, y: kasse.y + 7, z: kasse.z };
    const n = muenzenFuer(betrag) - (d.round ? 1 : 0);
    fliegen(start, kasse, Math.max(1, n));
  });
  game.on('bauen:gebaut', (d = {}) => {
    if (!wurzel.visible) return;
    const kosten = Number(d.kosten) || 0;
    const o = d.ort ?? (game.camera?.target ? { x: game.camera.target.x, y: 0, z: game.camera.target.z } : null);
    if (!o || !(kosten > 0)) return;
    wackeln = Math.max(wackeln, 0.5);
    fliegen(einwurf(), { x: o.x, y: (o.y ?? 0) + 1, z: o.z }, bauMuenzenFuer(kosten), { nachKasse: false, abstand: 0.06 });
  });
  const neuZaehlen = () => { letztesGeld = game.sim?.state?.money ?? null; erklaert = 0; rest = 0; };
  game.on('sim:change', (e) => { if (e?.reason === 'load' || e?.reason === 'kreativ') { neuZaehlen(); setTimeout(ortSetzen, 0); } });
  for (const ev of ['ready', 'build', 'stufe', 'region']) game.on(ev, () => setTimeout(ortSetzen, 0));

  // ---------------------------------------------------------------- Ankommen
  const geldEl = () => document.getElementById('money');
  function angekommen(f) {
    if (!f.nachKasse) return;
    wackeln = Math.max(wackeln, 0.6);
    if (!f.erste) return;
    const el = geldEl();
    if (el) {
      const klasse = ruhig() ? 'kasse-leuchten' : 'kasse-klimper';
      el.classList.remove('kasse-klimper', 'kasse-leuchten');
      void el.offsetWidth;
      el.classList.add(klasse);
      if (!el.dataset.kasseEnde) {
        el.dataset.kasseEnde = '1';
        el.addEventListener('animationend', (ev) => {
          if (ev.animationName === 'kasse-klimper' || ev.animationName === 'kasse-leuchten') el.classList.remove('kasse-klimper', 'kasse-leuchten');
        });
      }
      // ohne Bewegung (Animation abgeschaltet) kommt kein animationend: dann nach der Dauer entfernen
      clearTimeout(el.kasseUhr);
      el.kasseUhr = setTimeout(() => el.classList.remove('kasse-klimper', 'kasse-leuchten'), 600);
    }
    const s = aufSchirm(einwurf(_v));
    if (s && jetzt() - letzterTon > 0.25) {
      letzterTon = jetzt();
      // leiser, tieferer Klang: Münze fällt in die Kasse (Klang aus audio.js, kein neuer)
      game.audio?.sfx?.('muenze', { volume: 0.35, pitch: art === 'tresor' ? -9 : -7, pan: (s.x / Math.max(1, game.camera?.screenW ?? innerWidth)) * 2 - 1 });
    }
  }
  const _v = new THREE.Vector3();
  function aufSchirm(p) {
    const cam = game.camera?.camera;
    if (!cam) return null;
    const v = _p.copy(p).project(cam);
    if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return null;
    const W = game.camera.screenW ?? innerWidth, H = game.camera.screenH ?? innerHeight;
    return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H };
  }

  // ---------------------------------------------------------------- Antippen
  function klimpern() {
    if (!wurzel.visible) return false;
    wackeln = 1;
    const st = game.sim?.state;
    const geld = st?.money ?? 0;
    const kreativ = st?.modules?.kreativ?.an === true;
    const satz = kreativ ? 'Kreativ: die Kasse ist immer voll' : `${Math.round(geld).toLocaleString('de-DE')} € in der Kasse`;
    if (text) { text.sp.parent?.remove(text.sp); text.sp.material.map.dispose(); text.sp.material.dispose(); }
    const sp = textSprite(satz);
    sp.position.copy(wurzel.position).add(_v.set(0, (ARTEN[art]?.hoehe ?? 1.4) * GROESSE + 0.5, 0));
    game.scene.add(sp);
    text = { sp, t0: jetzt(), y0: sp.position.y };
    game.audio?.sfx?.('muenze', { volume: 0.5, pitch: -5 });
    setTimeout(() => game.audio?.sfx?.('muenze', { volume: 0.4, pitch: -3 }), 90);
    game.emit('kasse:tipp', { geld });
    return true;
  }
  game.on('tap', (e = {}) => {
    if (e.erledigt || !wurzel.visible || document.body.classList.contains('building') || e.x == null) return;
    const s = aufSchirm(_v.copy(wurzel.position).add(_s.set(0, 0.8 * GROESSE, 0)));
    if (s && Math.hypot(s.x - e.x, s.y - e.y) < 32) { e.erledigt = true; klimpern(); }
  });

  // ---------------------------------------------------------------- Jedes Bild
  let vorher = jetzt();
  let pruefen = 0;
  game.onTick(() => {
    const t = jetzt();
    const dt = Math.min(0.1, Math.max(0, t - vorher));
    if (dt <= 0) return;     // mehrere Takte je Bild (Zeitraffer): nur einmal je Bild zeichnen
    vorher = t;

    // Lage ab und zu neu prüfen (Wegenetz und Gebäude entstehen erst nach dem Laden)
    pruefen -= dt;
    if (pruefen <= 0) { pruefen = 1.5; ortSetzen(); }

    // Geld: was nicht als Liegegeld mit Boot kam, fällt als Münze von oben in die Kasse
    const geld = game.sim?.state?.money;
    if (Number.isFinite(geld)) {
      if (letztesGeld == null) letztesGeld = geld;
      const delta = geld - letztesGeld;
      letztesGeld = geld;
      if (delta > 0) rest += Math.max(0, delta - erklaert);
      erklaert = 0;
      if (rest >= 1 && t - letzterFall > 0.6 && wurzel.visible) {
        const z = einwurf();
        fliegen({ x: z.x, y: z.y + 7, z: z.z }, z, rest >= 200 ? 2 : 1);
        rest = 0;
        letzterFall = t;
      }
      if (!wurzel.visible) rest = 0;
    }

    // Füllung: Ziel zweimal je Sekunde, Anzeige läuft weich nach
    if (t - zielZeit > 0.5) { zielZeit = t; ziel = zielBerechnen(); api.fuellung = ziel; }
    const neu = anzeige + (ziel - anzeige) * Math.min(1, dt * 3);
    if (Math.abs(neu - anzeige) > 0.001) { anzeige = neu; stapelSetzen(anzeige); }

    // Wackeln und Erscheinen
    wackeln = Math.max(0, wackeln - dt * 2.5);
    erscheinen = Math.min(1, erscheinen + dt * 1.6);
    const e = erscheinen < 1 ? 1 - Math.pow(1 - erscheinen, 3) * Math.cos(erscheinen * 9) : 1;
    // "Weniger Bewegung" (game.ruhig(), Welle 1 barriere B1/N3): kein Wackeln, die Kasse leuchtet kurz auf
    const still = ruhig();
    const w = still ? 0 : Math.sin(t * 38) * wackeln;
    koerper.scale.set(GROESSE * e * (1 + w * 0.06), GROESSE * e * (1 - w * 0.08), GROESSE * e * (1 + w * 0.06));
    koerper.rotation.z = w * 0.06;
    const glanz = still ? Math.ceil(wackeln * 3) / 3 * 0.45 : 0;   // in drei Stufen, Pixel-Stil
    if (glanz !== leuchtet) {
      leuchtet = glanz;
      for (const m of LEUCHT) m.emissive.setRGB(glanz, glanz * 0.8, glanz * 0.3);
    }

    // Fliegende Münzen: mindestens MUENZE_PX groß auf dem Bildschirm, sonst sieht man sie
    // herausgezoomt (Handy, ganzer Hafen) nicht; nah dran behalten sie ihre echte Größe
    const cam = game.camera?.camera;
    const bildH = game.camera?.screenH ?? innerHeight;
    for (let i = fluege.length - 1; i >= 0; i--) {
      const f = fluege[i];
      const k = (t - f.t0) / f.dauer;
      if (k < 0) { flugMuenzen.setMatrixAt(f.slot, nichts); continue; }
      // Ziel ist die Kasse: dem Einwurf folgen (sie kann gerade wackeln oder umziehen)
      if (f.nachKasse && wurzel.visible) { einwurf(_v); f.b.x = _v.x; f.b.y = _v.y; f.b.z = _v.z; }
      const q = flugPunkt(f.a, f.b, k < 1 ? 1 - Math.pow(1 - k, 1.6) : 1, _p);
      let gr = k < 0.15 ? 0.4 + (k / 0.15) * 0.6 : k > 0.85 ? 1 - ((k - 0.85) / 0.15) * 0.6 : 1;
      gr *= Math.max(1, meterJePixel(cam, q, bildH) * MUENZE_PX / (2 * FLUG_R));
      _e.set(Math.sin(t * f.spin) * 0.45, t * 2, Math.cos(t * f.spin * 0.7) * 0.3);
      _m.compose(_p.set(q.x, q.y, q.z), _q.setFromEuler(_e), _s.setScalar(Math.max(0.01, gr)));
      flugMuenzen.setMatrixAt(f.slot, k >= 1 ? nichts : _m);
      if (k >= 1) { fluege.splice(i, 1); freieSlots.push(f.slot); angekommen(f); }
    }
    flugMuenzen.instanceMatrix.needsUpdate = true;
    api.fluege = fluege.length;

    // Figuren der Gäste von heute; nachts geht jeder heim
    const st = game.sim?.state;
    const h = st?.stats?.heute;
    const nacht = game.landschaft?.licht?.zustand?.nacht ?? 0;
    const soll = nacht > 0.6 || !wurzel.visible ? 0 : figurenFuer(h && h.tag === st.day ? h.angelegt : 0);
    // mehrere neue auf einmal (Laden, Zeitraffer) erscheinen kurz nacheinander
    for (let neu = 0; figuren.length < soll; neu++) figuren.push({ t0: t + neu * 0.08 });
    if (figuren.length > soll) figuren.length = soll;
    api.figuren = figuren.length;
    figurenSetzen(t);

    // Text beim Antippen steigt und verblasst
    if (text) {
      const k = (t - text.t0) / 1.8;
      const cam = game.camera?.camera;
      let hh = text.sp.userData.h;
      if (cam?.isOrthographicCamera) hh *= (cam.top - cam.bottom) / (cam.zoom || 1);
      else if (cam) hh *= 2 / (cam.projectionMatrix.elements[5] || 1);
      text.sp.scale.set(hh * text.sp.userData.seiten, hh, 1);
      text.sp.position.y = text.y0 + Math.min(1, k) * hh;
      text.sp.material.opacity = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
      if (k >= 1) { text.sp.parent?.remove(text.sp); text.sp.material.map.dispose(); text.sp.material.dispose(); text = null; }
    }
  });

  // Figuren stehen in einer Schlange vor der Kasse, landeinwärts, zur Kasse gewandt (acht je Reihe)
  function figurenSetzen(t) {
    const n = figuren.length;
    for (let i = 0; i < n; i++) {
      const reihe = Math.floor(i / 8), platz = i % 8;
      const x = -1.3 - reihe * 0.9 - (platz % 2) * 0.12, z = 1.3 + platz * 0.85 + reihe * 0.4;
      const k = Math.min(1, Math.max(0, (t - figuren[i].t0) / 0.45));
      const hop = k < 1 ? Math.sin(k * Math.PI) * 0.5 : Math.abs(Math.sin(t * 1.3 + i * 1.7)) * 0.04;
      const s = k < 1 ? 0.3 + 0.7 * k : 1;
      _e.set(0, (platz === 0 ? -0.6 : 0) + Math.sin(t * 0.5 + i) * 0.25, 0);
      _m.compose(_p.set(x, hop, z), _q.setFromEuler(_e), _s.setScalar(s * 1.2));
      figKoerper.setMatrixAt(i, _m);
      figKopf.setMatrixAt(i, _m);
    }
    figKoerper.count = n; figKopf.count = n;
    figKoerper.instanceMatrix.needsUpdate = true;
    figKopf.instanceMatrix.needsUpdate = true;
    if (figKoerper.instanceColor) figKoerper.instanceColor.needsUpdate = true;
  }

  // Klimpern an der Geldanzeige, wenn Münzen in der Kasse landen. Kein display in der Regel: die Statuszeile
  // setzt #money auf flex, sonst hat das Münzsymbol (#money::before) keine Fläche und verschwand nach der ersten
  // Einnahme bis zum Neuladen (Welle 1 anlegen B1, cozy B1). Die Klasse geht nach der Bewegung wieder weg.
  // "Weniger Bewegung" (game.ruhig()): Aufleuchten statt Hüpfen.
  if (!document.getElementById('kasse-stil')) {
    const s = document.createElement('style');
    s.id = 'kasse-stil';
    s.textContent = `
      @keyframes kasse-klimper { 0% { transform: scale(1); } 35% { transform: scale(1.12); } 100% { transform: scale(1); } }
      @keyframes kasse-leuchten { 0% { filter: none; } 30% { filter: brightness(1.25) drop-shadow(0 0 3px #f5c542); } 100% { filter: none; } }
      #money.kasse-klimper { animation: kasse-klimper 0.28s ease-out; }
      #money.kasse-leuchten { animation: kasse-leuchten 0.4s steps(3, end); }
      @media (prefers-reduced-motion: reduce) { #money.kasse-klimper { animation: kasse-leuchten 0.4s steps(3, end); } }
    `;
    document.head.append(s);
  }

  const api = {
    group: wurzel,
    art: null,
    fuellung: 0,
    figuren: 0,
    fluege: 0,
    ort: () => (ort ? { ...ort } : null),
    einwurf: () => { const v = einwurf(); return { x: v.x, y: v.y, z: v.z }; },
    setzeOrt: (fn) => { ortFn = typeof fn === 'function' ? fn : null; ortSetzen(); },
    klimpern,
  };
  game.kasse = api;
  ortSetzen();
  return api;
}

export default init;
