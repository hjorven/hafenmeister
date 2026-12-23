// Grundrisse fuer das Wegenetz der Menschen (people/netz.js), aus render/people.js ausgelagert (Welle 2 W2-07,
// Dateigroesse): Gebaeude und Dienste als Ziele mit Tuer oder Umriss, alles Hohe an Land als Hindernis.
// Einheiten: Planeinheiten (x nach Osten, y nach Norden = -z der Welt).
import * as THREE from 'three';
import { HAFEN } from '../data/harbor.js';
import * as P from '../data/people.js';

const U = HAFEN.einheiten?.meterProEinheit ?? 0.62;

export function gebaeudeListe(game) {
  const b = game.buildings;
  if (!b?.items) return [];
  const box = new THREE.Box3();
  const out = [];
  const grundriss = () => [box.min.x / U, -box.max.z / U, box.max.x / U, -box.min.z / U];
  for (const it of b.items) {
    if (!it.mesh || !it.mesh.parent || !it.mesh.visible) continue;
    if (it.art === 'molenfeuer' || it.art === 'wellenbrecher' || it.art === 'bootsschuppen') continue;
    const p = it.mesh.position;
    box.setFromObject(it.mesh);
    const e = b.eingang?.(it.id);
    out.push({
      id: it.id, art: it.art,
      x: p.x / U, y: -p.z / U,
      halbBreite: (box.max.x - box.min.x) / 2 / U,
      box: it.art === 'seebruecke' || it.art === 'strandkoerbe' ? null : grundriss(),
      dreh: it.mesh.rotation.y,
      tuer: e && it.art !== 'strandkoerbe' ? { x: e.x / U, y: -e.z / U } : null,
    });
  }
  // Angebote an Land aus den Services (Bäcker, Café, Eisdiele ...), sobald gebaut
  for (const c of game.services?.gruppe?.children ?? []) {
    const id = c.name?.startsWith('service-') ? c.name.slice(8) : null;
    if (!id || !P.SERVICE_ZIELE.includes(id) || !c.visible) continue;
    box.setFromObject(c);
    out.push({ id: `service-${id}`, art: id, x: c.position.x / U, y: -c.position.z / U,
      halbBreite: (box.max.x - box.min.x) / 2 / U, box: null, tuer: null, umriss: grundriss() });
  }
  // Bänke am Wasser (P60, features/verschoenern.js): Sitzplatz mit Blick (blick wie a.blick)
  for (const b of game.verschoenern?.ziele?.() ?? []) out.push(b);
  return out;
}

// Alles, was sonst an Land steht und im Weg ist: Teile der Gebaeude, Services und Anlagen (Werft, Winterlager,
// Fischhalle ...). Je Mesh der Grundriss, wenn es hoeher als 1 m ist; Flaches (Stege, Wege, Plaetze) zaehlt nicht,
// Riesiges (Gelaende, Wasserflaechen) auch nicht.
export function hindernisListe(game) {
  const out = [];
  const box = new THREE.Box3();
  for (const gruppe of [game.services?.gruppe, game.buildings?.group, game.scene?.getObjectByName?.('ziel-deko'), game.scene?.getObjectByName?.('verschoenern')]) {
    if (!gruppe) continue;
    gruppe.updateMatrixWorld?.(true);
    gruppe.traverseVisible?.((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry) return;
      // Bauplätze (Schild mit Ring, services.js 'bauplatz-...') sind kein Hindernis: der Ring liegt flach,
      // sein Grundriss sperrte aber 10 x 10 Einheiten, an Slip und Bootsverleih den ganzen Weg zu Steg F
      if (unterBauplatz(o, gruppe)) return;
      // Terminals am Außenhafen (Kreuzfahrt, Fähre) sind Durchgang: Fahrgäste gehen hindurch an Bord, und der
      // Wellenbrecher dahinter ist der einzige Weg zu Kai, Seepiers und Seenotrettern (Welle 1 menschen A1)
      if (unterDurchgang(o, gruppe)) return;
      box.setFromObject(o);
      if (box.isEmpty() || box.max.y - box.min.y < 1) return;
      const bx = box.max.x - box.min.x, bz = box.max.z - box.min.z;
      if (bx > 45 || bz > 45 || bx * bz < 0.3) return;
      out.push({ box: [box.min.x / U, -box.max.z / U, box.max.x / U, -box.min.z / U] });
    });
  }
  return out;
}

const DURCHGANG = new Set(['service-kreuzfahrtterminal', 'service-faehre']);
function unterDurchgang(o, bis) {
  for (let p = o; p && p !== bis; p = p.parent) if (DURCHGANG.has(p.name)) return true;
  return false;
}
function unterBauplatz(o, bis) {
  for (let p = o; p && p !== bis; p = p.parent) if (p.name?.startsWith('bauplatz-')) return true;
  return false;
}
