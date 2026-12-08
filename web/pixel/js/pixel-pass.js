// Pixel-Art-Zeichner fuer die 3D-Szene.
// Die Szene wird in niedriger Aufloesung gerendert, auf die feste Hafen-Palette gebracht,
// bekommt farbige Umrisse (dunklere Stufe der eigenen Farbe) und wird pixelgenau hochskaliert.
// Die Kamera rastet auf das Pixelraster ein, damit beim Verschieben nichts flimmert; der Rest
// wird beim Hochskalieren ausgeglichen, darum gleitet das Bild trotzdem weich.
//
// Benutzung:
//   const pass = createPixelPass(THREE, renderer, { pixel: 3 });
//   pass.render(scene, camera);          // statt renderer.render(scene, camera)
import { PALETTE, buildLut, LUT_SIZE } from './palette.js';
import { RAMPE_GLSL } from './gezeichnet.js';
import { tr } from '../../js/i18n.js';

const VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// Schritt 1: Farbe auf Palette, Umrisse aus Tiefenspruengen
const FRAG_PALETTE = /* glsl */tr('\n  precision highp float;\n  precision highp sampler3D;\n  uniform sampler2D tColor;\n  uniform sampler2D tDepth;\n  uniform sampler3D tLut;\n  uniform vec2 uSize;          // Groesse des kleinen Bildes in Pixeln\n  uniform float uNear;\n  uniform float uFar;\n  uniform float uTexel;        // Weltmeter je Pixel\n  uniform float uOutline;      // 0 = aus, 1 = an\n  uniform float uDither;       // Staerke der geordneten Rasterung\n  uniform vec2 uOrigin;        // Rasterursprung, damit die Rasterung mit der Kamera mitwandert\n  uniform float uAlpha;        // 1 = Hintergrund durchsichtig lassen (Spritebogen), 0 = immer deckend\n  uniform float uQuant;        // 1 = auf die Palette runden (Filter), 0 = Farben sind schon gezeichnet\n  varying vec2 vUv;\n\n  float lin(vec2 uv) {\n    float d = texture2D(tDepth, uv).x;\n    return uNear + d * (uFar - uNear);     // orthografisch: Tiefe ist linear\n  }\n  {RAMPE_GLSL}\n  vec3 toSrgb(vec3 c) {\n    c = clamp(c, 0.0, 1.0);\n    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));\n  }\n  float bayer4(vec2 p) {\n    vec2 q = mod(floor(p), 4.0);\n    float i = q.x + q.y * 4.0;\n    // 4x4-Bayer-Matrix, Werte 0..15\n    float m[16];\n    m[0]=0.0; m[1]=8.0; m[2]=2.0; m[3]=10.0; m[4]=12.0; m[5]=4.0; m[6]=14.0; m[7]=6.0;\n    m[8]=3.0; m[9]=11.0; m[10]=1.0; m[11]=9.0; m[12]=15.0; m[13]=7.0; m[14]=13.0; m[15]=5.0;\n    float v = 0.0;\n    for (int k = 0; k < 16; k++) if (float(k) == i) v = m[k];\n    return v / 16.0 - 0.46875;\n  }\n  void main() {\n    vec2 px = 1.0 / uSize;\n    vec4 roh = texture2D(tColor, vUv);\n    vec3 c = toSrgb(roh.rgb / max(roh.a, 0.001) * mix(roh.a, 1.0, 1.0 - uAlpha));\n    // Aufraeumen: ein Einzelpixel, dessen vier Nachbarn (mindestens drei davon gleich) anders sind,\n    // uebernimmt die Nachbarfarbe. So bleiben Flaechen ruhig wie von Hand gesetzt.\n    if (uQuant < 0.5) {\n      vec2 p1 = 1.0 / uSize;\n      vec3 n0 = toSrgb(texture2D(tColor, vUv - vec2(p1.x, 0.0)).rgb);\n      vec3 n1 = toSrgb(texture2D(tColor, vUv + vec2(p1.x, 0.0)).rgb);\n      vec3 n2 = toSrgb(texture2D(tColor, vUv - vec2(0.0, p1.y)).rgb);\n      vec3 n3 = toSrgb(texture2D(tColor, vUv + vec2(0.0, p1.y)).rgb);\n      float t = 0.01;\n      bool allein = distance(c, n0) > t && distance(c, n1) > t && distance(c, n2) > t && distance(c, n3) > t;\n      if (allein) {\n        if (distance(n0, n1) < t && (distance(n0, n2) < t || distance(n0, n3) < t)) c = n0;\n        else if (distance(n2, n3) < t && (distance(n2, n0) < t || distance(n2, n1) < t)) c = n2;\n      }\n    }\n    float d = lin(vUv);\n    float dl = lin(vUv - vec2(px.x, 0.0));\n    float dr = lin(vUv + vec2(px.x, 0.0));\n    float du = lin(vUv + vec2(0.0, px.y));\n    float dd = lin(vUv - vec2(0.0, px.y));\n    // Dieses Pixel ist Rand eines Objekts, wenn ein Nachbar deutlich weiter weg ist\n    float schwelle = uTexel * 2.6 + 0.12;\n    float weiter = max(max(dl - d, dr - d), max(du - d, dd - d));\n    float rand = step(schwelle, weiter) * uOutline;\n    // Innenkanten (Knick zwischen zwei Flaechen): zweite Ableitung der Tiefe\n    float knick = abs(dl + dr - 2.0 * d) + abs(du + dd - 2.0 * d);\n    float innen = step(uTexel * 1.6 + 0.05, knick) * (1.0 - rand) * uOutline;\n    vec3 umriss = uQuant > 0.5 ? c * 0.5 : pxSrgb(pxRampe(pxLin(c), 0));\n    c = mix(c, umriss, rand);\n    c *= mix(1.0, mix(0.9, 0.86, uQuant), innen);\n    // Himmel/Hintergrund (Tiefe = far) bekommt keinen Rand\n    c += bayer4(gl_FragCoord.xy + uOrigin) * uDither;\n    c = clamp(c, 0.0, 1.0);\n    float s = float({LUT_SIZE});\n    vec3 l = (c * (s - 1.0) + 0.5) / s;\n    float a = mix(1.0, step(0.5, roh.a), uAlpha);\n    gl_FragColor = vec4(mix(c, texture(tLut, l).rgb, uQuant), a);\n  }\n', { RAMPE_GLSL, LUT_SIZE });

