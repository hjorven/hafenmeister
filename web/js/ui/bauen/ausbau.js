// Bauen-Menü (ui/bauen/): Ausbau der Hafenstufe in Bauabschnitten (P18) und die Baustelle im Bild.
// Gehört in Welle 2 dem Paket W2-16 (Bauen zeigt, was entsteht).
import { ECONOMY } from '../../data/economy.js';
import { HAFEN, platzInWelt, inWelt } from '../../data/harbor.js';
import { engpassArt } from '../../data/kuestennamen.js';
import { ENGPASS_X, seeNord, BECKEN7, KAI7 } from '../../render/landschaft/gelaende.js';

const U = HAFEN.einheiten?.meterProEinheit ?? 0.62;


export function ausbauTeil(bau) {
  const { game, THREE, welt, kreativ, speicher } = bau;
  // ------------------------------------------------------------------ Ausbau in Bauabschnitten (P18)
  // ECONOMY.stufen[].ausbau.bautage = Naechte Bauzeit = Zahl der Abschnitte (hoechstens drei). Jeder
  // Abschnitt wird einzeln bezahlt, steht abends als Baustelle im Hafen und ist morgens fertig. Nach dem
  // letzten Abschnitt schliesst game.sim.advanceStage({ prepaid: true }) den Ausbau ab.
  function ausbauPlan() {
    const st = game.sim?.state;
    const a = ECONOMY.stufen?.find((x) => x.stufe === st?.stage)?.ausbau;
    if (!a) return null;
    const n = kreativ() ? 1 : Math.max(1, Math.min(3, Math.round(a.bautage ?? 1)));
    const teile = [];
    let rest = a.kosten;
    for (let i = 0; i < n; i++) {
      const k = i === n - 1 ? rest : Math.round(a.kosten / n / 100) * 100;
      teile.push(k);
      rest -= k;
    }
    return { stufe: st.stage, id: a.id, name: a.name, plaetze: a.plaetze ?? [], n, teile };
  }
  function ausbauStand() {
    const p = ausbauPlan();
    if (!p) return null;
    const a = speicher()?.ausbau;
    const stand = a?.stufe === p.stufe ? a : { stufe: p.stufe, fertig: 0, imBau: false, bezahlt: 0 };
    return { ...p, fertig: stand.fertig, imBau: !!stand.imBau, bezahlt: stand.bezahlt || 0 };
  }
  function abschnittKaufen() {
    const ab = ausbauStand();
    if (!ab || ab.imBau || ab.fertig >= ab.n) return { ok: false };
    const kosten = ab.teile[ab.fertig];
    if (!game.sim.spend(kosten, 'ausbau')) return { ok: false, geldFehlt: true };
    speicher().ausbau = { stufe: ab.stufe, fertig: ab.fertig, imBau: true, bezahlt: ab.bezahlt + kosten };
    zeigeBaustelle();
    game.emit('bauen:abschnitt', { stufe: ab.stufe, abschnitt: ab.fertig + 1, von: ab.n, kosten });
    return { ok: true, abschnitt: ab.fertig + 1, von: ab.n };
  }
  // Morgens: der Abschnitt von gestern Abend ist fertig, der letzte schliesst den Ausbau ab
  function abschnittFertig() {
    const ab = ausbauStand();
    if (!ab?.imBau) return;
    const fertig = ab.fertig + 1;
    const ort = baustellenOrt(ab);
    if (fertig >= ab.n) {
      speicher().ausbau = null;
      const r = game.sim.advanceStage({ prepaid: true });
      if (!r?.ok) speicher().ausbau = { stufe: ab.stufe, fertig: ab.n - 1, imBau: true, bezahlt: ab.bezahlt };
    } else {
      speicher().ausbau = { stufe: ab.stufe, fertig, imBau: false, bezahlt: ab.bezahlt };
      if (ort) { bau.welle(ort.x, ort.z, ort.y); bau.fliege(`Abschnitt ${fertig} von ${ab.n} fertig`, ort.x, ort.y, ort.z); }
      game.audio?.sfx?.('bauen');
      game.emit('bauen:abschnittFertig', { stufe: ab.stufe, abschnitt: fertig, von: ab.n });
    }
    // Steht noch die Karte "… beauftragt, über Nacht wird gebaut" (W2-16), sagt sie jetzt, wie es steht
    if (bau.offen && bau.fertig?.abschnitt) {
      bau.fertig = fertig >= ab.n ? null
        : { titel: `Abschnitt ${fertig} von ${ab.n} fertig`, text: `Der nächste Abschnitt lässt sich jetzt bezahlen.`, abschnitt: true };
      bau.zeichne();
    }
    zeigeBaustelle();
    bau.setzeTipp();
  }

  // Lage der Baustelle: Mitte der Plaetze, die der Ausbau bringt (Lage in der naechsten Stufe).
  // Durchstich (Stufe 2, W2-16): Der Kran steht am Seegatt, wo gegraben wird, nicht bei den neuen Plätzen
  // im Hafen; die Dalben der fertigen Abschnitte stehen weiter an den neuen Plätzen.
  function baustellenOrt(ab) {
    const pts = [];
    for (const id of ab.plaetze) {
      const pl = HAFEN.plaetze.find((x) => x.id === id);
      const w = pl && platzInWelt(pl, ab.stufe + 1);
      if (w) pts.push(w);
    }
    let x, z;
    if (ab.id === 'durchstich') {
      // Wie die Schleuse (render/schleuse.js): im Durchstich zwischen Nehrungsufer und Außenkante, an
      // offener Küste zwischen den Molen
      const y = engpassArt() === 'durchstich' ? (seeNord(ENGPASS_X) + 8 + 222) / 2 : 246;
      ({ x, z } = inWelt(ENGPASS_X, y));
    } else {
      if (!pts.length) return null;
      x = pts.reduce((a, p) => a + p.x, 0) / pts.length;
      z = pts.reduce((a, p) => a + p.z, 0) / pts.length;
    }
    const h = game.landschaft?.hoeheBei?.(x, z);
    return { x, z, y: Number.isFinite(h) ? Math.max(0, h) : 0, pts };
  }

  // ------------------------------------------------------------------ Geist des Stufenausbaus (W2-16)
  // Vorschau "Hafen erweitern": Die neuen Plätze des Ausbaus stehen gelb im Wasser, die neuen Stegteile
  // dazu gelb, Plätze, die später an neuen Stegen dazukommen, blass, wegfallende Plätze rot (über
  // game.stege.highlight). Beim Yachthafen Ost (Stufe 6 zu 7) dazu Becken und Kai blass.
  const geistMat = {
    gelb: new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.55, depthWrite: false }),
    steg: new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.7, depthWrite: false }),
    blass: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.28, depthWrite: false }),
    linie: new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }),
  };
  const ROT = '#e5533d';
  function neuePlaetze(ab) {
    const naechste = ab.stufe + 1;
    const ausbau = new Set(ab.plaetze);
    const neu = HAFEN.plaetze.filter((p) => p.lage?.[String(naechste)] && !p.lage?.[String(ab.stufe)]);
    return { gelb: neu.filter((p) => ausbau.has(p.id)), blass: neu.filter((p) => !ausbau.has(p.id)) };
  }
  function ausbauGeist() {
    const ab = ausbauStand();
    if (!ab) return null;
    const g = new THREE.Group();
    g.name = 'bauen-ausbau-geist';
    const naechste = ab.stufe + 1;
    const { gelb, blass } = neuePlaetze(ab);
    const flaeche = (pl, mat) => {
      const w = platzInWelt(pl, naechste);
      if (!w) return;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(pl.laenge * U * 0.96, pl.breite * U * 0.92), mat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = w.winkel;
      m.position.set(w.x, 0.12, w.z);
      m.renderOrder = 12;
      g.add(m);
    };
    for (const pl of gelb) flaeche(pl, geistMat.gelb);
    for (const pl of blass) flaeche(pl, geistMat.blass);
    // Neue Stegteile der Stege, an denen die neuen Plätze liegen
    const stege = new Set(gelb.map((p) => p.steg));
    const key = (x) => JSON.stringify(x.punkte);
    const alt = new Set((HAFEN.stufen?.[ab.stufe]?.stege ?? []).map(key));
    for (const s of HAFEN.stufen?.[naechste]?.stege ?? []) {
      if (alt.has(key(s)) || !stege.has(s.steg) || !s.punkte?.length) continue;
      for (let i = 0; i + 1 < s.punkte.length; i++) {
        const a = inWelt(...s.punkte[i]), b = inWelt(...s.punkte[i + 1]);
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 0.5) continue;
        const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.25, (s.breite ?? 2.4) * U * 1.6), geistMat.steg);
        m.position.set((a.x + b.x) / 2, 0.55, (a.z + b.z) / 2);
        m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
        m.renderOrder = 12;
        g.add(m);
      }
    }
    // Yachthafen Ost: Becken und Kai blass, damit man sieht, wo gegraben und aufgeschüttet wird
    if (ab.id === 'yachthafen-ost') {
      const ring = (pkt) => {
        const v = pkt.map(([px, py]) => { const w = inWelt(px, py); return new THREE.Vector3(w.x, 0.4, w.z); });
        const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(v), geistMat.linie);
        l.renderOrder = 12;
        g.add(l);
      };
      ring(BECKEN7);
      ring([[KAI7.x0, KAI7.y0], [KAI7.x1, KAI7.y0], [KAI7.x1, KAI7.y1], [KAI7.x0, KAI7.y1]]);
      const a = inWelt(KAI7.x0, KAI7.y0), b = inWelt(KAI7.x1, KAI7.y1);
      const kai = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(b.x - a.x), Math.abs(b.z - a.z)).rotateX(-Math.PI / 2), geistMat.blass);
      kai.position.set((a.x + b.x) / 2, (game.landschaft?.hoeheBei?.((a.x + b.x) / 2, (a.z + b.z) / 2) ?? 0.5) + 0.3, (a.z + b.z) / 2);
      kai.renderOrder = 12;
      g.add(kai);
    }
    // Wegfallende Plätze rot (die Liegeplätze der aktuellen Stufe); entferneGeist setzt die Farbe zurück
    const weg = game.sim?.stageUpPreview?.()?.gone ?? [];
    if (weg.length) game.stege?.highlight?.(weg, ROT);
    g.userData.weg = () => g.traverse((o) => { if (o !== g) o.geometry?.dispose?.(); });
    return g;
  }
  // Ort der Vorschau "Hafen erweitern": Ring an der Baustelle, die Kamera zeigt alles, was neu entsteht
  function ausbauOrt() {
    const ab = ausbauStand();
    if (!ab) return null;
    const o = baustellenOrt(ab);
    const { gelb, blass } = neuePlaetze(ab);
    const pts = [...gelb, ...(ab.id === 'yachthafen-ost' ? blass : [])].map((p) => platzInWelt(p, ab.stufe + 1)).filter(Boolean);
    if (o) pts.push(o);
    if (ab.id === 'yachthafen-ost') for (const [px, py] of [[KAI7.x0, KAI7.y0], [KAI7.x1, KAI7.y1], ...BECKEN7]) pts.push(inWelt(px, py));
    if (!pts.length) return null;
    const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const mitte = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
    const r = o ?? { ...mitte, y: 0 };
    // sicht: Bildbreite in Metern, die alles Neue zeigt (Yachthafen Ost rund 200 m statt 80 m)
    return { x: r.x, z: r.z, y: r.y, breite: 30, mitte, sicht: Math.max(80, (x1 - x0) * 1.25 + 30, (z1 - z0) * 1.25 + 30) };
  }

  // Baustelle im Bild: fertige Abschnitte zeigen schon Dalben an ihren Plaetzen, der laufende Abschnitt
  // einen Kran auf einem Ponton und Baken. So waechst der Ausbau sichtbar.
  let baustelle = null;
  const bauMat = {
    holz: new THREE.MeshLambertMaterial({ color: '#6b4a2f' }),
    gelb: new THREE.MeshLambertMaterial({ color: '#e8b02c' }),
    ponton: new THREE.MeshLambertMaterial({ color: '#5d6770' }),
    rot: new THREE.MeshLambertMaterial({ color: '#d4543a' }),
    weiss: new THREE.MeshLambertMaterial({ color: '#f4efe4' }),
  };
  function zeigeBaustelle() {
    if (baustelle) { welt.remove(baustelle); baustelle.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); baustelle = null; }
    const ab = ausbauStand();
    if (!ab || ab.n <= 1 || (!ab.imBau && !ab.fertig)) return;
    const ort = baustellenOrt(ab);
    if (!ort) return;
    baustelle = new THREE.Group();
    baustelle.name = 'bauen-baustelle';
    const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); baustelle.add(m); return m; };
    // Dalben: je fertigem Abschnitt der passende Anteil der neuen Plaetze
    const anteil = Math.round((ort.pts.length * ab.fertig) / ab.n);
    for (const p of ort.pts.slice(0, anteil)) {
      const h = game.landschaft?.hoeheBei?.(p.x, p.z);
      const unten = Number.isFinite(h) ? Math.min(0, h) : -1;
      for (const s of [-1, 1]) {
        const dx = Math.cos(p.winkel + Math.PI / 2) * 1.6 * s, dz = -Math.sin(p.winkel + Math.PI / 2) * 1.6 * s;
        box(0.35, 2.2 - unten, 0.35, bauMat.holz, p.x + dx, (2.2 + unten) / 2, p.z + dz);
      }
    }
    if (ab.imBau) {
      const wasser = !(ort.y > 0.05);
      const y0 = wasser ? 0.35 : ort.y;
      if (wasser) box(7, 0.6, 4.5, bauMat.ponton, ort.x, 0.1, ort.z);
      box(0.5, 9, 0.5, bauMat.gelb, ort.x - 2, y0 + 4.5, ort.z);           // Kranmast
      const arm = box(8, 0.4, 0.4, bauMat.gelb, ort.x + 1.5, y0 + 8.8, ort.z);
      arm.userData.kranarm = true;
      box(0.15, 4, 0.15, bauMat.weiss, ort.x + 5, y0 + 6.8, ort.z);         // Seil
      for (let i = 0; i < 4; i++) {                                          // Baken
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const bx = ort.x + Math.cos(a) * 5, bz = ort.z + Math.sin(a) * 3.6;
        box(0.3, 1.2, 0.3, i % 2 ? bauMat.rot : bauMat.weiss, bx, y0 + 0.6, bz);
      }
    }
    welt.add(baustelle);
  }
  game.on('day:start', abschnittFertig);
  game.on('stufe', () => zeigeBaustelle());
  game.on('ready', zeigeBaustelle);
  Object.assign(bau, { ausbauPlan, ausbauStand, abschnittKaufen, abschnittFertig, baustellenOrt, zeigeBaustelle, ausbauGeist, ausbauOrt });
}
