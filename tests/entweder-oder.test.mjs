// Entweder-oder-Ausbauten ab Stufe 7 (Roadmap P93, docs/spielidee.md Abschnitt 4, docs/entweder-oder.md):
// je Stufe eine Wahl, Wechsel nur im Winter für die Hälfte. Aufruf: node --test tests/entweder-oder.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SERVICE_BY_ID, WAHLPLAETZE } from '../web/js/data/services.js';
import { ECONOMY } from '../web/js/data/economy.js';
import { erstelleRegeln, neuerZustand } from '../web/js/services/rules.js';
import { werftModell, faehrplan, AUFTRITTE } from '../web/js/data/besuchswege.js';
import { SERVICES_V1 } from '../web/js/data/hafencode.js';

const R = erstelleRegeln();
const S = (stufe, extra = {}) => ({ stufe, ruf: 5, tag: 10, ...extra });
const boote = (n, klasse = 'L') => Array.from({ length: n }, (_, i) => ({ id: i + 1, klasse, antrieb: i % 2 ? 'motor' : 'segel' }));
const P93 = { promenadenplatz: 7, faehrplatz: 8, liftplatz: 9 };

test('Daten: je Stufe 7, 8, 9 ein Wahlplatz mit Wintersperre und halbem Umbaupreis', () => {
  for (const [id, stufe] of Object.entries(P93)) {
    const w = WAHLPLAETZE.find((x) => x.id === id);
    assert.ok(w, id);
    assert.equal(w.winter, true);
    assert.equal(w.umbauAnteil, 0.5);
    assert.match(w.text, /Winter/);
    for (const o of w.optionen) {
      const s = SERVICE_BY_ID[o.id];
      assert.ok(s?.stufen[o.stufe - 1], `${id}: ${o.id} Stufe ${o.stufe}`);
      assert.equal(ECONOMY.services[o.id].stufen[o.stufe - 1].abStufe ?? ECONOMY.services[o.id].abStufe, stufe, `${o.id} gehört zu Stufe ${stufe}`);
      assert.ok(SERVICES_V1.includes(o.id), `${o.id} im Hafencode`);
    }
  }
  // Die Alternativen kosten etwa so viel wie das, was sie ersetzen (keine billige Abkürzung)
  const preis = (id, st) => ECONOMY.services[id].stufen[st - 1].kosten;
  assert.equal(preis('hafenbad', 1), preis('laeden', 2));
  assert.equal(preis('ausflugsfahrten', 1), preis('faehre', 4));
  assert.equal(preis('traditionswerft', 1), preis('werft', 4));
});

test('Erste Wahl: ohne Wintersperre zum vollen Preis; die andere Option ist dann nur im Winter zu haben', () => {
  const z = neuerZustand();
  assert.ok(R.bauen(z, 'laeden', S(7)).ok);
  // Hafenbad als erste Wahl des Platzes: Markthalle ist nicht gebaut, kein Umbau
  const p = R.pruefe(z, 'hafenbad', S(7));
  assert.equal(p.ok, true);
  assert.equal(p.umbau, undefined);
  assert.equal(p.kosten, 20000);   // W2-25: wie der Ausbau der Ladenzeile zur Markthalle
  R.bauen(z, 'hafenbad', S(7));
  // Markthalle im Sommer: gesperrt
  const q = R.pruefe(z, 'laeden', S(7));
  assert.equal(q.ok, false);
  assert.deepEqual(q.fehlt, ['Wechsel erst im Winter']);
  assert.equal(q.umbau.id, 'hafenbad');
  assert.equal(q.kosten, 10000, 'Umbau kostet die Hälfte');
  assert.equal(R.bauen(z, 'laeden', S(7)).ok, false);
  assert.equal(z.gebaut.laeden, 1);
  // Im Winter: Umbau für die Hälfte, das Hafenbad weicht
  const r = R.bauen(z, 'laeden', S(7, { winter: true }));
  assert.equal(r.ok, true);
  assert.equal(r.kosten, 10000);
  assert.equal(z.gebaut.laeden, 2);
  assert.equal(z.gebaut.hafenbad, undefined);
  assert.equal(z.bezahlt.laeden, 14000 + 10000);
  // Kreativmodus (immer): jederzeit
  assert.equal(R.pruefe(z, 'hafenbad', S(7, { immer: true })).ok, true);
  // Geld reicht für den halben Preis
  assert.equal(R.pruefe(z, 'hafenbad', S(7, { winter: true, geld: 10000 })).ok, true);
  assert.equal(R.pruefe(z, 'hafenbad', S(7, { winter: true, geld: 9999 })).geldFehlt, true);
});

