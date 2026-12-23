// W2-37 Kreuzen gegen den Wind (docs/segeln.md): Schläge, Wende, Polare, Reffen, Ausweichregeln unter Segeln.
// Ohne Three: render/segeln.js und render/kreuzen.js mit festen Kursen, dazu ein Boot, das auf einer geraden
// Bahn genau gegen den Wind kreuzt (gleiche Rechnung wie PathTask in render/boat-anim.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  wrap, KREUZ_GRAD, KREUZEN_UNTER_GRAD, SETZEN_GRAD, GEGENWIND_GRAD, FLAUTE_UNTER, REFF_HOEHE, mussKreuzen, schlagKurs,
  bugSeite, polare, segelHoehe, kraengungsGrenze, kreuzPunkte, kursNach, segelVorrang, SegelRegel, zuHochAmWind,
} from '../web/js/render/segeln.js';
import { Kreuzen, kreuzBreite, kreuzEnde, WENDE_PAUSE_S, KREUZ_PAUSE_S } from '../web/js/render/kreuzen.js';

const G = Math.PI / 180;

test('Schlagkurs liegt über der Setzgrenze, Kreuzen beginnt unterhalb', () => {
  assert.ok(KREUZ_GRAD > SETZEN_GRAD && KREUZ_GRAD > GEGENWIND_GRAD, 'auf einem Schlag stehen die Segel');
  assert.ok(KREUZEN_UNTER_GRAD < KREUZ_GRAD);
  const W = 30 * G;
  for (const s of [1, -1]) {
    const k = schlagKurs(W, s);
    assert.ok(Math.abs(Math.abs(wrap(W - k)) - KREUZ_GRAD * G) < 1e-9);
    assert.equal(zuHochAmWind(W - k, true), false);
    assert.equal(bugSeite(W, k), s, 'Steuerbordbug +1, Backbordbug -1');
  }
  assert.equal(mussKreuzen(W, W), true, 'genau gegen den Wind');
  assert.equal(mussKreuzen(W, W + 30 * G), true);
  assert.equal(mussKreuzen(W, W + 60 * G), false, 'anliegbar');
  assert.equal(mussKreuzen(W, W + Math.PI), false, 'vor dem Wind');
});

test('Polare: am Wind 0,7, halber Wind 1,0, raum 0,9, vor dem Wind 0,75; Flaute langsam', () => {
  assert.ok(Math.abs(polare(KREUZ_GRAD * G) - 0.7) < 1e-9);
  assert.ok(Math.abs(polare(90 * G) - 1) < 1e-9);
  assert.ok(Math.abs(polare(-135 * G) - 0.9) < 1e-9);
  assert.ok(Math.abs(polare(Math.PI) - 0.75) < 1e-9);
  assert.ok(polare(0) < polare(KREUZ_GRAD * G), 'im Wind (Wende) am langsamsten');
  assert.ok(polare(90 * G, 0.05) < 0.7 && polare(90 * G, 0.05) > 0.4, 'Flaute');
  assert.equal(polare(90 * G, FLAUTE_UNTER), 1);
});

test('Reffen ab Starkwind, Krängung begrenzt', () => {
  assert.equal(segelHoehe(0.3), 1);
  assert.equal(segelHoehe(0.55), REFF_HOEHE);
  assert.equal(segelHoehe(1), REFF_HOEHE);
  assert.ok(REFF_HOEHE > 0.5 && REFF_HOEHE < 0.8);
  assert.equal(kraengungsGrenze(0.4), 1);
  assert.ok(kraengungsGrenze(1) * 1 <= 0.72 + 1e-9, 'Sturm legt nicht weiter über als 0,72 Wind');
  assert.ok(kraengungsGrenze(0.6) * 0.6 <= 0.72 + 1e-9);
});

test('Segelregel: wer kreuzt, behält die Segel auch in der Wende; Flaute unter Motor', () => {
  const r = new SegelRegel();
  r.schritt(0.1, { auto: true, rel: 90 * G, draussen: true });
  assert.equal(r.erlaubt, true);
  // 6 s Wende mit Bug im Wind: Segel bleiben
  for (let i = 0; i < 60; i++) assert.equal(r.schritt(0.1, { auto: true, rel: 5 * G, draussen: true, kreuzt: true }), true);
  // ohne Kreuzen: nach 4 s geborgen (W2-04)
  for (let i = 0; i < 45; i++) r.schritt(0.1, { auto: true, rel: 5 * G, draussen: true });
  assert.equal(r.erlaubt, false);
  const f = new SegelRegel();
  assert.equal(f.schritt(0.1, { auto: true, rel: 90 * G, draussen: true, flaute: true }), false, 'Flaute: Motor');
});

