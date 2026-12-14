// Bootsansicht: Bootsmodelle bauen, Boote anlegen und entfernen, Abreisende aus dem Bild nehmen.
// Teil von render/boat-view.js (docs/bootsansicht.md).
import * as THREE from 'three';
import { addBoat } from '../boat-anim.js';

export function boote(v) {
  const { game, boats } = v;
  // aus den anderen Teilen der Bootsansicht (erst beim Aufruf nachgeschlagen)
  const faehrtWeg = (...a) => v.faehrtWeg(...a);

  // --- Boote bauen --------------------------------------------------------------------------
  function bauModell(info) {
    const size = String(info.groesse ?? 'S').toLowerCase();
    const types = game.boatTypes?.[size];
    if (types?.buildBoat) {
      const entry = types.MODELS?.find?.((m) => m.id === info.modell) ?? info.modell;
      try {
        const g = types.buildBoat(entry, { palette: info.palette ?? 0, id: info.id, sails: false });
        if (g) return { group: g, types };
      } catch (e) {
        console.warn('Bootsmodell nicht baubar:', info.modell, e);
      }
    }
    return { group: ersatzModell(size), types: null };
  }

  // Einfacher Rumpf, falls es fuer die Groesse noch keine Modelle gibt
  function ersatzModell(size) {
    const L = { s: 5, m: 8, l: 12, xl: 25, xxl: 60 }[size] ?? 6;
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(L, L * 0.12, L * 0.33), new THREE.MeshLambertMaterial({ color: '#fffcf6' }));
    hull.position.y = L * 0.04;
    g.add(hull);
    g.userData.boat = { size: size.toUpperCase(), length: L, beam: L * 0.33, draft: L * 0.1, kind: 'motor' };
    return g;
  }

  function erzeuge(info) {
    const vorhanden = boats.get(info.id);
    if (vorhanden) return vorhanden;
    const { group, types } = bauModell(info);
    group.userData.pick = { type: 'boat', id: info.id };
    group.userData.bootName = info.name;
    const anim = addBoat(game, group, {
      id: info.id,
      animate: types?.animateBoat,
      setSails: types?.setSails,
      sails: false,
    });
    const e = { anim, info, group };
    boats.set(info.id, e);
    return e;
  }

  // Abfahrende Boote, die aus dem Bild sind, sind fort: nicht erst bis zum Revierrand fahren.
  // So staut sich auch bei schnellem Vorspulen ueber viele Tage nichts vor der Einfahrt.
  let fortT = 0;
  game.onTick((dt) => {
    fortT += dt;
    if (fortT < 0.5) return;
    fortT = 0;
    for (const [id, e] of [...boats]) {
      // Abreisendes Boot liegt noch in seiner Box: die Spielregeln halten sie belegt, bis es draussen
      // ist ('boat:clear' unten), sonst zeigte die Platzkarte "frei" mit Boot darin
      if (e.faehrt && inBox(e.anim)) {
        // Wer unterwegs (noch nicht fest) abreist, legt nicht ab und meldet kein 'boat:clear': die
        // Box ist frei, sobald das Boot sichtbar aus ihr heraus ist (sonst hielten die Spielregeln sie
        // bis zum Deckel von 300 s belegt, Befund Balancing P17)
        const b = e.anim.berth, L = e.anim.info.length ?? 8;
        if (!e.anim.moored && e.anim.state === 'leaving' && Math.hypot(e.anim.x - b.x, e.anim.z - b.z) > (b.length ?? L) / 2 + L * 0.8) {
          e.anim.berth = null;
          e.anim.lines.length = 0;     // halb gelegte Leinen bleiben nicht am Steg haengen
          game.emit('boot:aus-box', { id });
        } else game.emit('boot:noch-in-box', { id });
      }
      if (verwaist(id, e)) {
        // Boot ohne Auftrag, das die Spielregeln nicht mehr kennen (z. B. nach Vorspulen in den Winter
        // abgewiesen, waehrend es noch unterwegs war): beim zweiten Blick hinaus fahren lassen
        if (e.verwaist) { e.verwaist = false; faehrtWeg(id); } else e.verwaist = true;
        continue;
      }
      e.verwaist = false;
      if (!e.faehrt || e.anim.berth || e.anim.state !== 'leaving') continue;
      if (!game.boatAnim.imBild?.(e.anim.x, e.anim.z, e.anim.info.length)) entferne(id);
    }
  });
  function verwaist(id, e) {
    if (e.faehrt || e.draussen || e.anim.moored || e.anim.state !== 'idle' || e.anim.task || e.anim.tasks.length) return false;
    return !(game.sim?.boote ?? []).some((b) => b.id === id);
  }

  function entferne(id) {
    const e = boats.get(id);
    if (!e) return;
    boats.delete(id);
    // verschwindet ein Boot direkt aus seiner Box (abseits des Bildes, Laden): seine Box ist frei
    const box = inBox(e.anim);
    e.anim.remove();
    if (box) game.emit('boot:aus-box', { id });
  }
  // Liegt das Boot noch an (oder in) einer Box, nicht an Boje oder Anker?
  function inBox(anim) {
    const art = String(anim.berth?.id ?? '');
    return !!art && anim.berth.kind !== 'buoy' && !art.startsWith('boje-') && !art.startsWith('anker-');
  }

  function sucheInfo(id) {
    return game.sim?.boote?.find?.((b) => b.id === id) ?? null;
  }

  Object.assign(v, { erzeuge, entferne, sucheInfo });
}
