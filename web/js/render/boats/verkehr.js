// Vorbeifahrende Boote: Kulisse, damit der Hafen von Anfang an belebt wirkt.
//
// - Stufe 1 und 2: ein Kanu paddelt am Ufer neben dem Steg; Jollen, Kanus, Ruder- und Tuckerboote ziehen auf dem Binnensee große Runden.
// - Alle Stufen: auf der Ostsee hinter der Nehrung fahren Segler, Kutter und Motorboote vorbei,
//   mit steigender Stufe auch Yachten, XL-Schiffe und ab Stufe 5 Kreuzfahrt- und Marineschiffe.
// Die Bahnen liegen weit genug von Wartebojen, Ankerflächen, Molen, Einfahrt und Liegeplätzen.
// Kommt ein anderes Boot in den Weg (z. B. ein Gast auf dem Weg zur Boje), hält das vorbeifahrende
// Boot an und wartet. Vorbeifahrende Boote sind nicht antippbar und zählen nicht in den Spielregeln.
//
// Bewegung, Kielwasser, Krängung und Segel kommen aus boat-anim.js (addBoat, sailTo).
// Modelle kommen aus game.boatTypes (s, m, l, xl, xxl), also aus den Dateien der Bootsgrößen.
//
// Schnittstelle: game.verkehr = { boote, stufe, bahnen(stufe) }   (zum Prüfen in der Konsole)

import { addBoat } from '../boat-anim.js';

import { U, welt, FLOTTE, ANZAHL, aufBahn, seeBahnen, seeRunde as rundeGrund, rundeImWasser, bisStufe, uferStrecke, versetzt, VERSATZ_MAX, GROSSSCHIFF } from '../../data/verkehr.js';

// Reisegeschwindigkeit in m/s, gemütlich
function tempo(info, id) {
  if (info.kind === 'row' || /^S(1-|2-|3-1)/.test(id)) return 1.1;   // Ruderboote, Kanus, Kajaks
  if (/^S2-4|^S2-5/.test(id)) return 0.9;                               // Tretboote
  const s = info.size;
  if (s === 'S') return info.kind === 'sail' ? 1.9 : 2.4;
  if (s === 'M') return info.kind === 'sail' ? 2.3 : 2.8;
  if (s === 'L') return 3.0;
  if (s === 'XL') return 3.4;
  return 4.0;
}

function groesseVon(id) {
  const m = /^(XXL|XL|S|M|L)/.exec(id);
  return m ? m[1] : null;
}

