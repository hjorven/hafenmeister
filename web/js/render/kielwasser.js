// Langes Kielwasser (Paket P96, Punkt V08, docs/anlegen.md): Hinter jedem fahrenden Boot bleibt eine helle,
// breiter werdende Spur im Wasser, die langsam vergeht. Von oben sieht man so, wer wohin fuhr.
// Die kurze V-Welle direkt am Heck zeichnet weiter render/boat-anim.js; dies ist die lange Spur dahinter.
//
// Ein Netz für alle Spuren (ein Zeichenaufruf), Punkte je Boot in einem Ring. Die Spur lebt in Spielzeit:
// bei 3x und 8x ist sie gleich lang (in Metern), vergeht nur schneller. Kein Speicher je Bild.
// Sprünge (Boot fährt außerhalb des Bilds im Zeitraffer, wird versetzt) beginnen eine neue Spur.

export const LEBEN_S = 16;            // so lange bleibt ein Stück Spur sichtbar (Spielzeit)
export const SCHRITT_M = 1.6;         // Abstand der Spurpunkte
export const SPRUNG_M = 12;           // weiter als das zwischen zwei Punkten: neue Spur

/** Breite und Deckkraft eines Spurpunkts nach Alter (0 bis 1) und Bootsbreite B. */
export function spurForm(alter, B) {
  const u = Math.max(0, Math.min(1, alter));
  return { breite: B * (0.5 + 1.15 * Math.sqrt(u)), deckkraft: 0.36 * (1 - u) * (1 - u) * Math.min(1, u * 12 + 0.25) };
}

