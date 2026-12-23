// Austernfischer an der Nordsee (Roadmap P89, docs/nordsee.md): ein kleiner Trupp schwarz-weißer Watvögel mit
// langem roten Schnabel stochert im Watt am Rand des Hafens. Nur Bild und Ton, keine Regeln.
//
// Wo: auf Grund, der gerade trocken liegt (bis 0,9 m über dem Wasser, also Watt und Strand, nicht der Deich), in
// Sichtweite des Hafens, nah an der Wasserkante. Läuft die Flut auf und der Platz wird nass, oder fällt das Watt
// so weit trocken, dass das Wasser fern ist, fliegt der Trupp laut rufend zu einem anderen Fleck an der Kante;
// ebenso, wenn ein Boot zu nah kommt. Nachts, bei Sturm und im Winter sind sie fort.
// Geladen von features/nordsee-leben.js (braucht Three.js).
//
// Schnittstelle: game.austernfischer = { stand(), aufscheuchen() }
//   stand() -> { da, anzahl, zustand, x, z } zum Prüfen
import * as THREE from 'three';

const ANZAHL = [6, 10];
const TEMPO_FLUG = 9;            // m/s Spielzeit
const NAH_BOOT = 12;             // m: so nah darf ein Boot kommen
const zuf = (a, b) => a + Math.random() * (b - a);

