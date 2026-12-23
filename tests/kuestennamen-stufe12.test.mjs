// Kartenprüfung 29.11.2026: Stufe 1 und 2 heißen an der Ostsee nur hinter einer Nehrung "am See".
import test from 'node:test';
import assert from 'node:assert/strict';
import { formSetzen, engpassArt, FORMEN } from '../web/js/render/landschaft/formen.js';
import { stufenName, ausbauName, gewaesserIm, kuesteNr, setzeRevier } from '../web/js/data/kuestennamen.js';
import { ECONOMY } from '../web/js/data/economy.js';
import { RULES } from '../web/js/data/rules.js';
import { haefen } from '../web/js/geschichten/regeln.js';
import { HAEFEN } from '../web/js/data/geschichten.js';

const stufe1 = ECONOMY.stufen.find((s) => s.stufe === 1);

test('Nehrung mit Durchstich: am See wie bisher', () => {
  formSetzen(1, 1);
  assert.equal(engpassArt(), 'durchstich');
  assert.equal(stufenName(1), 'Bootssteg am See');
  assert.equal(stufenName(2), 'Dorfhafen am See');
  assert.equal(ausbauName(stufe1), 'Dorfhafen am See');
  assert.equal(gewaesserIm(), 'im See');
  assert.equal(haefen({ stage: 1, region: 'ostsee' }), HAEFEN.see);
});

test('Watt, Förde, Strandhaken: kein See', () => {
  const erwartet = { 7: 'am Priel', 8: 'an der Förde', 9: 'hinter dem Haken' };
  for (const [nr, wo] of Object.entries(erwartet)) for (const seed of [1, 2, 3]) {
    formSetzen(Number(nr), seed);
    assert.equal(kuesteNr(), Number(nr));
    assert.equal(engpassArt(), 'einfahrt', `Küste ${nr} Seed ${seed}`);
    assert.equal(stufenName(1), `Bootssteg ${wo}`);
    assert.equal(stufenName(2), `Dorfhafen ${wo}`);
    assert.equal(ausbauName(stufe1), `Dorfhafen ${wo}`);
    assert.equal(RULES.stageGoals[1].name, `Dorfhafen ${wo}`);
    assert.notEqual(gewaesserIm(), 'im See');
    assert.equal(haefen({ stage: 2, region: 'ostsee' }), HAEFEN.kueste);
  }
  formSetzen(1, 1);
});

test('Keine Küste ohne See heißt am See', () => {
  for (const f of FORMEN) for (const seed of [1, 2, 3, 4]) {
    formSetzen(f.nr, seed);
    if (engpassArt() === 'durchstich') continue;
    for (const n of [1, 2]) assert.doesNotMatch(stufenName(n), /am See/, `Küste ${f.nr} Seed ${seed} Stufe ${n}`);
  }
  formSetzen(1, 1);
});

test('Nordsee bleibt am Priel, Ziele an der Küste', () => {
  formSetzen(1, 1);
  setzeRevier('nordsee');
  assert.equal(stufenName(1), 'Bootssteg am Priel');
  assert.equal(haefen({ stage: 1, region: 'nordsee' }), HAEFEN.kueste);
  setzeRevier('ostsee');
});

test('Ziele an der Küste: gleich viele wie am See', () => {
  assert.equal(HAEFEN.kueste.nach.length, HAEFEN.see.nach.length);
});

test('Shilshole Bay: Einfahrt im Wellenbrecher statt Durchstich', () => {
  formSetzen(13, 1);
  assert.equal(stufenName(1), 'Bootssteg am Wellenbrecher');
  assert.equal(stufenName(3), 'Hafen hinter dem Wellenbrecher');
  assert.equal(ausbauName(ECONOMY.stufen.find((s) => s.stufe === 2)), 'Einfahrt im Wellenbrecher');
  assert.equal(RULES.stageGoals[2].name, 'Einfahrt im Wellenbrecher');
  formSetzen(1, 1);
});
