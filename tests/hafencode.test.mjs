// Hafen als Code (P42, F41, data/hafencode.js, docs/hafencode.md): Ort, Welt und Ausbau eines Hafens als kurzer
// Text. Hin und zurück ohne Verlust, Tippfehler und präparierte Codes werden sauber abgewiesen (wie Audit C05).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { createState, deserialize, serialize } from '../web/js/state.js';
import { RULES } from '../web/js/data/rules.js';
import { SERVICES, WAHLPLAETZE } from '../web/js/data/services.js';
import { STUECKE, kreativStart } from '../web/js/features/kreativ.js';
import {
  CODE_MAX, BAUTEN_V1, VERSORGUNG_V1, SERVICES_V1, DEKO_V1, DEKO_MAX, bekannteTeile, hafenAusStand, codeAus, codeVonStand,
  codeLesen, codeNormal, weltSetzen, ausbauSetzen, codeBeschreibung, ausbauFehler,
} from '../web/js/data/hafencode.js';

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function hafen({ seed = 4242, stufe = 1, form = 8, gseed = 777, stegbild = 5, region = 'ostsee' } = {}) {
  const s = createState({ seed });
  s.region = region;
  s.modules.gelaende = { nr: form, seed: gseed };
  s.modules.stegbild = { nr: stegbild };
  if (stufe > 1) { sim.applyTestStage(s, { rules: RULES }, stufe); delete s.testmodus; }
  return s;
}

/** Alle Services voll, auf Wahlplätzen nur die erste Option (wie ?services=alle). */
function alleServices() {
  const g = {};
  for (const s of SERVICES) g[s.id] = s.stufen.length;
  for (const w of WAHLPLAETZE) for (const o of w.optionen.slice(1)) g[o.id] = o.stufe - 1;
  for (const k of Object.keys(g)) if (!g[k]) delete g[k];
  return g;
}

test('Feste Listen kennen jedes Bauwerk, jede Versorgung, jeden Service und jedes Deko-Stück der Regeln', () => {
  const t = bekannteTeile();
  for (const id of t.bauten) assert.ok(BAUTEN_V1.includes(id), `${id} fehlt in BAUTEN_V1 (hinten anhängen)`);
  for (const id of t.versorgung) assert.ok(VERSORGUNG_V1.includes(id), `${id} fehlt in VERSORGUNG_V1 (hinten anhängen)`);
  for (const id of t.services) assert.ok(SERVICES_V1.includes(id), `${id} fehlt in SERVICES_V1 (hinten anhängen)`);
  for (const s of STUECKE) assert.ok(DEKO_V1.includes(s.id), `${s.id} fehlt in DEKO_V1 (hinten anhängen)`);
  for (const l of [BAUTEN_V1, VERSORGUNG_V1, SERVICES_V1, DEKO_V1]) assert.equal(new Set(l).size, l.length, 'doppelter Eintrag');
  assert.ok(BAUTEN_V1.length < 64 && VERSORGUNG_V1.length < 64 && SERVICES_V1.length < 64, 'Listen passen in 6 Bit Länge');
});

test('Neuer Hafen: kurzer Code, hin und zurück gleich', () => {
  const s = hafen();
  const code = codeVonStand(s);
  assert.match(code, /^HM(-[0-9A-HJKMNP-TV-Z]{1,4})+$/);
  assert.ok(code.length <= 34, `Code zu lang: ${code}`);
  const r = codeLesen(code);
  assert.equal(r.ok, true, r.text);
  const h = r.hafen;
  assert.equal(h.seed, 4242);
  assert.equal(h.revier, 'ostsee');
  assert.equal(h.form, 8);
  assert.equal(h.gseed, 777);
  assert.equal(h.stegbild, 5);
  assert.equal(h.stufe, 1);
  assert.equal(h.ausbau, null);
  assert.deepEqual(h.deko, []);
  assert.deepEqual(h.flagge, s.flagge);
  assert.equal(codeAus(h), code, 'aus gelesenem Hafen wieder derselbe Code');
});

