// Gretes Geschichte „Hin und Her“ (P148, Paket A aus Issue 610, docs/hin-und-her.md): Bild und Antippen.
//
// Regeln (Briefe, Kapitel, Hins Ankunft): features/hin-und-her-regeln.js, Texte: data/hin-und-her.js,
// Lage der Plätze: features/hin-und-her-lage.js. Hier:
//   - Stufe 0: Das Ruderboot vom Verleih trägt „Her“ am Heck (features/anfang.js nennt es 'ruderboot-her').
//   - Ab Stufe 1 liegt Her längsseits an der Wurzel von Steg A, mit einem kleinen Schild „1“, daneben Platz „2“
//     (leer). Beides ist nur Bild: keine Liegeplätze der Regeln, kein Geld, keine Boxen.
//   - Ab Brief 2 liegt Fischer Hinrichs mit seinem Holzruderboot neben Platz zwei und guckt hinüber.
//   - Am Morgen nach Brief 6 rudert Hin von See herein und macht auf Platz zwei fest; danach sitzen Grete und
//     Hinrichs zusammen am Steg. Dazu ein Moment (game.momente), der Satz in der Chronik und der Erfolg.
//   - Das Haus mit den grünen Läden: das Wohnhaus 'haus-1' im Dorf bekommt grüne Fensterläden.
//   - Antippen von Her, Platz zwei, Hinrichs, Hin oder dem Haus zeigt einen Satz in einer kleinen Blase.
// Nur Ostsee, nicht im Kreativmodus und nicht im Wochenhafen (regeln.aktiv).
//
// Schnittstelle: game.hinUndHer = { stand(), lage(), herAmSteg(), sage(was), heckSchild(boot, name) }

import * as R from './hin-und-her-regeln.js';
import { lageBerechnen } from './hin-und-her-lage.js';
import { regelnBereit } from './regeln-bereit.js';
import { HAFEN, inWelt } from '../data/harbor.js';
import { buildBoat, animateBoat } from '../render/boats/s.js';
import { GRETE_SAGT, SAETZE, HER, HIN, MOMENT, LETZTER_BRIEF } from '../data/hin-und-her.js';

export const HAUS_ID = 'haus-1';
export const BLASE_MS = 5200;

const CSS = `
.hm-hh-blase { position: fixed; left: 0; top: 0; z-index: var(--ebene-schild); max-width: min(300px, 80vw); pointer-events: none;
  padding: 7px 10px 8px; background: #fffaf0; color: #24364a; border: 3px solid #24364a; box-shadow: 0 3px 0 rgba(36, 54, 74, 0.35);
  font: 600 var(--hm-schrift, 15px)/1.3 "Pixelify Sans", system-ui, sans-serif; opacity: 0; transition: opacity 0.18s; }
.hm-hh-blase.an { opacity: 1; }
.hm-hh-blase b { display: block; font-size: 0.8em; letter-spacing: 0.06em; text-transform: uppercase; color: #2f6b3a; }
.hm-hh-blase::after { content: ''; position: absolute; left: var(--hh-spitze, 50%); bottom: -9px; width: 12px; height: 9px; margin-left: -6px;
  background: #24364a; clip-path: polygon(0 0, 100% 0, 50% 100%); }
`;

