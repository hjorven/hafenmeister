// Sammelzeichnen fester Teile: Gebäude, Anlagen, Stege, Schilder und Deko (Paket P68 Teil 2,
// docs/leistung-gebaeude.md).
//
// Ein Hafen der Stufe 6 hat an Land einige hundert feste Teile mit über hundert verschiedenen
// Farben. buendeln.js fasst schon die Teile eines einzelnen Gebäudes je Material zusammen, trotzdem
// blieben am Handy rund 650 Zeichenaufrufe für Gebäude, Services, Platzschilder und Stege. Dieses
// Modul zeichnet alle Teile, die sich nicht bewegen, gemeinsam:
//
//   - Teile mit einfachem Material (Lambert oder Basic, ohne Bild) kommen in ein Netz je Art
//     (Material-Typ, flach oder glatt, Seiten, Leuchten, Schatten) und Kachel. Die Farbe wandert in
//     die Ecken des Netzes, darum reicht ein Aufruf für alle Farben.
//   - Ändert ein Material einmal seine Farbe (Glas in der Nacht, Lampen, Anstrich, Region), zählt es
//     ab da als wechselnd. Seine Teile kommen in ein Netz nur für dieses Material, das das echte
//     Material benutzt: Jede Farbänderung wirkt dann sofort, ohne dass neu gebacken wird.
//   - Ein Teil, das sich bewegt, aus- oder eingeblendet wird, ein anderes Material oder eine andere
//     Form bekommt, ist im selben Bild wieder ein eigenes Teil. Erst wenn es RUHE Sekunden
//     unverändert war, wird es wieder gesammelt (Baustellen, wachsende Gebäude, Flaggen, Radar,
//     Kräne bleiben so von selbst einzeln, solange sie sich regen).
//
// Die Prüfung läuft in scene.onBeforeRender, also nachdem alle Module ihr Bild fertig haben und die
// Lagen gerechnet sind. Nichts ist ein Bild zu spät.
//
// Versteckt wird über Ebenen (layers, Ebene VERSTECKT), nie über .visible: Module schalten ihre
// Teile weiter wie gewohnt. Strahlen zum Antippen schalten die Ebene VERSTECKT dazu (core/game.js,
// ui/hafengesten.js), die Sammelnetze selbst sind für Strahlen unsichtbar.
//
// Welche Gruppen gesammelt werden: WURZELN (Namen der Gruppen direkt in der Szene) und alles, was
// ein Modul mit game.sammler.anmelden(gruppe) anmeldet. Ein Teil bleibt immer einzeln, wenn es
// selbst oder eine Gruppe darüber userData.nichtSammeln trägt.
//
// Abschalten zum Vergleichen: ?sammeln=aus oder game.sammler.an = false.
// Zahlen für Tests: game.sammler.stand() -> { teile, gesammelt, netze, aufrufe, dreiecke, wechselnd }.
import * as THREE from 'three';
import { tr as tr_ } from '../i18n.js';

export const VERSTECKT = 30;              // Ebene, die keine Kamera zeigt; Strahlen sehen sie
const MASKE_VERSTECKT = 1 << VERSTECKT;
export const RUHE = 0.75;                 // Sekunden unverändert, bevor ein Teil gesammelt wird
const KACHEL = 80;                        // Meter; Kacheln, damit Three.js Unsichtbares weglässt
const SUCHEN_ALLE = 0.5;                  // Sekunden zwischen zwei Durchgängen durch die Gruppen
const BAU_BUDGET = 60000;                 // Dreiecke, die je Bild neu gesammelt werden dürfen

export const WURZELN = [
  'gebaeude', 'services', 'services-wirkung', 'stege', 'platzschilder', 'naturecke', 'nachruesten',
  'ziel-deko', 'fest-deko', 'verschoenern', 'baggern', 'lichterketten', 'jugendtraining', 'schleuse',
  'hafenflagge-mast', 'hafenflagge-einfahrt', 'wetterflagge', 'hafenglocke',
];

const STANDARD_COMPILE = THREE.Material.prototype.onBeforeCompile;
const STANDARD_RENDER = THREE.Object3D.prototype.onBeforeRender;
const _n3 = new THREE.Matrix3();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _kugel = new THREE.Sphere();
const keinStrahl = () => {};

// Teile, die nie gesammelt werden können (unabhängig vom Zustand)
function sammelbar(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh) return false;
  if (Array.isArray(o.material) || !o.material) return false;
  const g = o.geometry;
  if (!g?.attributes?.position || g.morphAttributes?.position) return false;   // Gruppen zählen bei einem Material nicht
  if (g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return false;
  if (g.isInstancedBufferGeometry) return false;
  if (o.renderOrder !== 0 || o.onBeforeRender !== STANDARD_RENDER) return false;
  if (o.customDepthMaterial || o.customDistanceMaterial) return false;
  return true;
}

