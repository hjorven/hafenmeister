// P90 Verkehrsabnahme (docs/spielidee.md 7.2): gesperrte Küsten bekommen neue Spiele nicht mehr
// (data/kuesten-sperre.js), alte Spielstände und Codes laufen weiter. Dazu die Grenzen-Prüfung
// tools/zeitraffer/grenzen.cjs an ausgedachten Läufen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { KUESTEN_SPERRE, kuesteAngeboten, ohneGesperrte } from '../web/js/data/kuesten-sperre.js';
import { FORMEN, formWaehlen } from '../web/js/render/landschaft/formen.js';
import { wochenWelt } from '../web/js/data/wochenhafen.js';
import { REVIERE } from '../web/js/data/regions.js';

const require = createRequire(import.meta.url);
const { pruefeLauf, GRENZE } = require('../tools/zeitraffer/grenzen.cjs');

/** Sperrt für die Dauer von f die Küsten nrs im Revier und stellt danach den alten Stand her. */
function mitSperre(revier, nrs, f) {
  const alt = { ...KUESTEN_SPERRE[revier] };
  for (const nr of nrs) KUESTEN_SPERRE[revier][nr] = 'Test';
  try { return f(); } finally { KUESTEN_SPERRE[revier] = alt; for (const k of Object.keys(KUESTEN_SPERRE[revier])) if (!(k in alt)) delete KUESTEN_SPERRE[revier][k]; }
}

const speicher = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('Sperrliste nennt nur Küsten, die es im Revier gibt, jede mit Grund', () => {
  for (const [revier, liste] of Object.entries(KUESTEN_SPERRE)) {
    const erlaubt = REVIERE[revier].kuesten ?? FORMEN.map((f) => f.nr);
    for (const [nr, grund] of Object.entries(liste)) {
      assert.ok(erlaubt.includes(Number(nr)), `${revier} ${nr} gibt es nicht`);
      assert.ok(typeof grund === 'string' && grund.length > 10, `${revier} ${nr} ohne Grund`);
    }
    assert.ok(ohneGesperrte(revier, erlaubt).length >= 3, `${revier}: zu wenige Küsten frei`);
  }
});

test('gesperrte Küste fällt aus dem Angebot, die Liste wird nie leer', () => {
  mitSperre('ostsee', [9], () => {
    assert.equal(kuesteAngeboten('ostsee', 9), false);
    assert.equal(kuesteAngeboten('nordsee', 9), true, 'Sperre gilt je Revier');
    assert.ok(!ohneGesperrte('ostsee', FORMEN).some((f) => f.nr === 9));
  });
  mitSperre('nordsee', REVIERE.nordsee.kuesten, () => {
    assert.deepEqual(ohneGesperrte('nordsee', REVIERE.nordsee.kuesten), REVIERE.nordsee.kuesten);
  });
});

test('erster Besuch würfelt nie eine gesperrte Küste', () => {
  mitSperre('ostsee', [1, 9], () => {
    for (let i = 0; i < 300; i++) {
      const r = i / 300;
      const f = formWaehlen({ url: '', s: speicher(), zufall: () => r, webdriver: false });
      assert.equal(f.quelle, 'neu');
      assert.ok(f.nr !== 1 && f.nr !== 9, `Zufall ${r} gab Küste ${f.nr}`);
    }
  });
});

test('Adresse und alter Spielstand behalten eine gesperrte Küste', () => {
  mitSperre('ostsee', [9], () => {
    assert.equal(formWaehlen({ url: '?gelaende=9&seed=5', s: speicher() }).nr, 9);
    const s = speicher();
    s.setItem('hafenmeister.spielstand', JSON.stringify({ seed: 3, modules: { gelaende: { nr: 9, seed: 7 } } }));
    assert.equal(formWaehlen({ url: '', s }).nr, 9);
  });
});

test('Wochenhafen weicht einer gesperrten Küste aus, Seed und Stegbild bleiben', () => {
  for (let w = 1; w <= 52; w++) {
    const frei = wochenWelt(2027, w);
    mitSperre('ostsee', [frei.form], () => {
      const ws = wochenWelt(2027, w);
      assert.notEqual(ws.form, frei.form);
      assert.equal(ws.seed, frei.seed);
      assert.equal(ws.gseed, frei.gseed);
      assert.equal(ws.stegbild, frei.stegbild);
    });
  }
});

// ---- Grenzen-Prüfung (tools/zeitraffer/grenzen.cjs)
const lauf = (t = {}, jeBoot = undefined, speichern = []) => ({
  treffer: { land: {}, steg: {}, fest: {}, haengt: {}, ...t }, ...(jeBoot ? { jeBoot } : {}), speichern, verlauf: [{ stufe: 8 }] });

test('sauberer Lauf hält alle Grenzen', () => {
  const r = pruefeLauf(lauf({}, { land: {}, steg: {} }, [{ abweichungen: [] }]));
  assert.deepEqual(r.verstoesse, []);
});

