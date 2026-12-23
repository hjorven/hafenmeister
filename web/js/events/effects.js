// Wettereffekte direkt in der 3D-Szene: Sturmtönung, Nebel mit ziehenden Schleiern, Regen,
// Schnee, Blitz und Feuerwerk am Abend des Hafenfests.
//
// Früher lag hier eine zweite 2D-Leinwand über dem Spiel, die jedes Bild neu gemalt und vom
// Browser über das 3D-Bild gelegt wurde. Das kostete auf allen Geräten spürbar Bildrate
// (docs/ereignisse.md, Abschnitt Leistung). Jetzt zeichnet ein einziges Dreieck über den ganzen
// Bildschirm alles in einem Shader-Durchgang, als letztes Objekt der Szene. Ist kein Effekt zu
// sehen, wird es gar nicht gezeichnet. Das Feuerwerk sind wenige Punkte im selben Durchgang.
//
// Alle Bewegungen laufen nach echter Uhr, nicht nach Spieltempo: Regen fällt bei 8x genauso
// wie bei 1x und läuft in der Pause weiter (wie das Wasser).
//
// W2-32 (Welle-1-Funde welt C2, ereignisse B3, B4, N2, N4, N5):
// - Regenstriche werden mit dem Hineinzoomen kürzer und blasser, nah regnet es dafür Ringe aufs Wasser
//   (render/landschaft/wasser.js setzeRegen).
// - Nebel liegt als Nebelbänke in der Welt: Hafenbecken klar, draußen ab rund 100 m dicht, Boote tauchen
//   daraus auf. Der Bildschirm-Schleier bleibt schwach (Jorven: Nebel abgeschwächt).
// - Feuerwerk steigt in der Welt über dem Hafenbecken auf: Steigspur, Kugeln in mehreren Farben,
//   Spiegelung im Wasser, Größe nach Kameraabstand. Endet mit dem Morgen.
// - Blitz: heller Fleck auf dem Wasser an einer Stelle im Bild statt nur Aufhellen.

const MAX_FUNKEN = 384;          // Funken in der Luft; dazu ebenso viele Spiegelungen
const NEBEL_LAGEN = [1.2, 3.6, 7.5];   // Höhe der Nebelbänke über dem Wasser in Metern

