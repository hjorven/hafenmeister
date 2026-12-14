// Bootsansicht: Ankerlicht bei Nacht und Bezahlt-Baendchen (Wimpel) am Bug.
// Teil von render/boat-view.js (docs/bootsansicht.md).
import * as THREE from 'three';
import { wimpelAn } from '../wimpel-regel.js';

export function bootszeichen(v) {
  const { game, boats } = v;

  // --- Ankerlicht: nachts brennt an Booten an Boje oder Anker ein weisses Licht oben am Mast --------
  const lichtGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const lichtMat = new THREE.MeshBasicMaterial({ color: '#fff6d8' });
  const glanzMat = new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.35, depthWrite: false });
  const glanzGeo = new THREE.SphereGeometry(0.5, 10, 8);
  function ankerlicht(e) {
    if (e.licht) return e.licht;
    const box = new THREE.Box3().setFromObject(e.group);
    const l = new THREE.Mesh(lichtGeo, lichtMat);
    l.add(new THREE.Mesh(glanzGeo, glanzMat));
    l.name = 'ankerlicht';
    // lokal ueber der Mitte (Mast), knapp unter der hoechsten Stelle
    l.position.set(0, Math.max(0.8, box.max.y - e.group.position.y - 0.1), 0);
    l.visible = false;
    e.group.add(l);
    e.licht = l;
    return l;
  }
  game.onTick(() => {
    const nacht = game.landscape?.licht?.zustand?.nacht ?? 0;
    for (const e of boats.values()) {
      const an = nacht > 0.35 && e.anim.moored && e.anim.berth?.kind === 'buoy';
      if (an) ankerlicht(e).visible = true;
      else if (e.licht) e.licht.visible = false;
    }
  });

  // --- Bezahlt-Baendchen: wie im echten Hafen haengt nach dem Bezahlen ein farbiges Band am Bugkorb.
  // Die Farbe wechselt jeden Tag (so sieht der Hafenmeister auf dem Rundgang, wer fuer heute bezahlt hat).
  // Nur Gaeste; Dauerlieger haben ihren Platz fuer die Saison.
  // kein Rot und kein Gruen: die haben schon die Platzschilder (frei/belegt)
  const BAND_FARBEN = ['#ffbe0b', '#3a86ff', '#ff6fb5', '#fb8500', '#8338ec', '#00b4d8', '#f1fa3c'];
  const bandMats = BAND_FARBEN.map((c) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.45 }));
  const stangeMat = new THREE.MeshLambertMaterial({ color: '#d9dde2' });
  const randWeiss = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  const _bv = new THREE.Vector3();
  function bandFarbe() {
    const st = game.sim?.state ?? game.state;
    const tag = st?.day ?? 1;
    return bandMats[((tag % bandMats.length) + bandMats.length) % bandMats.length];
  }
  // Hoehe des Decks am Bug: hoechster Punkt im vorderen Zehntel des Rumpfs (ohne Mast und Aufbau)
  function bugHoehe(group, L, von = 0.36, bis = 0.47, breit = 0.6, hoch = 3) {
    group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
    let y = 0;
    group.traverse((o) => {
      const pos = o.geometry?.attributes?.position;
      if (!pos || !o.isMesh) return;
      const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < pos.count; i += Math.max(1, pos.count >> 9)) {
        _bv.fromBufferAttribute(pos, i).applyMatrix4(m);
        if (_bv.x > L * von && _bv.x < L * bis && Math.abs(_bv.z) < breit && _bv.y < hoch) y = Math.max(y, _bv.y);
      }
    });
    return y || 0.8;
  }
  function baendchen(e) {
    if (e.band) return e.band;
    const L = e.anim.info.length, B = e.anim.info.beam;
    const g = new THREE.Group();
    g.name = 'bezahlt-band';
    // Gross genug fuer die normale Ansicht: Wimpel etwa ein Viertel der Bootslaenge, und hoeher als
    // alles auf dem Vorschiff (Persenning, Kajuete), damit nichts ihn verdeckt.
    const lang = clamp(L * 0.28, 1.6, 4);
    const deck = bugHoehe(e.group, L);
    const oben = Math.max(deck + 0.5, bugHoehe(e.group, L, 0.05, 0.5, B / 2, 4.5) + 0.35);
    const stab = oben - deck;
    const stange = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, stab, 5), stangeMat);
    stange.position.y = stab / 2;
    g.add(stange);
    // Wimpel: Dreieck, das vom Stab nach achtern weht, fast waagerecht, damit man es von oben sieht;
    // ein weisser Rand dahinter hebt ihn von Deck und Wasser ab
    const dreieck = (l, b) => {
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -b / 2, 0, 0, b / 2, -l, 0, 0], 3));
      wg.computeVertexNormals();
      return wg;
    };
    const band = new THREE.Mesh(dreieck(lang, lang * 0.45), bandFarbe());
    band.position.y = stab;
    band.rotation.x = 0.2;
    const rand = new THREE.Mesh(dreieck(lang * 1.12, lang * 0.6).translate(lang * 0.06, -0.03, 0), randWeiss);
    band.add(rand);
    g.add(band);
    g.userData.band = band;
    g.position.set(L * 0.42, deck, 0);
    g.visible = false;
    e.group.add(g);
    e.band = g;
    return g;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let bandT = 0;
  // Jede Aenderung in den Spielregeln (neuer Tag, Kassieren, Abrechnung) gleich im naechsten Bild pruefen.
  game.on('sim:change', () => { bandT = 1; });
  game.onTick((dt) => {
    const t = game.time;
    bandT += dt;
    const pruefen = bandT > 0.4;
    if (pruefen) bandT = 0;
    const st = game.sim?.state ?? game.state;
    for (const [id, e] of boats) {
      if (pruefen) {
        const sb = st?.boats?.[id];
        const an = wimpelAn({
          imSpiel: !!sb, dauerlieger: !!sb?.stationed, bezahlt: !!sb && !!game.sim?.istBezahlt?.(id),
          abgerechnet: !!e.abgerechnet, faehrt: !!e.faehrt, anBoje: e.anim.berth?.kind === 'buoy',
          fest: !!e.anim.moored, legtAb: e.anim.state === 'casting-off',
        });
        if (an) {
          const g = baendchen(e);
          if (!g.visible) { g.visible = true; g.userData.t0 = t; g.userData.band.material = bandFarbe(); }
        } else if (e.band) e.band.visible = false;
      }
      // im Wind flattern, beim Erscheinen kurz aufspringen
      const g = e.band;
      if (g?.visible) {
        const b = g.userData.band;
        b.rotation.y = Math.sin(t * 5 + id) * 0.25;
        b.rotation.z = -0.15 + Math.sin(t * 7.3 + id * 2) * 0.08;
        const k = Math.min(1, (t - (g.userData.t0 ?? 0)) * 4);
        g.scale.setScalar(Math.max(0.01, k * (1 + Math.max(0, 0.25 - (t - (g.userData.t0 ?? 0))) * 1.6)));
      }
    }
  });

  // Wimpel gleich im naechsten Bild pruefen (Kassieren, siehe muenzen.js)
  const bandSofort = () => { bandT = 1; };
  Object.assign(v, { bandSofort });
}
