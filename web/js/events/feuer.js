// Mittsommerfeuer (P24, Ereignis Mittsommer, Abendeffekt 'mittsommerfeuer'): am Mittsommerabend brennt ein
// großes Feuer mit warmem Licht, aufsteigender Glut und Leuten drumherum. Steht ein Grillplatz, brennt es
// daneben (events/vorbereiten.js, Bauten G7: die Wirkung des Grillplatzes bleibt in den Spielregeln), sonst am
// Strand neben dem Hafen (W2-32, ereignisse B2/N6: früher ohne Grillplatz gar kein Feuer). Ein heller Schein
// macht es auch in der Startansicht sichtbar.
//
// Helle Nacht (W2-32, ereignisse B2): an Mittsommer und Krabbenfest bleibt die Nacht eine rosa Dämmerung
// (render/landschaft/tageslicht.js setzeHelleNacht).
//
// Wird von events/events.js gestartet, kein eigener Eintrag in MODULES.

/** Ereignisse mit heller Nacht (um Mittsommer). */
export const HELLE_NAECHTE = new Set(['mittsommer', 'krabbenfest']);

const GLUT = 18;

export function initFeuer(game) {
  const THREE = game.THREE;
  const scene = game.scene;
  if (!THREE || !scene) return;

  let feuer = null;          // { group, flammen, licht, glut }
  let an = false;
  let ruhig = game.einstellungen ? !!game.einstellungen.wert('ruhig') : false;
  game.on?.('einstellungen', ({ alle } = {}) => { if (alle) ruhig = !!alle.ruhig; });

  function baue() {
    const group = new THREE.Group();
    group.name = 'mittsommerfeuer';
    const holz = new THREE.MeshLambertMaterial({ color: 0x6b4026 });
    for (let i = 0; i < 4; i++) {
      const scheit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.28, 0.28), holz);
      scheit.rotation.y = (i * Math.PI) / 4;
      scheit.position.y = 0.15 + i * 0.05;
      group.add(scheit);
    }
    // Flammen: drei Kegel, außen rot, innen gelb (unbeleuchtet, damit sie leuchten)
    const flammen = [];
    const farben = [0xe0562a, 0xf0a03a, 0xffd95a];
    farben.forEach((c, i) => {
      const m = new THREE.Mesh(
        new THREE.ConeGeometry(0.9 - i * 0.25, 2.4 - i * 0.5, 6),
        new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: [0.62, 0.85, 0.95][i], depthWrite: false }),
      );
      m.position.y = 1.2 - i * 0.15;
      m.userData.phase = i * 1.7;
      group.add(m);
      flammen.push(m);
    });
    // Steinkreis und warmer Schein auf dem Boden (von oben gut zu sehen)
    const stein = new THREE.MeshLambertMaterial({ color: 0x8a8f96 });
    for (let i = 0; i < 9; i++) {
      const w = (i / 9) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 0.45), stein);
      st.position.set(Math.cos(w) * 1.5, 0.15, Math.sin(w) * 1.5);
      st.rotation.y = w;
      group.add(st);
    }
    const schein = new THREE.Mesh(
      new THREE.CircleGeometry(5, 24),
      new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    schein.rotation.x = -Math.PI / 2;
    schein.position.y = 0.06;
    group.add(schein);
    const licht = new THREE.PointLight(0xffa04a, 0, 28, 1.6);
    licht.position.y = 1.6;
    group.add(licht);
    // Heller Schein über dem Feuer, auch aus der Startansicht zu sehen
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g2 = c.getContext('2d');
    const v = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    v.addColorStop(0, 'rgba(255,255,255,1)');
    v.addColorStop(0.25, 'rgba(255,255,255,0.6)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g2.fillStyle = v;
    g2.fillRect(0, 0, 64, 64);
    const glanzTex = new THREE.CanvasTexture(c);
    glanzTex.colorSpace = THREE.SRGBColorSpace;
    const glanz = new THREE.Sprite(new THREE.SpriteMaterial({ map: glanzTex, color: 0xffa850, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    glanz.position.y = 2.2;
    glanz.scale.setScalar(16);
    glanz.renderOrder = 10;
    group.add(glanz);
    // Leute um das Feuer: dunkle Umrisse vor dem Schein
    const leute = new THREE.MeshLambertMaterial({ color: 0x3a3442 });
    const koerper = new THREE.CylinderGeometry(0.22, 0.3, 1.2, 6);
    const kopf = new THREE.SphereGeometry(0.2, 6, 5);
    for (let i = 0; i < 7; i++) {
      const w = (i / 7) * Math.PI * 2 + 0.4;
      const r = 3.1 + (i % 2) * 0.5;
      const k = new THREE.Mesh(koerper, leute);
      k.position.set(Math.cos(w) * r, 0.6, Math.sin(w) * r);
      const h = new THREE.Mesh(kopf, leute);
      h.position.set(Math.cos(w) * r, 1.4, Math.sin(w) * r);
      group.add(k, h);
    }
    // Glut: kleine Würfel, die aufsteigen und verglühen
    const glut = [];
    const glutMat = new THREE.MeshBasicMaterial({ color: 0xffc04a });
    for (let i = 0; i < GLUT; i++) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), glutMat);
      g.userData = { t: Math.random() * 3, x: 0, z: 0 };
      group.add(g);
      glut.push(g);
    }
    group.traverse((o) => { o.raycast = () => {}; });
    group.visible = false;
    scene.add(group);
    group.scale.setScalar(1.4);
    return { group, flammen, licht, glut, schein, glanz };
  }

  // Stelle neben dem Grillplatz (render/services.js stellt ihn als 'service-grillplatz' auf), sonst am Strand
  function stelle() {
    const grill = game.services?.gruppe?.getObjectByName?.('service-grillplatz');
    if (!grill) return strand();
    const p = new THREE.Vector3();
    grill.getWorldPosition(p);
    const x = p.x + 5, z = p.z - 4;
    const y = game.landschaft?.hoeheBei?.(x, z);
    return { x, y: Number.isFinite(y) ? Math.max(y, p.y) : p.y, z };
  }

  // Strandstelle neben dem Hafen: Land knapp über dem Wasser, 4 bis 14 m vom Ufer, eben, nichts darauf.
  // Einmal je Stufe gesucht (etwa 150 Strahlen), danach gemerkt.
  let strandFund = null;
  const strahl = new THREE.Raycaster();
  const unten = new THREE.Vector3(0, -1, 0);
  function belegt(x, z, boden) {
    const ziele = scene.children.filter((o) => o.visible && o.name !== 'landschaft' && o.name !== 'mittsommerfeuer' && !o.isLight);
    strahl.camera = game.camera?.camera ?? null;   // Sprites (Schilder, Leuchtfeuer) brauchen die Kamera
    for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) {
      strahl.set(new THREE.Vector3(x + dx, boden + 40, z + dz), unten);
      strahl.far = 39.7;
      const treffer = strahl.intersectObjects(ziele, true);
      if (treffer.some((t) => t.object.visible !== false && !t.object.isSprite && !t.object.isPoints)) return true;
    }
    return false;
  }
  function strand() {
    const L = game.landschaft;
    if (!L?.hoeheBei || !L.uferAbstand) return null;
    const schluessel = `${L.stufe}:${L.region}:${L.bild?.nr ?? 0}`;
    if (strandFund?.schluessel === schluessel) return strandFund.ort;
    const home = game.camera?.home;
    let r = null;
    try { r = home?.rectFn ? home.rectFn() : home?.rect; } catch (err) { r = null; }
    const mx = r ? (r.minX + r.maxX) / 2 : 0, mz = r ? (r.minZ + r.maxZ) / 2 : 0;
    const pegel = L.pegel ?? 0;
    let ort = null;
    for (let ring = 50; ring <= 330 && !ort; ring += 20) {
      for (let k = 0; k < 28 && !ort; k++) {
        const w = (k / 28) * Math.PI * 2;
        const x = mx + Math.cos(w) * ring, z = mz + Math.sin(w) * ring;
        const boden = L.hoeheBei(x, z);
        if (!Number.isFinite(boden) || boden < pegel + 0.4 || boden > pegel + 4.5) continue;
        const u = L.uferAbstand(x, z);
        if (!(u >= 4 && u <= 14)) continue;
        if ([[3, 0], [-3, 0], [0, 3], [0, -3]].some(([dx, dz]) => Math.abs(L.hoeheBei(x + dx, z + dz) - boden) > 0.6)) continue;
        if (belegt(x, z, boden)) continue;
        ort = { x, y: boden, z };
      }
    }
    strandFund = { schluessel, ort };
    return ort;
  }

  // Helle Nacht an Mittsommer und Krabbenfest: den ganzen Ereignistag, die Nacht danach eingeschlossen
  function helleNacht() {
    const id = game.events?.current?.id ?? game.events?.current?.event?.id;
    game.landschaft?.licht?.setzeHelleNacht?.(HELLE_NAECHTE.has(id) ? 1 : 0);
  }

  function pruefe() {
    helleNacht();
    const ev = game.events?.current?.event;
    const soll = !!ev && ev.evening === 'mittsommerfeuer' && game.events.phase === 'abend';
    const ort = soll ? stelle() : null;
    an = !!ort;
    if (!an) { if (feuer) feuer.group.visible = false; return; }
    feuer ??= baue();
    feuer.group.position.set(ort.x, ort.y, ort.z);
    feuer.group.visible = true;
  }
  game.on('event:phase', pruefe);
  game.on('event:start', pruefe);
  game.on('event:end', pruefe);
  game.on('services:gebaut', () => { strandFund = null; pruefe(); });
  game.on('sim:change', (d) => { if (d?.reason === 'load' || d?.reason === 'new') { strandFund = null; pruefe(); } });

  let t = 0;
  game.onTick((dt) => {
    if (!an || !feuer) return;
    t += Math.min(0.1, dt || 0.016);
    const ruhe = ruhig ? 0.3 : 1;
    feuer.flammen.forEach((m, i) => {
      const k = 1 + Math.sin(t * (7 + i * 2) + m.userData.phase) * 0.12 * ruhe + Math.sin(t * 13.1 + i) * 0.06 * ruhe;
      m.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k));
      m.rotation.y = t * (0.6 + i * 0.3);
    });
    feuer.licht.intensity = 2.4 + Math.sin(t * 9) * 0.4 * ruhe + Math.sin(t * 23) * 0.2 * ruhe;
    feuer.schein.material.opacity = 0.28 + Math.sin(t * 7) * 0.05 * ruhe;
    feuer.glanz.material.opacity = 0.75 + Math.sin(t * 5.3) * 0.12 * ruhe;
    for (const g of feuer.glut) {
      const u = g.userData;
      u.t += (dt || 0.016) * (ruhig ? 0.4 : 1);
      if (u.t > 3) { u.t = 0; u.x = (Math.random() - 0.5) * 1.2; u.z = (Math.random() - 0.5) * 1.2; }
      g.position.set(u.x + Math.sin(u.t * 2 + u.x * 5) * 0.3, 1.2 + u.t * 2.2, u.z);
      const s = Math.max(0.01, 1 - u.t / 3);
      g.scale.setScalar(s);
    }
  });

  game.mittsommerfeuer = {
    get an() { return an; },
    pruefe,
    /** Ort des Feuers in Weltmetern, solange es brennt (zum Prüfen). */
    get ort() { return an && feuer ? { x: feuer.group.position.x, y: feuer.group.position.y, z: feuer.group.position.z } : null; },
  };
}
