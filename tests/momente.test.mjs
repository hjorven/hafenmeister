// P104 Momente feiern und teilen (docs/momente.md): Regeln ohne Browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  momenteState, belegung, istVoll, vollFeiern, stirnplatzMoment, paeckchenAnzahl, serieKette, merkeMoment,
  VOLL_MIN, VOLL_PAUSE, STIRN_BELEGT, ARTEN, MOMENT_TEXTE, CHRONIK_MAX,
  rahmenAus, bildStufen, ausschnittAus, bildWahl, BILD_ARTEN, AUSSCHNITT_MIN,
} from '../web/js/features/momente-regeln.js';
import { videoTyp, videoMass, rafferBild, RAFFER_BILDER, RAFFER_S, RAFFER_FPS } from '../web/js/ui/clip.js';
import { pickModel } from '../web/js/sim.js';
import { RULES } from '../web/js/data/rules.js';

const state = (day = 1, stage = 3) => ({ day, stage, modules: {} });

test('Belegung zählt nur Gastplätze: Bojen, Ankerfeld, Bojenfeld und fest vergebene nicht', () => {
  const z = { A01: 'belegt', A02: 'frei', A03: 'ausflug', R01: 'reserviert', X01: 'aus', boje1: 'frei', anker2: 'frei', BF3: 'frei' };
  assert.deepEqual(belegung(z), { frei: 1, belegt: 2, plaetze: 3 });
  assert.deepEqual(belegung(z, 'A02'), { frei: 0, belegt: 2, plaetze: 2 });
});

test('Voll: keine freie Box und mindestens VOLL_MIN Plätze', () => {
  assert.equal(istVoll({ A01: 'belegt', A02: 'belegt', A03: 'ausflug', boje1: 'frei' }), true);
  assert.equal(istVoll({ A01: 'belegt', A02: 'frei', A03: 'belegt' }), false);
  assert.equal(istVoll({ A01: 'belegt', A02: 'belegt' }), VOLL_MIN <= 2);
  assert.equal(istVoll({}), false);
});

test('Voll wird beim ersten Mal je Stufe gefeiert, danach höchstens alle VOLL_PAUSE Tage, einmal am Tag', () => {
  const s = state(5, 3);
  const m = momenteState(s);
  assert.equal(vollFeiern(m, 5, 3), true);
  assert.ok(merkeMoment(m, 'voll', { plaetze: 12 }, 5, 3));
  assert.equal(vollFeiern(m, 5, 3), false, 'heute schon');
  assert.equal(merkeMoment(m, 'voll', { plaetze: 12 }, 5, 3), null, 'nie zweimal am Tag');
  s.day = 6; momenteState(s);
  assert.equal(vollFeiern(m, 6, 3), false, 'Pause');
  s.day = 5 + VOLL_PAUSE; momenteState(s);
  assert.equal(vollFeiern(m, s.day, 3), true, 'nach der Pause wieder');
  // neue Stufe: sofort, auch innerhalb der Pause
  s.day = 6; s.stage = 4; momenteState(s);
  m.heute = [];
  assert.equal(vollFeiern(m, 6, 4), true);
});

test('Stirnplatz: nur von Hand, nur große Schiffe oder Besucher, nur Stirn/Kai, nur wenn der Hafen schon voll ist', () => {
  const voll = { S1: 'belegt', A01: 'belegt', A02: 'belegt', A03: 'belegt', A04: 'belegt', A05: 'frei' };
  const ok = { hand: true, boot: { size: 'XL' }, berth: { kind: 'stirn' }, zustaende: voll, berthId: 'S1' };
  assert.ok(4 / 5 >= STIRN_BELEGT);
  assert.equal(stirnplatzMoment(ok), true);
  assert.equal(stirnplatzMoment({ ...ok, hand: false }), false, 'Büro oder Boot selbst');
  assert.equal(stirnplatzMoment({ ...ok, boot: { size: 'M' } }), false, 'kleines Boot');
  assert.equal(stirnplatzMoment({ ...ok, boot: { size: 'M', besucher: 'weltumsegler' } }), true, 'Besucher zählt');
  assert.equal(stirnplatzMoment({ ...ok, boot: { size: 'XL', stationed: true } }), false, 'fest stationiert');
  assert.equal(stirnplatzMoment({ ...ok, berth: { kind: 'box' } }), false, 'Box ist kein Stirnplatz');
  assert.equal(stirnplatzMoment({ ...ok, berth: { kind: 'kai' } }), true, 'Kai zählt wie Stirnplatz');
  assert.equal(stirnplatzMoment({ ...ok, zustaende: { S1: 'belegt', A01: 'belegt', A02: 'frei', A03: 'frei' } }), false, 'Hafen halb leer');
});

