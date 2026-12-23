// W2-09 Engstellen ohne Verkeilen: Regeln ohne Browser.
// - Wartende vor einer Engstelle staffeln sich nach ihrem Platz in der Schlange (render/boat-channel.js wartePlatz)
// - Rinnen auf dem Seeweg werden zu Engstellen, die Ein- und Auslaufende gleich finden (render/see-engen.js)
// - boat-anim.js haelt die Regeln ein, die man nur im Spiel sieht (Quelltext-Pruefung, wie anlegen-gefuehl.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ChannelLock, wartePlatz, WARTE_STAFFEL_M, WARTE_STAFFEL_MAX } from '../web/js/render/boat-channel.js';
import { seeEngen } from '../web/js/render/see-engen.js';

const boot = (id) => ({ id, wartetVorEngstelle: true });

test('Wartende vor der Einfahrt stehen gestaffelt nach ihrem Platz in der Schlange', () => {
  const lock = new ChannelLock(3);
  const raus = boot('raus');
  lock.request(raus, 'minus', 1, true);                 // ein Auslaufender faehrt gerade hinaus
  const rein = [1, 2, 3, 4, 5].map((i) => boot('rein' + i));
  for (const b of rein) assert.equal(lock.request(b, 'plus', 1, false), false, 'Gegenverkehr wartet');
  const abstand = rein.map((b) => wartePlatz(lock, b, 'plus', true));
  assert.deepEqual(abstand, [0, 1, 2, 3, 4].map((r) => r * WARTE_STAFFEL_M.einfahrt), 'je Wartendem davor ein Stueck weiter draussen');
  // Wer in der Gegenrichtung wartet, zaehlt nicht mit
  const raus2 = boot('raus2');
  lock.request(raus2, 'minus', 1, true);
  assert.equal(wartePlatz(lock, rein[4], 'plus', true), 4 * WARTE_STAFFEL_M.einfahrt);
  // Wer nicht mehr wartet (faehrt schon), zaehlt nicht mehr
  rein[0].wartetVorEngstelle = false;
  assert.equal(wartePlatz(lock, rein[4], 'plus', true), 3 * WARTE_STAFFEL_M.einfahrt);
});

test('Staffelung hat eine Obergrenze (innen kleiner als vor der Einfahrt)', () => {
  const lock = new ChannelLock(3);
  const viele = Array.from({ length: 40 }, (_, i) => boot('b' + i));
  for (const b of viele) lock.queue.push({ boat: b, richtung: 'plus', bild: 1, vorrang: false });
  assert.equal(wartePlatz(lock, viele[39], 'plus', true), WARTE_STAFFEL_MAX.einfahrt);
  assert.equal(wartePlatz(lock, viele[39], 'plus', false), WARTE_STAFFEL_MAX.innen);
  assert.ok(WARTE_STAFFEL_MAX.innen < WARTE_STAFFEL_MAX.einfahrt);
});

// Gedachtes Gelaende: tiefe offene See (|z| > 100) und dazwischen eine 16 m breite Rinne entlang x = 0
const rinne = (x, z) => (Math.abs(z) > 100 ? 5 : Math.abs(x) < 8 ? 5 : 0);

test('Seegatt: eine schmale Rinne ist eine Engstelle, beide Richtungen finden dieselbe', () => {
  const se = seeEngen(rinne);
  const rein = se.auf({ x: 0, z: -150 }, [{ x: 0, z: -50 }, { x: 0, z: 50 }, { x: 0, z: 150 }]);
  const raus = se.auf({ x: 3, z: 150 }, [{ x: 3, z: 50 }, { x: 3, z: -50 }, { x: 3, z: -150 }]);
  assert.equal(rein.length, 1);
  assert.equal(raus.length, 1);
  assert.equal(rein[0].nr, raus[0].nr, 'gleiche Nummer, auch auf versetzter Bahn');
  assert.equal(rein[0].richtung, -raus[0].richtung, 'Gegenrichtung');
  assert.ok(Math.abs(rein[0].ein - 50) <= 6 && Math.abs(rein[0].aus - 250) <= 6, `Ein- und Austritt ${rein[0].ein}/${rein[0].aus}`);
  assert.ok(String(rein[0].nr).startsWith('see:'), 'eigener Nummernraum, keine Verwechslung mit Engstellen der Karte');
});

test('Seegatt: breites Wasser und kurze Engen sind keine Engstelle', () => {
  const se = seeEngen(() => 5);
  assert.deepEqual(se.auf({ x: 0, z: -150 }, [{ x: 0, z: 150 }]), []);
  // eine 8 m kurze Enge (Ecke einer Sandbank) zaehlt nicht
  const kurz = seeEngen((x, z) => (Math.abs(z) < 4 && Math.abs(x) > 6 ? 0 : 5));
  assert.deepEqual(kurz.auf({ x: 0, z: -100 }, [{ x: 0, z: 100 }]), []);
  // unbekannte Tiefe (ausserhalb der Welt) gilt als tief: keine Engstelle aus Datenluecken
  const leer = seeEngen(() => undefined);
  assert.deepEqual(leer.auf({ x: 0, z: -100 }, [{ x: 0, z: 100 }]), []);
});

test('boat-anim.js: Auslaufende vor wartenden Einlaufenden, Durchlass, harte Regel', () => {
  const src = readFileSync(new URL('../web/js/render/boat-anim.js', import.meta.url), 'utf8');
  // Blockade ueber die Freigabe: Auslaufender hinter einem Einlaufenden, der vor einer Engstelle wartet
  assert.match(src, /b\.state === 'leaving' && o instanceof BoatAnim && o\.state !== 'leaving' && o\.wartetVorEngstelle/);
  // Einlaufende machen schon nach 4 s Platz
  assert.match(src, /vorWartendem \? 4 : 12/);
  // Durchlass reicht fuer eine Bootslaenge aus dem Stand
  assert.match(src, /b\.ghost = clamp\(3 \+ b\.info\.length \* 0\.4, 4, 12\)/);
  // nie tiefer in ein Boot hinein, das man schon beruehrt
  assert.match(src, /const rein = \(o, x, z\) =>/);
  // Seewege fragen ihre Rinnen an
  assert.match(src, /this\.opts\.see && this\.points\.length/);
});
