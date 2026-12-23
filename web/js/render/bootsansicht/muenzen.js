// Bootsansicht: Muenzen ueber liegenden Booten (Liegegeld) und der Betrag, der beim Einstreichen aufsteigt.
// Teil von render/boat-view.js (docs/bootsansicht.md).
import * as THREE from 'three';

export function muenzenZeigen(v) {
  const { game, boats } = v;
  // aus den anderen Teilen der Bootsansicht (erst beim Aufruf nachgeschlagen)
  const bandSofort = (...a) => v.bandSofort(...a);

  // --- Muenzen ueber liegenden Booten (abends Hafengeld, eingestrichen ueber ui/gesten.js) ------
  const muenzen = new Map();          // bootId -> Mesh
  const muenzGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.12, 18).rotateX(Math.PI / 2);
  const muenzMat = new THREE.MeshLambertMaterial({ color: '#f5c542', emissive: '#6b4a00', flatShading: true });
  const randMat = new THREE.MeshLambertMaterial({ color: '#d99a1e', flatShading: true });
  const randGeo = new THREE.TorusGeometry(0.55, 0.06, 6, 18);

  // Wert jeder offenen Münze aus sim:feeReady: { base, bonus, nights } (P12, Review B3 und B6)
  const muenzWert = new Map();   // bootId -> { base, bonus, nights }
  // Wer mehrere Nächte im Voraus zahlt, hat eine größere Münze (bis 1,4-fach bei 4 Nächten)
  const groesse = (id) => 1 + Math.min(0.4, 0.13 * Math.max(0, (muenzWert.get(id)?.nights ?? 1) - 1));

  function zeigeMuenze(id) {
    if (muenzen.has(id) || !boats.has(id)) return;
    const m = new THREE.Mesh(muenzGeo, muenzMat);
    m.add(new THREE.Mesh(randGeo, randMat));
    m.name = `muenze-${id}`;
    m.userData.pick = { type: 'coin', id };
    m.userData.t0 = game.time;
    m.scale.setScalar(0.01);
    m.renderOrder = 3;
    game.scene.add(m);
    muenzen.set(id, m);
  }

  // --- Betrag beim Einstreichen: "22 € + 11 €" fliegt kurz hoch (Wunschbonus grün) -------------
  // Holt der Hafenmeister die Münze (Rundgang, Review B4), wird sie silbern und kleiner, und es
  // steht "18 € statt 22 €" daneben: so sieht man, dass Selbst-Einstreichen mehr bringt.
  const betraege = [];           // { sprite, t, dauer, y0 }
  const eur = (n) => `${Math.round(n).toLocaleString('de-DE')} €`;
  function textSprite(teile, unten) {
    const px = 2;                                   // Pixelstil: klein zeichnen, hart vergrößern
    const font = '700 13px "Pixelify Sans", system-ui, sans-serif';
    const cv = document.createElement('canvas');
    const c2 = cv.getContext('2d');
    c2.font = font;
    const oben = Math.ceil(teile.reduce((a, t) => a + c2.measureText(t.text).width, 0));
    c2.font = '600 10px "Pixelify Sans", system-ui, sans-serif';
    const breite = Math.max(oben, unten ? Math.ceil(c2.measureText(unten).width) : 0) + 10;
    c2.font = font;
    const hoch = unten ? 30 : 18;
    cv.width = breite * px; cv.height = hoch * px;
    c2.scale(px, px);
    c2.imageSmoothingEnabled = false;
    c2.font = font;
    c2.textBaseline = 'middle';
    c2.lineJoin = 'round';
    let x = (breite - oben) / 2;
    for (const t of teile) {
      c2.lineWidth = 3; c2.strokeStyle = '#1d2733'; c2.strokeText(t.text, x, 9);
      c2.fillStyle = t.farbe; c2.fillText(t.text, x, 9);
      x += c2.measureText(t.text).width;
    }
    if (unten) {
      c2.font = '600 10px "Pixelify Sans", system-ui, sans-serif';
      const w = c2.measureText(unten).width;
      c2.lineWidth = 3; c2.strokeText(unten, (breite - w) / 2, 23);
      c2.fillStyle = '#e8eef3'; c2.fillText(unten, (breite - w) / 2, 23);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
    // feste Größe auf dem Bildschirm (Anteil der Bildhöhe), am Handy etwas größer; groesseText()
    // rechnet das jedes Bild in die Kamera um
    sp.userData.h = (window.innerWidth < 700 ? 0.04 : 0.036) * (hoch / 18);
    sp.userData.seiten = breite / hoch;
    groesseText(sp);
    sp.center.set(0.5, 0);
    sp.renderOrder = 6;
    return sp;
  }
  // Orthografische Kamera: Sprites messen in Welt-Metern, also Bildhöhe in Metern einrechnen.
  // Perspektive: sizeAttenuation false misst schon in Bildschirmanteilen.
  function groesseText(sp) {
    const cam = game.camera?.camera;
    let h = sp.userData.h;
    if (cam?.isOrthographicCamera) h *= (cam.top - cam.bottom) / (cam.zoom || 1);
    // Perspektive mit sizeAttenuation false: Bildhöhe (NDC 2) entspricht 2 / projectionMatrix[5]
    else if (cam) h *= 2 / (cam.projectionMatrix.elements[5] || 1);
    sp.scale.set(h * sp.userData.seiten, h, 1);
  }
  function zeigeBetrag(id, d) {
    const m = muenzen.get(id);
    if (!m) return;
    const pos = m.position.clone();
    const w = muenzWert.get(id);
    let teile, unten = null;
    if (d.round) {
      teile = [{ text: eur(d.amount), farbe: '#cfd8e0' }, { text: ` statt ${eur(d.full ?? d.amount)}`, farbe: '#9fb0bf' }];
      unten = 'Hafenmeister';
    } else {
      // Zuschläge des Hafenbüros (P02): Trinkgeld beim persönlichen Abholen, Nebenkosten; amount enthält sie
      const tip = d.tip || 0, extras = d.extras || 0;
      const kern = d.amount - tip - extras;
      const passt = w && w.base + w.bonus === kern;
      teile = passt && w.bonus > 0
        ? [{ text: eur(w.base), farbe: '#ffd75e' }, { text: ` + ${eur(w.bonus)}`, farbe: '#8fe07a' }]
        : [{ text: eur(kern), farbe: '#ffd75e' }];
      const zeile = [];
      if (passt && w.nights > 1) zeile.push(`${w.nights} Nächte`);
      if (tip > 0) zeile.push(`+${eur(tip)} Trinkgeld`);
      if (extras > 0) zeile.push(`+${eur(extras)} Nebenkosten`);
      if (zeile.length) unten = zeile.join(' · ');
    }
    const sp = textSprite(teile, unten);
    sp.position.copy(pos).add(new THREE.Vector3(0, 0.9, 0));
    // Nicht über einen anderen Betrag legen: so lange eine Zeile höher, bis auf dem Bildschirm Platz ist
    const cam = game.camera?.camera;
    if (cam) {
      // Lage und Größe in Bildschirmkoordinaten (-1 bis 1); Sprites sind unten mittig verankert
      const z = cam.zoom || 1, pm = cam.projectionMatrix.elements;
      const box = (b) => {
        const v = b.position.clone().project(cam);
        return cam.isOrthographicCamera
          ? { x: v.x, y: v.y, w: (b.scale.x * 2 * z) / (cam.right - cam.left), h: (b.scale.y * 2 * z) / (cam.top - cam.bottom) }
          : { x: v.x, y: v.y, w: b.scale.x * pm[0], h: b.scale.y * pm[5] };
      };
      for (let k = 0; k < 8; k++) {
        const a = box(sp);
        const stoss = betraege.some((o) => {
          const b = box(o.sprite);
          return Math.abs(a.x - b.x) < (a.w + b.w) / 2 && a.y < b.y + b.h && b.y < a.y + a.h;
        });
        if (!stoss) break;
        sp.position.y += sp.scale.y * 1.05;
      }
    }
    game.scene.add(sp);
    betraege.push({ sprite: sp, t: 0, dauer: d.round ? 2.2 : 1.6, y0: sp.position.y });
  }
  // Rundgang: Münze wird silbern, schrumpft auf vier Fünftel und steigt langsam auf
  const silberMat = new THREE.MeshLambertMaterial({ color: '#c9d2da', emissive: '#3a4450', flatShading: true });
  const silberRand = new THREE.MeshLambertMaterial({ color: '#9aa6b2', flatShading: true });
  const silbern = [];            // { m, t, s0, y0 }
  function versilbern(id, anteil) {
    const m = muenzen.get(id);
    if (!m) return false;
    muenzen.delete(id);
    m.userData.eingestrichen = true;
    m.userData.pick = null;
    m.material = silberMat;
    for (const k of m.children) k.material = silberRand;
    silbern.push({ m, t: 0, s0: m.scale.x * Math.sqrt(anteil), y0: m.position.y });
    return true;
  }
  game.onTick((dt) => {
    for (let i = betraege.length - 1; i >= 0; i--) {
      const b = betraege[i];
      b.t += dt;
      const k = b.t / b.dauer;
      groesseText(b.sprite);
      // steigt um etwa eine Texthöhe auf dem Bildschirm
      b.sprite.position.y = b.y0 + Math.min(1, k) * b.sprite.scale.y * 1.5;
      b.sprite.material.opacity = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
      if (k >= 1) {
        b.sprite.parent?.remove(b.sprite);
        b.sprite.material.map.dispose();
        b.sprite.material.dispose();
        betraege.splice(i, 1);
      }
    }
    for (let i = silbern.length - 1; i >= 0; i--) {
      const s = silbern[i];
      s.t += dt;
      const k = Math.min(1, s.t / 1.2);
      s.m.scale.setScalar(Math.max(0.01, s.s0 * (k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25)));
      s.m.position.y = s.y0 + k * 1.5;
      s.m.rotation.y += dt * 4;
      if (k >= 1) { s.m.parent?.remove(s.m); silbern.splice(i, 1); }
    }
  });
  function entferneMuenze(id, spaet = 0) {
    const m = muenzen.get(id);
    if (!m) return;
    muenzen.delete(id);
    // ui/gesten.js laesst eingestrichene Muenzen noch zur Kasse fliegen
    setTimeout(() => m.parent?.remove(m), spaet);
  }
  // Beim Festmachen zeigt ui/vorschau.js gut 4 s lang die Wunsch-Symbole mit Haken über dem Boot (eine Ebene über
  // der Leinwand). Die Münze stand dahinter und war halb verdeckt (Welle 1 anlegen C3): so lange steht sie über
  // der Reihe (Höhe in Bildpunkten umgerechnet) und sinkt danach weich auf ihre Höhe.
  const WUNSCH_REIHE_MS = 4600, WUNSCH_REIHE_PX = 74;
  const _p = new THREE.Vector3();
  function meterJePixel(p) {
    const cam = game.camera?.camera, bildH = game.camera?.screenH ?? innerHeight;
    if (!cam || !(bildH > 0)) return 0;
    if (cam.isOrthographicCamera) return (cam.top - cam.bottom) / (cam.zoom || 1) / bildH;
    const d = cam.position.distanceTo(p);
    return (2 * d * Math.tan(THREE.MathUtils.degToRad(cam.fov || 45) / 2)) / (cam.zoom || 1) / bildH;
  }
  game.onTick((dt) => {
    const t = game.time;
    const jetzt = performance.now();
    for (const [id, m] of muenzen) {
      if (m.userData.eingestrichen) continue;
      const e = boats.get(id);
      if (!e) { entferneMuenze(id); continue; }
      const a = e.anim;
      const ikon = a.model.userData.iconHeight ?? a.info.length * 0.35;
      let h = Math.max(2.2, ikon + 0.8);
      if (m.userData.reiheBis > jetzt) {
        const reihe = Math.max(1.4, ikon + 1.2);
        h = Math.max(h, reihe + WUNSCH_REIHE_PX * meterJePixel(_p.set(a.model.position.x, reihe, a.model.position.z)));
      }
      m.userData.h = m.userData.h == null ? h : m.userData.h + (h - m.userData.h) * Math.min(1, (dt || 0.016) * 6);
      m.position.set(a.model.position.x, m.userData.h + Math.sin(t * 2 + id) * 0.15, a.model.position.z);
      m.rotation.y = t * 2.2;
      const k = Math.min(1, (t - m.userData.t0) * 3);
      m.scale.setScalar(Math.max(0.01, k * groesse(id) * (1 + Math.max(0, 0.25 - (t - m.userData.t0)) * 2)));
    }
  });
  // Liegegeld wird beim Anlegen faellig (PR 100): die Muenze erst zeigen, wenn das Boot in der Box fest ist
  const amPlatz = (a) => a.moored && a.berth && a.berth.kind !== 'buoy';
  game.on('sim:feeReady', (d) => {
    const e = boats.get(d?.boatId);
    if (!e) return;
    // Wert merken (offen gebliebene Münzen vom Vortag werden zusammengezählt)
    const alt = muenzWert.get(d.boatId);
    const base = d.base ?? d.amount, bonus = d.bonus ?? 0, nights = d.nights ?? 1;
    muenzWert.set(d.boatId, alt && game.sim?.state?.boats?.[d.boatId]?.pendingFee > d.amount
      ? { base: alt.base + base, bonus: alt.bonus + bonus, nights: alt.nights + nights }
      : { base, bonus, nights });
    if (amPlatz(e.anim)) zeigeMuenze(d.boatId);
    else e.muenzeWartet = true;
  });
  game.on('boat:moored', (d) => {
    const e = boats.get(d?.id);
    if (e?.muenzeWartet && amPlatz(e.anim)) {
      e.muenzeWartet = false;
      zeigeMuenze(d.id);
      // hat das Boot Wünsche, zeigt ui/vorschau.js jetzt die Reihe mit Haken: Münze darüber
      const m = muenzen.get(d.id);
      if (m && game.sim?.state?.boats?.[d.id]?.wishes?.length) m.userData.reiheBis = performance.now() + WUNSCH_REIHE_MS;
      // P96 (V06): nach der kurzen Ruhe springt die Münze mit einem leisen Klang auf (nur im Bild, nicht bei 8x)
      const a = e.anim;
      if (!(game.speed > 3) && game.boatAnim?.imBild?.(a.x, a.z, a.info?.length ?? 6) !== false) {
        game.emit('sound', { name: 'muenze', volume: 0.35, pitch: -2 });
      }
    }
  });
  game.on('sim:collected', (d) => {
    bandSofort();                      // Wimpel gleich beim Kassieren zeigen, nicht erst bei der naechsten Pruefung
    if (d?.boatId == null) { for (const id of [...muenzen.keys()]) entferneMuenze(id, 700); return; }
    const e = boats.get(d.boatId);
    if (e) e.muenzeWartet = false;
    // Nachts sieht es niemand: die Münze verschwindet einfach (Wert steht im Tagesabschluss)
    if (d.night) { entferneMuenze(d.boatId, 0); muenzWert.delete(d.boatId); return; }
    // nur wo eine Münze zu sehen war (der Kassenautomat kassiert still, bevor das Boot fest ist)
    if (muenzen.has(d.boatId)) zeigeBetrag(d.boatId, d);
    if (d.round && versilbern(d.boatId, (d.amount || 1) / (d.full || d.amount || 1))) { muenzWert.delete(d.boatId); return; }
    entferneMuenze(d.boatId, 700);
    muenzWert.delete(d.boatId);
  });
  game.on('sim:departed', (d) => {
    entferneMuenze(d?.boatId, 0);
    const e = boats.get(d?.boatId);
    if (e) e.abgerechnet = true;     // abgerechnet = bezahlt: Wimpel bleibt, bis 'boot-faehrt' am Vormittag kommt
  });

  Object.assign(v, { muenzen, zeigeMuenze, entferneMuenze, amPlatz });
}
