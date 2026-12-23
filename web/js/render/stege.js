// Stege und Liegeplaetze in 3D, gebaut aus web/js/data/harbor.js.
// Gehoert dem Thread "Haefen mit echten Satellitenbildern vergleichen". Vorbilder: docs/vorbilder.md
//
// Holzstege stehen auf Pfaehlen (Steg A, B, C, Stichsteg, Fischersteg), Schwimmstege liegen
// flach auf Schwimmkoerpern mit Fuehrungspfaehlen (Steg D, Dienststege), der Kai bekommt eine
// Betonkante mit Pollern. Boxen haben zwei Heckpfaehle (Dalben) am seeseitigen Ende,
// Fingerplaetze je zwei Boote zwischen zwei Fingerstegen.
//
// Schnittstelle:
//   game.stege.setStage(n)            baut die Stege der Stufe n (1 bis 5, hoehere wie 5)
//   game.stege.highlight(ids, farbe)  Liegeplaetze einfaerben, z. B. passende Plaetze fuer ein Boot.
//                                     ids = Liste von Platz-ids (A01, D07 ...), [] oder null loescht
//   game.stege.deckHoehe(bauart)     Hoehe der Laufflaeche: holz 0,86 m, schwimmsteg 0,46 m, kai 1,3 m
//   game.stege.platz(id)              { id, x, z, richtung, mesh } in Weltkoordinaten der aktuellen Stufe
//   Antippen: Steg-Teile tragen userData.pick = { type: 'jetty', id: 'A' }, Liegeplaetze
//   userData.pick = { type: 'berth', id: 'A01' } (ids wie in harbor.js).
//   Ereignis 'stufe' (Zahl) baut neu, beim Start gilt game.state.stufe oder ?stufe=n.
//   Nur gebaute Plaetze stehen als Steg im Wasser (Start, gekaufte Stegprojekte, Stufenausbau aus
//   game.sim). Kaufbare Stegprojekte erscheinen als heller Bauplatz mit pick { type: 'buildsite',
//   id: projektId }; Antippen oeffnet die Bauen-Karte. Projekte spaeterer Stufen sind unsichtbar.
//   game.stege.bauplaetze() liefert die ids der sichtbaren Bauplaetze.
//   game.stege.gebaut()     was wirklich steht: { stufe, sig, stege: [{ steg, bauart, punkte }],
//                           plaetze: Set der gebauten Platz-ids }. Nur Teilstuecke, die gebaut sind
//                           (Bauplaetze und Projekte spaeterer Stufen fehlen). Die Fussgaenger
//                           (people/netz.js) laufen nur darauf. Ereignis 'stege' meldet jede Aenderung.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HAFEN } from '../data/harbor.js';
import { ECONOMY } from '../data/economy.js';
import { region as regionNach } from './landschaft/regionen.js';
import { bildStufe } from '../data/stufen-grenzen.js';
import { stufe0Standard } from '../features/anfang-regeln.js';
import { hasSave } from '../save/storage.js';

const U = HAFEN.einheiten?.meterProEinheit ?? 0.62;
// Plätze nach id (HAFEN.plaetze wird beim Stegbild neu gesetzt, darum erst beim Aufruf lesen)
let platzMap = { liste: null, map: null };
const HAFEN_PLATZ = () => {
  if (platzMap.liste !== HAFEN.plaetze) platzMap = { liste: HAFEN.plaetze, map: new Map(HAFEN.plaetze.map((p) => [p.id, p])) };
  return platzMap.map;
};
const W = (x, y) => new THREE.Vector3(x * U, 0, -y * U);

const FARBE = {
  planke: '#d9b27c', planke2: '#c79d68', pfahl: '#4f4852', kappe: '#f4f1ea',
  schwimm: '#e3e0d8', schwimmer: '#8d939a', beton: '#c9c4ba', kante: '#f2c94c',
  poller: '#3a3f46', markierung: '#ffd23f',
};

function mat(c) { return new THREE.MeshLambertMaterial({ color: c, flatShading: true }); }

