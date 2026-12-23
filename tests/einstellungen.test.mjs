// Einstellungen beim Laden prüfen (W2-23, Welle 1 barriere C2/C3): ui/einstellungen.js pruefen()
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pruefen, SCHALTER, WAHLEN } from '../web/js/ui/einstellungen.js';

test('Schalter zählen nur bei echtem true oder false', () => {
  const s = pruefen({ formen: 'ja', gross: 'nein', links: 1, ruhig: null });
  assert.deepEqual(s, {}, '"nein" und 1 sind keine Schalterwerte');
  assert.deepEqual(pruefen({ formen: true, gross: false }), { formen: true, gross: false });
});

test('Wahlen nur mit einer Stufe, die es gibt', () => {
  const s = pruefen({ einfahren: 'xyz', ankuenfte: 7, nahAnlegen: 'alle', grafik: 'akku' });
  assert.equal(s.einfahren, undefined);
  assert.equal(s.ankuenfte, undefined);
  assert.equal(s.nahAnlegen, 'alle');
  assert.equal(s.grafik, 'akku');
  for (const w of WAHLEN) for (const [id] of w.stufen) assert.equal(pruefen({ [w.name]: id })[w.name], id, `${w.name}=${id}`);
});

test('Kaputte oder fremde Werte ergeben Grundwerte', () => {
  for (const roh of [null, undefined, 5, 'text', [], { unbekannt: true }]) assert.deepEqual(pruefen(roh), {}, JSON.stringify(roh));
});

test('ruhig: alter Wert ohne Merker ist unsicher, mit Merker eigene Wahl', () => {
  assert.deepEqual(pruefen({ ruhig: true }), { ruhig: true, ruhigUnsicher: true });
  assert.deepEqual(pruefen({ ruhig: false, ruhigSelbst: true }), { ruhig: false, ruhigSelbst: true });
  assert.deepEqual(pruefen({ ruhigSelbst: true }), {}, 'Merker ohne Wert zählt nicht');
});

test('Alle Schalter haben Namen und Klasse', () => {
  for (const s of SCHALTER) assert.ok(s.name && s.klasse && s.titel, s.name);
});