test('hängt und fest: bis 5 je Stufengruppe erlaubt', () => {
  const viele = (n, stufe) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`gast-${i} x`, { mal: 1, stufe }]));
  assert.deepEqual(pruefeLauf(lauf({ haengt: viele(5, 5), fest: viele(5, 3) })).verstoesse, []);
  const r = pruefeLauf(lauf({ haengt: { ...viele(3, 5), ...Object.fromEntries(Object.entries(viele(6, 6)).map(([k, v]) => ['b' + k, v])) } }));
  assert.equal(r.verstoesse.length, 1);
  assert.deepEqual(r.verstoesse[0], { gruppe: '5-6', wert: 'haengt', ist: 9, grenze: GRENZE.haengt });
});

test('über Land: zwei kurze erlaubt, ein dauerhaftes nicht', () => {
  const kurz = { 'gast-1': { mal: 1, folge: 1, stufe: 4 }, 'gast-2': { mal: 3, folge: 1, stufe: 2 } };
  assert.deepEqual(pruefeLauf(lauf({}, { land: kurz, steg: {} })).verstoesse, []);
  const dauer = { ...kurz, 'gast-3': { mal: 2, folge: 2, stufe: 7, wer: 'gast-3 (L, leaving)' } };
  const r = pruefeLauf(lauf({}, { land: dauer, steg: {} }));
  assert.deepEqual(r.verstoesse.map((v) => [v.gruppe, v.wert]), [['7-8', 'landDauer']]);
  assert.equal(r.gruppen[2].dauerBoote[0].id, 'gast-3');
  const drei = { ...kurz, 'gast-4': { mal: 1, folge: 1, stufe: 1 } };
  assert.deepEqual(pruefeLauf(lauf({}, { land: {}, steg: drei })).verstoesse.map((v) => v.wert), ['stegKurz']);
});

test('ältere Läufe ohne jeBoot: Funde je Boot zusammengezählt', () => {
  const t = { land: { 'gast-7 (M, leaving:PathTask)': { mal: 1, stufe: 4 }, 'gast-7 (M, docking:PathTask, B03)': { mal: 1, stufe: 4 }, 'gast-8 (S, leaving:PathTask)': { mal: 1, stufe: 4 } } };
  const r = pruefeLauf(lauf(t));
  assert.equal(r.alt, true);
  assert.equal(r.gruppen[0].landDauer, 1);
  assert.equal(r.gruppen[0].landKurz, 1);
});

test('Speichern: jede Abweichung reißt die Grenze', () => {
  const r = pruefeLauf(lauf({}, { land: {}, steg: {} }, [{ abweichungen: [] }, { abweichungen: ['Geld'] }]));
  assert.deepEqual(r.verstoesse, [{ gruppe: 'alle', wert: 'speichern', ist: 1, grenze: 0 }]);
});

// ---- Seezugang übergibt nur in Wasser, das mit dem Hafen zusammenhängt (P90, Küste 9 Seed 11)
// 'three' aus web/vendor wie in bootsansicht.test.mjs (der Stub meldet den Auflöser an)
test('Seeweg übergibt nicht in einer abgetrennten Bucht, sondern im Wasser des Hafens', async () => {
  await import('./bootsansicht-stub.mjs');
  const { seezugaenge } = await import('../web/js/render/bootsansicht/seezugaenge.js');
  const { baueKarte, erreichbar, zelleBei } = await import('../web/js/world/fahrwasser.js');
  // Karte 0..200 x 0..100 m: eine Landzunge x 90..110 trennt die Westbucht vom Hafenbecken im Osten;
  // verbunden sind beide nur ausserhalb der Karte (wie Küste 9 hinter dem Strandhaken)
  const k = baueKarte({ tiefe: (x) => (x > 90 && x < 110 ? -2 : 6), bereich: { x0: 0, x1: 200, z0: 0, z1: 100 }, engRadius: 3 });
  const zugang = { x: -300, z: 50, grad: 270, weg: [{ x: -300, z: 50 }, { x: 40, z: 50 }, { x: 40, z: -200 }, { x: 180, z: -200 }, { x: 180, z: 50 }] };
  const v = {
    game: { time: 0, landscape: { warteplaetze: {} }, boatAnim: { boats: [] }, gelaende: { seezugaenge: () => [zugang] } },
    stufe: () => 3, karteJetzt: () => k, tiefePlan: () => 10,
  };
  seezugaenge(v);
  const { see, uebergabe } = v.seeTeil(zugang);
  const hafen = erreichbar(k, 180, 50, 4, 2);
  assert.equal(hafen[zelleBei(k, uebergabe.x, uebergabe.z)], 1, `Übergabe ${uebergabe.x.toFixed(0)}/${uebergabe.z.toFixed(0)} liegt nicht im Hafenwasser`);
  assert.ok(uebergabe.x > 110, 'Übergabe östlich der Landzunge');
  // Der Seeweg selbst führt aussen herum (nie über die Landzunge innerhalb der Karte)
  for (const p of see) assert.ok(!(p.x > 90 && p.x < 110 && p.z > 0 && p.z < 100), `Seeweg über Land bei ${p.x}/${p.z}`);
});