export function init(game) {
  const { THREE } = game;
  if (!THREE || !game.scene || !game.boatAnim?.jedesBoot) return;
  const handy = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const SPUREN = handy ? 28 : 48;      // höchstens so viele Boote mit Spur zugleich
  const P = handy ? 14 : 20;           // Punkte je Spur
  const leben = handy ? LEBEN_S * 0.75 : LEBEN_S;

  const VERTS = SPUREN * P * 2;
  const pos = new Float32Array(VERTS * 3);
  const col = new Float32Array(VERTS * 4);
  const idx = new (VERTS > 65535 ? Uint32Array : Uint16Array)(SPUREN * (P - 1) * 6);
  for (let s = 0, k = 0; s < SPUREN; s++) {
    for (let i = 0; i < P - 1; i++) {
      const a = (s * P + i) * 2;
      idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + 2;
      idx[k++] = a + 1; idx[k++] = a + 3; idx[k++] = a + 2;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const netz = new THREE.Mesh(geo, mat);
  netz.name = 'kielwasser';
  netz.frustumCulled = false;
  netz.renderOrder = 1;
  game.scene.add(netz);

  // Spur je Boot: { x: Float32Array(P), z, t, n (Zahl der Punkte), kopf (Index des neuesten), B, slot }
  const spuren = new Map();
  const freieSlots = [];
  for (let s = SPUREN - 1; s >= 0; s--) freieSlots.push(s);
  function neueSpur(b) {
    if (!freieSlots.length) return null;
    const sp = { x: new Float32Array(P), z: new Float32Array(P), t: new Float32Array(P), n: 0, kopf: -1, B: b.info.beam, slot: freieSlots.pop(), b };
    spuren.set(b, sp);
    return sp;
  }
  function punkt(sp, x, z, t) {
    sp.kopf = (sp.kopf + 1) % P;
    sp.x[sp.kopf] = x; sp.z[sp.kopf] = z; sp.t[sp.kopf] = t;
    if (sp.n < P) sp.n++;
  }
  let hell = 1;
  game.on('licht', (z) => { hell = 1 - 0.65 * Math.max(0, Math.min(1, Number(z?.nacht) || 0)); });

  // Wo die Spur am Boot beginnt (Anteil der Länge nach achtern): vorwärts am Heck, rückwärts am Bug
  const achtern = (b) => (b.reverse ? -0.45 : 0.45);
  const spurAn = (b) => b.speed > 0.35 && !!b.model?.parent && b.model.visible !== false && !b.moored && !b.versteckt;
  const ox = new Float32Array(P), oz = new Float32Array(P), ot = new Float32Array(P);
  game.onTick(() => {
    const t = game.time;
    // Punkte sammeln
    game.boatAnim.jedesBoot((b) => {
      let sp = spuren.get(b);
      if (!spurAn(b)) return;
      // Heckmitte, nicht der Mittelpunkt des Boots; rückwärts der Bug (dort bleibt das Wasser zurück, W2-04)
      const L = b.info.length;
      const hx = b.x - Math.cos(b.heading) * L * achtern(b), hz = b.z + Math.sin(b.heading) * L * achtern(b);
      if (!sp) { sp = neueSpur(b); if (!sp) return; punkt(sp, hx, hz, t); return; }
      const lx = sp.x[sp.kopf], lz = sp.z[sp.kopf];
      const d = Math.hypot(hx - lx, hz - lz);
      const schritt = Math.max(SCHRITT_M, L * 0.25);
      if (d > Math.max(SPRUNG_M, schritt * 3)) { sp.n = 0; sp.kopf = -1; punkt(sp, hx, hz, t); return; }
      if (d >= schritt) punkt(sp, hx, hz, t);
    });
    // Netz füllen (ohne Spuren nichts hochladen)
    if (!spuren.size && !netz.visible) return;
    const y = (game.landscape?.pegel ?? 0) + 0.025;
    for (const [b, sp] of spuren) {
      const base = sp.slot * P * 2;
      // alte Spur ohne Boot oder ganz vergangen: Platz freigeben
      const neuest = sp.n ? sp.t[sp.kopf] : -1e9;
      if (t - neuest > leben && !spurAn(b)) {
        for (let v = base; v < base + P * 2; v++) col[v * 4 + 3] = 0;
        spuren.delete(b);
        freieSlots.push(sp.slot);
        continue;
      }
      // Punkte vom neuesten (am Heck, aktuelle Lage) zum ältesten in eine Reihe legen
      const fahrt = spurAn(b);
      let m = 0;
      if (fahrt) {
        const L = b.info.length;
        ox[0] = b.x - Math.cos(b.heading) * L * achtern(b); oz[0] = b.z + Math.sin(b.heading) * L * achtern(b); ot[0] = t;
        m = 1;
      }
      for (let j = 0; j < sp.n && m < P; j++) {
        const k = (sp.kopf - j + P) % P;
        ox[m] = sp.x[k]; oz[m] = sp.z[k]; ot[m] = sp.t[k];
        m++;
      }
      for (let i = 0; i < P; i++) {
        const v = base + i * 2;
        if (i >= m) {
          // übrige Punkte auf den letzten gültigen legen, unsichtbar
          const pv = i > 0 ? v - 2 : v;
          pos[v * 3] = pos[pv * 3]; pos[v * 3 + 1] = y; pos[v * 3 + 2] = pos[pv * 3 + 2];
          pos[(v + 1) * 3] = pos[(pv + 1) * 3]; pos[(v + 1) * 3 + 1] = y; pos[(v + 1) * 3 + 2] = pos[(pv + 1) * 3 + 2];
          col[v * 4 + 3] = 0; col[(v + 1) * 4 + 3] = 0;
          continue;
        }
        // Richtung der Spur an diesem Punkt (Nachbarn davor und dahinter), quer dazu die Breite
        const iv = Math.max(0, i - 1), ih = Math.min(m - 1, i + 1);
        let dx = ox[iv] - ox[ih], dz = oz[iv] - oz[ih];
        let l = Math.hypot(dx, dz);
        if (l < 1e-3) { dx = Math.cos(b.heading); dz = -Math.sin(b.heading); l = 1; }
        const qx = -dz / l, qz = dx / l;
        const f = spurForm((t - ot[i]) / leben, sp.B);
        const w = f.breite / 2;
        // die Spur beginnt blass direkt am Heck (dort liegt die V-Welle) und läuft hinten aus
        const a = (i === 0 && fahrt ? 0.12 : f.deckkraft) * hell;
        const x = ox[i], z = oz[i];
        pos[v * 3] = x + qx * w; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z + qz * w;
        pos[(v + 1) * 3] = x - qx * w; pos[(v + 1) * 3 + 1] = y; pos[(v + 1) * 3 + 2] = z - qz * w;
        const r = 0.93 * hell + 0.07, g = 0.97 * hell + 0.03;
        col[v * 4] = r; col[v * 4 + 1] = g; col[v * 4 + 2] = 1; col[v * 4 + 3] = a;
        col[(v + 1) * 4] = r; col[(v + 1) * 4 + 1] = g; col[(v + 1) * 4 + 2] = 1; col[(v + 1) * 4 + 3] = a;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    netz.visible = spuren.size > 0;
  });

  game.kielwasser = { get spuren() { return spuren.size; }, leben };
}

export default init;
