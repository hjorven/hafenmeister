// P47 "Große Ankünfte ankündigen" (docs/grosse-ankuenfte.md): reine Regeln aus features/grosse-ankunft.js.
// Wann die Kamera von selbst fahren darf, welche Breite sie zeigt, Texte und Hörner. W2-12: Weniger Bewegung,
// freie Stelle im Bild, Ansage beim Vorspulen, Titel "hat festgemacht", Ehrenplatz oder Box.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  grundGegenKamera, zielBreite, imBereich, besucherText, DIENST_ARTEN, BESUCHER_HORN,
  IDLE_S, ABSTAND_S, WICHTIG_AB, freieStelle, vorlaufMeter, titelJetzt, MITFAHREN_NACH_S, MITFAHREN_MAX_S,
} from '../web/js/features/grosse-ankunft.js';
import { AUFTRITTE } from '../web/js/data/besuchswege.js';
import { SCHIFF_TEXTE } from '../web/js/data/besucher.js';
import { VORRANG } from '../web/js/ui/meldungen.js';
import { WAHLEN } from '../web/js/ui/einstellungen.js';

const ruhig = {
  wahl: 'kamera', versteckt: false, pause: false, gedrueckt: false, ruhe: IDLE_S + 1, bauen: false, karte: false,
  foto: false, schauen: false, einstieg: false, gewaehlt: false, fliegt: false, seitLetzter: null, vorrang: -Infinity,
};

test('Kamera fährt nur, wenn der Spieler nichts tut', () => {
  assert.equal(grundGegenKamera(ruhig), null);
  const faelle = {
    einstellung: { wahl: 'horn' }, versteckt: { versteckt: true }, pause: { pause: true }, beruehrt: { gedrueckt: true },
    beschaeftigt: { ruhe: IDLE_S - 0.1 }, bauen: { bauen: true }, karte: { karte: true }, foto: { foto: true },
    einstieg: { einstieg: true }, gewaehlt: { gewaehlt: true }, fliegt: { fliegt: true },
    abstand: { seitLetzter: ABSTAND_S - 1 }, meldung: { vorrang: WICHTIG_AB }, ruhig: { ruhig: true },
  };
  for (const [grund, aenderung] of Object.entries(faelle)) {
    assert.equal(grundGegenKamera({ ...ruhig, ...aenderung }), grund, grund);
  }
  assert.equal(grundGegenKamera({ ...ruhig, wahl: 'aus' }), 'einstellung');
  // Weniger Bewegung wirkt wie "Nur Horn" (Welle 1 barriere B1)
  assert.equal(grundGegenKamera({ ...ruhig, ruhig: true, wahl: 'horn' }), 'einstellung');
  // Hafen schauen (Fotomodus mit Rundflug): dort darf sie
  assert.equal(grundGegenKamera({ ...ruhig, foto: true, schauen: true }), null);
  // Nach einer Minute wieder, kurze Meldungen (Erfolg, Post) halten sie nicht auf
  assert.equal(grundGegenKamera({ ...ruhig, seitLetzter: ABSTAND_S }), null);
  assert.equal(grundGegenKamera({ ...ruhig, vorrang: VORRANG.erfolg }), null);
  // Wichtige Meldungen halten sie auf: Notruf, Tagesabschluss, Feier
  for (const v of [VORRANG.havarie, VORRANG.abschluss, VORRANG.feier, VORRANG.ereignis]) assert.equal(grundGegenKamera({ ...ruhig, vorrang: v }), 'meldung');
});

test('Breite der Kamerafahrt: Schiff mit Wasser drumherum, nie kleiner als 110 m', () => {
  assert.equal(zielBreite(180), 540);
  assert.equal(zielBreite(37), 111);
  assert.equal(zielBreite(12), 110);
  assert.equal(zielBreite(180, 15, 420), 420);
  assert.equal(zielBreite(undefined), 110);
});

test('Spielbereich: drin, draußen, ohne Rechteck immer', () => {
  const r = { minX: -100, maxX: 100, minZ: -50, maxZ: 50 };
  assert.equal(imBereich({ x: 0, z: 0 }, r), true);
  assert.equal(imBereich({ x: -101, z: 0 }, r), false);
  assert.equal(imBereich({ x: -101, z: 0 }, r, 5), true);
  assert.equal(imBereich(null, r), false);
  assert.equal(imBereich({ x: 9999, z: 0 }, null), true);
});