test('Päckchen: nur Boote außen im Päckchen, die liegen', () => {
  const s = { boats: { 1: { status: 'moored', paeckchen: 'A01' }, 2: { status: 'moored', paeckchenInnen: true }, 3: { status: 'leaving', paeckchen: 'A02' }, 4: { status: 'moored', paeckchen: 'A03' } } };
  assert.equal(paeckchenAnzahl(s), 2);
  assert.equal(paeckchenAnzahl(null), 0);
});

test('Serie über mehrere Akkorde: ab dem zweiten Akkord in Folge, ein Fehlgriff fängt neu an', () => {
  const m = momenteState(state());
  assert.equal(serieKette(m, { art: 'akkord' }), null);
  assert.equal(serieKette(m, { art: 'serie', schritt: 1 }), null);
  assert.equal(serieKette(m, { art: 'akkord' }), 6);
  assert.equal(serieKette(m, { art: 'akkord' }), 9);
  assert.equal(serieKette(m, { art: 'serie', schritt: 0 }), null);
  assert.equal(m.kette, 0);
  assert.equal(serieKette(m, { art: 'akkord' }), null);
  // Serie darf mehrmals am Tag (jede längere Kette ist neu), die anderen Arten nicht
  assert.ok(merkeMoment(m, 'serie', { anzahl: 6 }, 1, 3));
  assert.ok(merkeMoment(m, 'serie', { anzahl: 9 }, 1, 3));
  assert.equal(m.anzahl.serie, 2);
});

test('Texte für jede Art, Liste begrenzt, kaputter Spielstand wird repariert', () => {
  for (const a of ARTEN) {
    const d = { plaetze: 12, name: 'Klassische Motoryacht', anzahl: 6 };
    assert.ok(MOMENT_TEXTE[a].titel(d).length > 3 && MOMENT_TEXTE[a].titel(d).length <= 28, `${a}: Band kurz genug`);
    assert.ok(MOMENT_TEXTE[a].chronik(d).length > 10, a);
  }
  const s = state(1);
  s.modules.momente = { heute: 'x', liste: 5, anzahl: null, kette: -3, vollStufen: {} };
  const m = momenteState(s);
  assert.deepEqual([m.heute, m.liste, m.anzahl, m.kette, m.vollStufen], [[], [], {}, 0, []]);
  for (let i = 0; i < CHRONIK_MAX + 10; i++) merkeMoment(m, 'serie', { anzahl: 6 }, 1, 1);
  assert.equal(m.liste.length, CHRONIK_MAX);
  assert.equal(merkeMoment(m, 'gibtsnicht', {}, 1, 1), null);
});

