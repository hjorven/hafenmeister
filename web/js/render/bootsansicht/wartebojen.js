// Bootsansicht: Wartebojen zeichnen und schaukeln lassen, Lage der Bojen je Stufe.
// Teil von render/boat-view.js (docs/bootsansicht.md).
import * as THREE from 'three';
import { HAFEN } from '../../data/harbor.js';

const U = HAFEN.einheiten?.meterProEinheit ?? 0.62;

// Wartebojen je Stufe in Planeinheiten (x nach Osten, y nach Norden), wie harbor.js.
// Stufe 1 und 2: im See nordoestlich vor Steg A; ab Stufe 3 eine Reihe weiter draussen im See.
const BOJEN = {
  1: [[-100, 56], [-86, 53], [-72, 50]],
  2: [[-112, 86], [-94, 90], [-76, 88], [-58, 92]],
  3: [[-122, 104], [-102, 108], [-82, 105], [-62, 109], [-42, 106], [-22, 110], [-2, 107], [18, 111]],
};
const bySt = (table, stufe) => table[Math.min(3, Math.max(1, stufe | 0))];
export const welt = ([x, y]) => ({ x: x * U, z: -y * U });

export function wartebojen(v) {
  const { game, stufe } = v;

  const bojenGruppe = new THREE.Group();
  bojenGruppe.name = 'wartebojen';
  game.scene.add(bojenGruppe);
  v.bojenStufe = 0;                  // Stufe, fuer die die Bojen zuletzt gebaut wurden (0: noch nie)



  // Wartebojen der Landschaft (render/landschaft) haben Vorrang, dann zeichnet dieses Modul keine eigenen
  const landBojen = () => game.landscape?.warteplaetze?.bojen ?? null;

  function bojenPos() {
    const lb = landBojen();
    if (lb?.length) {
      const n = game.sim?.waitSpotCount?.() ?? lb.length;
      return lb.slice(0, Math.max(1, Math.min(n, lb.length))).map((b) => ({ x: b.x, z: b.z }));
    }
    const list = bySt(BOJEN, stufe());
    const n = game.sim?.waitSpotCount?.() ?? list.length;
    return list.slice(0, Math.max(1, Math.min(n, list.length))).map(welt);
  }

  // --- Wartebojen zeichnen ------------------------------------------------------------------
  const bojeGeo = new THREE.SphereGeometry(0.42, 10, 8);
  const topGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.7, 6);
  const ringGeo = new THREE.TorusGeometry(0.43, 0.07, 6, 14).rotateX(Math.PI / 2);
  const bojeMat = new THREE.MeshLambertMaterial({ color: '#f2c94c', flatShading: true });
  const ringMat = new THREE.MeshLambertMaterial({ color: '#d64541', flatShading: true });
  const topMat = new THREE.MeshLambertMaterial({ color: '#3a3f46' });

  function baueBojen() {
    v.bojenStufe = stufe();
    bojenGruppe.clear();
    if (landBojen()?.length) return;
    bojenPos().forEach((p, i) => {
      const b = new THREE.Group();
      b.name = `boje-${i}`;
      const ball = new THREE.Mesh(bojeGeo, bojeMat);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.05;
      const top = new THREE.Mesh(topGeo, topMat);
      top.position.y = 0.6;
      b.add(ball, ring, top);
      b.position.set(p.x, 0, p.z);
      b.userData.phase = i * 1.7;
      bojenGruppe.add(b);
    });
  }
  game.onTick(() => {
    const t = game.time;
    for (const b of bojenGruppe.children) {
      const ph = b.userData.phase;
      b.position.y = Math.sin(t * 1.6 + ph) * 0.06 - 0.05 + (game.landscape?.pegel ?? 0); // mit dem Pegel (Nordsee, P57)
      b.rotation.x = Math.sin(t * 1.3 + ph) * 0.08;
      b.rotation.z = Math.cos(t * 1.1 + ph) * 0.08;
    }
  });

  Object.assign(v, { bojenPos, baueBojen, topMat });
}
