// Brücken der Landschaft (W2-05): Landstraße über Flüsse und Durchlässe im Ort (natur.js strassenLauf) und kleine
// Brücken über die Durchlässe in Kai, Damm und Wall (gelaende.js durchlaesse). Lage und Höhe kommen aus
// gelaende.js bruecken() und brueckenHoehe(); hier nur das Bild: Fahrbahn, Geländer, Pfeiler und Widerlager.
// Rohrdurchlässe (gelaende.js rohrDurchlaesse) zeigen an jedem Ende einen Mauerkopf mit dunkler Rohröffnung.
// Wird von terrain.js baueGelaende mitgebaut, wie Molen und Kaimauern.
import * as THREE from 'three';
import { bruecken, brueckenHoehe, rohrDurchlaesse, punkt, PLAN_M } from './gelaende.js';

const U = PLAN_M;

/** Kasten von a nach b (Weltmeter, Mitte der Unterkante auf Höhe y0), breit und hoch, als Geometrie. */
function balken(ax, az, bx, bz, y0, breite, hoehe) {
  const l = Math.hypot(bx - ax, bz - az);
  const g = new THREE.BoxGeometry(l, hoehe, breite);
  g.rotateY(-Math.atan2(bz - az, bx - ax));
  g.translate((ax + bx) / 2, y0 + hoehe / 2, (az + bz) / 2);
  return g;
}

function verbinde(geos) {
  // alle Teile ohne Index, damit sie sich zu einem Netz zusammenlegen lassen
  const teile = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const g of teile) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3);
  let o = 0;
  for (const g of teile) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}

/**
 * Baut alle Brücken der Stufe.
 * @returns {THREE.Group}
 */
export function baueBruecken(region, stufe, schatten = false) {
  const gruppe = new THREE.Group();
  gruppe.name = 'bruecken';
  const fahrbahn = [], gelaender = [], stein = [], rohr = [];
  // Rohrdurchlässe: vom Wasserende zum Land gehen, dort den Kopf setzen (Stirnmauer 3 m breit, Öffnung 1,2 m)
  for (const r of rohrDurchlaesse(stufe)) {
    for (const [w, z] of [[r.von, r.nach], [r.nach, r.von]]) {
      const l = Math.hypot(z[0] - w[0], z[1] - w[1]), ex = (z[0] - w[0]) / l, ey = (z[1] - w[1]) / l;
      let t = 0;
      while (t < l && punkt(w[0] + ex * t, w[1] + ey * t, stufe, region).h < 0) t += 0.5;
      if (t >= l) continue;
      const px = (w[0] + ex * t) * U, pz = -(w[1] + ey * t) * U, h = punkt(w[0] + ex * t, w[1] + ey * t, stufe, region).h;
      const qx = -ey, qz = -ex;   // quer zur Rohrachse (Welt: z = -y)
      const dx = ex, dz = -ey;   // Rohrachse in Weltrichtung (Meter)
      stein.push(balken(px - qx * 1.5, pz - qz * 1.5, px + qx * 1.5, pz + qz * 1.5, -1.2, 0.5, h + 1.4));
      // Öffnung zur Wasserseite, knapp vor der Stirnmauer
      rohr.push(balken(px - qx * 0.6 - dx * 0.45, pz - qz * 0.6 - dz * 0.45, px + qx * 0.6 - dx * 0.45, pz + qz * 0.6 - dz * 0.45, -0.6, 0.06, 1.0));
    }
  }
  for (const b of bruecken(stufe, region)) {
    const oben = brueckenHoehe(b, stufe, region);
    const ax = b.a[0] * U, az = -b.a[1] * U, bx = b.b[0] * U, bz = -b.b[1] * U;
    const l = Math.hypot(bx - ax, bz - az);
    if (l < 1) continue;
    const ex = (bx - ax) / l, ez = (bz - az) / l, qx = -ez, qz = ex;
    const breite = b.breite * U;
    // Fahrbahn: 0,4 m starke Platte
    fahrbahn.push(balken(ax, az, bx, bz, oben - 0.4, breite, 0.4));
    // Geländer an beiden Seiten: Handlauf und Pfosten alle 2 m
    for (const s of [-1, 1]) {
      const ox = qx * s * (breite / 2 - 0.1), oz = qz * s * (breite / 2 - 0.1);
      gelaender.push(balken(ax + ox, az + oz, bx + ox, bz + oz, oben + 0.85, 0.12, 0.1));
      for (let t = 0; t <= l + 0.01; t += 2) {
        const px = ax + ex * t + ox, pz = az + ez * t + oz;
        gelaender.push(balken(px - ex * 0.06, pz - ez * 0.06, px + ex * 0.06, pz + ez * 0.06, oben, 0.12, 0.9));
      }
    }
    // Widerlager an beiden Enden (Stein bis unter die Fahrbahn) und Pfeiler im Wasser, höchstens 12 m Spannweite
    for (const t of [0, l]) {
      const px = ax + ex * t, pz = az + ez * t;
      const boden = Math.min(0, punkt(px / U, -pz / U, stufe, region).h);
      stein.push(balken(px - ex * 0.8, pz - ez * 0.8, px + ex * 0.8, pz + ez * 0.8, boden - 0.5, breite + 0.6, oben - 0.4 - boden + 0.5));
    }
    const felder = Math.ceil(l / 12);
    for (let k = 1; k < felder; k++) {
      const t = (k / felder) * l, px = ax + ex * t, pz = az + ez * t;
      const boden = Math.min(-0.3, punkt(px / U, -pz / U, stufe, region).h);
      stein.push(balken(px - ex * 0.5, pz - ez * 0.5, px + ex * 0.5, pz + ez * 0.5, boden - 0.3, breite * 0.8, oben - 0.4 - boden + 0.3));
    }
  }
  if (!fahrbahn.length && !stein.length) return gruppe;
  const farbe = region.farben ?? {};
  const netz = (geos, color, name) => {
    const m = new THREE.Mesh(verbinde(geos), new THREE.MeshLambertMaterial({ color, flatShading: true }));
    m.name = name;
    m.castShadow = schatten;
    m.receiveShadow = schatten;
    gruppe.add(m);
  };
  if (fahrbahn.length) {
    netz(fahrbahn, farbe.weg ?? '#e8e2d2', 'bruecken-fahrbahn');
    netz(gelaender, '#f4f1ea', 'bruecken-gelaender');
  }
  netz(stein, farbe.steinschuettung ?? '#a4b4c0', 'bruecken-stein');
  if (rohr.length) netz(rohr, '#22262a', 'rohr-oeffnung');
  return gruppe;
}