test('Voll ausgebauter Hafen: Ausbau vollständig im Code, Länge bleibt teilbar', () => {
  const s = hafen({ stufe: RULES.maxStage, seed: 2 ** 32 - 1, gseed: 99999 });
  s.office = 4;
  s.modules.services = { gebaut: alleServices() };
  s.buildings['bojenfeld-1'] = 1;
  s.buildings['bojenfeld-2'] = 1;
  const code = codeVonStand(s);
  assert.ok(code.length <= 72, `Code zu lang (${code.length}): ${code}`);
  const r = codeLesen(code);
  assert.equal(r.ok, true, r.text);
  const a = r.hafen.ausbau;
  assert.equal(r.hafen.seed, 2 ** 32 - 1);
  assert.equal(r.hafen.stufe, RULES.maxStage);
  assert.equal(a.buero, 4);
  assert.deepEqual(a.services, alleServices());
  for (const id of BAUTEN_V1) assert.equal(!!a.bauten[id], (s.buildings[id] ?? 0) > 0, id);
  for (const id of VERSORGUNG_V1) assert.equal(a.versorgung[id] ?? 0, s.facilities[id] ?? 0, id);
  assert.match(codeBeschreibung(r.hafen), new RegExp(`Stufe ${RULES.maxStage}`));
});

test('Nordsee-Hafen und Deko aus dem Kreativmodus', () => {
  const s = hafen({ region: 'nordsee', form: 7, stufe: 3 });
  kreativStart(s, RULES, 3);
  s.modules.kreativ.deko = [
    { a: 'baenke', x: 91.26, z: -60.74, d: 1.1 },
    { a: 'tonne', x: -1500, z: 1500, d: 6.2 },
    { a: 'laternen', x: 0, z: 0, d: 0 },
  ];
  assert.equal(codeLesen(codeVonStand(s)).hafen.deko.length, 0, 'ohne Wunsch keine Deko');
  const code = codeVonStand(s, { mitDeko: true });
  const h = codeLesen(code).hafen;
  assert.equal(h.revier, 'nordsee');
  assert.equal(h.form, 7);
  assert.equal(h.deko.length, 3);
  assert.equal(h.deko[0].a, 'baenke');
  assert.ok(Math.abs(h.deko[0].x - 91.26) <= 0.25 && Math.abs(h.deko[0].z + 60.74) <= 0.25, 'auf halbe Meter genau');
  assert.ok(Math.abs(h.deko[0].d - 1.1) <= Math.PI / 16 + 1e-9, 'auf eine Sechzehnteldrehung genau');
  assert.equal(h.deko[1].x, -1500);
  // Deko über die Höchstzahl wird beim Erzeugen gekürzt
  s.modules.kreativ.deko = Array.from({ length: DEKO_MAX + 20 }, (_, i) => ({ a: 'baeume', x: i, z: i, d: 0 }));
  assert.equal(codeLesen(codeVonStand(s, { mitDeko: true })).hafen.deko.length, DEKO_MAX);
});

test('Eingabe wird großzügig gelesen: Kleinbuchstaben, Leerzeichen, O statt 0, ganzer Link', () => {
  const code = codeVonStand(hafen({ stufe: 3 }));
  const varianten = [
    code.toLowerCase(),
    `  ${code.replace(/-/g, ' ')}  `,
    code.replace(/-/g, ''),
    code.replace(/0/g, 'O'),
    code.replace(/1/g, 'l'),
    `https://hjorven.github.io/hafenmeister/?code=${encodeURIComponent(code)}`,
    `Schau mal: https://hjorven.github.io/hafenmeister/?code=${code}&x=1`,
  ];
  for (const v of varianten) {
    const r = codeLesen(v);
    assert.equal(r.ok, true, `${v}: ${r.text}`);
    assert.equal(codeAus(r.hafen), code);
  }
  assert.equal(codeNormal('hm-ab io'), 'HMAB10');
});

