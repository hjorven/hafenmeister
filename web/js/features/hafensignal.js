// Hafensignal mit Reede (P91, docs/hafensignal.md, Spielidee Abschnitt 7.1).
//
// Ab Stufe 5 steht an der Spitze der Westmole ein Signalmast mit drei Lichtern übereinander. Er schaltet
// selbst: Solange Boote auslaufen oder ein Großschiff vor der Einfahrt fährt, zeigt er Rot, und ankommende
// Boote warten draußen fest an Boje oder Anker (der Reede), statt sich im Fahrwasser vor der Einfahrt zu
// stauen. Bei Grün laufen sie nacheinander ein, höchstens ECONOMY.hafensignal.konvoi zugleich, ein großes
// Schiff allein. Wer hereingelassen ist, hat in der Einfahrt Vorrang vor Auslaufenden (sonst stünde es
// doch wieder wartend im Fahrwasser). Niemand wartet ewig (Regeln: features/hafensignal-regeln.js).
//
// Die eine Entscheidung des Spielers: Antippen des Masts oder eines wartenden Boots zeigt, wer auf der
// Reede wartet, und "Vorrang" lässt dieses Boot als Nächstes einlaufen. Mehr nicht.
// Cozy: Warten auf der Reede kostet keine Geduld. Wer wartet, hat seinen Platz schon (die Spielregeln
// führen es als fest), es liegt nur noch draußen.
//
// Schnittstelle game.hafensignal:
//   aktiv()                 true ab Stufe 5, wenn es eine Einfahrt zwischen den Molen gibt
//   einlaufen(boot, ziel)   true, wenn das Boot (render/boat-anim.js) jetzt zum Liegeplatz ziel einlaufen darf.
//                           Wer nicht durch die Einfahrt muss, darf immer. Von bootsansicht/fahrten.js jedes Bild
//                           gefragt, solange das Boot wartet.
//   zustand                 { farbe, grund, wartend: [{ id, name, groesse, seit, vorrang }], unterwegs, einPhase }
//   vorrang(id)             einem wartenden Boot (Spielregel-id) Vorrang geben
//   ablegen(boot)           true, wenn ein Boot im Hafen jetzt zur See ablegen darf (sonst wartet es in der Box,
//                           solange Einlaufende von der Reede kommen; W2-08)
//   oeffnen() / schliessen() Tafel am Meldeplatz
// Ereignis 'hafensignal:farbe' { farbe, grund } bei jedem Wechsel.
import { ECONOMY } from '../data/economy.js';
import { Signalsteuerung, FARBE } from './hafensignal-regeln.js';
import { molen } from '../render/landschaft/gelaende.js';
import { VORRANG } from '../ui/meldungen.js';
import { reedeWartet, reedeFest, reedeBewertung } from '../sim.js';

const CFG = ECONOMY.hafensignal;
const GEZEIGT = 'hm-hafensignal-gezeigt';
const LICHT = { rot: '#ff3b2f', gruen: '#3cff7a', aus: '#2b2f33' };