test('Schlagpunkte: 47 Grad zum Wind, abwechselnd, enden am Ziel; anliegbar direkt', () => {
  const W = 0;   // Wind aus +x
  const a = { x: 0, z: 0 }, b = { x: 100, z: 0 };
  const pts = kreuzPunkte(a, b, W, 30, 1);
  assert.ok(pts.length >= 3, JSON.stringify(pts));
  assert.deepEqual(pts[pts.length - 1], { x: 100, z: 0 });
  let p = a, bug = 0;
  for (const q of pts) {
    const k = kursNach(p, q);
    assert.ok(Math.abs(Math.abs(wrap(W - k)) - KREUZ_GRAD * G) < 1e-6, `Schlag ${(wrap(W - k) / G).toFixed(1)} Grad`);
    const s = bugSeite(W, k);
    assert.notEqual(s, bug, 'Bug wechselt bei jeder Wende');
    bug = s;
    assert.ok(Math.hypot(q.x - p.x, q.z - p.z) <= 30 * 1.6, 'Schlaglänge');
    p = q;
  }
  assert.equal(bugSeite(W, kursNach(a, pts[0])), 1, 'Start auf Steuerbordbug');
  assert.equal(bugSeite(W, kursNach(a, kreuzPunkte(a, b, W, 30, -1)[0])), -1);
  // schräg gegen den Wind (30 Grad): Ziel trotzdem erreicht, alle Schläge 47 Grad
  const c = { x: 80 * Math.cos(30 * G), z: -80 * Math.sin(30 * G) };
  const p2 = kreuzPunkte(a, c, W, 25, -1);
  let v = a;
  for (const q of p2) { assert.ok(Math.abs(Math.abs(wrap(W - kursNach(v, q))) - KREUZ_GRAD * G) < 1e-6); v = q; }
  // anliegbar oder vor dem Wind: nur das Ziel
  assert.deepEqual(kreuzPunkte(a, { x: 0, z: 100 }, W, 30), [{ x: 0, z: 100 }]);
  assert.deepEqual(kreuzPunkte(a, { x: -100, z: 0 }, W, 30), [{ x: -100, z: 0 }]);
});

test('Ausweichregeln: Segel vor Motor, Steuerbordbug vor Backbordbug', () => {
  const W = 0;
  const motor = { segelt: false, kurs: Math.PI / 2 };
  const stb = { segelt: true, kurs: schlagKurs(W, 1) }, bb = { segelt: true, kurs: schlagKurs(W, -1) };
  assert.equal(segelVorrang(stb, motor, W), 1);
  assert.equal(segelVorrang(motor, bb, W), -1);
  assert.equal(segelVorrang(stb, bb, W), 1);
  assert.equal(segelVorrang(bb, stb, W), -1);
  assert.equal(segelVorrang(stb, stb, W), 0, 'gleicher Bug: andere Regel');
  assert.equal(segelVorrang(motor, motor, W), 0);
});

// Ein Boot auf gerader Bahn genau gegen den Wind, wie PathTask.step: Fortschritt entlang, Versatz quer
function fahre({ wind = 0, bahn = 0, laenge = 10, sek = 240, frei = () => true, v = 2.24, turn = 0.75 }) {
  const kz = new Kreuzen(kreuzBreite(laenge));
  let s = 0, kurs = bahn, maxQ = 0, imWind = 0, wenden = 0, unterSetzen = 0;
  const dt = 0.05;
  for (let t = 0; t < sek; t += dt) {
    if (kz.schritt(dt, { jetzt: t, darf: true, windVon: wind, bahnKurs: bahn, kurs, frei }) === 'wende') wenden++;
    const soll = kz.sollKurs(wind, bahn);
    const wende = kz.kreuzt && kz.seitWende < WENDE_PAUSE_S;
    const d = wrap(soll - kurs), max = turn * (wende ? 1.3 : 3) * dt;
    kurs = wrap(kurs + Math.max(-max, Math.min(max, d)));
    const m = kz.bewegen(v * dt, kurs, bahn);
    s += m.entlang; kz.q += m.dq;
    maxQ = Math.max(maxQ, Math.abs(kz.q));
    const rel = Math.abs(wrap(wind - kurs)) / G;
    if (rel < SETZEN_GRAD) { imWind += dt; if (!wende) unterSetzen += dt; }
  }
  return { s, maxQ, imWind, wenden, kzWenden: kz.wenden, unterSetzen, kz };
}

