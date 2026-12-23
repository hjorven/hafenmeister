// Bild der Hafenprojekte (W2-25, docs/hafenprojekte.md): je Projekt ein Modell in vier Teilen, ein Teil je
// fertigem Abschnitt. Während ein Abschnitt gebaut wird, steht ein Gerüst mit Kran daneben. Plätze sucht
// features/ziel-deko.js (game.zielDeko.zusatz) nach denselben Regeln wie für Deko und Erfolgsdinge: auf der
// Wiese beim Hafenmeisterhaus, nie auf Wegen, in Gebäuden, im Wasser oder am Hang.
//
// Schnittstelle: game.hafenprojekteBild = { ort(id) -> { x, z, breite } | null, modelle }
import * as THREE from 'three';
import { IDS } from '../features/hafenprojekte-regeln.js';

// Wunschlage relativ zum Hafenmeisterhaus (Meter, x nach Osten, z nach Süden = Landseite), dreh in Grad
const LAGE = {
  pavillon:      { x: -13, z: 13, dreh: 0 },
  museum:        { x: 14,  z: 14, dreh: 180 },
  leuchtturm:    { x: -19, z: 5,  dreh: 0 },
  museumsschiff: { x: 2,   z: 21, dreh: 90 },
};
const RADIUS = { pavillon: 2.8, museum: 3.4, leuchtturm: 1.9, museumsschiff: 4.6 };

const FARBE = {
  holz: '#9a6b43', holzHell: '#c99a62', holzDunkel: '#5e3f26', stein: '#9a948a', feld: '#7d7468', weiss: '#f4f1ea',
  rot: '#c8453a', dach: '#6d5a3a', reet: '#b49a62', gruen: '#4f8a4b', rasen: '#6fa35a', eisen: '#3b4048',
  glas: '#ffe7a3', gelb: '#f2c14e', blau: '#2f6f8f', rumpf: '#2e3b4a', segel: '#e9e0c9', geruest: '#d9a441',
};