export function init(game) {
  const M = Object.fromEntries(Object.entries(FARBE).map(([k, c]) => [k, mat(c)]));
  M.bauflaeche = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.3, depthWrite: false });
  M.baurand = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 });
  const root = new THREE.Group();
  root.name = 'stege';
  game.scene.add(root);

  // Gemeinsame Geometrien
  const pfahlGeo = new THREE.CylinderGeometry(0.16, 0.16, 2.6, 6);
  // Nordsee (P57): Stege und Kai stehen um landPlus höher (über Springhochwasser), Pfähle reichen bis unter
  // Niedrigwasser. Liegeplatzflächen, Fingerstege und Bauplätze schwimmen mit dem Pegel (game.landscape.pegel).
  const hoch = () => (game.landscape?.region === 'nordsee' ? regionNach('nordsee').gelaende?.landPlus ?? 0 : 0);
  // Nordsee (P57): Das Bojenfeld liegt auf einer Plate im Watt; Grund so viele Meter unter dem mittleren Wasser
  const platte = () => (hoch() && ECONOMY.nordsee?.trockenfallen ? ECONOMY.nordsee.trockenfallen.platte : null);
  // Pfahl von unten bis oben (Meter in seiner Gruppe) strecken
  function strecken(m, geoHoehe, oben, unten) {
    const len = oben - unten;
    m.scale.y = len / geoHoehe;
    m.position.y = unten + len / 2;
  }
  const schwimmend = [];   // [mesh, Grundhöhe] folgen dem Pegel
  const dalbeGeo = new THREE.CylinderGeometry(0.18, 0.2, 3.2, 6);
  const kappeGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.18, 6);
  const pollerGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.6, 8);

  let stufe = 0;
  let plaetze = new Map();
  let gruppe = null;

  // ---------------------------------------------------------------- Zusammenfassen
  // Feste Teile (Planken, Pfaehle, Poller, Finger) einer Gruppe werden je Material zu einem Mesh
  // zusammengelegt: hunderte Einzel-Meshes kosten sonst spuerbar Bildzeit. Antippbare Teile
  // (userData.pick, Bauplaetze) bleiben einzeln.
  const fest = new Set(Object.keys(FARBE).map((k) => M[k]));
  function zusammenfassen(g) {
    const jeMat = new Map();
    for (const o of [...g.children]) {
      if (!o.isMesh || !fest.has(o.material) || o.userData.pick || o.userData.bauplatz || o.userData.schwimmt || o.children.length) continue;
      o.updateMatrix();
      const geo = o.geometry.clone().applyMatrix4(o.matrix);
      if (!geo.index) continue;
      if (!jeMat.has(o.material)) jeMat.set(o.material, []);
      jeMat.get(o.material).push(geo);
      g.remove(o);
      if (![pfahlGeo, dalbeGeo, kappeGeo, pollerGeo].includes(o.geometry)) o.geometry.dispose();
    }
    for (const [material, geos] of jeMat) {
      const m = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], material);
      if (geos.length > 1) geos.forEach((x) => x.dispose());
      m.userData.zusammengefasst = geos.length;
      g.add(m);
    }
  }

  // Unsichtbare Platzflaeche: wird erst gezeichnet, wenn jemand sie einfaerbt (opacity > 0).
  // Andere Module setzen nur opacity, deshalb schaltet der Setter die Sichtbarkeit mit.
  // Bojenfeld (P36): Muringbojen
  const BOJE_R = 5.5;
  const bojeFlaecheGeo = new THREE.CircleGeometry(BOJE_R, 28).rotateX(-Math.PI / 2);
  const bojeKugelGeo = new THREE.SphereGeometry(0.55, 12, 9);
  const bojeBandGeo = new THREE.CylinderGeometry(0.565, 0.565, 0.22, 12).translate(0, 0.08, 0);
  const bojeRingGeo = new THREE.TorusGeometry(0.2, 0.05, 6, 12);
  M.bojeWeiss = new THREE.MeshLambertMaterial({ color: '#f4f1ea', flatShading: true });
  M.bojeBlau = new THREE.MeshLambertMaterial({ color: '#2f5d8a', flatShading: true });
  M.bojeRing = new THREE.MeshLambertMaterial({ color: '#8a8f96', flatShading: true });
  let bojen = [];
  game.onTick?.(() => {
    if (!bojen.length) return;
    const t = game.time ?? performance.now() / 1000;
    for (const b of bojen) {
      const ph = b.userData.phase;
      // mit dem Pegel (Nordsee, P57); auf der Plate im Watt liegt die Boje bei Ebbe auf dem Grund
      const pg = game.landscape?.pegel ?? 0;
      if (b.userData.grund != null && pg < b.userData.grund + 0.05) {
        b.position.y = b.userData.grund; b.rotation.set(0.25, 0, 0.12);
        continue;
      }
      b.position.y = Math.sin(t * 1.5 + ph) * 0.05 - 0.05 + pg;
      b.rotation.x = Math.sin(t * 1.2 + ph) * 0.07;
      b.rotation.z = Math.cos(t * 1.05 + ph) * 0.07;
    }
  });

  function platzMaterial() {
    const m = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false });
    let wert = 0;
    Object.defineProperty(m, 'opacity', {
      get: () => wert,
      set: (v) => { wert = v; m.visible = v > 0.001; },
      configurable: true,
    });
    m.opacity = 0;
    return m;
  }

  // ---------------------------------------------------------------- Stegteile
  function segment(a, b, breite, hoehe, dicke, material) {
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len + breite * 0.5, dicke, breite), material);
    m.position.set((a.x + b.x) / 2, hoehe, (a.z + b.z) / 2);
    m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    return m;
  }

  function holzsteg(linie, g) {
    const b = Math.max(1.2, linie.breite * U);
    const pts = linie.punkte.map(([x, y]) => W(x, y));
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], e = pts[i + 1];
      g.add(segment(a, e, b, 0.75, 0.22, M.planke));
      // Pfaehle alle 3,5 m an beiden Seiten, Laengsbalken als dunklere Kante
      const len = a.distanceTo(e);
      const dir = e.clone().sub(a).normalize();
      const quer = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(b / 2 - 0.1);
      const n = Math.max(1, Math.round(len / 3.5));
      for (let k = 0; k <= n; k++) {
        const p = a.clone().addScaledVector(dir, (len * k) / n);
        for (const s of [1, -1]) {
          const pf = new THREE.Mesh(pfahlGeo, M.pfahl);
          pf.position.set(p.x + quer.x * s, -0.3, p.z + quer.z * s);
          if (hoch()) strecken(pf, 2.6, 1.0, -2.2 - hoch());
          g.add(pf);
        }
      }
      const kante = segment(a, e, b + 0.12, 0.6, 0.14, M.planke2);
      g.add(kante);
    }
  }

  function schwimmsteg(linie, g) {
    const b = Math.max(0.9, linie.breite * U);
    const pts = linie.punkte.map(([x, y]) => W(x, y));
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], e = pts[i + 1];
      g.add(segment(a, e, b, 0.38, 0.16, M.schwimm));
      g.add(segment(a, e, b * 0.9, 0.12, 0.3, M.schwimmer));
      const len = a.distanceTo(e);
      const dir = e.clone().sub(a).normalize();
      const quer = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(b / 2 + 0.25);
      const n = Math.max(1, Math.round(len / 12));
      for (let k = 0; k <= n; k++) {
        const p = a.clone().addScaledVector(dir, (len * k) / n);
        const pf = new THREE.Mesh(dalbeGeo, M.pfahl);
        pf.position.set(p.x + quer.x, 0.1 + 1.6 - 0.6, p.z + quer.z);
        if (hoch()) strecken(pf, 3.2, 2.7, -2.2 - hoch());
        g.add(pf);
      }
    }
  }

  function kai(linie, g) {
    const pts = linie.punkte.map(([x, y]) => W(x, y));
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], e = pts[i + 1];
      const len = a.distanceTo(e);
      const dir = e.clone().sub(a).normalize();
      // Kante liegt auf der Linie, die Kaiflaeche selbst gehoert zur Landschaft
      g.add(segment(a, e, 0.5, 1.15, 0.3, M.kante));
      const n = Math.max(1, Math.round(len / 9));
      for (let k = 0; k <= n; k++) {
        const p = a.clone().addScaledVector(dir, (len * k) / n);
        const po = new THREE.Mesh(pollerGeo, M.poller);
        po.position.set(p.x, 1.45, p.z);
        g.add(po);
      }
    }
  }

  // ---------------------------------------------------------------- Ausbauzustand aus den Spielregeln
  // Ein Platz ist 'gebaut' (Start, gekauftes Stegprojekt oder Stufenausbau), 'bauplatz' (sein
  // Stegprojekt kann jetzt gekauft werden) oder 'aus' (Projekt erst in einer spaeteren Stufe).
  // Ohne Spielregeln (Ansicht mit ?stufe=n) gilt alles als gebaut.
  let berthById = null;
  const ansichtStufe = new URLSearchParams(location.search).get('stufe');
  function zustand() {
    // Testmodus ?stufe=n: Ansicht ohne Kaufen, alle Stege der Stufe stehen (wie Gebaeude und Services)
    if (ansichtStufe) return null;
    const sim = game.sim;
    if (!sim?.state || !sim.ctx?.berths) return null;
    if (!berthById) berthById = new Map(sim.ctx.berths.map((b) => [b.id, b]));
    // Stufe 0 (P98, features/anfang.js): noch kein Baumenü, also keine hellen Bauplätze
    const offen = new Map((game.anfang?.aktiv?.() ? [] : sim.openJettyProjects?.() ?? []).map((pr) => [pr.id, pr]));
    return { state: sim.state, offen };
  }
  function platzStatus(id, z) {
    if (!z) {
      // Testansicht (?stufe=n): alles steht, nur Doppelboxen (P59) richten sich nach den Spielregeln
      const p = HAFEN_PLATZ().get(id);
      const bl = game.sim?.state?.buildings ?? {};
      if (p?.doppel || p?.art === 'boje') return { status: bl[p.requires] ? 'gebaut' : 'aus' };
      return { status: p?.ohne?.some((k) => bl[k]) ? 'aus' : 'gebaut' };
    }
    // Zwei Boxen als Doppelbox umgebaut (P59): die Einzelboxen stehen nicht mehr
    if (berthById.get(id)?.ohne?.some((k) => z.state.buildings[k])) return { status: 'aus' };
    const req = berthById.get(id)?.requires;
    if (!req || z.state.buildings[req]) return { status: 'gebaut' };
    const pr = z.offen.get(req);
    return pr ? { status: 'bauplatz', projekt: pr } : { status: 'aus' };
  }

  // ---------------------------------------------------------------- Liegeplaetze
  function ecken(p) {
    const [x, y, richtung] = p.lage[stufe];
    const r = THREE.MathUtils.degToRad(richtung);
    const bx = Math.cos(r), by = Math.sin(r);
    const sx = -by, sy = bx;
    const l = p.laenge / 2, b = p.breite / 2;
    return [[l, b], [l, -b], [-l, b], [-l, -b]].map(([u, v]) => [x + bx * u + sx * v, y + by * u + sy * v]);
  }

  function liegeplatz(p, g, nr, st) {
    const [x, y, richtung] = p.lage[stufe];
    const c = W(x, y);
    const rad = THREE.MathUtils.degToRad(richtung);
    const bug = new THREE.Vector3(Math.cos(rad), 0, -Math.sin(rad));   // zeigt zum Steg
    const seite = new THREE.Vector3(-bug.z, 0, bug.x);
    const L = p.laenge * U, B = p.breite * U;

    if (st.status === 'bauplatz') {
      // Bauplatz: gestrichelter Umriss im Wasser, antippen oeffnet das Bauen
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.9, B * 0.84), M.bauflaeche);
      fl.rotation.x = -Math.PI / 2;
      fl.rotation.z = rad;
      fl.position.set(c.x, 0.05, c.z);
      schwimmend.push([fl, 0.05]);
      fl.userData.pick = { type: 'buildsite', id: st.projekt.id };
      fl.userData.bauplatz = st.projekt.id;
      fl.renderOrder = 2;
      const rand = new THREE.LineSegments(new THREE.EdgesGeometry(fl.geometry), M.baurand);
      fl.add(rand);
      g.add(fl);
      bauplaetze.push(fl);
      return;
    }

    // Bojenfeld (P36): Muringboje im See, runde Flaeche (das Boot schwojt um die Boje)
    if (p.art === 'boje') { muringboje(p, c, g); return; }

    // Flaeche zum Antippen und Einfaerben
    const flMat = platzMaterial();
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.96, B * 0.92), flMat);
    fl.rotation.x = -Math.PI / 2;
    fl.rotation.z = rad;
    fl.position.set(c.x, 0.06, c.z);
    schwimmend.push([fl, 0.06]);
    fl.userData.pick = { type: 'berth', id: p.id };
    fl.renderOrder = 2;
    g.add(fl);

    if (p.art === 'box') {
      // Heckpfaehle am seeseitigen Ende, links und rechts der Box
      const heck = c.clone().addScaledVector(bug, -L / 2 + 0.3);
      for (const s of [0.5, -0.5]) {
        const d = new THREE.Mesh(dalbeGeo, M.pfahl);
        d.position.copy(heck).addScaledVector(seite, B * s);
        d.position.y = 0.6;
        if (hoch()) strecken(d, 3.2, 2.2 + hoch(), -2.2);
        g.add(d);
        const k = new THREE.Mesh(kappeGeo, M.kappe);
        k.position.copy(d.position);
        k.position.y = 2.25 + hoch();
        g.add(k);
      }
    } else if (p.art === 'finger') {
      // Je zwei Boote zwischen zwei Fingerstegen: Finger an jeder zweiten Grenze
      const s = nr % 2 === 0 ? 0.5 : -0.5;
      const fl2 = L * 0.62;
      const mitte = c.clone().addScaledVector(bug, L / 2 - fl2 / 2).addScaledVector(seite, B * s);
      const f = new THREE.Mesh(new THREE.BoxGeometry(fl2, 0.14, 0.7), M.schwimm);
      f.position.set(mitte.x, 0.36, mitte.z);
      f.rotation.y = rad;
      if (hoch()) { f.userData.schwimmt = true; schwimmend.push([f, 0.36]); }   // Nordsee: schwimmt mit dem Pegel
      g.add(f);
      const pf = new THREE.Mesh(dalbeGeo, M.pfahl);
      pf.position.copy(c).addScaledVector(bug, L / 2 - fl2).addScaledVector(seite, B * s);
      pf.position.y = 0.6;
      if (hoch()) strecken(pf, 3.2, 2.2 + hoch(), -2.2);
      g.add(pf);
    }
    plaetze.set(p.id, { id: p.id, x: c.x, z: c.z, richtung, laenge: L, breite: B, art: p.art, mesh: fl });
  }

  // Muringboje: weiße Kugel mit blauem Band und Aufnahmering, darunter die runde Flaeche zum Antippen und
  // Einfaerben (Radius etwa der Schwoikreis eines kleinen Boots). Die Boje steht in der Mitte.
  function muringboje(p, c, g) {
    const fl = new THREE.Mesh(bojeFlaecheGeo, platzMaterial());
    fl.position.set(c.x, 0.06, c.z);
    schwimmend.push([fl, 0.06, platte() != null ? -platte() + 0.06 : null]);
    fl.userData.pick = { type: 'berth', id: p.id };
    fl.renderOrder = 2;
    g.add(fl);
    const boje = new THREE.Group();
    if (platte() != null) boje.userData.grund = -platte() + 0.2;
    boje.name = `muringboje-${p.id}`;
    const ball = new THREE.Mesh(bojeKugelGeo, M.bojeWeiss);
    const band = new THREE.Mesh(bojeBandGeo, M.bojeBlau);
    const ring = new THREE.Mesh(bojeRingGeo, M.bojeRing);
    ring.position.y = 0.62;
    boje.add(ball, band, ring);
    boje.position.set(c.x, -0.05, c.z);
    boje.userData.phase = (p.nr ?? 0) * 1.3;
    g.add(boje);
    bojen.push(boje);
    plaetze.set(p.id, { id: p.id, x: c.x, z: c.z, richtung: 0, laenge: 2 * BOJE_R, breite: 2 * BOJE_R, art: p.art, mesh: fl });
  }

  // ---------------------------------------------------------------- Steglinien kuerzen
  // Bogenlaenge des naechsten Punkts auf einer Linie (Planeinheiten)
  function aufLinie(pts, x, y) {
    let best = { d: Infinity, s: 0 };
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (len * len)));
      const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
      if (d < best.d) best = { d, s: acc + t * len };
      acc += len;
    }
    return { ...best, laenge: acc };
  }
  function teilLinie(pts, s0, s1) {
    const out = [];
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const a = Math.max(s0, acc), e = Math.min(s1, acc + len);
      if (e > a) {
        const p0 = [ax + (bx - ax) * (a - acc) / len, ay + (by - ay) * (a - acc) / len];
        const p1 = [ax + (bx - ax) * (e - acc) / len, ay + (by - ay) * (e - acc) / len];
        if (!out.length) out.push(p0);
        out.push(p1);
      }
      acc += len;
    }
    return out;
  }
  // Beginnt die Linie am Ufer oder an einer anderen Linie desselben Stegs? Sonst ist es ein T-Kopf.
  function angebunden(linie, linien) {
    const [x, y] = linie.punkte[0];
    if (y <= 8) return true;
    return linien.some((m) => m !== linie && m.steg === linie.steg && aufLinie(m.punkte, x, y).d < 2);
  }

  function baueLinie(linie, g, punkte) {
    const l = { ...linie, punkte };
    if (l.bauart === 'holz') holzsteg(l, g);
    else if (l.bauart === 'schwimmsteg') schwimmsteg(l, g);
    else if (l.bauart === 'kai') kai(l, g);
  }

  // ---------------------------------------------------------------- Aufbau
  let bauplaetze = [];
  let signatur = '';
  let gebaut = null;
  let markiert = { ids: [], farbe: '#ffd23f' };

  function aktuelleStufe(n) {
    // Testmodus ?stufe=n setzt nur die Startstufe (die Spielregeln starten dann in dieser Stufe).
    // Danach gilt die Stufe der Spielregeln, auch nach einem Ausbau im Testmodus.
    const v = n ?? game.sim?.state?.stage ?? new URLSearchParams(location.search).get('stufe') ?? game.state?.stufe ?? 1;
    return String(bildStufe(v));
  }

  function aufbauen(n) {
    const s = aktuelleStufe(n);
    const z = zustand();
    const doppel = Object.keys(game.sim?.state?.buildings ?? {}).filter((k) => (k.startsWith('doppel:') || k.startsWith('bojenfeld-')) && game.sim.state.buildings[k]).sort().join(',');
    // Bojenfeld (P36): Lage hängt vom Gelände ab (neues Spiel auf anderer Küste)
    const bf = HAFEN.plaetze.find((p) => p.art === 'boje')?.lage?.[s]?.slice(0, 2).join(',') ?? '-';
    // Stufe 0 (P98): Steg A steht so weit, wie Planken liegen ({ steg, bis } in Planeinheiten entlang der Linie)
    // Vor den Spielregeln (bridge.js lädt erst die Bootstypen, der Überblick fliegt schon): ein neues Spiel ohne
    // Spielstand beginnt in Stufe 0 am leeren Strand, also noch keinen Steg A zeigen (Welle 1, Stufe 0/1 F4)
    const neuAmStrand = !z && !ansichtStufe && !game.sim?.state && stufe0Standard() && !hasSave();
    const planken = z ? game.anfang?.stegBis?.() ?? null : neuAmStrand ? { steg: 'A', bis: 0 } : null;
    const sig = s + '|' + bf + '|' + hoch() + '|' + (planken ? `${planken.steg}${planken.bis.toFixed(2)}|` : '') + (z ? Object.keys(z.state.buildings).filter((k) => z.state.buildings[k]).sort().join(',') + '|' + [...z.offen.keys()].sort().join(',') : 'alles|' + doppel);
    if (sig === signatur && gruppe) return;
    signatur = sig;
    stufe = s;
    if (gruppe) {
      root.remove(gruppe);
      gruppe.traverse((o) => { if (o.geometry && ![pfahlGeo, dalbeGeo, kappeGeo, pollerGeo].includes(o.geometry)) o.geometry.dispose(); });
    }
    gruppe = new THREE.Group();
    plaetze = new Map();
    bauplaetze = [];
    bojen = [];
    schwimmend.length = 0;
    const linien = HAFEN.stufen[stufe].stege;

    // Plaetze der Stufe mit Zustand, jeder Platz gehoert zur naechsten Linie seines Stegs
    const liste = HAFEN.plaetze.filter((p) => p.lage[stufe]).map((p) => {
      const st = platzStatus(p.id, z);
      let li = -1, bd = Infinity;
      linien.forEach((m, i) => {
        if (m.steg !== p.steg) return;
        const d = aufLinie(m.punkte, p.lage[stufe][0], p.lage[stufe][1]).d;
        if (d < bd) { bd = d; li = i; }
      });
      return { p, st, li };
    });

    // 1. Durchgang: wie weit steht jede Linie (Bogenlaenge in Planeinheiten)
    const bereich = linien.map((linie, i) => {
      const eigene = liste.filter((e) => e.li === i);
      const gebaut = eigene.filter((e) => e.st.status === 'gebaut');
      const geplant = eigene.filter((e) => e.st.status === 'bauplatz');
      const gesamt = aufLinie(linie.punkte, 0, 0).laenge;
      const ende = (es) => Math.min(gesamt, Math.max(...es.flatMap((e) => ecken(e.p).map(([x, y]) => aufLinie(linie.punkte, x, y).s))) + 1.5);
      const projekt = geplant[0]?.st.projekt.id ?? null;
      if (!eigene.length || linie.bauart === 'kai') return { art: 'ganz', bis: gesamt, gesamt };   // Dienststege, Kai
      if (!angebunden(linie, linien)) return { art: 'tkopf', bis: gebaut.length ? gesamt : 0, plan: !gebaut.length && projekt ? gesamt : 0, projekt, gesamt };
      const bis = planken?.steg === linie.steg ? Math.min(gesamt, planken.bis) : gebaut.length ? ende(gebaut) : 0;
      return { art: 'stamm', bis, plan: geplant.length ? ende(geplant) : 0, projekt, gesamt };
    });
    // 2. Durchgang: ein Stamm reicht bis zu jedem stehenden Abzweig und T-Kopf desselben Stegs
    linien.forEach((stamm, i) => {
      const r = bereich[i];
      if (r.art !== 'stamm') return;
      linien.forEach((ast, j) => {
        if (j === i || ast.steg !== stamm.steg || bereich[j].bis <= 0) return;
        if (bereich[j].art === 'tkopf') {
          let acc = 0;
          stamm.punkte.forEach(([x, y], k) => {
            if (k > 0) acc += Math.hypot(x - stamm.punkte[k - 1][0], y - stamm.punkte[k - 1][1]);
            if (aufLinie(ast.punkte, x, y).d < 3) r.bis = Math.max(r.bis, acc);
          });
        } else {
          const [x, y] = ast.punkte[0];
          const h = aufLinie(stamm.punkte, x, y);
          if (y > 8 && h.d < 2) r.bis = Math.max(r.bis, h.s);
        }
      });
    });
    // Was steht, fuer die Wege der Fussgaenger: nur gebaute Teilstuecke und gebaute Plaetze
    const gebauteStege = [];
    linien.forEach((linie, i) => {
      const r = bereich[i];
      if (r.bis <= 0) return;
      gebauteStege.push({ ...linie, punkte: r.bis >= r.gesamt - 0.01 ? linie.punkte : teilLinie(linie.punkte, 0, r.bis) });
    });
    gebaut = {
      stufe: Number(stufe),
      sig: s + '|' + gebauteStege.map((l) => (l.steg ?? '') + l.punkte.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(';')).join('/')
        + '|' + liste.filter((e) => e.st.status === 'gebaut').map((e) => e.p.id).join(','),
      stege: gebauteStege,
      plaetze: new Set(liste.filter((e) => e.st.status === 'gebaut').map((e) => e.p.id)),
    };
    // 3. Zeichnen: Gebautes als Steg, Kaufbares als heller Bauplatz dahinter
    linien.forEach((linie, i) => {
      const g = new THREE.Group();
      const r = bereich[i];
      if (r.bis > 0) baueLinie(linie, g, r.bis >= r.gesamt - 0.01 ? linie.punkte : teilLinie(linie.punkte, 0, r.bis));
      if (r.projekt && r.plan > r.bis + 0.5) geisterLinie(linie, teilLinie(linie.punkte, r.bis, r.plan), r.projekt, g);
      if (linie.steg && g.children.some((o) => !o.userData.bauplatz)) g.userData.pick = { type: 'jetty', id: linie.steg };
      zusammenfassen(g);
      // Nordsee: Stege und Kai stehen höher, Geister-Stegteile liegen auf dem Wasser
      if (hoch()) {
        for (const o of g.children) {
          if (o.userData.bauplatz) schwimmend.push([o, o.position.y]);
          else o.position.y += hoch();
        }
      }
      gruppe.add(g);
    });

    if (hoch()) pegellatte(gebauteStege, gruppe);
    if (platte() != null) platen(gruppe);

    let nr = 0;
    let letzterSteg = null;
    for (const { p, st } of liste) {
      if (p.steg !== letzterSteg) { nr = 0; letzterSteg = p.steg; }
      const n2 = nr++;
      if (st.status !== 'aus') liegeplatz(p, gruppe, n2, st);
    }
    zusammenfassen(gruppe);
    root.add(gruppe);
    schwimmend.neu = true;
    api.stage = Number(stufe);
    highlight(markiert.ids, markiert.farbe);
    game.emit('stege', { stufe: Number(stufe), plaetze: plaetze.size, bauplaetze: bauplaetze.length });
  }

  // Nordsee (P57): Pegellatte neben der Wurzel des ersten Stegs, rot-weiß je halber Meter, Ziffern als dunkle
  // Striche je Meter. Das Wasser steigt und fällt sichtbar daran (Meter über Seekartennull wie die Anzeige).
  const LATTE = { rot: mat('#d9503f'), weiss: mat('#f4f1ea'), strich: mat('#24364a') };
  function pegellatte(stege, g) {
    const linie = stege.find((l) => l.steg === 'A') ?? stege.find((l) => l.bauart !== 'kai');
    if (!linie || linie.punkte.length < 2) return;
    const a = W(...linie.punkte[0]), b = W(...linie.punkte[1]);
    const d = b.clone().sub(a).setY(0).normalize();
    const n = new THREE.Vector3(-d.z, 0, d.x);
    const ort = a.clone().addScaledVector(d, 7).addScaledVector(n, Math.max(1.0, linie.breite * U) / 2 + 0.6);
    // Seekartennull in der Szene: Mittelwasser (y = 0) minus halber Tidenhub
    const null0 = -(ECONOMY.nordsee?.gezeiten?.hub ?? 2.8) / 2;
    const teile = { rot: [], weiss: [], strich: [] };
    for (let i = -1; i < 9; i++) {
      const geo = new THREE.BoxGeometry(0.8, 0.5, 0.08);
      geo.translate(0, null0 + i * 0.5 + 0.25, 0);
      teile[i % 2 ? 'weiss' : 'rot'].push(geo);
      if (i >= 0 && i % 2 === 0) {
        const st = new THREE.BoxGeometry(0.84, 0.08, 0.1);
        st.translate(0, null0 + i * 0.5, 0);
        teile.strich.push(st);
      }
    }
    const latte = new THREE.Group();
    for (const [k, geos] of Object.entries(teile)) latte.add(new THREE.Mesh(mergeGeometries(geos), LATTE[k]));
    const pfahl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 7, 0.3), M.pfahl);
    pfahl.position.set(0, null0 + 1.5, -0.2);
    latte.add(pfahl);
    latte.position.copy(ort);
    latte.rotation.y = Math.atan2(d.x, d.z);
    latte.name = 'pegellatte';
    latte.userData.schwimmt = true;   // nicht mit den Stegen zusammenfassen
    g.add(latte);
  }

  // Nordsee (P57): Plate im Watt unter dem Bojenfeld (auch wo noch keine Boje liegt, sie ist Natur).
  // Je Boje ein flacher Schlickhügel, oben eben auf Höhe -platte; bei Ebbe liegt er trocken, die Boote darauf.
  const SCHLICK = mat('#a89270');
  function platen(g) {
    const pkte = HAFEN.plaetze.filter((p) => p.art === 'boje').map((p) => p.lage?.[stufe]).filter(Boolean);
    if (!pkte.length) return;
    const r = BOJE_R + 4;
    const geos = pkte.map(([x, y], i) => {
      const geo = new THREE.CylinderGeometry(r, r + 3, 1.2, 18, 1);
      // etwas unregelmäßig, damit es nicht wie gestanzt aussieht
      const pos = geo.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const w = Math.atan2(pos.getZ(k), pos.getX(k));
        const f = 1 + 0.12 * Math.sin(w * 3 + i * 1.7) + 0.08 * Math.sin(w * 5 + i);
        pos.setX(k, pos.getX(k) * f);
        pos.setZ(k, pos.getZ(k) * f);
      }
      const v = W(x, y);
      geo.translate(v.x, -platte() - 0.6, v.z);
      return geo;
    });
    const m = new THREE.Mesh(mergeGeometries(geos), SCHLICK);
    m.name = 'platen';
    m.userData.schwimmt = true;
    g.add(m);
  }

  // Noch nicht gekaufter Stegteil: heller, durchscheinender Umriss auf dem Wasser
  function geisterLinie(linie, punkte, projektId, g) {
    const b = Math.max(1.0, linie.breite * U);
    const pts = punkte.map(([x, y]) => W(x, y));
    for (let i = 0; i < pts.length - 1; i++) {
      const m = segment(pts[i], pts[i + 1], b, 0.08, 0.06, M.bauflaeche);
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), M.baurand));
      m.userData.pick = { type: 'buildsite', id: projektId };
      m.userData.bauplatz = projektId;
      m.renderOrder = 2;
      g.add(m);
      bauplaetze.push(m);
    }
  }

  function setStage(n) { aufbauen(n == null ? undefined : n); }

  function highlight(ids, farbe = '#ffd23f') {
    markiert = { ids: [...(ids ?? [])], farbe };
    const set = new Set(markiert.ids);
    for (const p of plaetze.values()) {
      const an = set.has(p.id);
      p.mesh.material.opacity = an ? 0.45 : 0;
      if (an) p.mesh.material.color.set(farbe);
    }
  }

  // Hoehe der Laufoberflaeche ueber dem Wasser in Metern, z. B. fuer Fussgaenger
  const DECK = { holz: 0.86, schwimmsteg: 0.46, kai: 1.3 };
  // Nordsee (P57): alles um landPlus höher (über Springhochwasser)
  const deckHoehe = (bauart) => (DECK[bauart] ?? DECK.holz) + hoch();

  const api = {
    group: root, setStage, highlight, deckHoehe, stage: 0,
    platz: (id) => plaetze.get(id) ?? null,
    bauplaetze: () => [...new Set(bauplaetze.map((m) => m.userData.bauplatz))],
    gebaut: () => gebaut,
  };
  game.stege = api;
  game.on('stufe', (n) => aufbauen(typeof n === 'object' ? n?.stufe : n));
  // Gekaufte Stegprojekte, geladener Spielstand, neue Stufe: neu aufbauen, wenn sich etwas geaendert hat
  game.on('build', () => aufbauen());
  game.on('sim:change', () => aufbauen());
  game.on('ready', () => aufbauen());
  game.on('region', () => setTimeout(() => aufbauen(), 0));
  // Ebbe und Flut: Platzflächen, Fingerstege und Bauplätze schwimmen mit dem Pegel
  let pegelVor = 0;
  game.onTick(() => {
    const pg = game.landscape?.pegel ?? 0;
    if (pg === pegelVor && !schwimmend.neu) return;
    pegelVor = pg;
    schwimmend.neu = false;
    for (const [m, y, boden] of schwimmend) m.position.y = boden != null ? Math.max(boden, y + pg) : y + pg;
  });

  // Bauplatz antippen oeffnet die Bauen-Karte (dort steht das Stegprojekt mit Preis)
  game.on('tap', (e) => {
    if (e?.pick?.type !== 'buildsite' || !api.bauplaetze().includes(e.pick.id)) return;
    game.emit('ui:bauplatz', { projekt: e.pick.id });
    // Baumodus mit Vorschau (ui/bauen/), sonst wie bisher die Bauen-Karte
    if (game.bauen) { game.bauen.vorschau(`steg:${e.pick.id}`); return; }
    const body = document.body.classList;
    const bauenOffen = body.contains('card-open') && !body.contains('card-boat');
    if (!bauenOffen) document.getElementById('btn-build')?.click();
  });

  // Bauplaetze pulsieren leicht, damit man sie als antippbar erkennt
  game.onTick(() => {
    if (!bauplaetze.length) return;
    M.bauflaeche.opacity = 0.28 + 0.12 * Math.sin(performance.now() / 400);
  });

  aufbauen();
  return api;
}

export default init;