export function init(game) {
  const { THREE } = game;
  if (!THREE || typeof document === 'undefined' || !game.scene) return;
  const st = () => game.sim?.state;
  const ctx = () => game.sim?.ctx;
  const U = HAFEN.einheiten?.meterProEinheit ?? 0.62;

  // ---------------------------------------------------------------- 3D-Teile
  const gruppe = new THREE.Group();
  gruppe.name = 'hin-und-her';
  gruppe.visible = false;
  game.scene.add(gruppe);
  const mat = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  const M = { pfosten: mat('#6d5a48'), tafel: mat('#fffaf0'), haut: mat('#f0c9a0'), grete: mat('#4f8a4b'), hinrichs: mat('#3a5f8a'), muetze: mat('#24364a'), laden: mat('#3f8f4a'), fenster: mat('#8fc3d6') };

  /** Kleines Namensbrett am Heck (Spiegel bei x = -L/2, das Boot schaut nach +x). */
  function heckSchild(boot, name, laenge = 4.0) {
    if (!boot || boot.getObjectByName('hh-heckname')) return;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 40;
    const g = c.getContext('2d');
    g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 128, 40);
    g.fillStyle = '#24364a'; g.font = 'bold 30px "Pixelify Sans", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name, 64, 22);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace ?? tex.colorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.2), new THREE.MeshBasicMaterial({ map: tex }));
    m.name = 'hh-heckname';
    m.position.set(-laenge / 2 - 0.03, 0.3, 0);
    m.rotation.y = -Math.PI / 2;
    boot.add(m);
    // Dasselbe Brett liegt auf der Heckbank, damit man den Namen auch von oben lesen kann
    const oben = new THREE.Mesh(m.geometry, m.material);
    oben.name = 'hh-heckname-oben';
    oben.position.set(-laenge / 2 + 0.42, 0.4, 0);
    oben.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
    boot.add(oben);
  }

  function figur(farbe, sitzend = true) {
    const g = new THREE.Group();
    const h = sitzend ? 0.75 : 1.4;
    const k = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, h, 7), farbe);
    k.position.y = h / 2;
    const kopf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), M.haut);
    kopf.position.y = h + 0.2;
    g.add(k, kopf);
    return g;
  }

  function schild(nr) {
    const g = new THREE.Group();
    const pf = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.1, 0.09), M.pfosten);
    pf.position.y = 0.55;
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const x = c.getContext('2d');
    x.fillStyle = '#fffaf0'; x.fillRect(0, 0, 32, 32);
    x.fillStyle = '#24364a'; x.fillRect(0, 0, 32, 3); x.fillRect(0, 29, 32, 3); x.fillRect(0, 0, 3, 32); x.fillRect(29, 0, 3, 32);
    x.font = 'bold 24px "Pixelify Sans", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(String(nr), 16, 18);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    const t = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.66), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    t.position.y = 1.35;
    t.name = 'tafel';
    g.add(pf, t);
    g.userData.tafel = t;
    return g;
  }

  const teile = {};
  function baue() {
    const pick = (o, id) => { o.traverse((m) => { if (m.isMesh) m.userData.pick = { type: 'hinUndHer', id }; }); o.userData.pick = { type: 'hinUndHer', id }; };
    teile.her = buildBoat('S1-1', { palette: 0 });
    heckSchild(teile.her, HER);
    teile.her.userData.phase = 0.4;
    pick(teile.her, 'her');
    teile.hin = buildBoat('S1-1', { palette: 0 });
    heckSchild(teile.hin, HIN);
    teile.hin.userData.phase = 2.1;
    pick(teile.hin, 'hin');
    teile.hinRuderer = figur(M.hinrichs);
    teile.hinRuderer.position.set(0, 0.1, 0);
    teile.hinRuderer.visible = false;
    teile.hin.add(teile.hinRuderer);
    let palette = 1;
    try { teile.hinrichs = buildBoat('S1-1', { palette }); } catch { palette = 0; teile.hinrichs = buildBoat('S1-1', { palette }); }
    teile.hinrichs.userData.phase = 1.3;
    teile.fischer = figur(M.hinrichs);
    teile.fischer.position.set(0.2, 0.1, 0);
    const muetze = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.14, 7), M.muetze);
    muetze.position.y = 1.12;
    teile.fischer.add(muetze);
    teile.hinrichs.add(teile.fischer);
    pick(teile.hinrichs, 'hinrichs');
    teile.schild1 = schild(1);
    teile.schild2 = schild(2);
    pick(teile.schild1, 'her');
    pick(teile.schild2, 'zwei');
    teile.sitzen = new THREE.Group();
    const grete = figur(M.grete);
    grete.position.set(0, 0, -0.35);
    const bruder = figur(M.hinrichs);
    bruder.position.set(0, 0, 0.35);
    const m2 = muetze.clone();
    bruder.add(m2);
    teile.sitzen.add(grete, bruder);
    pick(teile.sitzen, 'hin');
    gruppe.add(teile.her, teile.hin, teile.hinrichs, teile.schild1, teile.schild2, teile.sitzen);
  }
  baue();

  // ---------------------------------------------------------------- Lage
  let lage = null, lageSig = '';
  function stegA() {
    const geb = game.stege?.gebaut?.();
    const l = (geb?.stege ?? []).find((x) => x.steg === 'A' && Array.isArray(x.punkte) && x.punkte.length > 1);
    if (!l) return null;
    let pts = l.punkte.map(([x, y]) => inWelt(x, y));
    if (l.punkte[0][1] > l.punkte[l.punkte.length - 1][1]) pts = pts.reverse();   // Wurzel (Ufer) zuerst
    return { pts, breite: (l.breite ?? 2.2) * U, roh: l.punkte };
  }
  // Die Lage ändert sich nur mit Stufe, Steg A oder Gelände: höchstens zweimal je Sekunde nachsehen (jedes Bild
  // wäre im vollen Hafen messbar teuer). Ereignisse setzen lageSig zurück, dann sofort.
  let lageT = 0;
  function lageJetzt() {
    const jetzt = performance.now();
    if (lageSig && jetzt - lageT < 500) return lage;
    lageT = jetzt;
    const s = st();
    const a = stegA();
    if (!s || !a || !game.landscape?.istWasser) { lageSig = ''; return null; }
    const sig = `${s.stage}|${JSON.stringify(a.roh)}|${game.gelaende?.aktuell?.()?.nr ?? ''}|${s.gelaende?.seed ?? ''}`;
    if (sig === lageSig) return lage;
    lageSig = sig;
    const plaetze = HAFEN.plaetze.map((p) => game.stege.platz(p.id)).filter(Boolean);
    // Wasser nach dem Gelände und nach der Fahrwasserkarte (Kaimauern, Molen, Land), Tiefe für ein Ruderboot
    const wasser = (x, z) => {
      try { return game.landscape.istWasser(x, z) && (game.fahrwasser?.befahrbar?.(x, z, 0, 0.15) ?? true); } catch { return false; }
    };
    try { lage = lageBerechnen(a.pts, a.breite, plaetze, wasser); } catch (err) { console.warn('Hin und Her: Lage nicht berechenbar', err); lage = null; }
    hinWeg = null;
    return lage;
  }
  const deck = () => game.stege?.deckHoehe?.('holz') ?? 0.86;
  const stelle = (o, p, y = 0) => { o.position.set(p.x, y, p.z); o.rotation.y = p.w; };

  // ---------------------------------------------------------------- Sichtbarkeit und Stand
  const sichtbarJetzt = () => {
    const s = st();
    return !!s && R.aktiv(s) && (s.stage ?? 0) >= 1 && !s.modules?.anfang?.an;
  };
  function herAmSteg() { return sichtbarJetzt() && !!lageJetzt(); }

  // Ankunft von Hin: Fortschritt aus der Spieluhr (gleich nach dem Laden wie im laufenden Spiel)
  let hinWeg = null;   // { punkte: [{x, z}], laenge }
  // Höchstens ein Drittel des Tages, damit Hin auch an kurzen Tagen am Vormittag fest ist
  function ankunftsDauer() { return Math.min(R.HH.hinAnkunft ?? 50, (ctx()?.rules?.dayLength ?? 120) / 3); }
  function hinFortschritt() {
    const s = st();
    const h = s?.modules?.hinUndHer;
    if (h?.hinDa == null) return null;
    if (h.hinDa !== s.day || s.phase !== 'day') return 1;
    const u = (Number(s.clock) || 0) / ankunftsDauer();
    return Number.isFinite(u) ? Math.max(0, Math.min(1, u)) : 1;
  }
  function wegFuerHin(l) {
    if (hinWeg) return hinWeg;
    const ziel = l.zwei;
    const vor = { x: ziel.x + l.hinaus.x * 5, z: ziel.z + l.hinaus.z * 5 };
    let start = null, punkte = null;
    try { start = game.fahrwasser?.randPunkt?.({ length: 4, beam: 1.4, draft: 0.2 }); } catch { start = null; }
    if (start) {
      try { punkte = game.fahrwasser.weg(start, vor, { breiteM: 1.6, tiefgangM: 0.3 })?.punkte ?? null; } catch { punkte = null; }
      if (punkte?.length) punkte = [{ x: start.x, z: start.z }, ...punkte];
    }
    if (!punkte?.length) {
      // Ohne Fahrwasserkarte: gerade von draußen herein (entlang des Stegs hinaus, dann quer)
      const aus = { x: vor.x + Math.cos(ziel.w) * 80, z: vor.z - Math.sin(ziel.w) * 80 };
      punkte = [aus, vor];
    }
    punkte.push({ x: ziel.x, z: ziel.z });
    punkte = letzteMeter(punkte, R.HH.hinWeg ?? 110);
    let laenge = 0;
    for (let i = 1; i < punkte.length; i++) laenge += Math.hypot(punkte[i].x - punkte[i - 1].x, punkte[i].z - punkte[i - 1].z);
    hinWeg = { punkte, laenge };
    return hinWeg;
  }
  // Nur die letzten m Meter des Wegs (weiter draußen sieht man Hin ohnehin nicht)
  function letzteMeter(punkte, m) {
    const aus = [punkte[punkte.length - 1]];
    let rest = m;
    for (let i = punkte.length - 1; i > 0 && rest > 0; i--) {
      const a = punkte[i - 1], b = punkte[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len >= rest) { const t = rest / (len || 1); aus.unshift({ x: b.x + (a.x - b.x) * t, z: b.z + (a.z - b.z) * t }); rest = 0; }
      else { aus.unshift(a); rest -= len; }
    }
    return aus;
  }
  function aufWeg(w, u) {
    let rest = u * w.laenge;
    for (let i = 1; i < w.punkte.length; i++) {
      const a = w.punkte[i - 1], b = w.punkte[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1e-6;
      if (rest <= len || i === w.punkte.length - 1) {
        const t = Math.min(1, rest / len);
        return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, w: Math.atan2(-(b.z - a.z), b.x - a.x) };
      }
      rest -= len;
    }
    const p = w.punkte[w.punkte.length - 1];
    return { x: p.x, z: p.z, w: 0 };
  }

  // Moment, wenn Hin festgemacht hat (einmal je Spielstand)
  function feiern() {
    const s = st();
    const h = s?.modules?.hinUndHer;
    if (!h || h.hinDa == null || h.gefeiert) return;
    h.gefeiert = s.day;
    try { game.momente?.feiere?.('hinUndHer', {}); } catch (err) { console.warn('Hin und Her: Moment', err); }
    if (!game.momente) { try { game.logbuch?.merken?.({ a: 'text', art: 'moment', text: MOMENT.chronik }); } catch { /* ohne Logbuch */ } }
    try { game.erfolge?.pruefen?.(); } catch { /* ohne Erfolge */ }
    game.emit?.('hinUndHer:fest', { tag: s.day });
  }

  // Ruderboot vom Verleih in Stufe 0 (features/anfang.js): Name am Heck, weg vom Strand, sobald Platz eins steht
  // Das Ruderboot Her vom Strand (features/anfang.js): einmal suchen, danach den Verweis behalten
  let strandBoot = null, strandSuche = 0;
  function strandHer() {
    if (!strandBoot?.parent) {
      const jetzt = performance.now();
      if (jetzt - strandSuche < 3000) return;
      strandSuche = jetzt;
      strandBoot = game.scene.getObjectByName('ruderboot-her') ?? null;
    }
    const o = strandBoot;
    if (!o) return;
    if (R.aktiv(st())) heckSchild(o, HER);
    if (herAmSteg() && o.visible) o.visible = false;
  }

  // ---------------------------------------------------------------- Jedes Bild
  let pruefT = 0;
  const _tafelPos = new THREE.Vector3();
  game.onTick(() => {
    const now = performance.now();
    if (now - pruefT > 400) { pruefT = now; strandHer(); hausAuffrischen(); }
    const s = st();
    const an = sichtbarJetzt();
    const l = an ? lageJetzt() : null;
    gruppe.visible = !!l;
    if (!l) return;
    const jetzt = now / 1000;
    const stand = R.stand(s) ?? { brief: 0 };
    stelle(teile.her, l.eins);
    animateBoat(teile.her, jetzt, { speed: 0, moored: true });
    stelle(teile.schild1, l.schild1, deck() - 0.05);
    stelle(teile.schild2, l.schild2, deck() - 0.05);
    // Tafeln drehen sich zur Kamera (wie die Platzschilder)
    const cam = game.camera?.camera;
    if (cam) for (const t of [teile.schild1.userData.tafel, teile.schild2.userData.tafel]) {
      const p = t.getWorldPosition(_tafelPos);
      t.rotation.y = Math.atan2(cam.position.x - p.x, cam.position.z - p.z) - t.parent.rotation.y;
    }
    const u = hinFortschritt();
    const hinrichsDa = stand.brief >= 2;
    teile.hinrichs.visible = hinrichsDa;
    if (hinrichsDa) { stelle(teile.hinrichs, l.hinrichs); animateBoat(teile.hinrichs, jetzt, { speed: 0, moored: true }); }
    teile.hin.visible = u != null;
    teile.sitzen.visible = u === 1;
    // Hinrichs sitzt in seinem Boot, bis Hin fest ist; danach mit Grete am Steg
    teile.fischer.visible = u !== 1;
    if (u != null) {
      if (u < 1) {
        const w = wegFuerHin(l);
        const p = aufWeg(w, u);
        // Die letzten Meter gleitet Hin längsseits und dreht wie Her
        const ende = Math.max(0, (u - 0.93) / 0.07);
        stelle(teile.hin, { x: p.x, z: p.z, w: ende > 0 ? p.w + (l.zwei.w - p.w) * ende : p.w });
        teile.hinRuderer.visible = true;
        animateBoat(teile.hin, jetzt, { speed: 1.2 * (1 - ende), moored: false });
      } else {
        stelle(teile.hin, l.zwei);
        teile.hinRuderer.visible = false;
        animateBoat(teile.hin, jetzt, { speed: 0, moored: true });
        if (!s.modules.hinUndHer.gefeiert) feiern();
      }
    }
    if (teile.sitzen.visible) stelle(teile.sitzen, { x: l.sitz.x, z: l.sitz.z, w: l.sitz.w }, deck() - 0.1);
    blaseStellen();
  });

  // ---------------------------------------------------------------- Haus mit grünen Läden
  // Fensterläden links und rechts jedes Fensters der Wasserseite (wie in render/buildings.js: wohnhaus
  // mit drei Fenstern je Geschoss bei z = -b/2, wohnhausHoch mit Geschossen im Abstand 3 m).
  const ladenGeo = new THREE.BoxGeometry(0.34, 0.9, 0.06);
  const fensterGeo = new THREE.BoxGeometry(0.8, 0.9, 0.06);
  function laeden(mo, it) {
    if (!mo?.m || mo.m.getObjectByName('hh-laeden')) return;
    const art = mo.art ?? it.art;
    if (art !== 'wohnhaus' && art !== 'wohnhausHoch') return;
    const o = { ...(it.opt ?? {}), ...(mo.opt ?? {}) };
    const l = o.l ?? 8, b = o.b ?? 6;
    const geschosse = art === 'wohnhausHoch' ? (o.geschosse ?? 2) : 1;
    const g = new THREE.Group();
    g.name = 'hh-laeden';
    for (let k = 0; k < geschosse; k++) {
      const y = (art === 'wohnhausHoch' ? 1.1 + k * 3.0 : 1.3) + 0.45;
      for (let i = 0; i < 3; i++) {
        const x = -l / 2 + (i + 0.5) * (l / 3);
        for (const s of [-1, 1]) {
          const m = new THREE.Mesh(ladenGeo, M.laden);
          m.position.set(x + s * 0.6, y, -b / 2 - 0.06);
          g.add(m);
        }
      }
      // Straßenseite (Süden, dorthin schaut die Kamera meist): zwei Fenster mit Läden neben der Tür
      for (let i = 0; i < 2; i++) {
        const x = -l / 2 + (i + 0.5) * ((l - 2.4) / 2);
        const f = new THREE.Mesh(fensterGeo, M.fenster);
        f.position.set(x, y, b / 2 + 0.05);
        g.add(f);
        for (const s of [-1, 1]) {
          const m = new THREE.Mesh(ladenGeo, M.laden);
          m.position.set(x + s * 0.6, y, b / 2 + 0.07);
          g.add(m);
        }
      }
    }
    g.traverse((m) => { if (m.isMesh) m.userData.pick = { type: 'hinUndHer', id: 'haus' }; });
    mo.m.add(g);
  }
  let hausSig = '';
  function hausAuffrischen() {
    const it = game.buildings?.items?.find?.((x) => x.id === HAUS_ID);
    const an = R.aktiv(st());
    const sig = `${an}|${it ? 1 : 0}`;
    if (!it) return;
    if (an) for (const mo of it.modelle ?? [{ m: it.mesh, art: it.art }]) laeden(mo, it);
    if (sig === hausSig) return;
    hausSig = sig;
    for (const mo of it.modelle ?? [{ m: it.mesh }]) { const g = mo.m?.getObjectByName('hh-laeden'); if (g) g.visible = an; }
  }

  // ---------------------------------------------------------------- Antippen: kleine Blase
  const style = document.createElement('style');
  style.id = 'hm-hh-stil';
  style.textContent = CSS;
  document.head.append(style);
  const blase = document.createElement('div');
  blase.className = 'hm-hh-blase';
  blase.setAttribute('role', 'status');
  blase.hidden = true;
  const blaseKopf = document.createElement('b');
  const blaseText = document.createElement('span');
  blase.append(blaseKopf, blaseText);
  document.body.append(blase);
  let blaseAn = null;   // { obj, bis }

  function satz(was) {
    const s = st();
    const stand = R.stand(s);
    if (!stand) return null;
    if (was === 'her') return { kopf: 'Grete', text: stand.hinDa != null ? GRETE_SAGT.hin : GRETE_SAGT[Math.min(stand.brief, 6)] };
    if (was === 'zwei') return { kopf: 'Platz zwei', text: SAETZE.zwei };
    if (was === 'hinrichs') return { kopf: 'Fischer Hinrichs', text: SAETZE.hinrichs };
    if (was === 'hin') return { kopf: 'Hin', text: SAETZE.hin };
    if (was === 'haus') return { kopf: 'Haus mit grünen Läden', text: SAETZE.haus };
    return null;
  }
  function sage(was, obj = null) {
    const t = satz(was);
    if (!t) return null;
    blaseKopf.textContent = t.kopf;
    blaseText.textContent = t.text;
    blase.hidden = false;
    requestAnimationFrame(() => blase.classList.add('an'));
    blaseAn = { obj: obj ?? (was === 'zwei' ? teile.schild2 : was === 'hinrichs' ? teile.hinrichs : was === 'hin' ? (teile.sitzen.visible ? teile.sitzen : teile.hin) : was === 'haus' ? null : teile.her), bis: performance.now() + BLASE_MS, was };
    blaseStellen();
    return t;
  }
  function blaseZu() {
    blaseAn = null;
    blase.classList.remove('an');
    blase.hidden = true;
  }
  const _v = new THREE.Vector3();
  function blaseStellen() {
    if (!blaseAn) return;
    if (performance.now() > blaseAn.bis) { blaseZu(); return; }
    const cam = game.camera?.camera;
    const W = game.camera?.screenW ?? innerWidth, H = game.camera?.screenH ?? innerHeight;
    let x = W / 2, y = H * 0.3;
    if (cam && blaseAn.obj) {
      blaseAn.obj.getWorldPosition(_v);
      _v.y += 1.6;
      _v.project(cam);
      if (_v.z < 1 && Math.abs(_v.x) <= 1.05 && Math.abs(_v.y) <= 1.05) { x = (_v.x + 1) / 2 * W; y = (1 - _v.y) / 2 * H; }
    } else if (cam && blaseAn.punkt) {
      _v.set(blaseAn.punkt.x, blaseAn.punkt.y, blaseAn.punkt.z).project(cam);
      if (_v.z < 1) { x = (_v.x + 1) / 2 * W; y = (1 - _v.y) / 2 * H; }
    }
    const r = game.renderer?.domElement?.getBoundingClientRect?.() ?? { left: 0, top: 0 };
    const bw = blase.offsetWidth || 220, bh = blase.offsetHeight || 60;
    const left = Math.min(Math.max(8, x - bw / 2), W - bw - 8);
    const top = Math.min(Math.max(64, y - bh - 14), H - bh - 100);
    blase.style.setProperty('--hh-spitze', `${Math.max(12, Math.min(bw - 12, x - left))}px`);
    blase.style.transform = `translate(${Math.round(r.left + left)}px, ${Math.round(r.top + top)}px)`;
  }
  game.on('tap', ({ pick, point } = {}) => {
    if (pick?.type === 'hinUndHer') {
      const t = sage(pick.id);
      if (t && pick.id === 'haus' && point) blaseAn.punkt = { x: point.x, y: point.y + 1.5, z: point.z };
      return;
    }
    if (pick?.type === 'building' && pick.id === HAUS_ID && R.aktiv(st())) {
      sage('haus');
      if (point && blaseAn) blaseAn.punkt = { x: point.x, y: point.y + 1.5, z: point.z };
      return;
    }
    if (blaseAn) blaseZu();
  });

  // ---------------------------------------------------------------- Regeln einhängen
  game.on('sim:change', (d) => { if (d?.reason === 'load' || d?.reason === 'new') { lageSig = ''; hinWeg = null; hausSig = ''; blaseZu(); } });
  game.on('stufe', () => { lageSig = ''; });
  game.on('landschaft:geaendert', () => { lageSig = ''; });
  game.on('sim:hinUndHer', (e) => { if (e?.was === 'hinKommt') hinWeg = null; });
  regelnBereit(game).then(() => { R.haengeEin(game.sim.addHook); }).catch((err) => console.warn('Hin und Her: Regeln nicht bereit', err));

  game.hinUndHer = {
    stand: () => R.stand(st()),
    lage: () => (sichtbarJetzt() ? lageJetzt() : null),
    herAmSteg,
    sage,
    heckSchild,
    get letzterBrief() { return LETZTER_BRIEF; },
  };
}