// --- Modul ----------------------------------------------------------------------------------------
export function init(game) {
  const boote = new Set();       // { anim, typ: 'see'|'meer', bahn, inset }
  let stufeAktiv = 0;
  let naechstes = 0;
  let laufzeit = 0;

  // ?stufe=3 in der Adresse zeigt die Landschaft einer Stufe (render/landscape.js), dann auch hier
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  const urlStufe = Number(q?.get('stufe')) || null;
  const stufe = () => game.state?.stage ?? game.state?.stufe ?? urlStufe ?? 1;
  const zufall = (list) => list[Math.floor(Math.random() * list.length)];

  function baue(id) {
    const g = groesseVon(id);
    const types = game.boatTypes?.[g?.toLowerCase()];
    if (!types?.buildBoat) return null;
    const model = types.MODELS?.find((m) => m.id === id);
    if (!model) return null;
    let group;
    try {
      group = types.buildBoat(model, { palette: Math.floor(Math.random() * 3), sails: false });
    } catch (err) {
      console.warn('verkehr: Modell nicht baubar', id, err);
      return null;
    }
    delete group.userData.pick;          // Kulisse, nicht antippbar
    group.traverse((o) => { if (o.userData?.pick) delete o.userData.pick; });
    group.name = `verkehr-${id}`;
    group.userData.verkehr = true;
    return { group, types, groesse: g, id };
  }

  // Modell eines Vorbeifahrers auf See: ab Stufe 5 mit festem Anteil ein Großschiff (GROSSSCHIFF in
  // data/verkehr.js), noch nie gesehene bevorzugt; sonst ein Modell der Art ohne Großschiffe.
  // Bei Sturm fahren keine Großschiffe (Kreuzfahrt, Marine) vor dem Hafen vorbei: Sie bleiben im Hafen oder
  // draußen auf Reede, wie die Besuchsschiffe der Services (Welle 1 ereignisse B8, W2-11).
  const sturm = () => /sturm|storm/i.test(String(game.events?.current?.id ?? ''));
  function meerModell(art, xxlErlaubt = true) {
    const xxl = sturm() ? [] : bisStufe(FLOTTE.gross, stufeAktiv).filter((id) => id.startsWith('XXL'));
    if (xxlErlaubt && xxl.length && Math.random() < GROSSSCHIFF.anteil) {
      const lb = game.sim?.state?.logbook ?? {};
      const neu = xxl.filter((id) => !(lb[id.split('-')[0]] ?? []).includes(id));
      return zufall(neu.length && Math.random() < GROSSSCHIFF.neu ? neu : xxl);
    }
    const pool = bisStufe(FLOTTE[art], stufeAktiv).filter((id) => !id.startsWith('XXL'));
    return zufall(pool.length ? pool : bisStufe(FLOTTE[art], stufeAktiv));
  }

  // Großschiffe vor dem Hafen kommen als "gesichtet" ins Logbuch (bridge.js), sobald sie losfahren
  function gesichtet(b) {
    if (/^XXL/.test(b.modell)) game.emit('verkehr:gesichtet', { modell: b.modell });
  }

  function anmelden(gebaut) {
    const anim = addBoat(game, gebaut.group, {
      id: gebaut.group.uuid,
      size: gebaut.groesse,
      animate: gebaut.types.animateBoat,
      setSails: gebaut.types.setSails,
      sails: false,
    });
    const v = tempo(anim.info, gebaut.id) * (0.82 + Math.random() * 0.36);   // jedes Boot etwas anders schnell
    anim.cfg.cruise = v;
    return { anim, v, modell: gebaut.id, wartet: 0, dispose: gebaut.groesse === 'XL' || gebaut.groesse === 'XXL' };
  }

  function entferne(b) {
    boote.delete(b);
    const model = b.anim.model;
    b.anim.remove();
    if (b.dispose) model.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }

  // Runde passend zur Geländeform (Inseln im Binnensee): je Stufe und Gelände einmal gerechnet
  let rundeSig = '', rundeWert = null;
  const meideRunde = (ls) => [
    ...(ls.warteplaetze?.bojen ?? []).map((b) => ({ x: b.x, z: b.z, r: 10 })),
    ...(ls.warteplaetze?.ankerplaetze ?? []).map((a) => ({ x: a.x, z: a.z, r: (a.schwoikreisM ?? 8) + 4 })),
    ...(ls.bojenfeld ?? []).map((b) => ({ x: b.x, z: b.z, r: 12 })),   // Bojenfeld (P36)
  ];
  function seeRunde(st) {
    const ls = game.landscape;
    const sig = `${st}|${ls?.stufe ?? ''}|${ls?.region ?? ''}|${game.gelaende?.aktuell?.()?.nr ?? 1}|${game.gelaende?.aktuell?.()?.seed ?? 1}`;
    if (sig !== rundeSig) {
      rundeSig = sig;
      const r = rundeGrund(st);
      rundeWert = r && ls?.tiefeBei ? rundeImWasser(r, (x, z) => (ls.tiefeNiedrig ?? ls.tiefeBei)(x, z), { innen: (ANZAHL.see[st] ?? 3) * 8 - 6, meide: meideRunde(ls) }) : r;
    }
    return rundeWert;
  }

  // --- Runde auf dem Binnensee
  // Runden auf dem See: Drehsinn wird je Spiel ausgewürfelt, alle Boote fahren gleich herum
  const drehsinn = Math.random() < 0.5 ? 1 : -1;

  function rundenPunkte(r, inset, startWinkel) {
    const pts = [];
    const n = 40;
    const f = (c) => Math.sign(c) * Math.abs(c) ** 0.5;      // Superellipse n = 4: lange gerade Seiten
    for (let i = 1; i <= n; i++) {
      const a = startWinkel + drehsinn * (i / n) * Math.PI * 2;
      pts.push(welt(r.cx + (r.rx - inset) * f(Math.cos(a)), r.cy + (r.ry - inset) * f(Math.sin(a))));
    }
    return pts;
  }

  function winkelAuf(r, x, z) {
    const px = x / U, py = -z / U;
    return Math.atan2((py - r.cy) / r.ry, (px - r.cx) / r.rx);
  }

  function seeBoot(index) {
    const r = seeRunde(stufeAktiv);
    if (!r) return;
    const gebaut = baue(zufall(FLOTTE.see));
    if (!gebaut) return;
    const b = anmelden(gebaut);
    b.typ = 'see';
    b.inset = index * 8;                         // 8 Planeinheiten = 5 m Abstand zwischen den Runden
    const a0 = Math.random() * Math.PI * 2;
    const f = (c) => Math.sign(c) * Math.abs(c) ** 0.5;
    const p = welt(r.cx + (r.rx - b.inset) * f(Math.cos(a0)), r.cy + (r.ry - b.inset) * f(Math.sin(a0)));
    const q = welt(r.cx + (r.rx - b.inset) * f(Math.cos(a0 + drehsinn * 0.05)), r.cy + (r.ry - b.inset) * f(Math.sin(a0 + drehsinn * 0.05)));
    b.anim.place(p.x, p.z, Math.atan2(-(q.z - p.z), q.x - p.x));
    boote.add(b);
    weiterRunde(b);
  }

  function weiterRunde(b) {
    const r = seeRunde(stufeAktiv);
    if (!r || !boote.has(b)) return;
    // Jede Runde etwas anders: Abstand zur Mitte (0 bis 2 Planeinheiten) und Tempo wechseln,
    // ab und zu bleibt ein Boot eine Weile treiben (Pause zum Baden, Angeln, Segel trimmen)
    const pts = rundenPunkte(r, b.inset + Math.random() * 2, winkelAuf(r, b.anim.x, b.anim.z));
    b.v = tempo(b.anim.info, b.modell) * (0.82 + Math.random() * 0.36);
    const n = 8 + Math.floor(Math.random() * (pts.length - 8));     // nur ein Stück der Runde, dann neu würfeln
    b.anim.sailTo(pts.slice(0, n), { sails: b.anim.info.kind === 'sail', stop: false })
      .then((ok) => {
        if (!ok) return;
        if (Math.random() < 0.25) { b.treibtBis = laufzeit + 8 + Math.random() * 20; b.anim.cfg.cruise = 0; }
        else weiterRunde(b);
      });
  }

  // --- Paddler am Ufer: hin und her, an den Enden kurz Pause
  // Die Strecke aus data/verkehr.js liegt im Grundbild im Wasser; im Gelaende aus Seed (z. B. Offene
  // Bucht, Stufe 2) kann ein Stueck davon Wiese sein. Darum nur das laengste Stueck nehmen, das mit
  // etwas Abstand im Wasser liegt; ist es kuerzer als 20 Planeinheiten, gibt es keinen Paddler.
  function uferFrei() {
    const u = uferStrecke(stufeAktiv, undefined, [...(game.landscape?.warteplaetze?.bojen ?? []).map((o) => [o.px, o.py]), ...(game.landscape?.warteplaetze?.ankerbereiche ?? []).map((o) => [o.px, o.py, o.radius])]);
    const frei = game.boatAnim?.frei;
    if (!u || !frei) return u;
    let best = null, von = null;
    for (let x = u.x0; x <= u.x1 + 0.01; x += 2) {
      const ok = [-3, 0, 3].every((dy) => { const p = welt(x, u.y + dy); return frei(p.x, p.z, 2, 0.6); });
      if (ok && von == null) von = x;
      if ((!ok || x + 2 > u.x1) && von != null) {
        const bis = ok ? x : x - 2;
        if (!best || bis - von > best.x1 - best.x0) best = { x0: von, x1: bis, y: u.y };
        von = null;
      }
    }
    return best && best.x1 - best.x0 >= 20 ? best : null;
  }
  function uferBoot() {
    const u = uferFrei();
    if (!u) return;
    const gebaut = baue(zufall(FLOTTE.ufer));
    if (!gebaut) return;
    const b = anmelden(gebaut);
    b.typ = 'ufer';
    const px = u.x0 + (u.x1 - u.x0) * (0.3 + 0.4 * Math.random());
    const p = welt(px, u.y);
    b.anim.place(p.x, p.z, 0);
    boote.add(b);
    pendeln(b, 1);
  }

  function pendeln(b, richtung) {
    const u = uferFrei();
    if (!u || !boote.has(b)) return;
    const ziel = welt(richtung > 0 ? u.x1 : u.x0, u.y + (Math.random() * 6 - 3));
    b.anim.sailTo([ziel], { stop: true }).then((ok) => {
      if (!ok) return;
      b.richtung = -richtung;
      b.pauseBis = laufzeit + 3 + Math.random() * 6;   // Spielzeit, steht bei Pause still
    });
  }

  // --- Vorbeifahrer auf See: Weg aus der Fahrwasserkarte (game.fahrwasser.vorbeiWeg), von einem
  // Rand der Karte zu einem anderen, mit Abstand zu den Liegeplaetzen. Ohne Karte (Testseiten) die
  // alten Bahnen aus data/verkehr.js.
  function meerBoot(fortschritt = 0) {
    if (!game.fahrwasser?.vorbeiWeg) return meerBootBahn(fortschritt);
    const art = Math.random() < 0.6 ? 'klein' : 'gross';
    const gebaut = baue(meerModell(art));
    if (!gebaut) return false;
    const b = anmelden(gebaut);
    const w = game.fahrwasser.vorbeiWeg({ ...b.anim.info });
    const frei = w && [...boote].every((o) => o.typ !== 'meer' || Math.hypot(o.anim.x - w.start.x, o.anim.z - w.start.z) > 60 + o.anim.info.length);
    if (!frei) {
      b.anim.remove();
      if (b.dispose) b.anim.model.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      return false;
    }
    b.typ = 'meer';
    gesichtet(b);
    const pts = [w.start, ...w.punkte];
    const { p, dir, weiter } = aufWeg(pts, fortschritt);
    b.anim.place(p.x, p.z, Math.atan2(-dir.z, dir.x));
    b.anim.speed = b.v;
    boote.add(b);
    b.anim.sailTo(weiter, { sails: b.anim.info.kind === 'sail', stop: false })
      .then(() => { if (boote.has(b)) entferne(b); });
    return true;
  }

  // Punkt bei Anteil f eines Wegs aus Weltpunkten, Richtung dort und die restlichen Punkte
  function aufWeg(pts, f) {
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    let rest = total * f;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], c = pts[i];
      const l = Math.hypot(c.x - a.x, c.z - a.z);
      if (rest <= l || i === pts.length - 1) {
        const t = l ? Math.min(1, rest / l) : 0;
        return { p: { x: a.x + (c.x - a.x) * t, z: a.z + (c.z - a.z) * t }, dir: { x: c.x - a.x, z: c.z - a.z }, weiter: pts.slice(i) };
      }
      rest -= l;
    }
    return { p: pts[0], dir: { x: 1, z: 0 }, weiter: pts.slice(1) };
  }

  // --- Alte Seebahnen (nur ohne Fahrwasserkarte)
  function meerBootBahn(fortschritt = 0) {
    const bahnen = seeBahnen(stufeAktiv);
    const art = Math.random() < 0.6 ? 'klein' : 'gross';
    let frei = bahnen.filter((l) => l.art === art && bahnFrei(l, fortschritt));
    if (!frei.length) frei = bahnen.filter((l) => bahnFrei(l, fortschritt));
    if (!frei.length) return false;
    const bahn = zufall(frei);
    const gebaut = baue(meerModell(bahn.art, !!bahn.xxl));
    if (!gebaut) return false;
    const b = anmelden(gebaut);
    b.typ = 'meer';
    b.bahn = bahn;
    gesichtet(b);
    // Jedes Boot fährt die Bahn mit eigenem seitlichem Versatz, nicht alle auf derselben Linie
    const pts = versetzt(bahn.pts, -Math.random() * (bahn.versatz ?? VERSATZ_MAX));   // nach rechts, weg von der Gegenbahn
    const { p, dir, weiter } = aufBahn(pts, fortschritt);
    const start = welt(p[0], p[1]);
    b.anim.place(start.x, start.z, Math.atan2(dir[1], dir[0]));   // Plan y nach Norden = Welt -z
    b.anim.speed = b.v;
    boote.add(b);
    b.anim.sailTo(weiter.map(([x, y]) => welt(x, y)), { sails: b.anim.info.kind === 'sail', stop: false })
      .then(() => { if (boote.has(b)) entferne(b); });
    return true;
  }

  // Ist der Anfang der Bahn frei (kein anderes vorbeifahrendes Boot näher als 60 m plus seine Länge)?
  function bahnFrei(bahn, fortschritt) {
    const [px, py] = aufBahn(bahn.pts, fortschritt).p;
    const w = welt(px, py);
    for (const b of boote) if (b.bahn === bahn && Math.hypot(b.anim.x - w.x, b.anim.z - w.z) < 60 + b.anim.info.length) return false;
    return true;
  }

  // --- Ausweichen: Boot vor dem Bug? Dann anhalten, bis es weg ist (höchstens 45 s).
  // so lange darf ein Vorbeifahrer vor dem Hafen stillstehen (Spielsekunden)
  const STEHT_MAX = 40;

  function vorDemBug(b) {
    const a = b.anim;
    const ch = Math.cos(a.heading), sh = Math.sin(a.heading);
    for (const o of game.boatAnim?.boats ?? []) {
      if (o === a) continue;
      const dx = o.x - a.x, dz = o.z - a.z;
      const vor = dx * ch - dz * sh;                       // Bug: (cos h, -sin h)
      const quer = Math.abs(dx * sh + dz * ch);
      const laenge = (a.info.length + o.info.length) / 2;
      const breite = (a.info.beam + o.info.beam) / 2 + 3;
      // Bremsweg wächst mit Tempo und Größe: große Schiffe brauchen länger zum Aufstoppen
      if (vor > 0 && vor < laenge + 6 + a.speed * (4 + a.info.length / 25) && quer < breite) return true;
    }
    return false;
  }

  function aufraeumen() {
    for (const b of [...boote]) entferne(b);
  }

  function aufbauen() {
    aufraeumen();
    stufeAktiv = stufe();
    const nSee = ANZAHL.see[stufeAktiv] ?? 0;
    for (let i = 0; i < nSee; i++) seeBoot(i);
    if (uferFrei()) uferBoot();
    // Beim Start schon ein paar Boote unterwegs, verteilt auf der Bahn
    const nMeer = Math.min(3, ANZAHL.meer[stufeAktiv] ?? 3);
    for (let i = 0; i < nMeer; i++) meerBoot(0.15 + 0.7 * Math.random());
    naechstes = 6 + Math.random() * 10;
  }

  // Kommt der Sturm, verschwinden Großschiffe, die gerade vorbeifahren, sobald sie niemand sieht
  // (wer schon im Bild ist, fährt zu Ende vorbei)
  function sturmRaeumen() {
    if (!sturm()) return;
    for (const b of [...boote]) {
      if (b.typ === 'meer' && /^XXL/.test(b.modell) && !game.boatAnim?.imBild?.(b.anim.x, b.anim.z, b.anim.info.length)) entferne(b);
    }
  }
  let sturmPruefen = 0;

  game.onTick((dt) => {
    if (!dt) return;
    laufzeit += dt;
    if (stufe() !== stufeAktiv) aufbauen();
    sturmPruefen -= dt;
    if (sturmPruefen <= 0) { sturmPruefen = 2; sturmRaeumen(); }
    // Wer ein Boot des Hafens aufhaelt (Gast oder Dauerlieger steht seit Sekunden hinter ihm), macht
    // sofort Platz: hinter einem stehenden Vorbeifahrer staute sich sonst die ganze Anfahrt von See
    const haeltAuf = new Set();
    for (const o of game.boatAnim?.boats ?? []) if (o.hinderer && (o.blockedFor ?? 0) > 3 && o.state !== 'sailing') haeltAuf.add(o.hinderer);
    for (const b of boote) {
      if (haeltAuf.has(b.anim) && !(b.anim.ghost > 0)) { b.anim.ghost = 8; b.wartet = 45; b.treibtBis = b.treibtBis ? laufzeit : 0; }
      if (b.pauseBis && laufzeit >= b.pauseBis) { b.pauseBis = 0; pendeln(b, b.richtung); }
      if (b.treibtBis) {
        if (laufzeit < b.treibtBis) { b.anim.cfg.cruise = 0; continue; }
        b.treibtBis = 0; weiterRunde(b);
      }
      const halt = b.wartet < 45 && vorDemBug(b);
      b.wartet = halt ? b.wartet + dt : Math.max(0, b.wartet - dt * 0.5);
      b.anim.cfg.cruise = halt ? 0 : b.v;
      // Vorbeifahrer duerfen den Hafenverkehr nie dauerhaft sperren: Steht einer lange (zwei haben sich
      // verkeilt, oder er steckt in der Schlange vor der Einfahrt), verschwindet er, wenn ihn niemand
      // sieht, sonst faehrt er einmal durch. Vorher stand die ganze Abendschlange tagelang dahinter.
      if (b.typ === 'meer') {
        b.steht = b.anim.speed < 0.1 ? (b.steht ?? 0) + dt : 0;
        if (b.steht > STEHT_MAX) {
          b.steht = 0;
          if (!game.boatAnim.imBild?.(b.anim.x, b.anim.z, b.anim.info.length)) { entferne(b); continue; }
          b.anim.ghost = 8;
          b.wartet = 45;
        }
      }
    }
    naechstes -= dt;
    if (naechstes <= 0) {
      const meer = [...boote].filter((b) => b.typ === 'meer').length;
      if (meer < (ANZAHL.meer[stufeAktiv] ?? 3)) meerBoot(0);
      naechstes = 8 + Math.random() * 14;
    }
  });

  game.verkehr = {
    get boote() { return [...boote].map((b) => ({ typ: b.typ, id: b.anim.model.name, x: b.anim.x, z: b.anim.z, speed: b.anim.speed })); },
    get stufe() { return stufeAktiv; },
    bahnen: (s) => ({ see: seeRunde(s), meer: seeBahnen(s) }),
  };
}