export function bildInit(game, { gebaut, imBau }) {
  const M = Object.fromEntries(Object.entries(FARBE).map(([k, c]) => [k, new THREE.MeshLambertMaterial({ color: c, flatShading: true })]));
  const licht = new THREE.MeshBasicMaterial({ color: '#fff2b0' });
  const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };
  const zyl = (r1, r2, h, m, x = 0, y = 0, z = 0, seg = 10) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); o.position.set(x, y, z); o.castShadow = true; return o; };
  const kegel = (r, h, m, x = 0, y = 0, z = 0, seg = 8) => { const o = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), m); o.position.set(x, y, z); o.castShadow = true; return o; };
  const gruppe = (...k) => { const g = new THREE.Group(); for (const x of k) if (x) g.add(x); return g; };

  // ---------------------------------------------------------------- Modelle: vier Teile je Projekt
  const BAU = {
    pavillon() {
      const r = 2.1;
      const t1 = gruppe(zyl(r + 0.6, r + 0.6, 0.06, M.rasen, 0, 0.03, 0, 16), zyl(r, r + 0.1, 0.35, M.stein, 0, 0.2, 0, 8));
      const t2 = new THREE.Group();
      for (let i = 0; i < 8; i++) {
        const w = (i / 8) * Math.PI * 2;
        t2.add(zyl(0.09, 0.09, 2.3, M.weiss, Math.cos(w) * (r - 0.2), 1.5, Math.sin(w) * (r - 0.2), 6));
        if (i % 2) t2.add(box(0.06, 0.5, 1.5, M.weiss, Math.cos(w + 0.39) * (r - 0.2), 0.65, Math.sin(w + 0.39) * (r - 0.2)).rotateY(-w - 0.39));
      }
      const t3 = gruppe(kegel(r + 0.35, 1.4, M.gruen, 0, 3.35, 0, 8), zyl(0.03, 0.03, 0.8, M.eisen, 0, 4.4, 0, 4), box(0.35, 0.18, 0.02, M.gelb, 0.17, 4.6, 0));
      const t4 = new THREE.Group();
      for (let i = 0; i < 16; i++) {
        const w = (i / 16) * Math.PI * 2;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 5, 4), licht);
        b.position.set(Math.cos(w) * (r + 0.25), 2.6, Math.sin(w) * (r + 0.25));
        t4.add(b);
      }
      for (const [x, z, d] of [[0, r + 1.2, 0], [r + 1.2, 0, 90]]) {
        const bank = gruppe(box(1.4, 0.08, 0.4, M.holz, 0, 0.45, 0), box(1.4, 0.4, 0.06, M.holz, 0, 0.7, -0.2), box(0.08, 0.45, 0.35, M.eisen, -0.6, 0.22, 0), box(0.08, 0.45, 0.35, M.eisen, 0.6, 0.22, 0));
        bank.position.set(x, 0, z); bank.rotation.y = THREE.MathUtils.degToRad(d);
        t4.add(bank);
      }
      return [t1, t2, t3, t4];
    },
    museum() {
      const t1 = gruppe(box(5.2, 0.3, 3.6, M.stein, 0, 0.15, 0), box(4.8, 2.0, 3.2, M.weiss, 0, 1.3, 0),
        box(0.9, 1.4, 0.06, M.holzDunkel, 0, 1.0, 1.63), box(0.8, 0.7, 0.05, M.blau, -1.6, 1.5, 1.63), box(0.8, 0.7, 0.05, M.blau, 1.6, 1.5, 1.63));
      const dach = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 2.3, 1.8, 4, 1), M.reet);
      dach.rotation.y = Math.PI / 4; dach.scale.set(1.5, 1, 1); dach.position.set(0, 3.2, 0); dach.castShadow = true;
      const t2 = gruppe(dach, box(0.3, 0.8, 0.3, M.rot, 1.3, 3.8, 0));
      const boot = gruppe(box(2.2, 0.45, 0.8, M.blau, 0, 0.75, 0), box(1.9, 0.08, 0.6, M.holzHell, 0, 1.0, 0), box(0.2, 0.5, 0.6, M.holz, -0.8, 0.25, 0), box(0.2, 0.5, 0.6, M.holz, 0.8, 0.25, 0));
      boot.position.set(-1.4, 0, 3.0);
      const ankerStk = gruppe(zyl(0.08, 0.08, 1.4, M.eisen, 0, 0.7, 0, 6), box(1.0, 0.1, 0.1, M.eisen, 0, 0.15, 0), box(0.7, 0.08, 0.08, M.eisen, 0, 1.3, 0));
      ankerStk.position.set(1.6, 0, 3.0);
      const t3 = gruppe(boot, ankerStk, box(0.8, 0.5, 0.6, M.holzHell, 2.6, 0.25, 2.4));
      const fahne = (x, m) => gruppe(zyl(0.04, 0.04, 3.2, M.weiss, x, 1.6, 0, 5), box(0.7, 0.45, 0.02, m, x + 0.36, 2.9, 0));
      const schild = gruppe(box(0.1, 1.0, 0.1, M.holz, -0.6, 0.5, 0), box(0.1, 1.0, 0.1, M.holz, 0.6, 0.5, 0), box(1.6, 0.55, 0.08, M.holzDunkel, 0, 1.05, 0), box(1.3, 0.3, 0.09, M.gelb, 0, 1.05, 0));
      schild.position.set(0, 0, 4.2);
      const f = gruppe(fahne(-2.4, M.blau), fahne(-1.7, M.rot));
      f.position.z = 3.9;
      return [t1, t2, t3, gruppe(schild, f)];
    },
    leuchtturm() {
      const t1 = gruppe(zyl(1.5, 1.7, 0.9, M.feld, 0, 0.45, 0, 10), box(0.7, 0.5, 0.06, M.holzDunkel, 0, 0.45, 1.6));
      const turm = zyl(0.85, 1.15, 6.0, M.weiss, 0, 3.9, 0, 12);
      const t2 = gruppe(turm, box(0.4, 0.6, 0.06, M.holzDunkel, 0, 1.3, 1.05));
      const t3 = gruppe(zyl(1.07, 1.12, 0.9, M.rot, 0, 2.3, 0, 12), zyl(0.97, 1.02, 0.9, M.rot, 0, 4.1, 0, 12), zyl(0.88, 0.92, 0.8, M.rot, 0, 5.85, 0, 12));
      const lampe = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.8, 8), new THREE.MeshBasicMaterial({ color: '#c9b46a' }));
      lampe.position.y = 7.6;
      lampe.userData.leuchte = true;
      const t4 = gruppe(zyl(1.15, 1.15, 0.12, M.eisen, 0, 6.95, 0, 12), lampe, kegel(0.75, 0.7, M.rot, 0, 8.35, 0, 8), zyl(0.02, 0.02, 0.5, M.eisen, 0, 8.9, 0, 4));
      return [t1, t2, t3, t4];
    },
    museumsschiff() {
      const t1 = new THREE.Group();
      const rumpf = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.65, 8.5, 8, 1), M.rumpf);
      rumpf.rotation.z = Math.PI / 2; rumpf.scale.set(1, 1, 0.75); rumpf.position.y = 1.55; rumpf.castShadow = true;
      t1.add(rumpf, kegel(0.95, 1.4, M.rumpf, 4.9, 1.55, 0, 8).rotateZ(-Math.PI / 2));
      for (const x of [-2.8, 0, 2.8]) t1.add(box(0.5, 0.9, 1.6, M.holz, x, 0.45, 0));
      t1.add(box(9.4, 0.12, 0.08, M.rot, 0.2, 1.15, 0.95), box(9.4, 0.12, 0.08, M.rot, 0.2, 1.15, -0.95));
      const t2 = gruppe(box(8.6, 0.12, 1.8, M.holzHell, 0.2, 2.45, 0), box(1.3, 0.9, 1.2, M.holz, -3.0, 3.0, 0), box(1.1, 0.06, 1.0, M.dach, -3.0, 3.48, 0));
      const t3 = gruppe(zyl(0.09, 0.12, 6.5, M.holzDunkel, 1.6, 5.7, 0, 6), zyl(0.08, 0.1, 5.2, M.holzDunkel, -1.4, 5.0, 0, 6),
        box(0.06, 0.06, 2.8, M.holzDunkel, 1.6, 6.8, 0), box(0.06, 0.06, 2.4, M.holzDunkel, -1.4, 5.9, 0), zyl(0.05, 0.05, 2.6, M.holzDunkel, 5.6, 2.9, 0, 5).rotateZ(1.25));
      const segel = (x, y, h, w) => { const s = box(0.05, h, w, M.segel, x + 0.15, y, 0); s.castShadow = true; return s; };
      const t4 = gruppe(segel(1.6, 5.3, 2.6, 2.4), segel(-1.4, 4.6, 2.0, 2.0), box(0.6, 0.4, 0.02, M.rot, 1.6, 9.1, 0.3), box(0.5, 0.35, 0.02, M.blau, -1.4, 7.75, 0.3));
      // Takelage: Wanten vom Masttopp zum Deck (dünne Linien)
      const leinen = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(1.6, 8.9, 0), new THREE.Vector3(1.6, 2.5, 0.9), new THREE.Vector3(1.6, 8.9, 0), new THREE.Vector3(1.6, 2.5, -0.9),
        new THREE.Vector3(1.6, 8.9, 0), new THREE.Vector3(6.4, 3.4, 0), new THREE.Vector3(-1.4, 7.6, 0), new THREE.Vector3(1.6, 8.9, 0),
        new THREE.Vector3(-1.4, 7.6, 0), new THREE.Vector3(-4.0, 2.6, 0),
      ]);
      t4.add(new THREE.LineSegments(leinen, new THREE.LineBasicMaterial({ color: '#2b2b2b' })));
      return [t1, t2, t3, t4];
    },
  };

  // Gerüst mit kleinem Kran: steht neben dem Modell, solange ein Abschnitt gebaut wird
  function geruest(radius, hoehe) {
    const g = new THREE.Group();
    const s = radius * 1.05;
    for (const [x, z] of [[-s, -s], [s, -s], [-s, s], [s, s]]) g.add(box(0.12, hoehe, 0.12, M.geruest, x, hoehe / 2, z));
    for (let y = 1.2; y < hoehe; y += 1.6) {
      g.add(box(2 * s, 0.08, 0.5, M.holzHell, 0, y, s), box(2 * s, 0.08, 0.5, M.holzHell, 0, y, -s));
      g.add(box(0.5, 0.08, 2 * s, M.holzHell, s, y, 0), box(0.5, 0.08, 2 * s, M.holzHell, -s, y, 0));
    }
    const kran = gruppe(box(0.25, hoehe + 2, 0.25, M.gelb, s + 1.2, (hoehe + 2) / 2, -s), box(0.2, 0.2, s * 1.6 + 1.2, M.gelb, s + 1.2, hoehe + 2, -s + (s * 1.6 + 1.2) / 2 - 0.6),
      zyl(0.02, 0.02, 1.4, M.eisen, s + 1.2, hoehe + 1.3, s * 0.6, 4));
    g.add(kran);
    g.userData.kran = kran;
    return g;
  }
  const HOEHE = { pavillon: 4.5, museum: 4.2, leuchtturm: 9, museumsschiff: 6 };

  const modelle = new Map();
  for (const id of IDS) {
    const bau = BAU[id];
    if (!bau) continue;
    const objekt = new THREE.Group();
    objekt.name = `hafenprojekt-${id}`;
    const teile = bau();
    for (const t of teile) { t.visible = false; objekt.add(t); }
    const ger = geruest(RADIUS[id] * 0.8, HOEHE[id] ?? 5);
    ger.visible = false;
    objekt.add(ger);
    objekt.userData.pick = { type: 'hafenprojekt', id };
    modelle.set(id, { objekt, teile, geruest: ger });
  }

  function zeichne() {
    const b = imBau();
    for (const [id, m] of modelle) {
      const n = gebaut(id);
      m.teile.forEach((t, i) => { t.visible = i < n; });
      m.geruest.visible = b?.id === id;
    }
  }

  const zd = () => game.zielDeko;
  let angemeldet = false;
  function anmelden() {
    if (angemeldet) return true;
    if (!zd()?.zusatz) return false;
    angemeldet = true;
    for (const [id, m] of modelle) {
      zd().zusatz(`projekt-${id}`, { lage: LAGE[id], radius: RADIUS[id], objekt: m.objekt, da: () => gebaut(id) > 0 || imBau()?.id === id });
    }
    return true;
  }
  function aufbauen() {
    zeichne();
    if (anmelden()) zd().aufbauen();
  }

  // Bewegung: Kran schwenkt, Lichter am Abend, Leuchtfeuer dreht nachts
  let zeit = 0;
  game.onTick?.((dt) => {
    zeit += dt;
    const nacht = !!game.landscape?.licht?.zustand?.nacht;
    for (const [id, m] of modelle) {
      if (!m.objekt.visible) continue;
      if (m.geruest.visible) m.geruest.userData.kran.rotation.y = Math.sin(zeit * 0.4) * 0.35;
      if (id === 'leuchtturm') {
        const l = m.teile[3].children.find((c) => c.userData.leuchte);
        if (l) l.material.color.set(nacht && Math.sin(zeit * 2.2) > 0.2 ? '#fff6c0' : '#c9b46a');
      }
    }
  });

  game.on('hafenprojekt:beauftragt', () => setTimeout(aufbauen, 0));
  game.on('hafenprojekt:fertig', (e) => {
    aufbauen();
    const m = modelle.get(e?.id);
    if (m) zd()?.huepfen?.(m.teile[(e.nr ?? 1) - 1]);
  });
  game.on('sim:change', (e) => { if (e?.reason === 'load' || e?.reason === 'hafenprojekt') setTimeout(aufbauen, 0); });

  let versuche = 0;
  (function warte() {
    if (zd()?.zusatz) { aufbauen(); return; }
    if (++versuche < 120) setTimeout(warte, 250);
  }());
  game.on('ready', aufbauen);

  function ort(id) {
    const l = zd()?.lage?.(`projekt-${id}`);
    return l ? { x: l.x, z: l.z, breite: Math.max(24, RADIUS[id] * 6) } : null;
  }
  game.hafenprojekteBild = { ort, modelle };
  return game.hafenprojekteBild;
}