// Schritt 2: pixelgenau hochskalieren, mit Ausgleich des Rasterversatzes
const FRAG_UPSCALE = /* glsl */tr('\n  precision highp float;\n  uniform sampler2D tPix;\n  uniform sampler2D tOver;   // durchsichtige Markierungen, nicht auf die Palette gebracht\n  uniform vec2 uSize;        // kleines Bild inkl. Rand\n  uniform vec2 uScreen;      // Ausgabe in Geraetepixeln\n  uniform float uScale;      // Geraetepixel je Kunstpixel\n  uniform vec2 uShift;       // Versatz in Kunstpixeln\n  varying vec2 vUv;\n  void main() {\n    vec2 p = vec2(gl_FragCoord.x, uScreen.y - gl_FragCoord.y) / uScale;  // von oben links\n    p += vec2(1.0) + uShift;                                             // 1 Pixel Rand\n    vec2 uv = vec2(floor(p.x) + 0.5, uSize.y - floor(p.y) - 0.5) / uSize;\n    vec3 c = texture2D(tPix, uv).rgb;\n    vec4 o = texture2D(tOver, uv);\n    if (o.a > 0.002) {\n      vec3 oc = clamp(o.rgb / o.a, 0.0, 1.0);\n      oc = mix(oc * 12.92, 1.055 * pow(oc, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, oc));\n      c = mix(c, oc, clamp(o.a, 0.0, 1.0));\n    }\n    gl_FragColor = vec4(c, 1.0);\n  }\n');