const CSS = `
#hm-hafensignal { position: absolute; z-index: 25; left: 50%; transform: translateX(-50%);
  bottom: calc(var(--hm-unten, 12px) + 132px); width: min(420px, calc(100% - 32px)); box-sizing: border-box;
  padding: 10px 12px 12px; color: var(--hm-tinte, #283648); line-height: 1.3; }
#hm-hafensignal:not(.hm-px) { background: #fffcf6; border: 2px solid #283648; }
#hm-hafensignal[hidden], #hm-hafensignal.zurueck, body.building #hm-hafensignal, body.foto #hm-hafensignal,
body.card-open #hm-hafensignal { display: none !important; }
#hm-hafensignal .hs-kopf { display: flex; gap: 10px; align-items: center; }
#hm-hafensignal .hs-lichter { flex: none; display: grid; gap: 3px; padding: 4px; background: #283648; }
#hm-hafensignal .hs-lichter i { display: block; width: 10px; height: 10px; background: ${LICHT.aus}; }
#hm-hafensignal.rot .hs-lichter i { background: ${LICHT.rot}; }
#hm-hafensignal.gruen .hs-lichter i { background: ${LICHT.gruen}; }
#hm-hafensignal strong { display: block; font-weight: 600; }
#hm-hafensignal .hs-satz { display: block; font-size: max(13px, .8125rem); }
#hm-hafensignal .hs-zu { margin-left: auto; align-self: flex-start; min-height: 32px; padding: 2px 10px; font: 600 13px/1 var(--hm-text, inherit); cursor: pointer; }
#hm-hafensignal ul { list-style: none; margin: 6px 0 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; }
#hm-hafensignal li { display: flex; gap: 8px; align-items: center; min-width: 0; font-size: max(13px, .8125rem); }
#hm-hafensignal li.gewaehlt { font-weight: 600; }
#hm-hafensignal li span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#hm-hafensignal li .hm-knopf { flex: none; min-height: 36px; padding: 2px 10px; font: 600 13px/1 var(--hm-text, inherit); cursor: pointer; }
#hm-hafensignal li em { flex: none; font-style: normal; color: #2f7a43; }
@media (max-height: 500px) {
  #hm-hafensignal { padding: 6px 10px 8px; line-height: 1.2; }
  #hm-hafensignal ul { margin-top: 4px; gap: 2px; }
  #hm-hafensignal li .hm-knopf { min-height: 30px; }
}
`;

/** Satz zur Farbe des Signals für die Tafel. */
export function signalSatz(z) {
  const n = z.wartend.length;
  const warten = n ? ` ${n === 1 ? 'Ein Boot wartet' : `${n} Boote warten`} draußen, ohne Geduld zu verlieren.` : '';
  if (z.grund === 'grossschiff') return `Ein großes Schiff fährt vor der Einfahrt.${warten}`;
  if (z.grund === 'auslaufen') return `Boote laufen aus, Ausfahrende haben Vorrang.${warten}`;
  if (z.grund === 'grosswartet') return `Ein großes Schiff ist als Nächstes dran und wartet, bis die Einfahrt leer ist.${warten}`;
  if (z.grund === 'voll') return `Die Einfahrt ist voll, das nächste Boot folgt gleich.${warten}`;
  if (z.einPhase && n) return `Einlaufen: Die Wartenden kommen herein, Auslaufende warten kurz.${warten}`;
  return n ? `Frei: Die Boote laufen nacheinander ein.${warten}` : 'Frei: Boote dürfen einlaufen.';
}

// Wartezeit in Spieluhr-Zeit (W2-08, Welle 1 reede C1): ein Spieltag (rules.dayLength) sind 12,5 Stunden
// von 6:30 bis 19:00 (render/landschaft/zeit.js), also gut 2,5 Minuten Uhr je Spielsekunde.
export const zeit = (s, tagS = 270) => {
  const min = Math.max(0, s) * (12.5 * 60) / tagS;
  if (min < 55) return `${Math.max(10, Math.round(min / 10) * 10)} Min.`;
  const std = Math.round(min / 30) / 2;
  return `${String(std).replace('.', ',')} Std.`;
};
// Vorrang der Tafel am Meldeplatz, wenn der Spieler sie selbst öffnet (Mast oder wartendes Boot angetippt):
// vor Funk, Besuch, Havarie und Dauerliegern, hinter Zettel, Tagesabschluss und Feier (Welle 1 reede B1)
const VORRANG_HAND = 66;