const MATS = new Map();
const mat = (c) => {
  if (!MATS.has(c)) MATS.set(c, new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
  return MATS.get(c);
};

// Netze einmal bauen und für alle Vögel teilen: der Schwarm wird bei jeder Tide neu aufgestellt, und
// eigene Netze je Vogel blieben danach im Grafikspeicher (Welle 1, leistung A1; W2-06)
let GEO = null;
function netze() {
  if (GEO) return GEO;
  const fluegel = new THREE.BoxGeometry(0.16, 0.015, 0.3);
  fluegel.translate(0, 0, 0.15);
  const streif = new THREE.BoxGeometry(0.05, 0.017, 0.26);
  streif.translate(-0.04, 0, 0.15);
  GEO = {
    koerper: new THREE.SphereGeometry(0.12, 7, 5),
    kopf: new THREE.SphereGeometry(0.065, 6, 5),
    schnabel: new THREE.ConeGeometry(0.016, 0.16, 4),
    bein: new THREE.CylinderGeometry(0.009, 0.009, 0.14, 4),
    fluegel,
    streif,
  };
  return GEO;
}

/** Ein Austernfischer, etwa 0,45 m lang (mal Maßstab). +x ist vorn. */
function baueVogel() {
  const G = netze();
  const g = new THREE.Group();
  const bauch = new THREE.Mesh(G.koerper, mat(0xf4f3ee));
  bauch.scale.set(1.6, 0.85, 0.95);
  bauch.position.y = 0.2;
  const ruecken = new THREE.Mesh(G.koerper, mat(0x1d1f22));
  ruecken.scale.set(1.65, 0.6, 1);
  ruecken.position.set(-0.01, 0.25, 0);
  const kopf = new THREE.Group();
  kopf.position.set(0.17, 0.3, 0);
  const k = new THREE.Mesh(G.kopf, mat(0x1d1f22));
  const schnabel = new THREE.Mesh(G.schnabel, mat(0xe2562c));
  schnabel.rotation.z = -Math.PI / 2;
  schnabel.position.set(0.12, -0.01, 0);
  kopf.add(k, schnabel);
  const beine = new THREE.Group();
  for (const z of [-0.035, 0.035]) {
    const b = new THREE.Mesh(G.bein, mat(0xe69a9a));
    b.position.set(0, 0.07, z);
    beine.add(b);
  }
  const fluegel = [1, -1].map((seite) => {
    const f = new THREE.Mesh(G.fluegel, mat(0x1d1f22));
    const streif = new THREE.Mesh(G.streif, mat(0xf4f3ee));
    const w = new THREE.Group();
    w.add(f, streif);
    w.position.set(0, 0.26, 0.06 * seite);
    w.scale.z = seite;
    w.visible = false;
    g.add(w);
    return w;
  });
  g.add(bauch, ruecken, kopf, beine);
  g.userData = { kopf, beine, fluegel };
  return g;
}

export function init(game) {
  if (!game.scene) return null;
  const wurzel = new THREE.Group();
  wurzel.name = 'austernfischer';
  game.scene.add(wurzel);
  const vogel = [];
  let zustand = 'weg';        // 'weg' | 'steht' | 'fliegt'
  let ort = null;             // { x, z, h }
  let ziel = null;
  let flugT = 0;
  let pruefen = 0;
  let wechsel = zuf(70, 140);

  const ls = () => game.landscape;
  const boden = (x, z) => (ls()?.hoeheBei ? ls().hoeheBei(x, z) : 1);
  const pegel = () => ls()?.pegel ?? 0;
  const nordsee = () => (game.sim?.state?.region ?? game.state?.region) === 'nordsee';
  const nacht = () => (game.landscape?.licht?.zustand?.nacht ?? game.landschaft?.licht?.zustand?.nacht ?? 0) > 0.55;
  const draussen = () => {
    const w = game.events?.weather?.() ?? null;
    return !(w?.event === 'sturm' || w?.part === 'winter');
  };
  const sollDa = () => nordsee() && !nacht() && draussen();
  // größer als echt (0,45 m), damit man sie in der Hafenansicht findet; nah heran fast echt
  const massstab = () => Math.min(3, Math.max(1.4, (game.camera?.viewWidth ?? 120) / 90));

  // Suchfeld: der Spielbereich des Hafens und ein Streifen darum (game.gelaende.startRect)
  function feld() {
    const r = game.gelaende?.startRect?.();
    if (r) return { minX: r.minX - 60, maxX: r.maxX + 60, minZ: r.minZ - 60, maxZ: r.maxZ + 60, mx: (r.minX + r.maxX) / 2, mz: (r.minZ + r.maxZ) / 2 };
    return { minX: -250, maxX: 250, minZ: -250, maxZ: 120, mx: 0, mz: -60 };
  }
  // trocken, aber noch Watt oder Strand: knapp über dem Wasser, nicht oben auf dem Deich oder im Ort
  const trockenBei = (x, z) => { const h = boden(x, z); return h > pegel() + 0.06 && h < Math.max(0, pegel()) + 0.9 && h > -1.3; };
  // Watt: Zone "flach" (bei Flut Wasser unter 1 m), oder Strand direkt an der Wasserlinie. Keine Wiese.
  const zone = (x, z) => game.gelaende?.zone?.(x, z) ?? null;
  const nassNah = (x, z, r = 6) => [[r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, -r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, r * 0.7]].some(([dx, dz]) => boden(x + dx, z + dz) < pegel());
  const wattBei = (x, z) => zone(x, z) === 1 || (boden(x, z) < pegel() + 0.35 && nassNah(x, z));
  function sucheOrt(weg = null) {
    const f = feld();
    let best = null;
    for (let i = 0; i < 1200; i++) {
      const x = f.minX + Math.random() * (f.maxX - f.minX), z = f.minZ + Math.random() * (f.maxZ - f.minZ);
      if (!wattBei(x, z) || !trockenBei(x, z) || !trockenBei(x + 2.5, z) || !trockenBei(x - 2.5, z) || !trockenBei(x, z + 2.5) || !trockenBei(x, z - 2.5)) continue;
      if (weg && Math.hypot(x - weg.x, z - weg.z) < 25) continue;
      // lieber nah am Hafen, damit man sie findet
      const wert = Math.hypot(x - f.mx, z - f.mz) + Math.random() * 60 + (nassNah(x, z, 14) ? 0 : 200);
      if (!best || wert < best.wert) best = { x, z, h: boden(x, z), wert };
      if (best && i > 400) break;
    }
    return best;
  }

  function aufstellen(o) {
    for (const v of vogel) v.g.parent?.remove(v.g);
    vogel.length = 0;
    const n = Math.round(zuf(ANZAHL[0], ANZAHL[1]));
    for (let i = 0; i < n; i++) {
      const g = baueVogel();
      wurzel.add(g);
      const a = Math.random() * Math.PI * 2, r = Math.random() * 3;
      vogel.push({ g, dx: Math.cos(a) * r, dz: Math.sin(a) * r, dreh: Math.random() * Math.PI * 2, phase: Math.random() * 10, pick: 0 });
    }
    ort = o;
    zustand = 'steht';
  }

  function auffliegen(grund = 'flut') {
    if (zustand !== 'steht' || !ort) return false;
    const neu = sucheOrt(ort);
    ziel = neu;
    zustand = 'fliegt';
    flugT = 0;
    const imBild = game.boatAnim?.imBild ? game.boatAnim.imBild(ort.x, ort.z, 8) : false;
    if (imBild) game.emit('sound', { name: 'austernfischer', volume: 0.6 });
    game.emit('austernfischer:auf', { grund });
    return true;
  }

  let letzte = performance.now();
  game.onTick?.(() => {
    const jetzt = performance.now();
    const echt = Math.min(0.1, (jetzt - letzte) / 1000);
    letzte = jetzt;
    const dt = echt * (game.paused ? 0 : (game.speed ?? 1));
    const uhr = jetzt / 1000;
    pruefen -= echt;
    if (pruefen <= 0) {
      pruefen = 1;
      if (!sollDa()) {
        if (zustand === 'steht') auffliegen('nacht');
      } else if (zustand === 'weg') {
        const o = sucheOrt();
        if (o) aufstellen(o);
      } else if (zustand === 'steht') {
        wechsel -= 1;
        // Flut erreicht den Platz, ein Boot kommt zu nah, oder einfach ein anderer Fleck
        let boot = false;
        for (const b of game.boatView?.boote ?? []) {
          const p = (b.anim?.model ?? b.anim?.group)?.position;
          if (p && Math.hypot(p.x - ort.x, p.z - ort.z) < NAH_BOOT + (b.anim?.info?.length ?? 6) / 2) { boot = true; break; }
        }
        // Austernfischer folgen der Wasserkante: fällt das Watt weit trocken, ziehen sie zum Wasser nach
        const kanteWeg = !nassNah(ort.x, ort.z, 30);
        if (!trockenBei(ort.x, ort.z) || boot || kanteWeg || wechsel <= 0) { wechsel = zuf(70, 140); auffliegen(boot ? 'boot' : kanteWeg ? 'ebbe' : 'flut'); }
      }
    }
    if (zustand === 'weg' || !ort) return;
    const s = massstab();
    if (zustand === 'steht') {
      for (const v of vogel) {
        const g = v.g, ud = g.userData;
        // trippeln und stochern: kleine Schritte, Kopf mit Schnabel in den Schlick
        v.pick = Math.max(0, Math.sin(uhr * 2.2 + v.phase));
        v.dreh += Math.sin(uhr * 0.4 + v.phase) * dt * 0.6;
        v.dx += Math.cos(v.dreh) * dt * 0.05; v.dz += Math.sin(v.dreh) * dt * 0.05;
        const r = Math.hypot(v.dx, v.dz);
        if (r > 3.5) { v.dx *= 3.5 / r; v.dz *= 3.5 / r; v.dreh += Math.PI; }
        g.scale.setScalar(s);
        g.position.set(ort.x + v.dx * s * 0.6, Math.max(boden(ort.x + v.dx, ort.z + v.dz), pegel()), ort.z + v.dz * s * 0.6);
        g.rotation.set(0, -v.dreh, 0);
        ud.kopf.rotation.z = -v.pick * 0.9;
        ud.kopf.position.y = 0.3 - v.pick * 0.08;
        ud.beine.visible = true;
        for (const f of ud.fluegel) f.visible = false;
      }
      return;
    }
    // fliegt: in einem flachen Bogen zum neuen Platz (oder aus dem Bild, wenn es keinen gibt)
    flugT += dt;
    const von = ort;
    const nach = ziel ?? { x: von.x + 120, z: von.z - 120, h: 6 };
    const weit = Math.hypot(nach.x - von.x, nach.z - von.z);
    const k = Math.min(1, flugT * TEMPO_FLUG / Math.max(10, weit));
    const richtung = Math.atan2(nach.z - von.z, nach.x - von.x);
    for (const v of vogel) {
      const g = v.g, ud = g.userData;
      g.scale.setScalar(s);
      const x = von.x + (nach.x - von.x) * k + v.dx * s * 0.8, z = von.z + (nach.z - von.z) * k + v.dz * s * 0.8;
      const y = Math.max(von.h, nach.h ?? 0, pegel()) + Math.sin(k * Math.PI) * (4 + weit * 0.08) + 0.5 + Math.sin(uhr * 3 + v.phase) * 0.15;
      g.position.set(x, y, z);
      g.rotation.set(0, -richtung, 0);
      ud.beine.visible = false;
      ud.kopf.rotation.z = 0;
      const flap = Math.sin(uhr * 16 + v.phase * 3) * 0.7;
      for (const f of ud.fluegel) { f.visible = true; f.rotation.x = flap * Math.sign(f.scale.z) * -1; }
    }
    if (k >= 1) {
      if (ziel && sollDa()) { ort = ziel; ziel = null; zustand = 'steht'; }
      else { for (const v of vogel) v.g.parent?.remove(v.g); vogel.length = 0; zustand = 'weg'; ort = null; ziel = null; }
    }
  });

  game.austernfischer = {
    stand: () => ({ da: zustand !== 'weg', anzahl: vogel.length, zustand, x: ort?.x ?? null, z: ort?.z ?? null }),
    aufscheuchen: () => auffliegen('test'),
  };
  return game.austernfischer;
}