export function createPixelPass(THREE, renderer, opts = {}) {
  const state = {
    pixel: opts.pixel ?? 'auto',   // CSS-Pixel je Kunstpixel oder 'auto'
    outline: opts.outline ?? true,
    dither: opts.dither ?? 0,
    enabled: true,
    gezeichnet: opts.gezeichnet ?? true,   // false = alter Filter-Weg zum Vergleich
  };

  const lut = buildLut(PALETTE);
  const lutTex = new THREE.Data3DTexture(lut, LUT_SIZE, LUT_SIZE, LUT_SIZE);
  lutTex.format = THREE.RGBAFormat;
  lutTex.type = THREE.UnsignedByteType;
  lutTex.minFilter = THREE.NearestFilter;
  lutTex.magFilter = THREE.NearestFilter;
  lutTex.unpackAlignment = 1;
  lutTex.needsUpdate = true;

  let sceneRT = null;
  let pixRT = null;
  const makeTargets = (w, h) => {
    sceneRT?.dispose(); pixRT?.dispose();
    sceneRT = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      depthTexture: new THREE.DepthTexture(w, h),
    });
    sceneRT.depthTexture.minFilter = THREE.NearestFilter;
    sceneRT.depthTexture.magFilter = THREE.NearestFilter;
    pixRT = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    overRT?.dispose();
    overRT = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      depthTexture: sceneRT.depthTexture,   // dieselbe Tiefe: Markierungen verschwinden hinter Booten
    });
  };
  let overRT = null;
  // Erweiterungen: vorher/nachher(info) um den Hauptdurchgang, extra = Szene, die nach der Palette
  // pixelgenau auf die Markierungsebene kommt (schiff-sprites.js)
  const hooks = { vorher: new Set(), nachher: new Set(), extra: null };

  // Durchsichtige Flaechen ohne Tiefenschreiben (Ankerfeld, Box-Leuchten, Bauplaetze, Schatten)
  // wuerden auf der Palette verschwinden. Sie kommen auf eine eigene Ebene und werden danach
  // pixelgenau, aber mit ihrer echten Farbe und Deckkraft darueber gelegt.
  const OVERLAY_LAYER = 29;
  const overlays = [];
  function sammleOverlays(scene) {
    overlays.length = 0;
    scene.traverseVisible((o) => {
      if (!o.material || !(o.isMesh || o.isLine || o.isSprite || o.isPoints)) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (m && m.transparent && !m.depthWrite) overlays.push(o);
    });
  }

  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const palMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG_PALETTE,
    uniforms: {
      tColor: { value: null }, tDepth: { value: null }, tLut: { value: lutTex },
      uSize: { value: new THREE.Vector2() }, uNear: { value: 1 }, uFar: { value: 2000 },
      uTexel: { value: 0.1 }, uOutline: { value: 1 }, uDither: { value: state.dither },
      uOrigin: { value: new THREE.Vector2() }, uAlpha: { value: 0 }, uQuant: { value: 1 },
    },
    depthTest: false, depthWrite: false,
  });
  const upMat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG_UPSCALE,
    uniforms: {
      tPix: { value: null }, tOver: { value: null }, uSize: { value: new THREE.Vector2() }, uScreen: { value: new THREE.Vector2() },
      uScale: { value: 3 }, uShift: { value: new THREE.Vector2() },
    },
    depthTest: false, depthWrite: false,
  });
  const palScene = new THREE.Scene(); palScene.add(new THREE.Mesh(quadGeo, palMat));
  const upScene = new THREE.Scene(); upScene.add(new THREE.Mesh(quadGeo, upMat));

  const original = renderer.render.bind(renderer);
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3();
  const _pos = new THREE.Vector3();
  const _size = new THREE.Vector2();

  function pixelSize(cssW, cssH) {
    if (state.pixel !== 'auto') return Number(state.pixel) || 3;
    // Kurze Seite soll ca. 220 bis 300 Kunstpixel haben
    const kurz = Math.min(cssW, cssH);
    return Math.max(2, Math.min(4, Math.round(kurz / 260)));
  }

  function render(scene, camera) {
    if (!state.enabled || !camera.isOrthographicCamera || renderer.getRenderTarget() !== null) {
      return original(scene, camera);
    }
    renderer.getSize(_size);                       // CSS-Pixel
    const cssW = _size.x, cssH = _size.y;
    const dpr = renderer.getPixelRatio();
    const px = pixelSize(cssW, cssH);
    const w = Math.ceil(cssW / px) + 2;
    const h = Math.ceil(cssH / px) + 2;
    if (!sceneRT || sceneRT.width !== w || sceneRT.height !== h) makeTargets(w, h);

    // Weltgroesse eines Kunstpixels
    const save = { l: camera.left, r: camera.right, t: camera.top, b: camera.bottom };
    const texel = (camera.right - camera.left) / camera.zoom / cssW * px;

    // Kamera auf das Raster einrasten
    camera.updateMatrixWorld();
    _right.setFromMatrixColumn(camera.matrixWorld, 0);
    _up.setFromMatrixColumn(camera.matrixWorld, 1);
    _pos.copy(camera.position);
    const pr = _pos.dot(_right) / texel;
    const pu = _pos.dot(_up) / texel;
    const fr = pr - Math.round(pr);
    const fu = pu - Math.round(pu);
    camera.position.addScaledVector(_right, -fr * texel).addScaledVector(_up, -fu * texel);

    // Ausschnitt: links oben am Bildschirm plus ein Pixel Rand, auf ganze Pixel erweitert
    camera.left = save.l - texel;
    camera.right = camera.left + w * texel;
    camera.top = save.t + texel;
    camera.bottom = camera.top - h * texel;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const info = { camera, texel, w, h, scene };
    for (const fn of hooks.vorher) fn(info);
    sammleOverlays(scene);
    const masken = overlays.map((o) => o.layers.mask);
    for (const o of overlays) o.layers.set(OVERLAY_LAYER);
    const camMaske = camera.layers.mask;
    renderer.setRenderTarget(sceneRT);
    original(scene, camera);

    // Markierungen auf eigener Ebene, gegen die Tiefe der Szene
    const autoClear = renderer.autoClear;
    const clear = renderer.getClearColor(new THREE.Color());
    const clearA = renderer.getClearAlpha();
    const bg = scene.background;
    renderer.setRenderTarget(overRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    // Gezeichnete Sprites (Schiffe), gegen die Tiefe der Szene, ohne selbst Tiefe zu schreiben
    if (hooks.extra && hooks.extra.children.length) {
      renderer.autoClear = false;
      original(hooks.extra, camera);
      renderer.autoClear = autoClear;
    }
    if (overlays.length) {
      renderer.autoClear = false;
      scene.background = null;
      camera.layers.set(OVERLAY_LAYER);
      original(scene, camera);
      scene.background = bg;
      renderer.autoClear = autoClear;
    }
    renderer.setClearColor(clear, clearA);
    camera.layers.mask = camMaske;
    overlays.forEach((o, i) => { o.layers.mask = masken[i]; });
    for (const fn of hooks.nachher) fn(info);

    // Kamera wiederherstellen (Antippen und Verschieben rechnen mit der echten Lage)
    camera.position.copy(_pos);
    camera.left = save.l; camera.right = save.r; camera.top = save.t; camera.bottom = save.b;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const u = palMat.uniforms;
    u.tColor.value = sceneRT.texture;
    u.tDepth.value = sceneRT.depthTexture;
    u.uSize.value.set(w, h);
    u.uNear.value = camera.near; u.uFar.value = camera.far;
    u.uTexel.value = texel;
    u.uOutline.value = state.outline ? 1 : 0;
    u.uDither.value = state.dither;
    u.uOrigin.value.set(Math.round(pr) % 4096, Math.round(pu) % 4096);
    u.uAlpha.value = 0;
    u.uQuant.value = state.gezeichnet ? 0 : 1;
    renderer.setRenderTarget(pixRT);
    original(palScene, quadCam);

    renderer.setRenderTarget(null);
    const uu = upMat.uniforms;
    uu.tPix.value = pixRT.texture;
    uu.tOver.value = overRT.texture;
    uu.uSize.value.set(w, h);
    uu.uScreen.value.set(cssW * dpr, cssH * dpr);
    uu.uScale.value = px * dpr;
    // Das Bild wurde um (-fr, -fu) Pixel verschoben gerendert; beim Hochskalieren zurueckschieben
    uu.uShift.value.set(fr, -fu);
    original(upScene, quadCam);
  }

  // Ein einzelnes kleines Bild ohne Hochskalieren (Werkstatt, Spritebogen)
  function renderSmall(scene, camera, w, h, target) {
    if (!sceneRT || sceneRT.width !== w || sceneRT.height !== h) makeTargets(w, h);
    renderer.setRenderTarget(sceneRT);
    original(scene, camera);
    const u = palMat.uniforms;
    u.tColor.value = sceneRT.texture;
    u.tDepth.value = sceneRT.depthTexture;
    u.uSize.value.set(w, h);
    u.uNear.value = camera.near; u.uFar.value = camera.far;
    u.uTexel.value = (camera.right - camera.left) / camera.zoom / w;
    u.uOutline.value = state.outline ? 1 : 0;
    u.uDither.value = state.dither;
    u.uOrigin.value.set(0, 0);
    u.uAlpha.value = 1;
    renderer.setRenderTarget(target ?? pixRT);
    original(palScene, quadCam);
    renderer.setRenderTarget(null);
    return target ?? pixRT;
  }

  return { state, render, renderSmall, original, palette: PALETTE, hooks };
}