test('Alte Wahlplätze bis Stufe 6 bleiben ohne Wintersperre', () => {
  const z = neuerZustand();
  R.bauen(z, 'hafencafe', S(6));
  const p = R.pruefe(z, 'eisdiele', S(6));
  assert.equal(p.ok, true);
  assert.equal(p.kosten, ECONOMY.services.eisdiele.stufen[0].kosten);
});

test('Stufe 8: Ausflugsfahrten statt Autodeck, vierte Tour zählt als Fährabfahrt', () => {
  const z = neuerZustand();
  for (let i = 0; i < 3; i++) assert.ok(R.bauen(z, 'faehre', S(8)).ok, `Fähre ${i + 1}`);
  assert.ok(R.bauen(z, 'ausflugsfahrten', S(8)).ok);
  assert.equal(R.pruefe(z, 'faehre', S(8)).umbau?.id, 'ausflugsfahrten', 'Autodeck wäre der Wechsel');
  const t = R.tagesabschluss(z, { tag: 20, wetter: 'sonne', boote: boote(30) }, () => 0.5);
  const abfahrten = t.besuche.filter((b) => b.art === 'faehre').reduce((a, b) => a + (b.fahrten ?? 1), 0);
  assert.equal(abfahrten, 4, 'drei Inselfähren und eine Ausflugsfahrt');
  assert.ok(t.besuche.some((b) => b.id === 'ausflugsfahrten' && b.gaeste > 0));
  // Fahrplan mit vier Abfahrten: liegen nacheinander, jede lang genug für Hin- und Rückweg
  const plan = faehrplan(4);
  assert.equal(plan.length, 4);
  const D = AUFTRITTE.faehre.fahrt;
  plan.forEach(([ab, an], i) => {
    assert.ok(an - ab >= 2 * D, `Tour ${i + 1} zu kurz`);
    if (i) assert.ok(ab > plan[i - 1][1], `Tour ${i + 1} überlappt`);
  });
  assert.ok(plan.at(-1)[1] < 0.95, 'vor dem Abend zurück');
  // Ohne Sommerfahrplan geht es nicht
  const y = neuerZustand();
  R.bauen(y, 'faehre', S(8));
  assert.match(R.pruefe(y, 'ausflugsfahrten', S(8)).fehlt.join(), /Sommerfahrplan/);
});

test('Stufe 9: Traditionswerft statt Refit, der Lift hebt nur Traditionssegler', () => {
  const z = neuerZustand();
  for (let i = 0; i < 3; i++) assert.ok(R.bauen(z, 'werft', S(9)).ok);
  assert.ok(R.bauen(z, 'traditionswerft', S(9)).ok);
  assert.equal(R.pruefe(z, 'werft', S(9)).umbau?.id, 'traditionswerft');
  for (let tag = 0; tag < 20; tag++) {
    assert.match(werftModell(tag, 3, { trad: true }), /^XL1-/, 'nur Traditionssegler');
  }
  assert.ok(Array.from({ length: 20 }, (_, t) => werftModell(t, 4)).some((m) => m.startsWith('XL2-')), 'Refit: auch Großyachten');
  // Ruf: die Traditionswerft bringt mehr als der Refit
  assert.ok(ECONOMY.services.traditionswerft.stufen[0].wirkung.ruf > ECONOMY.services.werft.stufen[3].wirkung.ruf);
});

test('Charakter der Wahl: Markthalle wetterfest, Hafenbad an Sonnentagen stärker', () => {
  const tag = (wetter, t) => ({ tag: t, wetter, boote: boote(100) });   // voller Hafen der Stufe 7
  const mit = (fn) => { const z = neuerZustand(); R.bauen(z, 'laeden', S(7)); fn(z); return z; };
  const halle = mit((z) => R.bauen(z, 'laeden', S(7)));
  const bad = mit((z) => R.bauen(z, 'hafenbad', S(7)));
  const summe = (z, w) => R.tagesabschluss(z, tag(w, 30), () => 0.5).summe;
  assert.ok(summe(bad, 'sonne') > summe(halle, 'sonne'), `Sonne: Bad ${summe(bad, 'sonne')}, Halle ${summe(halle, 'sonne')}`);
  assert.ok(summe(halle, 'regen') > summe(bad, 'regen'), `Regen: Halle ${summe(halle, 'regen')}, Bad ${summe(bad, 'regen')}`);
  // Über eine Saison mit rund einem Drittel Regentagen liegen beide nah beieinander (höchstens 35 % Abstand)
  const saison = (z) => 11 * summe(z, 'sonne') + 5 * summe(z, 'regen');
  const a = saison(halle), b = saison(bad);
  assert.ok(Math.abs(a - b) / Math.max(a, b) < 0.35, `Saison: Halle ${a}, Bad ${b}`);
  assert.ok(R.effekte(bad).ruf > R.effekte(halle).ruf, 'das Bad bringt mehr Ruf');
});