test('Momente bringen keine neue Meldungsart (Meldungsbudget P94)', () => {
  for (const f of ['../web/js/features/momente.js', '../web/js/ui/clip.js']) {
    const q = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.ok(!/meldungen\??\.(wunsch|anmelden)\(/.test(q), `${f} meldet eine Meldung an`);
  }
});

test('Clip: Videoformat, Maße und Zeitraffer-Bilder', () => {
  assert.equal(videoTyp((t) => t === 'video/webm'), 'video/webm');
  assert.equal(videoTyp((t) => t.startsWith('video/mp4')), 'video/mp4;codecs=avc1', 'iPhone nimmt mp4');
  assert.equal(videoTyp(() => false), null);
  assert.deepEqual(videoMass(2880, 1800, 1920), { w: 1920, h: 1200 });
  assert.deepEqual(videoMass(585, 1266, 1280), { w: 586, h: 1266 });
  assert.deepEqual(videoMass(0, 10, 100), { w: 0, h: 0 });
  const { w, h } = videoMass(1171, 2531, 1280);
  assert.ok(w % 2 === 0 && h % 2 === 0 && h <= 1280);
  assert.equal(RAFFER_BILDER, RAFFER_S * RAFFER_FPS);
  assert.equal(rafferBild(0, 300), 0);
  assert.equal(rafferBild(150, 300), RAFFER_BILDER / 2);
  assert.equal(rafferBild(299.99, 300), RAFFER_BILDER - 1);
  assert.equal(rafferBild(500, 300), RAFFER_BILDER - 1, 'nach dem Abend nicht über das Ende');
  assert.equal(rafferBild(-1, 300), 0);
});

test('V80: ab Ruf 4,5 kommen seltene Modelle öfter, sonst bleibt die Wahl wie vorher', () => {
  const r = RULES;
  assert.ok(r.reputationDraw.rareWeight > 1);
  const modelle = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }, { id: 'XL2-4' }];
  const selten = new Set(r.reputationDraw.rare);
  const zaehle = (s, w) => {
    let n = 0;
    for (let i = 0; i < 6000; i++) {
      const st = { rng: (i * 2654435761) >>> 0, seed: i };
      if (pickModel(st, modelle, s, w).id === 'XL2-4') n++;
    }
    return n / 6000;
  };
  const vorher = zaehle(null, 1);
  const nachher = zaehle(selten, r.reputationDraw.rareWeight);
  assert.ok(Math.abs(vorher - 0.2) < 0.03, `ohne Ruf 1 von 5 (${vorher})`);
  assert.ok(Math.abs(nachher - r.reputationDraw.rareWeight / (4 + r.reputationDraw.rareWeight)) < 0.03, `mit Ruf öfter (${nachher})`);
  // Ohne seltenes Modell in der Liste: dasselbe wie randomPick, derselbe Zufall
  const ohne = [{ id: 'a' }, { id: 'b' }];
  const s1 = { rng: 42, seed: 1 }, s2 = { rng: 42, seed: 1 };
  assert.equal(pickModel(s1, ohne, selten, 2).id, pickModel(s2, ohne, null, 1).id);
  assert.deepEqual(s1, s2);
});

// W2-27: Vorher-Nachher aus fester Sicht, Ausschnitt um die neuen Plätze, passendes Bild wählen
test('Vorher-Nachher: Rahmen, Stufen je Bild, Ausschnitt und Bildwahl', () => {
  assert.equal(rahmenAus([]), null);
  const r = rahmenAus([{ x: 0, z: 0 }, { x: 100, z: -40 }]);
  assert.equal(r.x, 50);
  assert.ok(r.w >= 160, 'Plätze plus Ufer drumherum');
  assert.deepEqual(bildStufen('bild', 6, 9), [1, 2]);
  assert.deepEqual(bildStufen('bildWeit', 6, 9), [1, 2, 3, 4, 5, 6]);
  assert.equal(bildStufen('bildSpaet', 6, 9).length, 9);
  // Ein kleiner Bereich: Ausschnitt mindestens AUSSCHNITT_MIN, ganz im Bild, Seitenverhältnis bleibt (ein f)
  const a = ausschnittAus([{ u: 0.9, v: 0.9 }, { u: 0.95, v: 0.92 }]);
  assert.equal(a.f, AUSSCHNITT_MIN);
  assert.ok(a.x >= 0 && a.x + a.f <= 1 && a.y >= 0 && a.y + a.f <= 1, JSON.stringify(a));
  assert.equal(a.drin, 1);
  // Teil außerhalb: drin < 1, Ausschnitt bleibt im Bild
  const b = ausschnittAus([{ u: -0.5, v: 0.5 }, { u: 0.5, v: 0.5 }]);
  assert.ok(b.drin < 1 && b.x >= 0);
  const nah = { art: 'bild', ausschnitt: { drin: 0.5 } };
  const weit = { art: 'bildWeit', ausschnitt: { drin: 1 } };
  assert.equal(bildWahl([nah, weit]).art, 'bildWeit', 'das Neue muss ganz zu sehen sein');
  assert.equal(bildWahl([{ art: 'bild', ausschnitt: { drin: 1 } }, weit]).art, 'bild', 'das engste Bild zuerst');
  assert.equal(bildWahl([nah]).art, 'bild', 'altes Spiel ohne weites Bild: das beste vorhandene');
  assert.equal(bildWahl([]), null);
  assert.deepEqual(BILD_ARTEN, ['bild', 'bildWeit', 'bildSpaet']);
});
