// P96 (V20, V85): Am iPhone gibt es im Browser keine Vibration. Vibration ist darum nur Zusatz:
// navigator.vibrate steht nur in ui/touch-view.js (haptic), und jede Stelle, die haptic() ruft,
// gibt dieselbe Rückmeldung auch als Klang oder Bild (in den drei Zeilen davor oder in derselben Zeile).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const WURZEL = new URL('../web/js/', import.meta.url).pathname;
function dateien(ordner) {
  const out = [];
  for (const n of readdirSync(ordner)) {
    const p = join(ordner, n);
    if (statSync(p).isDirectory()) out.push(...dateien(p));
    else if (n.endsWith('.js')) out.push(p);
  }
  return out;
}
const ALLE = dateien(WURZEL);
// Klang oder Bild: Ton-Aufruf, Text am Boot, Blitz/Klasse, Ereignis, das selbst klingt (Horn, Sammeln, langes Drücken)
const BEGLEITUNG = /sound\.play\(|sfx\(|audio\?*\.|emit\('sound'|textAmBoot\(|texte\.push\(|classList\.|emit\('longpress'|emit\('ui:collect'/;

test('navigator.vibrate nur in ui/touch-view.js', () => {
  const treffer = ALLE.filter((p) => !p.endsWith('/ui/touch-view.js') && /navigator\.vibrate|\.vibrate\(/.test(readFileSync(p, 'utf8')));
  assert.deepEqual(treffer.map((p) => p.slice(WURZEL.length)), []);
});

test('jede Vibration hat Klang oder Bild dabei', () => {
  const ohne = [];
  let zahl = 0;
  for (const p of ALLE) {
    const zeilen = readFileSync(p, 'utf8').split('\n');
    zeilen.forEach((z, i) => {
      if (!/\bhaptic\(/.test(z) || /function haptic|import .*haptic|export .*haptic/.test(z) || /^\s*\/\//.test(z)) return;
      zahl++;
      const umfeld = zeilen.slice(Math.max(0, i - 3), i + 2).join('\n');
      if (!BEGLEITUNG.test(umfeld)) ohne.push(`${p.slice(WURZEL.length)}:${i + 1}: ${z.trim()}`);
    });
  }
  assert.ok(zahl > 10, `zu wenige Fundstellen (${zahl}), Suche kaputt?`);
  assert.deepEqual(ohne, []);
});