test('Jeder einzelne Tippfehler und jeder Buchstabendreher wird erkannt', () => {
  for (const s of [hafen(), hafen({ stufe: 4, seed: 9 })]) {
    const code = codeVonStand(s);
    const kern = code.replace(/-/g, '').slice(2);
    let geprueft = 0;
    for (let i = 0; i < kern.length; i++) {
      for (const z of ALPHABET) {
        if (z === kern[i]) continue;
        const falsch = `HM${kern.slice(0, i)}${z}${kern.slice(i + 1)}`;
        assert.equal(codeLesen(falsch).ok, false, `Tippfehler an Stelle ${i} (${z}) nicht erkannt`);
        geprueft++;
      }
      if (i + 1 < kern.length && kern[i] !== kern[i + 1]) {
        const dreher = `HM${kern.slice(0, i)}${kern[i + 1]}${kern[i]}${kern.slice(i + 2)}`;
        assert.equal(codeLesen(dreher).ok, false, `Dreher an Stelle ${i} nicht erkannt`);
      }
    }
    // Abgeschnitten oder ein Zeichen zu viel
    for (let n = 1; n < kern.length; n++) assert.equal(codeLesen(`HM${kern.slice(0, n)}`).ok, false, `nach ${n} Zeichen abgeschnitten`);
    assert.equal(codeLesen(`${code}0`).ok, false);
    assert.ok(geprueft > 500);
  }
});

test('Fremde Eingaben: Müll, Fallen, riesige Texte werden abgewiesen, ohne zu werfen', () => {
  const faelle = [undefined, null, 42, {}, [], '', '   ', 'HM', 'HM-', 'hallo', '__proto__', 'constructor', 'HM-__proto__',
    '<img src=x onerror=alert(1)>', 'HM-<script>', 'HM-ÄÖÜ-ß', 'HM-‮ABCD', 'HM-\u0000\u0001', 'javascript:alert(1)',
    'https://example.com/?code=', '?code=%E0%A4%A', 'HM' + 'Z'.repeat(40), 'HM' + '0'.repeat(30), 'HM-UUUU',
    'HM' + '2'.repeat(CODE_MAX + 5), 'x'.repeat(5_000_000)];
  for (const f of faelle) {
    const t0 = Date.now();
    const r = codeLesen(f);
    assert.equal(r.ok, false, `angenommen: ${String(f).slice(0, 40)}`);
    assert.equal(typeof r.text, 'string');
    assert.ok(r.text.length > 10);
    assert.ok(Date.now() - t0 < 500, 'schnell abgewiesen');
  }
  assert.equal(codeLesen('x'.repeat(5_000_000)).grund, 'lang');
  assert.equal(codeLesen('<img src=x>').grund, 'form');
  assert.equal(codeLesen('HM-UUUU').grund, 'zeichen');
});

test('Präparierte Codes mit gültiger Prüfsumme, aber unmöglichen Werten werden abgewiesen', () => {
  const basis = hafenAusStand(hafen({ stufe: 3 }));
  const ok = codeLesen(codeAus(basis));
  assert.equal(ok.ok, true);
  const leer = { bauten: {}, versorgung: {}, buero: 0, services: {} };
  const kaputt = [
    ['Küste gibt es nicht', { form: 0 }, 'wert'],
    ['Küste nicht in der Nordsee', { revier: 'nordsee', form: 2 }, 'wert'],
    ['Küsten-Seed 0', { gseed: 0 }, 'wert'],
    ['Stegbild zu hoch', { stegbild: 15 }, 'wert'],
    ['Stufe 0', { stufe: 0 }, 'wert'],
    ['Stufe über der Höchststufe', { stufe: RULES.maxStage + 1 }, 'wert'],
    ['Steg aus späterer Stufe', { stufe: 1, ausbau: { ...leer, bauten: { yachtsteg: 1 } } }, 'ausbau'],
    ['Versorgung aus späterer Stufe', { stufe: 1, ausbau: { ...leer, versorgung: { wc: 4 } } }, 'ausbau'],
    ['Versorgung über die höchste Stufe', { stufe: 6, ausbau: { ...leer, versorgung: { strom: 5 } } }, 'ausbau'],
    ['Hafenbüro zu früh', { stufe: 1, ausbau: { ...leer, buero: 4 } }, 'ausbau'],
    ['Hafenbüro gibt es nicht', { stufe: 6, ausbau: { ...leer, buero: 7 } }, 'ausbau'],
    ['Service zu hoch', { stufe: 6, ausbau: { ...leer, services: { grillplatz: 5 } } }, 'ausbau'],
    ['Wahlplatz doppelt', { stufe: 6, ausbau: { ...leer, services: { hafencafe: 1, eisdiele: 1 } } }, 'ausbau'],
    ['Deko-Art unbekannt', { deko: [{ a: 'gibtsnicht', x: 0, z: 0, d: 0 }] }, null],
  ];
  for (const [was, aenderung, grund] of kaputt) {
    let code;
    try { code = codeAus({ ...basis, ...aenderung }); } catch { continue; } // passt nicht einmal in die Bits: auch gut
    const r = codeLesen(code);
    assert.equal(r.ok, false, `${was} wurde angenommen`);
    if (grund) assert.equal(r.grund, grund, was);
  }
  // Prüfregel selbst
  assert.equal(ausbauFehler(RULES.maxStage, { ...leer, services: alleServices() }), null);
  assert.equal(ausbauFehler(6, { ...leer, services: { laeden: 1 } }), 'ausbau', 'Läden erst ab Stufe 7');
  assert.equal(ausbauFehler(1, { ...leer, bauten: { 'a-haken': 1 } }), null);
});

