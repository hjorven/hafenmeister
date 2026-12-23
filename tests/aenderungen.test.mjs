// "Was ist neu" als Einzeldateien (W2-01): tools/aenderungen.mjs liest docs/aenderungen/neu/*.md und
// setzt sie mit docs/aenderungen.md zusammen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { leseNeu, neueEintraege, zusammen } from '../tools/aenderungen.mjs';

const ALT = `# Was ist neu im Spiel

Stand: 15.11.2026 (bis PR 340). Status: gepflegt. Für Spieler.

**Regel:** steht oben.

## 15.12.2026

- Alte Zeile A.

## 12.11.2026, früh

- Ganz alt.
`;

test('alle Dateien in docs/aenderungen/neu/ sind richtig aufgebaut', () => {
  assert.doesNotThrow(() => neueEintraege());
});

test('ohne neue Einträge bleibt docs/aenderungen.md genau gleich', () => {
  const text = fs.readFileSync(new URL('../docs/aenderungen.md', import.meta.url), 'utf8');
  assert.equal(zusammen(text, []), text);
});

test('neue Zeilen kommen oben in ihren Tag, neuer Tag ganz nach oben, Stand rechnet sich', () => {
  const neu = [
    { datum: '15.12.2026', zeilen: ['- Neu am 15.'] },
    { datum: '23.12.2026', zeilen: ['- Neu am 23. eins'] },
    { datum: '23.12.2026', zeilen: ['- Neu am 23. zwei'] },
  ];
  const t = zusammen(ALT, neu);
  assert.match(t, /^Stand: 23\.12\.2026\. Status: gepflegt\. Für Spieler\.$/m);
  const reihe = ['## 23.12.2026', '- Neu am 23. eins', '- Neu am 23. zwei', '## 15.12.2026', '- Neu am 15.',
    '- Alte Zeile A.', '## 12.11.2026, früh', '- Ganz alt.'].map((s) => t.indexOf(s));
  assert.ok(reihe.every((p) => p >= 0), 'alle Zeilen vorhanden');
  assert.deepEqual([...reihe].sort((a, b) => a - b), reihe, 'Reihenfolge stimmt');
});

test('kaputte Dateien werden mit Grund abgelehnt', () => {
  assert.deepEqual(leseNeu('---\ndatum: 23.12.2026\n---\n- Eine Zeile.\n  weiter.\n'),
    { datum: '23.12.2026', zeilen: ['- Eine Zeile.\n  weiter.'] });
  assert.throws(() => leseNeu('- ohne Kopf\n', 'a.md'), /a\.md: erste Zeile/);
  assert.throws(() => leseNeu('---\ndatum: 2026-12-23\n---\n- x\n', 'b.md'), /TT\.MM\.JJJJ/);
  assert.throws(() => leseNeu('---\ndatum: 23.12.2026\n---\nFließtext\n', 'c.md'), /beginnt nicht/);
  assert.throws(() => leseNeu('---\ndatum: 23.12.2026\n---\n\n', 'd.md'), /keine Zeile/);
});