test('Jeder große Besuch hat Text und Horn, das Ausflugsschiff nicht', () => {
  const arten = new Set(Object.values(AUFTRITTE).filter((a) => !a.jedenTag).map((a) => a.art));
  for (const art of arten) {
    const d = DIENST_ARTEN[art];
    assert.ok(d, art);
    assert.ok(d.titel.endsWith('ein'), d.titel);
    assert.ok(['L', 'XL', 'XXL'].includes(d.horn.groesse));
  }
  assert.equal(DIENST_ARTEN.ausflugsfahrt, undefined);
  for (const art of Object.keys(SCHIFF_TEXTE)) {
    assert.ok(BESUCHER_HORN[art], art);
    const t = besucherText(art, 'Nordstern');
    assert.match(t.titel, /^(Der|Die) .+ „Nordstern“ läuft ein$/);
    assert.ok(t.satz.length > 10);
  }
  assert.equal(besucherText('koenigsyacht', null, 'K02').satz, 'Sie fährt zum Ehrenplatz K02.');
  assert.equal(besucherText('weltumsegler', null, 'A1').satz, 'Er fährt zum Ehrenplatz A1.');
  assert.equal(besucherText('schwaene'), null);
  // Ein per Funk frei gehaltener gewöhnlicher Platz heißt Box, nicht Ehrenplatz
  assert.equal(besucherText('koenigsyacht', null, 'C12', false).satz, 'Sie fährt zu Box C12.');
  assert.equal(besucherText('museumsschiff', 'Hertha').titelFest, 'Der Museumsdampfer „Hertha“ hat festgemacht');
});

test('Liegt das Schiff schon, sagt die Meldung das (8x)', () => {
  for (const [art, d] of Object.entries(DIENST_ARTEN)) assert.ok(d.titelFest && d.titelFest !== d.titel, art);
  const k = { titel: 'Kreuzfahrtschiff läuft ein', titelFest: 'Kreuzfahrtschiff hat festgemacht', fertig: () => false };
  assert.equal(titelJetzt(k), 'Kreuzfahrtschiff läuft ein');
  assert.equal(titelJetzt({ ...k, fertig: () => true }), 'Kreuzfahrtschiff hat festgemacht');
  assert.equal(titelJetzt({ titel: 'X läuft ein', fertig: () => true }), 'X läuft ein');
});

test('Beim Vorspulen gleich ansagen, bei 1x am Rand des Spielbereichs', () => {
  assert.equal(vorlaufMeter(1), 0);
  assert.equal(vorlaufMeter(undefined), 0);
  assert.equal(vorlaufMeter(3), Infinity);
  assert.equal(vorlaufMeter(8), Infinity);
  const r = { minX: -100, maxX: 100, minZ: -50, maxZ: 50 };
  assert.equal(imBereich({ x: 900, z: 0 }, r, vorlaufMeter(8)), true);
  assert.equal(imBereich({ x: 900, z: 0 }, r, vorlaufMeter(1)), false);
  assert.ok(MITFAHREN_NACH_S >= 2 && MITFAHREN_NACH_S <= 5);
  assert.ok(MITFAHREN_MAX_S >= 120);
});

test('Freie Stelle: Mitte, wenn frei; sonst weg von Meldung, Leisten und Rand', () => {
  const w = 844, h = 390;
  // frei: Mitte bleibt
  assert.deepEqual((({ x, y, frei }) => ({ x, y, frei }))(freieStelle({ x: 422, y: 195 }, [], w, h, 80)), { x: 422, y: 195, frei: true });
  // Handy quer: Meldung oben rechts über der Mitte, Statusleiste oben, Zeit unten links
  const deckel = [
    { x0: 365, y0: 60, x1: 675, y1: 150 },   // Ankunft-Meldung
    { x0: 8, y0: 8, x1: 320, y1: 48 },       // Statusleiste
    { x0: 8, y0: 250, x1: 195, y1: 330 },    // Zeitsteuerung
  ];
  const s = freieStelle({ x: 422, y: 195 }, deckel, w, h, 80);
  assert.equal(s.frei, false);
  for (const r of deckel) {
    const dx = Math.max(r.x0 - s.x, 0, s.x - r.x1), dy = Math.max(r.y0 - s.y, 0, s.y - r.y1);
    assert.ok(Math.hypot(dx, dy) >= 80 - 6 - 1e-9, `zu nah an ${JSON.stringify(r)}: ${s.x},${s.y}`);
  }
  assert.ok(s.x >= 80 && s.x <= w - 80 && s.y >= 80 && s.y <= h - 80);
  // Ohne genug Platz: die freieste Stelle, nie ein Punkt unter einem Deckel
  const voll = freieStelle({ x: 50, y: 50 }, [{ x0: 0, y0: 0, x1: 100, y1: 120 }], 300, 120, 200);
  assert.equal(voll.frei, false);
  assert.ok(voll.abstand > 0 && voll.x > 106, JSON.stringify(voll));
  // zug 0: nächste Stelle, so wenig rücken wie nötig
  const knapp = freieStelle({ x: 200, y: 20 }, [{ x0: 0, y0: 0, x1: 400, y1: 40 }], 400, 800, 40, 0);
  assert.ok(knapp.y >= 86 && knapp.y <= 104, String(knapp.y));
});

test('Einstellung und Meldeplatz kennen die großen Ankünfte', () => {
  const w = WAHLEN.find((x) => x.name === 'ankuenfte');
  assert.ok(w);
  assert.deepEqual(w.stufen.map(([id]) => id), ['kamera', 'horn', 'aus']);
  assert.ok(VORRANG.ankunft > VORRANG.einstieg && VORRANG.ankunft < VORRANG.ankuendigung);
  assert.ok(VORRANG.ankunft < WICHTIG_AB);
});