test('Code öffnet sich als normaler Hafen (gleiche Welt) und als Kreativ-Ansicht (gleicher Ausbau), beide laden sauber', () => {
  const vorlage = hafen({ stufe: 5, seed: 31337, form: 4, gseed: 1234, stegbild: 9 });
  vorlage.office = 3;
  vorlage.modules.services = { gebaut: { bootsverleih: 3, slip: 2, hafencafe: 2, segelclub: 1 } };
  delete vorlage.buildings['d-gabel'];
  const h = codeLesen(codeVonStand(vorlage)).hafen;

  // Normales Spiel: nur Welt, Stufe 1
  const neu = weltSetzen(createState(), h);
  assert.equal(neu.seed, 31337);
  assert.equal(neu.rng, 31337);
  assert.equal(neu.stage, 1);
  assert.deepEqual(neu.modules.gelaende, { nr: 4, seed: 1234 });
  assert.deepEqual(neu.modules.stegbild, { nr: 9 });
  assert.deepEqual(neu.flagge, vorlage.flagge);
  deserialize(serialize(neu));

  // Kreativ-Ansicht: Stufe und Ausbau wie in der Vorlage
  const k = kreativStart(createState({ seed: h.seed }), RULES, h.stufe);
  weltSetzen(k, h);
  ausbauSetzen(k, h);
  assert.equal(k.stage, 5);
  assert.equal(k.office, 3);
  assert.equal(k.buildings['d-gabel'], undefined, 'abgerissener Steg bleibt weg');
  for (const id of BAUTEN_V1) assert.equal(!!k.buildings[id], !!vorlage.buildings[id], id);
  assert.deepEqual(k.facilities, vorlage.facilities);
  assert.deepEqual(k.modules.services.gebaut, vorlage.modules.services.gebaut);
  assert.equal(k.modules.kreativ.an, true);
  const geladen = deserialize(serialize(k));
  assert.equal(geladen.stage, 5);
  // Code der Ansicht ist wieder derselbe Ort und Ausbau
  const zurueck = codeLesen(codeVonStand(geladen)).hafen;
  assert.deepEqual({ ...zurueck, flagge: null }, { ...h, flagge: null });
});

test('Alte oder lückenhafte Spielstände ergeben trotzdem einen gültigen Code', () => {
  const alt = { seed: 5, stage: 6, buildings: { 'a-haken': 1, 'unbekannt': 3 }, facilities: { wc: 9 }, office: 'x', modules: { services: { gebaut: { hafencafe: 1, eisdiele: 1 } } } };
  const r = codeLesen(codeVonStand(alt));
  assert.equal(r.ok, true, r.text);
  assert.equal(r.hafen.form, 1);
  assert.equal(r.hafen.gseed, 1);
  assert.equal(r.hafen.stegbild, 0);
  assert.deepEqual(r.hafen.ausbau.services, {}, 'unmöglicher Wahlplatz: Services fallen weg, Rest bleibt');
  assert.deepEqual(r.hafen.ausbau.bauten, { 'a-haken': 1 });
  for (const leer of [{}, null, { region: 'mars', stage: 99, modules: { gelaende: { nr: 99, seed: -3 } } }]) {
    const x = codeLesen(codeVonStand(leer));
    assert.equal(x.ok, true, x.text);
  }
});
