// Bauen-Menü (ui/bauen/): Ausbau der Hafenstufe in Bauabschnitten (P18) und die Baustelle im Bild.
// Gehört in Welle 2 dem Paket W2-16 (Bauen zeigt, was entsteht).
import { ECONOMY } from '../../data/economy.js';
import { HAFEN, platzInWelt } from '../../data/harbor.js';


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
    zeigeBaustelle();
    bau.setzeTipp();
  }

  // Lage der Baustelle: Mitte der Plaetze, die der Ausbau bringt (Lage in der naechsten Stufe)
  function baustellenOrt(ab) {
    const pts = [];
    for (const id of ab.plaetze) {
      const pl = HAFEN.plaetze.find((x) => x.id === id);
      const w = pl && platzInWelt(pl, ab.stufe + 1);
      if (w) pts.push(w);
    }
    if (!pts.length) return null;
    const x = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const z = pts.reduce((a, p) => a + p.z, 0) / pts.length;
    const h = game.landschaft?.hoeheBei?.(x, z);
    return { x, z, y: Number.isFinite(h) ? Math.max(0, h) : 0, pts };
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
  Object.assign(bau, { ausbauPlan, ausbauStand, abschnittKaufen, abschnittFertig, baustellenOrt, zeigeBaustelle });
}
