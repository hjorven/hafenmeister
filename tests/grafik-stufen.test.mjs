// P103 Grafik-Stufen und Akku (docs/grafik-stufen.md): reine Regeln aus render/grafik-stufen.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GRAFIK_STUFEN, DROSSEL, SCHAUEN_BILDER, RUHE, drosselMesser, median } from '../web/js/render/grafik-stufen.js';
import { WAHLEN } from '../web/js/ui/einstellungen.js';

// Bilder mit fester Bildzeit von t0 bis t1 Sekunden einspeisen; liefert den Zeitpunkt des Treffers oder null
function speise(m, t0, t1, ms) {
  for (let t = t0; t < t1; t += ms / 1000) if (m.bild(t, ms)) return t;
  return null;
}

test('Drei Stufen, Akku mit 30 Bildern und 1 Bildpunkt, Hafen schauen mit 30', () => {
  assert.deepEqual(Object.keys(GRAFIK_STUFEN), ['akku', 'ausgewogen', 'schoen']);
  assert.equal(GRAFIK_STUFEN.akku.bilder, 30);
  assert.equal(GRAFIK_STUFEN.akku.pixel, 1);
  assert.equal(GRAFIK_STUFEN.ausgewogen.pixel, 1.5, 'Ausgewogen wie vor P103');
  assert.equal(GRAFIK_STUFEN.ausgewogen.bilder, 0);
  assert.equal(GRAFIK_STUFEN.schoen.gelaende(), 'hoch');
  assert.equal(GRAFIK_STUFEN.akku.gelaende(), 'niedrig');
  assert.equal(SCHAUEN_BILDER, 30);
  const w = WAHLEN.find((x) => x.name === 'grafik');
  assert.ok(w, 'Wahl in den Einstellungen');
  assert.deepEqual(w.stufen.map(([id]) => id), ['akku', 'ausgewogen', 'schoen']);
});

test('Median', () => {
  assert.equal(median([]), 0);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
});

test('Drosselung: gleichbleibende Bildzeit löst nie aus', () => {
  const m = drosselMesser();
  assert.equal(speise(m, 0, 70, 16.7), null);
  assert.equal(speise(m, 70, 600, 16.7), null, 'auch die späten Fenster lösen nicht aus');
  assert.equal(m.fertig, false, 'die Messung läuft alle 2 Minuten weiter (W2-03)');
  assert.ok(Math.abs(m.grund - 16.7) < 0.01);
  const alt = drosselMesser({ ...DROSSEL, wiederholen: 0 });
  speise(alt, 0, 70, 16.7);
  assert.equal(alt.fertig, true, 'ohne Wiederholen ist nach 60 s Schluss');
});

test('Drosselung: 25 % längere Bildzeit nach 30 s löst aus, im Fenster danach', () => {
  const m = drosselMesser();
  assert.equal(speise(m, 0, 30, 16.7), null);
  const t = speise(m, 30, 60, 21);
  assert.ok(t !== null && t >= 35 && t < 36, `Treffer bei ${t}`);
  assert.equal(m.fertig, true);
});

test('Drosselung: knapp unter 20 % oder unter 2 ms löst nicht aus', () => {
  const a = drosselMesser();
  speise(a, 0, 30, 16.7);
  assert.equal(speise(a, 30, 60, 16.7 * 1.19), null);
  const b = drosselMesser();
  speise(b, 0, 30, 8);
  assert.equal(speise(b, 30, 60, 9.9), null, '+24 %, aber nur 1,9 ms');
});

test('Drosselung: zwischen den Fenstern zählt nichts, einzelne Hänger auch nicht', () => {
  const m = drosselMesser();
  speise(m, 0, DROSSEL.ende, 16.7);
  assert.equal(speise(m, DROSSEL.ende, 119, 40), null, 'zwischen 60 und 120 s misst niemand');
  assert.equal(speise(m, 125.5, 239, 40), null, 'zwischen den späten Fenstern auch nicht');
  const h = drosselMesser();
  speise(h, 0, 20, 16.7);
  // ein Hänger von 200 ms je Sekunde verschiebt den Median nicht
  let t = 20, treffer = null;
  while (t < 60 && !treffer) { for (let i = 0; i < 59; i++) { t += 0.0167; if (h.bild(t, 16.7)) treffer = t; } t += 0.2; if (h.bild(t, 200)) treffer = t; }
  assert.equal(treffer, null);
});

test('Drosselung: Lücke (Tab im Hintergrund) bricht die Messung nicht', () => {
  const m = drosselMesser();
  speise(m, 0, 18, 16.7);
  // 12 s keine Bilder, danach langsamer
  const t = speise(m, 30, 60, 25);
  assert.ok(t !== null, 'Fenster nach der Lücke messen weiter');
});

test('Drosselung: warmes Gerät nach 10 Minuten wird im späten Fenster erkannt (W2-03, leistung C1)', () => {
  const m = drosselMesser();
  speise(m, 0, 590, 16.7);
  assert.equal(m.fertig, false);
  const t = speise(m, 590, 700, 22);
  assert.ok(t !== null && t >= 605 && t < 606.5, `Treffer bei ${t} (Fenster 600 bis 605 s)`);
  assert.equal(m.fertig, true);
});

test('Ruhe: 30 Bilder, 2 s frei nach einer Eingabe', () => {
  assert.equal(RUHE.bilder, 30);
  assert.equal(RUHE.frei, 2);
});