// Material, das hier gezeichnet werden kann (die Netze haben nur Lage, Normale und Farbe)
function materialTauglich(m) {
  if (!m || m.visible === false || m.transparent || m.opacity < 1) return false;
  if (!(m.isMeshLambertMaterial || m.isMeshBasicMaterial)) return false;
  if (m.map || m.alphaMap || m.aoMap || m.lightMap || m.envMap || m.specularMap || m.emissiveMap) return false;
  if (m.vertexColors || m.wireframe || m.alphaTest > 0 || m.clippingPlanes?.length) return false;
  if (m.onBeforeCompile !== STANDARD_COMPILE || m.defines && Object.keys(m.defines).length) return false;
  return true;
}

// Zustand eines Materials merken: Farbe (0 bis 6) und was die Art ausmacht (7 bis 11)
function merke(m, f) {
  f[0] = m.color.r; f[1] = m.color.g; f[2] = m.color.b;
  f[3] = m.emissive?.r ?? 0; f[4] = m.emissive?.g ?? 0; f[5] = m.emissive?.b ?? 0; f[6] = m.emissiveIntensity ?? 1;
  f[7] = m.opacity; f[8] = m.transparent ? 1 : 0; f[9] = m.visible ? 1 : 0; f[10] = m.side; f[11] = m.flatShading ? 1 : 0;
}

// Art eines Materials: alles, was in einem gemeinsamen Netz gleich sein muss (ohne Grundfarbe)
function artVon(m) {
  const e = m.emissive ? m.emissive.getHexString() + ':' + (m.emissiveIntensity ?? 1) : '-';
  return [m.type, m.flatShading ? 1 : 0, m.side, m.fog ? 1 : 0, m.toneMapped ? 1 : 0, m.depthTest ? 1 : 0,
    m.depthWrite ? 1 : 0, m.polygonOffset ? `${m.polygonOffsetFactor}/${m.polygonOffsetUnits}` : 0,
    m.colorWrite ? 1 : 0, m.dithering ? 1 : 0, e].join('|');
}

