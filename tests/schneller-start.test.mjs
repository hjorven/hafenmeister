// W2-36: Startdateien (tools/startmodule.mjs) und Küstenkarten nur bei Bedarf (natur.js), ohne Browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startmodule, modulesAusMain } from '../tools/startmodule.mjs';
import { lauf, arbeite } from '../web/js/render/landschaft/schritte.js';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');

test('Startdateien: main.js, alle MODULES, Three.js; Karten der echten Küsten nicht', () => {
  const { dateien, fehlen } = startmodule(WEB);
  assert.deepEqual(fehlen, []);
  assert.equal(dateien[0], 'js/main.js');
  const main = fs.readFileSync(path.join(WEB, 'js/main.js'), 'utf8');
  const mods = modulesAusMain(main);
  assert.ok(mods.length > 50, `MODULES gefunden: ${mods.length}`);
  for (const m of mods) assert.ok(dateien.includes(path.posix.join('js', m)), `${m} fehlt`);
  assert.ok(dateien.some((d) => d.endsWith('three.module.js')) && dateien.some((d) => d.endsWith('three.core.js')));
  assert.ok(!dateien.includes('js/data/kuesten-vorbilder.js'), 'Küstenkarten laden nur bei Bedarf');
  for (const d of dateien) assert.ok(fs.existsSync(path.join(WEB, d)), d);
});

test('Arbeit in Schritten: lauf und arbeite ergeben dasselbe', () => {
  function* zaehle(n) { let s = 0; for (let i = 0; i < n; i++) { s += i; yield; } return s; }
  assert.equal(lauf(zaehle(100)), 4950);
  const gen = zaehle(100);
  let t = 0, r;
  do { r = arbeite(gen, 3, () => (t += 1)); } while (!r.fertig);
  assert.equal(r.wert, 4950);
});

test('Küsten 11 bis 15 sind in Node ohne Warten nutzbar (Karten laden beim ersten Bedarf)', async () => {
  const natur = await import('../web/js/render/landschaft/natur.js');
  const formen = await import('../web/js/render/landschaft/formen.js');
  formen.formSetzen(12, 3);
  assert.ok(formen.natur().landig(0, -60) > 0);
  assert.equal(natur.vorbilderGeladen(), true);
  formen.formSetzen(1, 1);
});