export function init(game) {
  // Meldungsart anmelden (Meldungsbudget, ui/meldungen.js game.meldungen.art)
  game.meldungen?.art?.({ id: 'hafensignal', rang: VORRANG.hafensignal ?? 54 });
  const steuerung = new Signalsteuerung(CFG);
  const brauchen = new WeakMap();      // boot -> { key, braucht }
  const drin = new WeakSet();          // hereingelassen und schon in der Einfahrt
  const stufe = () => game.state?.stage ?? game.sim?.state?.stage ?? 1;
  let farbe = FARBE.gruen, grund = null, aktivJetzt = false;

  const einfahrt = () => (stufe() >= CFG.abStufe ? game.fahrwasser?.einfahrt ?? null : null);
  const aktiv = () => !!einfahrt();
  const boote = () => game.boatAnim?.boats ?? [];
  const lebt = (b) => !!b?.model?.parent && boote().includes(b);
  const gross = (b) => b?.info?.size === 'XL' || b?.info?.size === 'XXL';

  // Liegt (x, z) seewärts der Linie zwischen den Molenköpfen? Seeseite ist, wo die Wartebojen liegen.
  function draussen(ef, x, z) {
    const nx = -(ef.b.z - ef.a.z), nz = ef.b.x - ef.a.x;
    const bj = game.boatView?.bojen?.()?.[0];
    const s = bj ? Math.sign((bj.x - ef.x) * nx + (bj.z - ef.z) * nz) || 1 : -Math.sign(nz) || -1;
    return ((x - ef.x) * nx + (z - ef.z) * nz) * s > 0;
  }

  function braucht(boot, ziel) {
    const ef = einfahrt();
    if (!ef || !ziel) return false;
    const key = `${ziel.id ?? ''}|${Math.round(ziel.x)}|${Math.round(ziel.z)}|${boot.moored ? 1 : 0}`;
    const alt = brauchen.get(boot);
    if (alt?.key === key) return alt.braucht;
    // Wer draußen ist und in eine Box drinnen will, muss hinein. Sonst entscheidet der Weg durch die Karte.
    // (W2-08: Boote, die noch weit draußen auf See ihre Box bekamen, fanden oft einen Weg ohne die Einfahrt-
    // Engstelle und fuhren am Signal vorbei ins Gedränge vor der Einfahrt.)
    let b = ziel.kind !== 'buoy' && draussen(ef, boot.x, boot.z) && !draussen(ef, ziel.x, ziel.z);
    if (!b) b = game.fahrwasser?.durchEinfahrt?.(boot, ziel);
    brauchen.set(boot, { key, braucht: !!b });
    return !!b;
  }

  // bereit false: das Boot liegt noch fest (Nachbar, Ablegetakt); es behält seinen Platz in der Reihe und
  // erfährt nur, ob es dran wäre. Erst mit bereit true ist es freigegeben (bootsansicht/fahrten.js).
  function einlaufen(boot, ziel, { bereit = true } = {}) {
    if (!aktiv() || !boot) return true;
    if (!braucht(boot, ziel)) return true;
    const ok = steuerung.anfrage(boot, game.time ?? 0, { gross: gross(boot), bereit });
    if (ok && bereit) boot.signalVorrang = true;
    return ok;
  }

  // Ein Boot im Hafen will zur See ablegen (bootsansicht/fahrten.js faehrtWeg, vor dem Ablegetakt gefragt).
  // Wer schon draußen liegt (Reede), merkt vom Signal nichts.
  function ablegen(boot) {
    const ef = einfahrt();
    if (!ef || !boot || draussen(ef, boot.x, boot.z)) return true;
    return steuerung.ablegen(boot, game.time ?? 0);
  }

  function fertig(boot) {
    steuerung.fertig(boot);
    if (boot) boot.signalVorrang = false;
  }

  // Lage an der Einfahrt: Auslaufende in der Nähe, Großschiff in der Nähe, Freigegebene nahe der Einfahrt
  // und Freigegebene, die weit draußen stillstehen
  const grossPos = new WeakMap();      // Hindernis -> { x, z, t, v } (Fahrt in Spielzeit, W2-08)
  const steht = new Map();             // freigegebenes Boot -> Spielsekunden still
  let stehT = null;
  function lage(ef) {
    const locks = game.boatAnim?.engstellen?.locks;
    const lock = locks?.get(ef.nr) ?? null;
    const imLock = (l, o) => !!l && (l.aktiv.has(o) || l.queue.some((q) => q.boat === o));
    let aus = 0;
    for (const o of boote()) {
      if (o.signalVorrang || o.model?.visible === false) continue;
      const d = Math.hypot(o.x - ef.x, o.z - ef.z);
      // auch wer nicht ablegt, aber von drinnen durch die Einfahrt hinaus will (Törn, Verholen), zählt als Auslaufender
      if (o.state !== 'leaving') { if (imLock(lock, o) && !draussen(ef, o.x, o.z)) aus++; continue; }
      // hereingelassene Boote legen von der Boje ab (Zustand 'leaving'), sind aber Einlaufende
      const eng = o.task?.eng ?? [];
      const vorDer = eng.some((e) => e.nr === ef.nr && !e.fertig);
      // vor oder in einer inneren Engstelle (Durchstich), die Einfahrt noch vor sich (Welle 1 s45 A1):
      // hereingelassene Einlaufende träfen sie sonst dort und verkeilten sich
      const innen = vorDer && d < steuerung.cfg.ausInnenM && eng.some((e) => e.nr !== ef.nr && !e.fertig && (e.frei || (o.wartetVorEngstelle && o.wartetVorNr === e.nr)));
      if (imLock(lock, o) || (vorDer && d < steuerung.cfg.ausNahM) || d < steuerung.cfg.ausDraussenM || innen) aus++;
    }
    // Großschiff: nur echte große Schiffe (Kreuzfahrt, Marine, Fähre, Windjammer), nicht Barkasse, Ausflugsschiff
    // oder Trailerboote; Fahrt in Spielzeit gemessen (Hindernis.speed misst in Echtzeit, bei 8x vielfach zu hoch)
    let grossDa = false;
    const jetzt = game.time ?? 0;
    for (const h of game.boatAnim?.hindernisse ?? []) {
      const L = h.info?.length ?? 0;
      if (L < steuerung.cfg.grossAbM) continue;
      const alt = grossPos.get(h);
      if (!alt || jetzt < alt.t) grossPos.set(h, { x: h.x, z: h.z, t: jetzt, v: 0 });
      else if (jetzt - alt.t >= 1) {
        const v = Math.hypot(h.x - alt.x, h.z - alt.z) / (jetzt - alt.t);
        grossPos.set(h, { x: h.x, z: h.z, t: jetzt, v });
      }
      const v = grossPos.get(h).v;
      if (v > 0.3 && Math.hypot(h.x - ef.x, h.z - ef.z) < steuerung.cfg.grossNahM + L / 2) { grossDa = true; break; }
    }
    // Freigegebene: nahe der Einfahrt (zählen im Konvoi) oder weit draußen still (zählen nach einer Weile nicht mehr)
    const dt = stehT == null ? 0 : Math.max(0, Math.min(5, jetzt - stehT));
    stehT = jetzt;
    const nah = new Set();
    for (const k of steuerung.unterwegs.keys()) {
      const d = Math.hypot(k.x - ef.x, k.z - ef.z);
      if (drin.has(k) || imLock(lock, k) || d < steuerung.cfg.konvoiNahM) nah.add(k);
      const still = !k.moored && (k.speed ?? 0) < 0.1;
      steht.set(k, still ? (steht.get(k) ?? 0) + dt : 0);
    }
    for (const k of steht.keys()) if (!steuerung.unterwegs.has(k)) steht.delete(k);
    return { aus, gross: grossDa, lock, nah, steht };
  }

  function takt() {
    const ef = einfahrt();
    if (!ef) {
      reedeAbgleich();
      if (aktivJetzt) {
        for (const k of [...steuerung.unterwegs.keys(), ...steuerung.wartend.keys()]) fertig(k);
        aktivJetzt = false;
        setzeFarbe(FARBE.gruen, null);
      }
      return;
    }
    aktivJetzt = true;
    const l = lage(ef);
    // Hereingelassene: fertig, sobald sie durch die Einfahrt sind, fest am Platz liegen oder weg sind
    // (abreisen meldet fahrten.js mit abmelden; 'leaving' allein heißt nichts: so legen sie auch von der Boje ab)
    for (const b of [...steuerung.unterwegs.keys()]) {
      // anderer Auftrag (Törn, Kreis vor dem Hafen) oder Abreise aus der Box: zählt auch nicht mehr
      const andererAuftrag = b.state === 'sailing' || b.state === 'waiting' || (b.state === 'leaving' && b.berth && b.berth.kind !== 'buoy');
      if (!lebt(b) || andererAuftrag || (b.moored && b.berth?.kind !== 'buoy')) { fertig(b); continue; }
      const inLock = !!l.lock?.aktiv?.has(b);
      if (inLock) drin.add(b);
      else if (drin.has(b)) { drin.delete(b); fertig(b); }
    }
    steuerung.takt(game.time ?? 0, l);
    reedeAbgleich();
    const z = steuerung.zustand;
    setzeFarbe(z.farbe, z.grund);
    if (z.farbe === FARBE.rot && z.wartend.length && !gezeigt()) { merkeGezeigt(); oeffnen(); }
  }

  function setzeFarbe(f, g) {
    if (f === farbe && g === grund) return;
    farbe = f; grund = g;
    lampen(f);
    game.emit?.('hafensignal:farbe', { farbe: f, grund: g });
  }

  // ------------------------------------------------------------------ Signalmast
  const THREE = game.THREE;
  let mast = null, lampenMat = [], halos = [];
  function baueMast() {
    if (!THREE || !game.scene) return;
    mast = new THREE.Group();
    mast.name = 'hafensignal';
    mast.userData.pick = { type: 'building', id: 'hafensignal' };
    const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
    const stein = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.2, 0.8, 10), mat('#a8a296'));
    stein.position.y = 0.4;
    const stange = new THREE.Mesh(new THREE.BoxGeometry(0.32, 7.2, 0.32), mat('#e9e4d8'));
    stange.position.y = 4.4;
    // rot-weiße Bänder wie an Signalmasten
    for (const y of [1.6, 3.2]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.7, 0.36), mat('#c9433a'));
      band.position.y = y;
      mast.add(band);
    }
    const tafel = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.4, 0.5), mat('#283648'));
    tafel.position.y = 8.4;
    const dach = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 0.8), mat('#283648'));
    dach.position.y = 10.2;
    mast.add(stein, stange, tafel, dach);
    // drei Lampen übereinander, vorn (See) und hinten (Hafen)
    const kugel = new THREE.SphereGeometry(0.36, 10, 8);
    const halo = haloTextur();
    for (let i = 0; i < 3; i++) {
      const m = new THREE.MeshBasicMaterial({ color: LICHT.aus });
      lampenMat.push(m);
      for (const s of [1, -1]) {
        const l = new THREE.Mesh(kugel, m);
        l.position.set(0, 7.4 + i * 1.0, s * 0.3);
        mast.add(l);
      }
      if (halo) {
        const sm = new THREE.SpriteMaterial({ map: halo, color: LICHT.aus, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
        const sp = new THREE.Sprite(sm);
        sp.scale.set(3.2, 3.2, 1);
        sp.position.set(0, 7.4 + i * 1.0, 0);
        sp.userData.keinSchatten = true;
        halos.push(sp);
        mast.add(sp);
      }
    }
    mast.traverse((o) => { if (o.isMesh) { o.castShadow = o !== stein; o.userData.pick = mast.userData.pick; } });
    // etwas größer als echt, damit man das Licht auch weit herausgezoomt und am Handy sieht
    mast.scale.setScalar(1.35);
    mast.visible = false;
    game.scene.add(mast);
    lampen(farbe);
  }
  function haloTextur() {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    if (!g) return null;
    const v = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    v.addColorStop(0, 'rgba(255,255,255,0.9)');
    v.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    return t;
  }
  function lampen(f) {
    const c = f === FARBE.rot ? LICHT.rot : LICHT.gruen;
    for (const m of lampenMat) m.color.set(c);
    for (const h of halos) h.material.color.set(c);
  }
  // Auf der Westmole kurz vor dem Kopf (dort steht schon das grüne Molenfeuer), zur See gedreht
  function stelleMast() {
    if (!mast) return;
    const ef = einfahrt();
    const west = ef ? molen(stufe())[0] : null;
    if (!ef || !west || west.punkte.length < 2) { mast.visible = false; return; }
    const p = west.punkte, [kx, ky] = p[p.length - 1], [vx, vy] = p[p.length - 2];
    const l = Math.hypot(vx - kx, vy - ky) || 1;
    const px = (kx + (vx - kx) / l * 13) * 0.62, pz = -(ky + (vy - ky) / l * 13) * 0.62;
    const h = game.landschaft?.hoeheBei?.(px, pz);
    mast.position.set(px, Number.isFinite(h) && h > 0 ? h : 1.6, pz);
    // Tafel quer zur Einfahrt: Lampen zeigen zur See und in den Hafen
    mast.rotation.y = Math.atan2(ef.b.x - ef.a.x, ef.b.z - ef.a.z) + Math.PI / 2;
    mast.visible = true;
  }

  // ------------------------------------------------------------------ Tafel
  let box = null, offen = false, gewaehlt = null, gezeichnet = '';
  // Liegegeld beim Festmachen, Bojengeld auf der Reede (W2-08, Regeln in regeln/hafengeld.js)
  const inBox = (sb, a) => !!(a?.moored && a.berth && sb.berthId != null && String(sb.berthId).startsWith(String(a.berth.id)));
  let eingehaengt = null;
  const bojenAnzeige = {};
  let bojenZuletzt = -Infinity;
  const BOJEN_ANZEIGE_S = 8;
  function einhaengen() {
    const sim = game.sim;
    if (!sim?.ctx || eingehaengt === sim.ctx) return;
    eingehaengt = sim.ctx;
    sim.addHook?.('rating', reedeBewertung);
    // Beim Zuweisen: liegt das Boot noch nicht in seiner Box, wird das Liegegeld erst dort fällig
    sim.ctx.gebuehrBeimFest = (sb) => {
      if (!aktiv() || !game.boatsVisible) return false;
      const a = game.boatView?.boot?.(sb.id);
      return !!a && !inBox(sb, a);
    };
  }
  function reedeAbgleich() {
    einhaengen();
    const sim = game.sim, st = sim?.state;
    if (!st?.boats) return;
    const ev = [];
    for (const sb of Object.values(st.boats)) {
      if (!sb?.reede) continue;
      const a = aktiv() && game.boatsVisible ? game.boatView?.boot?.(sb.id) : null;
      // ohne Ansicht oder Signal (Stufe gewechselt, Bild aus) wird wie früher sofort abgerechnet
      if (!a || inBox(sb, a)) ev.push(...reedeFest(st, sim.ctx, sb.id));
      else if (a.moored && steuerung.wartet(a)) ev.push(...reedeWartet(st, sim.ctx, sb.id));
    }
    // Bojengeld: Geld sofort in der Kasse, die Anzeige gesammelt alle BOJEN_ANZEIGE_S als ein Ereignis
    // (ui/gesten.js zeigt ab drei Booten eine Summe statt vieler Schriften übereinander)
    for (const e of ev) if (e.type === 'buoyFee') Object.assign(bojenAnzeige, e.perBoat);
    const rest = ev.filter((e) => e.type !== 'buoyFee');
    const jetzt = game.time ?? 0;
    if (Object.keys(bojenAnzeige).length && (jetzt - bojenZuletzt > BOJEN_ANZEIGE_S || jetzt < bojenZuletzt)) {
      const perBoat = { ...bojenAnzeige };
      for (const k of Object.keys(bojenAnzeige)) delete bojenAnzeige[k];
      bojenZuletzt = jetzt;
      // nur zum Zeigen: amount 0, damit niemand es ein zweites Mal bucht
      rest.push({ type: 'buoyFee', amount: 0, anzeige: true, boats: Object.keys(perBoat).length, perBoat, reede: true });
    }
    ev.splice(0, ev.length, ...rest);
    if (ev.length) sim.dispatch?.(ev);
  }

  function baueTafel() {
    if (typeof document === 'undefined') return;
    const stil = document.createElement('style');
    stil.textContent = CSS;
    document.head.append(stil);
    box = document.createElement('div');
    box.id = 'hm-hafensignal';
    box.className = 'hm-px';
    box.setAttribute('role', 'status');
    box.hidden = true;
    (document.getElementById('game') ?? document.body).append(box);
    game.meldungen?.anmelden?.('#hm-hafensignal', 'hafensignal');
    game.on('meldungen:wechsel', () => { if (offen) box.classList.toggle('zurueck', !darf()); });
  }
  const darf = () => (game.meldungen ? game.meldungen.darf('hafensignal') : true);
  function oeffnen(bootId = null, { hand = false } = {}) {
    if (!box || !aktiv()) return;
    gewaehlt = bootId;
    offen = true;
    gezeichnet = '';
    box.hidden = false;
    game.meldungen?.wunsch?.('hafensignal', hand ? VORRANG_HAND : VORRANG.hafensignal ?? 54);
    zeichne();
  }
  function schliessen() {
    if (!box) return;
    offen = false;
    gewaehlt = null;
    box.hidden = true;
    box.replaceChildren();
    gezeichnet = '';
    game.meldungen?.fertig?.('hafensignal');
  }
  function wartende() {
    const ids = new Map((game.boatView?.boote ?? []).map((e) => [e.anim, e.id]));
    const jetzt = game.time ?? 0;
    return steuerung.zustand.wartend.map((w) => {
      const id = ids.get(w.k);
      const sb = game.sim?.state?.boats?.[id];
      return { id, name: sb?.bootsname ? `„${sb.bootsname}“` : sb?.name ?? 'Boot', groesse: w.k?.info?.size ?? '', seit: jetzt - w.seit, vorrang: w.vorrang };
    }).filter((w) => w.id != null);
  }
  function zeichne() {
    if (!box || !offen) return;
    box.classList.toggle('zurueck', !darf());
    const z = steuerung.zustand;
    const liste = wartende();
    const tagS = game.sim?.ctx?.rules?.dayLength ?? 270;
    const sig = `${z.farbe}|${z.grund}|${z.einPhase}|${liste.map((w) => `${w.id}${w.vorrang ? '!' : ''}${zeit(w.seit, tagS)}`).join(',')}|${gewaehlt}`;
    if (sig === gezeichnet) return;
    gezeichnet = sig;
    box.classList.toggle('rot', z.farbe === FARBE.rot);
    box.classList.toggle('gruen', z.farbe === FARBE.gruen);
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const kopf = el('div', 'hs-kopf');
    const lichter = el('div', 'hs-lichter');
    lichter.setAttribute('aria-hidden', 'true');
    lichter.append(el('i'), el('i'), el('i'));
    const text = el('div');
    text.append(el('strong', '', `Hafensignal: ${z.farbe === FARBE.rot ? 'Rot' : 'Grün'}`), el('span', 'hs-satz', signalSatz({ ...z, wartend: liste })));
    const zu = el('button', 'hm-px hm-knopf hs-zu', 'OK');
    zu.type = 'button';
    zu.setAttribute('aria-label', 'Hafensignal schließen');
    zu.onclick = (e) => { e.stopPropagation(); schliessen(); };
    kopf.append(lichter, text, zu);
    box.replaceChildren(kopf);
    if (!liste.length) return;
    const ul = el('ul');
    ul.setAttribute('aria-label', 'Auf der Reede');
    const jemandVorrang = liste.some((w) => w.vorrang);
    // Handy hochkant: drei Zeilen, damit die Tafel wenig vom Hafen verdeckt
    // (W2-08: zwei Zeilen hochkant und quer, damit sie nicht mitten im Bild über der Einfahrt steht)
    const zeilen = (typeof innerWidth === 'number' && innerWidth < 700) || (typeof innerHeight === 'number' && innerHeight < 500) ? 2 : 4;
    for (const w of liste.slice(0, zeilen)) {
      const li = el('li', w.id === gewaehlt ? 'gewaehlt' : '');
      li.append(el('span', '', `${w.name} (${w.groesse}), seit ${zeit(w.seit, tagS)}`));
      if (w.vorrang) li.append(el('em', '', 'als Nächstes'));
      else if (!jemandVorrang) {
        const k = el('button', 'hm-px hm-knopf', 'Vorrang');
        k.type = 'button';
        k.title = 'Dieses Boot läuft als Nächstes ein, auch wenn gerade Boote auslaufen';
        k.onclick = (e) => { e.stopPropagation(); vorrang(w.id); };
        li.append(k);
      }
      ul.append(li);
    }
    if (liste.length > zeilen) ul.append(el('li', '', liste.length === zeilen + 1 ? 'und ein weiteres Boot' : `und ${liste.length - zeilen} weitere Boote`));
    box.append(ul);
  }
  function vorrang(id) {
    const b = game.boatView?.boot?.(id);
    if (!b) return false;
    const ok = steuerung.vorrang(b, game.time ?? 0);
    if (ok) game.audio?.sfx?.('glockenschlag');
    gezeichnet = '';
    zeichne();
    return ok;
  }
  function gezeigt() { try { return localStorage.getItem(GEZEIGT) === '1'; } catch { return true; } }
  function merkeGezeigt() { try { localStorage.setItem(GEZEIGT, '1'); } catch { /* egal */ } }

  game.on('tap', ({ pick } = {}) => {
    if (!pick || !aktiv()) return;
    if (pick.type === 'building' && pick.id === 'hafensignal') { oeffnen(null, { hand: true }); return; }
    if (pick.type !== 'boat') return;
    const id = Number(String(pick.id).replace(/^b/, ''));
    const b = game.boatView?.boot?.(id);
    if (b && steuerung.wartet(b)) oeffnen(id, { hand: true });
  });

  // Neue Stufe, neue Karte, neuer Spielstand: Mast an die neue Mole, Wartende neu sortieren
  const neu = () => { brauchenLeeren(); setTimeout(stelleMast, 0); };
  function brauchenLeeren() { for (const b of boote()) brauchen.delete(b); }
  game.on('fahrwasser:karte', neu);
  game.on('stufe', neu);
  game.on('sim:change', (d) => { if (d?.reason === 'load' || d?.reason === 'new') { for (const k of [...steuerung.unterwegs.keys(), ...steuerung.wartend.keys()]) fertig(k); schliessen(); neu(); } });

  baueMast();
  baueTafel();
  let seit = 0;
  game.onTick?.((dt) => {
    seit += dt || 0;
    if (seit < 0.2) return;
    seit = 0;
    takt();
    if (mast && mast.visible !== aktivJetzt) stelleMast();
    if (offen) { if (!aktivJetzt) schliessen(); else zeichne(); }
  });
  // Tafel auch in der Pause aktuell halten (Vorrang geben geht im Stillstand)
  game.uiTakt?.(() => { if (offen) zeichne(); }, { alle: 0.5 });

  game.hafensignal = {
    aktiv,
    einlaufen,
    get zustand() { return { ...steuerung.zustand, wartend: wartende() }; },
    get farbe() { return farbe; },
    vorrang,
    // Boot reist ab oder bekommt einen anderen Auftrag: zählt nicht mehr als wartend oder unterwegs
    abmelden: (boot) => fertig(boot),
    ablegen,
    // liegt das Boot im Hafen (binnen der Molenköpfe)? Dann braucht es keine Reede
    drinnen: (boot) => { const ef = einfahrt(); return !!ef && !!boot && !draussen(ef, boot.x, boot.z); },
    oeffnen,
    schliessen,
    // für Tests und Prüfwerkzeuge
    _steuerung: steuerung,
  };
}

export default init;