export function initSammler(game) {
  const scene = game.scene;
  if (!scene || /\/pixel\//.test(location.pathname)) {   // Pixel-Fassung backt aus den echten Teilen
    game.sammler = { an: false, anmelden() {}, stand: () => ({ teile: 0, gesammelt: 0, netze: 0, aufrufe: 0, dreiecke: 0, wechselnd: 0 }) };
    return;
  }
  let an = new URLSearchParams(location.search).get('sammeln') !== 'aus';
  const angemeldet = new Set();
  const recs = new Map();          // Mesh -> Eintrag
  const netze = new Map();         // Schlüssel -> Sammelnetz
  const wechselnd = new WeakSet(); // Materialien, die schon einmal die Farbe gewechselt haben
  const wacht = new Map();         // Material gesammelter Teile -> { f: gemerkter Zustand, recs }
  const artMaterial = new Map();   // Art -> gemeinsames Material mit Eckfarben
  const gruppe = new THREE.Group();
  gruppe.name = 'sammler';
  gruppe.matrixAutoUpdate = false;
  gruppe.userData.nichtSammeln = true;
  scene.add(gruppe);

  let suchenT = 1e9;
  let msJeBild = 0;               // gleitender Mittelwert der Prüfzeit je Bild (Messung)
  let zuletzt = performance.now();

  function wurzeln() {
    const liste = [];
    for (const k of scene.children) if (WURZELN.includes(k.name)) liste.push(k);
    for (const w of angemeldet) if (w.parent) liste.push(w);
    return liste;
  }

  function suchen() {
    for (const w of wurzeln()) {
      w.traverse((o) => {
        if (recs.has(o) || !sammelbar(o)) return;
        recs.set(o, {
          mesh: o, wurzel: w, el: new Float32Array(o.matrixWorld.elements), ruhig: 0,
          mat: o.material, geo: o.geometry, pv: o.geometry.attributes.position.version,
          netz: null, drin: false, maske: 0, daten: null, datenFarbe: false, ruheNoetig: RUHE, t: performance.now(), tauglich: null, wachtMat: null,
        });
      });
    }
  }

  // Hängt das Teil noch an seiner Gruppe in der Szene, und sind es und alle Eltern sichtbar?
  // Die Kette der Eltern wird je Bild nur einmal geprüft (viele Teile teilen sich ihre Gruppe)
  let bild = 0;
  function ketteZeigt(p, wurzel) {
    if (p._smBild === bild) return p._smZeigt;
    let ja;
    if (!p.visible || p.userData.nichtSammeln) ja = false;
    else if (p === wurzel) ja = p.parent === scene || (angemeldet.has(p) && !!p.parent);
    else ja = !!p.parent && ketteZeigt(p.parent, wurzel);
    p._smBild = bild;
    p._smZeigt = ja;
    return ja;
  }
  function gezeigt(rec) {
    const o = rec.mesh;
    if (!o.visible || o.userData.nichtSammeln || !o.parent) return false;
    if (!rec.drin && !(o.layers.mask & 1)) return false;   // ein anderes Modul hat es versteckt
    return ketteZeigt(o.parent, rec.wurzel);
  }

  function schluessel(rec) {
    const m = rec.mesh.material;
    const o = rec.mesh;
    const g = o.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    _kugel.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
    const kx = Math.floor(_kugel.center.x / KACHEL), kz = Math.floor(_kugel.center.z / KACHEL);
    const schatten = `${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}`;
    if (wechselnd.has(m)) return `m${m.id}|${schatten}|${kx},${kz}`;
    return `a${artVon(m)}|${schatten}|${kx},${kz}`;
  }

  // Lage und Normale in Weltkoordinaten (ohne Index), Farbe nur für Art-Netze
  function datenVon(rec, mitFarbe) {
    const o = rec.mesh, g = o.geometry;
    const pos = g.attributes.position, nor = g.attributes.normal, idx = g.index;
    const n = idx ? idx.count : pos.count;
    const p = new Float32Array(n * 3), q = new Float32Array(n * 3);
    const c = mitFarbe ? new Float32Array(n * 3) : null;
    const mw = o.matrixWorld;
    _n3.getNormalMatrix(mw);
    const spiegel = mw.determinant() < 0;
    for (let i = 0; i < n; i++) {
      // Bei gespiegelter Lage die Reihenfolge der Ecken tauschen, sonst zeigt die Rückseite nach außen
      let k = i;
      if (spiegel) { const r = i % 3; k = r === 1 ? i + 1 : r === 2 ? i - 1 : i; }
      const j = idx ? idx.getX(k) : k;
      _v.fromBufferAttribute(pos, j).applyMatrix4(mw);
      p[i * 3] = _v.x; p[i * 3 + 1] = _v.y; p[i * 3 + 2] = _v.z;
      if (nor) {
        _w.fromBufferAttribute(nor, j).applyMatrix3(_n3).normalize();
        q[i * 3] = _w.x; q[i * 3 + 1] = _w.y; q[i * 3 + 2] = _w.z;
      }
    }
    if (!nor) {   // Flächennormalen selbst rechnen
      const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
      for (let i = 0; i + 2 < n; i += 3) {
        a.fromArray(p, i * 3); b.fromArray(p, i * 3 + 3); d.fromArray(p, i * 3 + 6);
        b.sub(a); d.sub(a); b.cross(d).normalize();
        for (let k = 0; k < 3; k++) b.toArray(q, (i + k) * 3);
      }
    }
    if (c) {
      const m = o.material;
      for (let i = 0; i < n; i++) { c[i * 3] = m.color.r; c[i * 3 + 1] = m.color.g; c[i * 3 + 2] = m.color.b; }
    }
    return { p, q, c, n };
  }

  function materialFuer(netz, beispiel) {
    if (netz.schluessel[0] === 'm') return beispiel;
    const art = artVon(beispiel);
    let m = artMaterial.get(art);
    if (!m) {
      m = beispiel.clone();
      m.color.setRGB(1, 1, 1);
      m.vertexColors = true;
      m.name = 'sammler-art';
      artMaterial.set(art, m);
    }
    return m;
  }

  function netzHolen(k) {
    let netz = netze.get(k);
    if (!netz) { netz = { schluessel: k, teile: new Set(), dirty: false, eilig: false, mesh: null, dreiecke: 0 }; netze.set(k, netz); }
    return netz;
  }

  function freigeben(rec) {
    if (rec.drin) { rec.mesh.layers.mask = rec.maske; rec.drin = false; }
    if (rec.wachtMat) { wacht.get(rec.wachtMat)?.recs.delete(rec); rec.wachtMat = null; }
    if (rec.netz) {
      const netz = rec.netz;
      netz.teile.delete(rec);
      netz.dirty = true;
      netz.eilig = true;   // das Teil ist schon wieder einzeln zu sehen: sofort neu bauen
      rec.netz = null;
    }
  }

  function bauen(netz) {
    netz.dirty = false; netz.eilig = false;
    if (netz.mesh) { gruppe.remove(netz.mesh); netz.mesh.geometry.dispose(); netz.mesh = null; }
    netz.dreiecke = 0;
    if (netz.teile.size === 0) { netze.delete(netz.schluessel); return 0; }
    const mitFarbe = netz.schluessel[0] === 'a';
    let n = 0;
    let beispiel = null;
    for (const rec of netz.teile) {
      if (!rec.daten || rec.datenFarbe !== mitFarbe) { rec.daten = datenVon(rec, mitFarbe); rec.datenFarbe = mitFarbe; }
      n += rec.daten.n;
      beispiel = rec.mesh.material;
    }
    const p = new Float32Array(n * 3), q = new Float32Array(n * 3), c = mitFarbe ? new Float32Array(n * 3) : null;
    let o = 0;
    let cast = false, receive = false;
    for (const rec of netz.teile) {
      p.set(rec.daten.p, o * 3); q.set(rec.daten.q, o * 3);
      if (c) c.set(rec.daten.c, o * 3);
      o += rec.daten.n;
      cast ||= rec.mesh.castShadow; receive ||= rec.mesh.receiveShadow;
      if (!rec.drin) { rec.maske = rec.mesh.layers.mask; rec.mesh.layers.mask = MASKE_VERSTECKT; rec.drin = true; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(q, 3));
    if (c) geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, materialFuer(netz, beispiel));
    mesh.name = 'sammel-netz';
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.raycast = keinStrahl;
    mesh.userData.nichtSammeln = true;
    gruppe.add(mesh);
    netz.mesh = mesh;
    netz.dreiecke = n / 3;
    return netz.dreiecke;
  }

  function allesFrei() {
    for (const rec of recs.values()) freigeben(rec);
    for (const netz of [...netze.values()]) bauen(netz);
    recs.clear();
    wacht.clear();
  }

  function pruefen() {
    const jetzt = performance.now();
    const dt = Math.min(1, (jetzt - zuletzt) / 1000);
    zuletzt = jetzt;
    if (!an) { if (recs.size || netze.size) allesFrei(); return; }
    bild++;
    suchenT += dt;
    if (suchenT >= SUCHEN_ALLE) { suchenT = 0; suchen(); }

    // 1. Materialien der gesammelten Teile: Farbe oder Art geändert?
    //    Nur die Farbe in einem Netz mit echtem Material: wirkt von selbst. Farbe in einem Art-Netz: das
    //    Material ist ab jetzt wechselnd, seine Teile kommen in ein eigenes Netz. Sonst (durchsichtig,
    //    unsichtbar, andere Art): alle seine Teile sofort wieder einzeln.
    for (const [m, w] of wacht) {
      const f = w.f;
      const farbeGleich = f[0] === m.color.r && f[1] === m.color.g && f[2] === m.color.b &&
        f[3] === (m.emissive?.r ?? 0) && f[4] === (m.emissive?.g ?? 0) && f[5] === (m.emissive?.b ?? 0) && f[6] === (m.emissiveIntensity ?? 1);
      const artGleich = f[7] === m.opacity && f[8] === (m.transparent ? 1 : 0) && f[9] === (m.visible ? 1 : 0) &&
        f[10] === m.side && f[11] === (m.flatShading ? 1 : 0);
      if (farbeGleich && artGleich) continue;
      if (artGleich && ![...w.recs].some((r) => r.netz?.schluessel[0] === 'a')) { merke(m, w.f); continue; }
      if (!farbeGleich) wechselnd.add(m);
      for (const rec of [...w.recs]) { freigeben(rec); rec.daten = null; rec.tauglich = null; }
      wacht.delete(m);
    }

    // 2. jedes Teil: noch ruhig? Gesammelte jedes Bild (sonst wären sie ein Bild zu spät), die
    //    anderen nur alle 50 ms: bei ihnen kann nichts falsch aussehen, sie werden nur später gesammelt.
    for (const rec of recs.values()) {
      if (!rec.netz && jetzt - rec.t < 50) continue;
      const o = rec.mesh;
      const dtr = Math.min(1, (jetzt - rec.t) / 1000);
      rec.t = jetzt;
      const zeigen = gezeigt(rec);
      if (!zeigen && !o.parent) { freigeben(rec); recs.delete(o); continue; }
      if (!zeigen) rec.daten = null;
      const el = o.matrixWorld.elements;
      let bewegt = o.material !== rec.mat || o.geometry !== rec.geo || o.geometry.attributes.position.version !== rec.pv;
      if (!bewegt) for (let i = 0; i < 16; i++) if (Math.abs(el[i] - rec.el[i]) > 1e-5) { bewegt = true; break; }
      if (bewegt) {
        rec.el.set(el); rec.mat = o.material; rec.geo = o.geometry; rec.pv = o.geometry.attributes.position.version;
        rec.ruhig = 0; rec.daten = null; rec.tauglich = null;
      } else rec.ruhig += dtr;
      if (rec.netz) {
        // Was sich immer wieder kurz regt, wartet beim nächsten Mal länger; nach dem fünften Mal bleibt
        // es einzeln (Kräne, Schranken, Bojen: kein ständiges Neubauen)
        if (bewegt && rec.drin) rec.ruheNoetig = rec.ruheNoetig >= RUHE * 16 ? Infinity : rec.ruheNoetig * 2;
        if (bewegt || !zeigen) freigeben(rec);
        continue;
      }
      if (!zeigen || rec.ruhig < rec.ruheNoetig) continue;
      if (rec.tauglich === null) rec.tauglich = materialTauglich(o.material) && sammelbar(o);
      if (!rec.tauglich) continue;
      const k = schluessel(rec);
      const netz = netzHolen(k);
      netz.teile.add(rec);
      netz.dirty = true;
      rec.netz = netz;
      let w = wacht.get(o.material);
      if (!w) { w = { f: new Float64Array(12), recs: new Set() }; merke(o.material, w.f); wacht.set(o.material, w); }
      w.recs.add(rec);
      rec.wachtMat = o.material;
    }

    // 3. Netze neu bauen: eilige sofort, neue Teile nach Budget (die warten so lange einzeln)
    let budget = BAU_BUDGET;
    for (const netz of [...netze.values()]) {
      if (!netz.dirty) continue;
      if (!netz.eilig && budget <= 0) continue;
      budget -= bauen(netz);
    }
  }

  const vorher = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, s, camera, ...rest) {
    if (vorher !== STANDARD_RENDER) vorher.call(this, renderer, s, camera, ...rest);
    // Nur für die Spielkamera prüfen; andere Bilder (Logbuch, Vorschau) nehmen den Stand wie er ist
    if (camera !== game.camera?.camera) return;
    const t0 = performance.now();
    pruefen();
    msJeBild = msJeBild * 0.95 + (performance.now() - t0) * 0.05;
  };

  game.sammler = {
    get an() { return an; },
    set an(v) { an = !!v; if (!an) allesFrei(); },
    anmelden(w) { if (w) angemeldet.add(w); },
    abmelden(w) {
      angemeldet.delete(w);
      for (const [o, rec] of recs) if (rec.wurzel === w) { freigeben(rec); recs.delete(o); }
    },
    // Sofort alles neu prüfen (Tests); Teile, die schon ruhig sind, werden gesammelt
    jetzt() { suchenT = 1e9; pruefen(); },
    // Prüfung für Tests: Jedes Teil in einem gebauten Netz ist versteckt, gezeigt und liegt noch dort,
    // wo es gebacken wurde; jedes versteckte Teil steckt in einem Netz. Liefert die Liste der Fehler.
    stimmig() {
      const fehler = [];
      for (const [o, rec] of recs) {
        if (rec.drin && !(rec.netz?.mesh)) fehler.push(tr_('{x}: versteckt ohne Netz', { x: o.name || o.id }));
        if (!rec.drin) continue;
        if (o.layers.mask !== MASKE_VERSTECKT) fehler.push(tr_('{x}: Ebene {mask}', { x: o.name || o.id, mask: o.layers.mask }));
        if (!gezeigt(rec)) fehler.push(tr_('{x}: im Netz, aber nicht zu sehen', { x: o.name || o.id }));
        const el = o.matrixWorld.elements;
        for (let i = 0; i < 16; i++) if (Math.abs(el[i] - rec.el[i]) > 1e-5) { fehler.push(`${o.name || o.id}: bewegt`); break; }
        if (o.material !== rec.mat) fehler.push(tr_('{x}: anderes Material', { x: o.name || o.id }));
      }
      return fehler;
    },
    stand() {
      let gesammelt = 0, dreiecke = 0, aufrufe = 0, w = 0;
      for (const rec of recs.values()) if (rec.drin) gesammelt++;
      for (const netz of netze.values()) if (netz.mesh) { aufrufe++; dreiecke += netz.dreiecke; if (netz.schluessel[0] === 'm') w++; }
      return { teile: recs.size, gesammelt, netze: netze.size, aufrufe, dreiecke, wechselnd: w, ms: +msJeBild.toFixed(3) };
    },
  };
}