const VERTEX = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Alle Größen in CSS-Pixeln (uPx = Bildpunkte je CSS-Pixel), damit Regen und Schnee auf jedem
// Gerät gleich groß aussehen.
const FRAGMENT = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform vec2 uGroesse;     // Zeichenfläche in CSS-Pixeln
  uniform float uZeit;
  uniform float uWind;
  uniform float uNebel;
  uniform float uRegen;
  uniform float uSchnee;
  uniform float uTruebe;
  uniform float uBlitz;
  uniform float uNaehe;      // 1 weit heraus, kleiner beim Hineinzoomen: kürzere, blassere Regenstriche

  float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float rauschen(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash2(i), b = hash2(i + vec2(1.0, 0.0)), c = hash2(i + vec2(0.0, 1.0)), d = hash2(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  // Eine Lage Regen: schräge Striche in Spalten, jede Spalte mit eigenem Versatz und Tempo
  float regenLage(vec2 px, float abstand, float laenge, float tempo, float dichte, float saat) {
    float neigung = uWind * 0.6;
    vec2 p = vec2(px.x - px.y * neigung, px.y);
    float spalte = floor(p.x / abstand);
    float h = hash(spalte + saat);
    if (h > dichte) return 0.0;
    float v = tempo * (0.8 + 0.4 * hash(spalte * 1.7 + saat));
    float periode = laenge * 6.0 + 120.0 * hash(spalte * 3.1 + saat);
    float y = mod(p.y - uZeit * v + h * 997.0, periode);
    float dx = abs(fract(p.x / abstand) - 0.5) * abstand;
    float strich = (1.0 - smoothstep(0.35, 0.9, dx)) * step(y, laenge);
    return strich * smoothstep(0.0, laenge * 0.5, y);
  }

  // Eine Lage Schnee: je Zelle eine Flocke, die fällt und seitlich pendelt
  float schneeLage(vec2 px, float zelle, float tempo, float r, float dichte, float saat) {
    vec2 p = px;
    p.y -= uZeit * tempo;
    p.x -= uZeit * uWind * 30.0;
    vec2 z = floor(p / zelle);
    float h = hash2(z + saat);
    if (h > dichte) return 0.0;
    vec2 mitte = (z + vec2(0.2 + 0.6 * hash2(z + saat + 3.1), 0.2 + 0.6 * h)) * zelle;
    mitte.x += sin(uZeit * (0.8 + h) + h * 6.28) * zelle * 0.18;
    float d = length(p - mitte);
    float rr = r * (0.6 + 0.8 * hash2(z + saat + 7.3));
    return 1.0 - smoothstep(rr - 0.6, rr + 0.6, d);
  }

  void main() {
    // Bildschirmpunkt in CSS-Pixeln, y nach unten wie im Browser
    vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uGroesse;
    vec3 farbe = vec3(0.0);
    float alpha = 0.0;

    // Sturmtönung und trübes Licht
    if (uTruebe > 0.002) {
      vec3 c = vec3(0.157, 0.212, 0.282);
      farbe = c; alpha = uTruebe;
    }

    // Nebel: Stimmung statt Wand. Leichter Schleier über allem, dichter am Bildrand, die Mitte
    // (wo man spielt) bleibt klar, dazu zarte Schwaden, die langsam ziehen. Höchstwerte bewusst
    // klein, damit Stege, Boote und Bojen gut erkennbar bleiben (Werte aus PR 91).
    if (uNebel > 0.01) {
      float innen = min(uGroesse.x, uGroesse.y) * 0.32;
      float aussen = length(uGroesse) * 0.6;
      float rand = clamp((length(px - uGroesse * 0.5) - innen) / max(aussen - innen, 1.0), 0.0, 1.0);
      vec2 q = px / max(uGroesse.x, uGroesse.y) * 2.6;
      q.x -= uZeit * (0.02 + 0.04 * uWind);
      float n = rauschen(q) * 0.6 + rauschen(q * 2.1 + 4.7) * 0.4;
      float schwaden = smoothstep(0.4, 0.8, n);
      float a = 1.0 - (1.0 - 0.08 * uNebel) * (1.0 - 0.38 * uNebel * rand) * (1.0 - 0.1 * uNebel * schwaden);
      vec3 c = vec3(0.94, 0.96, 0.97);
      float neu = a + alpha * (1.0 - a);
      farbe = (c * a + farbe * alpha * (1.0 - a)) / max(neu, 1e-4);
      alpha = neu;
    }

    // Regen in zwei Lagen (nah: lang und kräftig, fern: kurz und blass)
    if (uRegen > 0.01) {
      float n = uNaehe;
      float r = (regenLage(px, 9.0, 18.0 * n, 780.0 * n, uRegen * 0.42, 1.0) * 0.55
              + regenLage(px + vec2(4.0, 0.0), 7.0, 10.0 * n, 540.0 * n, uRegen * 0.3, 9.0) * 0.3) * mix(0.55, 1.0, n);
      vec3 c = vec3(0.86, 0.91, 0.94);
      float a = clamp(r, 0.0, 1.0);
      float neu = a + alpha * (1.0 - a);
      farbe = (c * a + farbe * alpha * (1.0 - a)) / max(neu, 1e-4);
      alpha = neu;
    }

    // Schnee in zwei Lagen
    if (uSchnee > 0.01) {
      float s = schneeLage(px, 34.0, 38.0, 2.4, uSchnee * 0.45, 2.0)
              + schneeLage(px, 24.0, 22.0, 1.4, uSchnee * 0.35, 5.0) * 0.7;
      float a = clamp(s, 0.0, 1.0) * 0.85;
      float neu = a + alpha * (1.0 - a);
      farbe = (vec3(1.0) * a + farbe * alpha * (1.0 - a)) / max(neu, 1e-4);
      alpha = neu;
    }

    // Blitz: kurzes Aufhellen
    if (uBlitz > 0.0) {
      float a = uBlitz * 0.35;
      float neu = a + alpha * (1.0 - a);
      farbe = (vec3(1.0, 1.0, 0.98) * a + farbe * alpha * (1.0 - a)) / max(neu, 1e-4);
      alpha = neu;
    }

    if (alpha < 0.002) discard;
    gl_FragColor = vec4(farbe, alpha);
  }
`;

// Funken liegen in Weltmetern (position), Größe in Bildpunkten je Funke (groesse) aus dem Kameraabstand
const FUNKEN_VERTEX = /* glsl */`
  attribute float alter;
  attribute float groesse;
  attribute vec3 farbe;
  varying float vHell;
  varying vec3 vFarbe;
  void main() {
    vHell = alter;
    vFarbe = farbe;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = alter > 0.0 ? groesse : 0.0;
  }
`;
const FUNKEN_FRAGMENT = /* glsl */`
  precision mediump float;
  varying float vHell;
  varying vec3 vFarbe;
  void main() {
    if (vHell <= 0.0) discard;
    // runder, weicher Punkt mit hellem Kern
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float a = 1.0 - smoothstep(0.35, 1.0, r);
    if (a <= 0.01) discard;
    vec3 c = mix(vFarbe, vec3(1.0), (1.0 - smoothstep(0.0, 0.4, r)) * 0.6) * 1.35;
    gl_FragColor = vec4(c * vHell * a, 1.0);
  }
`;

// Nebelbank: flache Fläche über dem Wasser, klar im Hafen (uMitte, uKlar), dicht draußen, mit ziehenden Schwaden
const NEBEL_VERTEX = /* glsl */`
  varying vec2 vWelt;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWelt = w.xz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const NEBEL_FRAGMENT = /* glsl */`
  precision highp float;
  varying vec2 vWelt;
  uniform vec2 uMitte;
  uniform float uKlar;       // Radius des klaren Hafens in Metern
  uniform float uDicht;      // ab uKlar + uDicht ist der Nebel voll
  uniform float uStaerke;
  uniform float uZeit;
  uniform vec2 uZug;         // Zugrichtung der Schwaden (Meter je Sekunde)
  uniform vec3 uFarbe;
  uniform float uSaat;
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float rauschen(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash2(i), b = hash2(i + vec2(1.0, 0.0)), c = hash2(i + vec2(0.0, 1.0)), d = hash2(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  void main() {
    float r = length(vWelt - uMitte);
    float aussen = smoothstep(uKlar, uKlar + uDicht, r);
    vec2 q = (vWelt - uZug * uZeit) / 90.0 + uSaat;
    float n = rauschen(q) * 0.6 + rauschen(q * 2.3 + 7.1) * 0.4;
    float schwaden = smoothstep(0.25, 0.75, n);
    // draußen fast geschlossen, am Rand des Hafens einzelne Schwaden, die hereinziehen
    float a = uStaerke * (aussen * (0.55 + 0.45 * schwaden) + (1.0 - aussen) * schwaden * 0.18 * smoothstep(uKlar * 0.55, uKlar, r));
    if (a < 0.004) discard;
    gl_FragColor = vec4(uFarbe, a);
  }
`;

/** Reine Hilfsfunktion (auch für Tests): sichtbare Stärken aus dem Wetter. */
export function effektStaerken(cur) {
  return {
    truebe: Math.max(0, cur.rain * 0.18 + (1 - cur.sun) * 0.08),
    nebel: cur.fog,
    regen: cur.rain,
    schnee: cur.snow,
  };
}

/** Reine Hilfsfunktion (auch für Tests): Länge der Regenstriche nach Zoom (Bildbreite in Metern). */
export function regenNaehe(breiteM) {
  if (!Number.isFinite(breiteM)) return 1;
  return Math.max(0.25, Math.min(1, breiteM / 260));
}

/** Reine Hilfsfunktion (auch für Tests): brennt das Feuerwerk? Nur am Abend des Spiels, nie am Morgen. */
export function feuerwerkAn({ ev, abendArt, eventPhase, simPhase }) {
  return !!ev && abendArt === 'feuerwerk' && eventPhase === 'abend' && simPhase !== 'day';
}

export function initEffects(game) {
  const THREE = game.THREE;
  const scene = game.scene;
  const renderer = game.renderer;
  if (!THREE || !scene || !renderer) return;

  const systemRuhig = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  // Einstellung "Weniger Bewegung" (ui/einstellungen.js) gilt sofort, ohne Neuladen
  let reduced = game.einstellungen ? game.einstellungen.wert('ruhig') : systemRuhig;
  game.on?.('einstellungen', ({ alle } = {}) => { if (alle) reduced = !!alle.ruhig; });

  // Zielwerte (aus 'weather') und aktuelle, weich überblendete Werte
  const target = { wind: 0.2, fog: 0, rain: 0, snow: 0, sun: 0.7 };
  const cur = { ...target };
  let fireworks = false;
  let flash = 0;
  let rocketTimer = 0;

  // Ein Dreieck, das den ganzen Bildschirm abdeckt (Ecken in Bildschirmkoordinaten -1..3)
  const dreieck = new THREE.BufferGeometry();
  dreieck.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const uniforms = {
    uGroesse: { value: new THREE.Vector2(1, 1) },
    uZeit: { value: 0 },
    uWind: { value: 0.2 },
    uNebel: { value: 0 },
    uRegen: { value: 0 },
    uSchnee: { value: 0 },
    uTruebe: { value: 0 },
    uBlitz: { value: 0 },
    uNaehe: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const schleier = new THREE.Mesh(dreieck, material);
  schleier.name = 'wetter-effekte';
  schleier.frustumCulled = false;
  schleier.renderOrder = 1e6;          // nach allem anderen, auch nach durchsichtigen Dingen
  schleier.matrixAutoUpdate = false;
  schleier.raycast = () => {};          // nie antippbar
  schleier.visible = false;
  scene.add(schleier);

  // ------------------------------------------------------------------ Nebelbänke
  const nebelUniforms = {
    uMitte: { value: new THREE.Vector2(0, 0) },
    uKlar: { value: 120 },
    uDicht: { value: 110 },
    uStaerke: { value: 0 },
    uZeit: { value: 0 },
    uZug: { value: new THREE.Vector2(1.2, 0.4) },
    uFarbe: { value: new THREE.Color('#eef2f2') },
  };
  const nebelGeo = new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2);
  const nebel = new THREE.Group();
  nebel.name = 'nebelbaenke';
  NEBEL_LAGEN.forEach((y, i) => {
    const m = new THREE.ShaderMaterial({
      vertexShader: NEBEL_VERTEX,
      fragmentShader: NEBEL_FRAGMENT,
      uniforms: { ...nebelUniforms, uSaat: { value: i * 13.7 } },
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    const lage = new THREE.Mesh(nebelGeo, m);
    lage.position.y = y;
    lage.renderOrder = 900 + i;
    lage.raycast = () => {};
    lage.frustumCulled = false;
    nebel.add(lage);
  });
  nebel.visible = false;
  scene.add(nebel);
  let hafenMitte = null, hafenZeit = -99;
  // Hafen = Startansicht der Stufe (core/camera.js home), daraus Mitte und klarer Radius
  function hafen() {
    const home = game.camera?.home;
    let r = null;
    try { r = home?.rectFn ? home.rectFn() : home?.rect; } catch (err) { r = null; }
    if (r && Number.isFinite(r.minX + r.maxX + r.minZ + r.maxZ)) {
      const x = (r.minX + r.maxX) / 2, z = (r.minZ + r.maxZ) / 2;
      // Mitte zwischen Startansicht und Hafeneinfahrt: das Becken bleibt klar, vor den Molen wird es dicht
      const e = game.landscape?.punkte?.einfahrt?.innen;
      if (e && Number.isFinite(e.x + e.z)) {
        const mx = (x + e.x) / 2, mz = (z + e.z) / 2;
        return { x: mx, z: mz, r: Math.max(80, Math.hypot(e.x - mx, e.z - mz) * 1.15, Math.min(r.maxX - r.minX, r.maxZ - r.minZ) * 0.3) };
      }
      return { x, z, r: Math.max(80, Math.hypot(r.maxX - r.minX, r.maxZ - r.minZ) * 0.3) };
    }
    const t = game.camera?.target;
    return { x: t?.x ?? 0, z: t?.z ?? 0, r: 140 };
  }

  // ------------------------------------------------------------------ Blitz: Fleck auf dem Wasser
  const blitzFleck = new THREE.Mesh(
    new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#f4f6ff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }),
  );
  blitzFleck.name = 'blitz-fleck';
  blitzFleck.renderOrder = 950;
  blitzFleck.raycast = () => {};
  blitzFleck.visible = false;
  scene.add(blitzFleck);

  // ------------------------------------------------------------------ Feuerwerk
  // Feste Anzahl Punkte in Weltmetern: Funken in der Luft (0..MAX-1), ihr Schweif (MAX..2*MAX-1) und ihre
  // Spiegelung im Wasser (2*MAX..3*MAX-1)
  const N = MAX_FUNKEN * 3;
  const fPos = new Float32Array(N * 3);
  const fAlter = new Float32Array(N);
  const fGroesse = new Float32Array(N);
  const fFarbe = new Float32Array(N * 3);
  const funkenGeo = new THREE.BufferGeometry();
  funkenGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3).setUsage(THREE.DynamicDrawUsage));
  funkenGeo.setAttribute('alter', new THREE.BufferAttribute(fAlter, 1).setUsage(THREE.DynamicDrawUsage));
  funkenGeo.setAttribute('groesse', new THREE.BufferAttribute(fGroesse, 1).setUsage(THREE.DynamicDrawUsage));
  funkenGeo.setAttribute('farbe', new THREE.BufferAttribute(fFarbe, 3).setUsage(THREE.DynamicDrawUsage));
  const funkenMat = new THREE.ShaderMaterial({
    vertexShader: FUNKEN_VERTEX,
    fragmentShader: FUNKEN_FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  // Spiegelung liegt auf der Wasserfläche und hat Tiefentest: Land, Stege und Boote davor verdecken sie
  const spiegelMat = funkenMat.clone();
  spiegelMat.depthTest = true;
  funkenGeo.addGroup(0, 2 * MAX_FUNKEN, 0);
  funkenGeo.addGroup(2 * MAX_FUNKEN, MAX_FUNKEN, 1);
  const funken = new THREE.Points(funkenGeo, [funkenMat, spiegelMat]);
  funken.name = 'wetter-feuerwerk';
  funken.frustumCulled = false;
  funken.renderOrder = 1e6 + 1;
  funken.raycast = () => {};
  funken.visible = false;
  scene.add(funken);
  // Funken in Weltmetern: x, y, z, vx, vy, vz, age, life, farbe, spur (Steigspur: kleiner, ohne Schwerkraft-Bogen)
  const sparks = [];
  const raketen = [];   // steigende Raketen: { x, y, z, vy, hoch, farben, t }

  game.on('weather', (wx) => {
    if (!wx) return;
    for (const k of Object.keys(target)) target[k] = wx[k] ?? 0;
  });

  const updateFireworks = () => {
    const cur = game.events?.current;
    const ev = cur?.event;
    // Eigenes Hafenfest (P38): Feuerwerk nur, wenn gebucht (current.evening statt event.evening)
    const abendArt = cur && 'evening' in cur ? cur.evening : ev?.evening;
    fireworks = feuerwerkAn({ ev, abendArt, eventPhase: game.events?.phase, simPhase: game.sim?.state?.phase });
  };
  game.on('event:phase', updateFireworks);
  game.on('event:start', updateFireworks);
  game.on('event:end', () => { fireworks = false; });
  // Mit dem Morgen ist Schluss, auch für Funken, die noch in der Luft sind
  game.on('sim:change', () => {
    if (game.sim?.state?.phase !== 'day') return;
    fireworks = false;
    sparks.length = 0;
    raketen.length = 0;
  });

  function groesse() {
    const c = renderer.domElement;
    return { w: c.clientWidth || c.width || 1, h: c.clientHeight || c.height || 1 };
  }

  const FARBEN = [8, 45, 190, 120, 320, 270].map((h) => new THREE.Color().setHSL(h / 360, 0.95, 0.62));
  const GOLD = new THREE.Color().setHSL(40 / 360, 0.9, 0.7);
  // Abschussort: im Hafenbecken vor der Mole (Mitte des Hafens, ein Stück zur See hin)
  function abschuss() {
    const pk = game.landscape?.punkte?.einfahrt;
    const h = hafenMitte ?? hafen();
    if (pk?.innen && Number.isFinite(pk.innen.x)) {
      return { x: (pk.innen.x * 2 + h.x) / 3, z: (pk.innen.z * 2 + h.z) / 3 };
    }
    return { x: h.x, z: h.z - h.r * 0.4 };
  }
  function spawnRocket() {
    const o = abschuss();
    const zuf = (a) => (Math.random() - 0.5) * a;
    const a = FARBEN[Math.floor(Math.random() * FARBEN.length)];
    const b = Math.random() < 0.6 ? FARBEN[Math.floor(Math.random() * FARBEN.length)] : GOLD;
    raketen.push({ x: o.x + zuf(50), y: 1, z: o.z + zuf(50), vy: 44 + Math.random() * 12, hoch: 55 + Math.random() * 30, farben: [a, b], t: 0 });
    game.emit('sound', { name: 'feuerwerk' });
  }
  function zerplatze(r) {
    const n = reduced ? 36 : 72;
    const tempo = 19 + Math.random() * 7;
    // kurzer heller Schein in der Mitte der Kugel, damit man den Knall auch weit herausgezoomt sieht
    if (sparks.length < MAX_FUNKEN) sparks.push({ x: r.x, y: r.y, z: r.z, vx: 0, vy: 0, vz: 0, age: 0, life: reduced ? 0.25 : 0.45, farbe: r.farben[0], gross: 9 });
    for (let i = 0; i < n && sparks.length < MAX_FUNKEN; i++) {
      // gleichmäßig auf der Kugel (Fibonacci), zwei Farben in Ringen
      const yy = 1 - (2 * (i + 0.5)) / n;
      const rr = Math.sqrt(1 - yy * yy);
      const w = i * 2.39996;
      const sp = tempo * (0.85 + Math.random() * 0.3);
      sparks.push({ x: r.x, y: r.y, z: r.z, vx: Math.cos(w) * rr * sp, vy: yy * sp, vz: Math.sin(w) * rr * sp, age: 0, life: 2.0 + Math.random() * 0.8, farbe: r.farben[i % 3 === 0 ? 1 : 0], gross: 1 });
    }
  }

  // Bildpunkte je Meter an einer Stelle der Welt (für die Größe der Funken)
  const pa = new THREE.Vector3();
  function pxJeMeter(x, y, z, cam, h) {
    if (cam.isOrthographicCamera) return h / ((cam.top - cam.bottom) / (cam.zoom || 1));
    const d = cam.position.distanceTo(pa.set(x, y, z));
    const fov = (cam.fov * Math.PI) / 180;
    return h / (2 * Math.tan(fov / 2) * Math.max(1, d));
  }

  // Echte Zeit statt Spieltempo
  let letzt = performance.now();
  let zeit = 0;
  let nebelZeit = 0;
  game.onTick(() => {
    const jetzt = performance.now();
    const dt = Math.min(0.1, Math.max(0, (jetzt - letzt) / 1000));
    letzt = jetzt;
    zeit += dt;

    // Weich überblenden (etwa 3 Sekunden)
    const k = Math.min(1, dt * 0.35);
    for (const key of Object.keys(cur)) cur[key] += (target[key] - cur[key]) * k;

    // Blitz bei Sturm: kurzes, seltenes Aufhellen (nicht bei reduzierter Bewegung)
    if (!reduced && !game.paused && cur.rain > 0.8 && cur.wind > 0.8 && Math.random() < dt * 0.06) {
      flash = 1;
      game.emit('sound', { name: 'donner' });
      // Einschlag irgendwo draußen im Bild: Lichtfleck auf dem Wasser
      const t = game.camera?.target;
      const breite = game.camera?.viewWidth ?? 300;
      const w = Math.random() * Math.PI * 2;
      blitzFleck.position.set((t?.x ?? 0) + Math.cos(w) * breite * 0.3, (game.landscape?.pegel ?? 0) + 0.3, (t?.z ?? 0) + Math.sin(w) * breite * 0.25);
      blitzFleck.scale.setScalar(breite * 0.18);
    }
    if (flash > 0) flash = Math.max(0, flash - dt * 4);
    blitzFleck.visible = flash > 0;
    if (flash > 0) blitzFleck.material.opacity = flash * 0.5;

    const s = effektStaerken(cur);
    const { w, h } = groesse();
    uniforms.uGroesse.value.set(w, h);
    // Zeit im Shader begrenzen, damit sin() und mod() auch nach Stunden genau bleiben
    uniforms.uZeit.value = zeit % 3600;
    uniforms.uWind.value = cur.wind;
    uniforms.uNebel.value = s.nebel > 0.02 ? s.nebel : 0;
    uniforms.uRegen.value = s.regen * (reduced ? 0.35 : 1);
    uniforms.uSchnee.value = s.schnee * (reduced ? 0.35 : 1);
    uniforms.uTruebe.value = s.truebe > 0.01 ? s.truebe : 0;
    uniforms.uBlitz.value = flash * 0.6;
    uniforms.uNaehe.value = regenNaehe(game.camera?.viewWidth);
    schleier.visible = uniforms.uNebel.value > 0 || uniforms.uRegen.value > 0.01 || uniforms.uSchnee.value > 0.01
      || uniforms.uTruebe.value > 0 || flash > 0;
    // Regenringe auf dem Wasser
    game.landscape?.wasser?.setzeRegen?.(s.regen > 0.02 ? s.regen * (reduced ? 0.5 : 1) : 0);

    // Nebelbänke: nur am Nebeltag sichtbar, Hafen klar
    const nebelStark = s.nebel > 0.05 ? s.nebel : 0;
    nebel.visible = nebelStark > 0;
    if (nebel.visible) {
      if (zeit - hafenZeit > 2) { hafenMitte = hafen(); hafenZeit = zeit; }
      nebelZeit = (nebelZeit + dt * (reduced ? 0.3 : 1)) % 3600;
      nebelUniforms.uMitte.value.set(hafenMitte.x, hafenMitte.z);
      nebelUniforms.uKlar.value = hafenMitte.r;
      nebelUniforms.uDicht.value = Math.max(60, hafenMitte.r * 0.5);
      nebelUniforms.uStaerke.value = 0.5 * nebelStark;
      nebelUniforms.uZeit.value = nebelZeit;
      nebelUniforms.uZug.value.set(0.8 + 2.2 * cur.wind, 0.3 + 0.6 * cur.wind);
      const z = game.landscape?.licht?.zustand;
      const c = nebelUniforms.uFarbe.value.set('#eef2f2');
      if (z?.tint) c.multiply(z.tint);
      nebel.position.y = game.landscape?.pegel ?? 0;
    }

    // Feuerwerk
    if (fireworks && game.sim?.state?.phase === 'day') fireworks = false;
    // Raketen erst, wenn es dämmert (die Abendphase beginnt bei Sonnenuntergang)
    const dunkel = (game.landscape?.licht?.zustand?.nacht ?? 1) >= 0.35;
    if (fireworks && dunkel && !game.paused) {
      rocketTimer -= dt;
      if (rocketTimer <= 0) { spawnRocket(); rocketTimer = 0.9 + Math.random() * 1.4; }
    }
    for (let i = raketen.length - 1; i >= 0; i--) {
      const r = raketen[i];
      r.t += dt;
      r.y += r.vy * dt;
      r.vy = Math.max(6, r.vy - 12 * dt);
      // Steigspur: kleine goldene Funken, die gleich verglühen
      if (!reduced && sparks.length < MAX_FUNKEN && Math.random() < 0.7) {
        sparks.push({ x: r.x, y: r.y, z: r.z, vx: (Math.random() - 0.5) * 0.6, vy: -1, vz: (Math.random() - 0.5) * 0.6, age: 0, life: 0.5, farbe: GOLD, gross: 0.45 });
      }
      if (r.y >= r.hoch) { zerplatze(r); raketen.splice(i, 1); }
    }
    if (sparks.length) {
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.age += dt;
        if (sp.age >= sp.life) { sparks.splice(i, 1); continue; }
        sp.vy -= 4.5 * dt;
        const bremse = 1 - dt * 1.1;
        sp.vx *= bremse; sp.vy *= bremse; sp.vz *= bremse;
        sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.z += sp.vz * dt;
      }
      const cam = game.camera?.camera;
      const pegel = game.landscape?.pegel ?? 0;
      const o = sparks[0];
      const pxm = cam ? pxJeMeter(o.x, o.y, o.z, cam, h) : 3;
      const pr = renderer.getPixelRatio();
      // Funke 2 m groß, mindestens 4,5 und höchstens 18 Bildpunkte (CSS)
      const basis = Math.max(4.5, Math.min(18, 2 * pxm)) * pr;
      for (let i = 0; i < MAX_FUNKEN; i++) {
        const sp = sparks[i];
        const j = i + MAX_FUNKEN, m = i + 2 * MAX_FUNKEN;
        if (!sp) { fAlter[i] = 0; fAlter[j] = 0; fAlter[m] = 0; continue; }
        // hell, am Ende kurz flackernd verglühen
        const rest = 1 - sp.age / sp.life;
        const hell = Math.min(1, rest * 1.6) * (rest < 0.3 && !reduced ? 0.6 + 0.4 * Math.sin(sp.age * 40 + i) : 1);
        fPos[i * 3] = sp.x; fPos[i * 3 + 1] = sp.y; fPos[i * 3 + 2] = sp.z;
        fAlter[i] = hell;
        fGroesse[i] = basis * sp.gross;
        // Schweif: ein Stück hinter dem Funken, blasser
        fPos[j * 3] = sp.x - sp.vx * 0.12; fPos[j * 3 + 1] = sp.y - sp.vy * 0.12; fPos[j * 3 + 2] = sp.z - sp.vz * 0.12;
        fAlter[j] = sp.gross > 1 ? 0 : hell * 0.45;
        fGroesse[j] = basis * sp.gross * 0.75;
        // Spiegelung: Bild des Funkens unter der Wasserlinie, dort gezeichnet, wo der Sehstrahl dorthin das
        // Wasser trifft (gleiche Stelle im Bild, aber mit Tiefentest gegen Land und Stege)
        const sx = sp.x, sy = 2 * pegel - sp.y, sz = sp.z;
        let k = 1;
        if (cam && !cam.isOrthographicCamera && cam.position.y > sy) k = (cam.position.y - (pegel + 0.25)) / (cam.position.y - sy);
        else if (cam?.isOrthographicCamera) k = 1;
        const cx = cam ? cam.position.x : sx, cy = cam ? cam.position.y : sy, cz = cam ? cam.position.z : sz;
        fPos[m * 3] = cx + (sx - cx) * k; fPos[m * 3 + 1] = cy + (sy - cy) * k; fPos[m * 3 + 2] = cz + (sz - cz) * k;
        fAlter[m] = hell * 0.3;
        fGroesse[m] = basis * sp.gross * 0.9;
        for (const n of [i, j, m]) { fFarbe[n * 3] = sp.farbe.r; fFarbe[n * 3 + 1] = sp.farbe.g; fFarbe[n * 3 + 2] = sp.farbe.b; }
      }
      funkenGeo.attributes.position.needsUpdate = true;
      funkenGeo.attributes.alter.needsUpdate = true;
      funkenGeo.attributes.groesse.needsUpdate = true;
      funkenGeo.attributes.farbe.needsUpdate = true;
      funken.visible = true;
    } else if (funken.visible) {
      funken.visible = false;
    }
  });

  game.wetterEffekte = {
    /** Aktuelle, überblendete Werte (zum Prüfen). */
    get stand() {
      return { ...cur, blitz: flash, funken: sparks.length, raketen: raketen.length, sichtbar: schleier.visible, nebelbaenke: nebel.visible, feuerwerk: fireworks };
    },
    /** Sofort auf das Ziel springen (Tests, Fotomodus). */
    sofort() { Object.assign(cur, target); },
    /** Abschussort des Feuerwerks in Weltmetern (zum Prüfen). */
    abschuss,
  };
}