test('Boot kreuzt gegen den Wind: kommt voran, bleibt im Feld, wendet regelmäßig, steht kaum im Wind', () => {
  const r = fahre({});
  const A = kreuzBreite(10);
  assert.ok(r.maxQ <= A + 3, `Versatz ${r.maxQ.toFixed(1)} bei Breite ${A}`);
  assert.ok(r.wenden >= 4 && r.wenden <= 25 && r.wenden === r.kzWenden, `Wenden ${r.wenden}`);
  // Fortschritt gegen den Wind: rund cos(47 Grad) der Fahrt, abzüglich Wenden
  const ideal = 2.24 * 240 * Math.cos(KREUZ_GRAD * G);
  assert.ok(r.s > ideal * 0.75 && r.s <= ideal * 1.02, `Weg ${r.s.toFixed(0)} von ${ideal.toFixed(0)}`);
  assert.ok(r.unterSetzen === 0, `außerhalb der Wende zu hoch am Wind: ${r.unterSetzen.toFixed(1)} s`);
  assert.ok(r.imWind < r.wenden * 3, `Zeit im Wind ${r.imWind.toFixed(1)} s für ${r.wenden} Wenden`);
});

test('Kreuzfeld an einer Seite zu: Wende vor dem Ufer; beide Seiten zu: Pause unter Motor', () => {
  // Backbordbug voraus nie frei: das Boot wendet sofort zurück und bleibt auf Steuerbordbug
  const r = fahre({ frei: (seite) => seite > 0, sek: 60 });
  assert.ok(r.kz.wenden >= 1);
  const zu = new Kreuzen(20);
  let pause = null;
  for (let t = 0; t < 30; t += 0.1) {
    zu.schritt(0.1, { jetzt: t, darf: true, windVon: 0, bahnKurs: 0, kurs: 0, frei: () => false });
    if (!zu.kreuzt && pause === null && t > 0.2) pause = t;
  }
  assert.ok(pause !== null && pause < 15, `Pause nach ${pause}`);
  assert.ok(zu.pauseBis > 20 && zu.pauseBis <= 15 + KREUZ_PAUSE_S);
});

test('Zurück auf die Bahn ohne Überschießen; Ende und Breite nach Bootslänge', () => {
  const kz = new Kreuzen(20);
  kz.q = 6;
  const k = kz.sollKurs(0, Math.PI / 2);
  const m = kz.bewegen(1, k, Math.PI / 2);
  assert.ok(m.dq < 0 && m.entlang > 0.85);
  kz.q = 0.03; kz.kreuzt = false;
  assert.equal(kz.aktiv(), false);
  kz.q = 0.2;
  const m2 = kz.bewegen(5, wrap(Math.PI / 2 + 0.45), Math.PI / 2);
  assert.ok(Math.abs(0.2 + m2.dq) < 1e-9, 'endet genau auf der Bahn');
  assert.ok(kreuzBreite(4) < kreuzBreite(14) && kreuzBreite(100) <= 32 && kreuzBreite(1) >= 12);
  assert.ok(kreuzEnde(10) > 2 * kreuzBreite(10));
  // Wende erst nach der Pause, nicht dauernd
  const p = new Kreuzen(1);
  let w = 0;
  for (let t = 0; t < 10; t += 0.1) if (p.schritt(0.1, { jetzt: t, darf: true, windVon: 0, bahnKurs: 0, kurs: 0, frei: () => true }) === 'wende') { w++; p.q = 5 * -Math.sign(Math.sin(schlagKurs(0, p.seite))); }
  assert.ok(w <= Math.ceil(10 / WENDE_PAUSE_S), `Wenden ${w}`);
});

test('Einbau: boat-anim.js kreuzt im PathTask, Runden, Ausweichregeln; toerns und Jugendtraining nutzen die Schläge', () => {
  const anim = readFileSync(new URL('../web/js/render/boat-anim.js', import.meta.url), 'utf8');
  assert.match(anim, /from '\.\/kreuzen\.js'/);
  assert.match(anim, /new Kreuzen\(/);
  assert.match(anim, /darfKreuzen\(t, rest\)/);
  assert.match(anim, /if \(this\.zeitraffer\) return false/, 'außerhalb des Bildes nicht kreuzen');
  assert.match(anim, /segelVorrang\(/);
  assert.match(anim, /this\.aufSee\(\) && o\.aufSee\(\)/, 'Ausweichregeln nur draußen');
  assert.match(anim, /hk\.pause\(/, 'kreuzt nicht, wenn es andere aufhält');
  assert.match(anim, /runde: opts\.runde/);
  assert.match(anim, /polare\(rel, b\.mgr\.wind\.strength\)/);
  assert.match(anim, /segelHoehe\(this\.mgr\.wind\.strength/);
  const toerns = readFileSync(new URL('../web/js/render/bootsansicht/toerns.js', import.meta.url), 'utf8');
  assert.match(toerns, /kreuzPunkte\(/);
  assert.match(toerns, /runde: segel/);
  const jugend = readFileSync(new URL('../web/js/render/jugend-bild.js', import.meta.url), 'utf8');
  assert.match(jugend, /kreuzPunkte\(c, a, von/);
});
