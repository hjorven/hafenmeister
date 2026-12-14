// Prüft die Roadmap-Übersicht (tools/roadmap.mjs): Erkennt sie alle Pakete aus
// docs/roadmap.md? Ob Daten und Bild aktuell sind, prüft hier niemand: das erledigt
// nach jedem Merge die Action "Roadmap-Übersicht" (.github/workflows/roadmap.yml).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { erzeuge, klasse } from '../tools/roadmap.mjs';

const md = readFileSync(new URL('../docs/roadmap.md', import.meta.url), 'utf8');
const d = erzeuge(md);

test('alle Pakete P01 bis P66 (außer dem freien P56) haben Titel und Welle', () => {
  for (let n = 1; n <= 66; n++) {
    if (n === 56) continue;
    const id = 'P' + String(n).padStart(2, '0');
    const p = d.pakete.find((x) => x.id === id);
    assert.ok(p, `${id} fehlt in den Pakettabellen`);
    assert.ok(p.titel.length > 3, `${id} ohne Titel`);
    assert.ok(Number.isInteger(p.welle), `${id} ohne Welle`);
  }
});

test('Wellen 0 bis 5 mit Titel, jede Zählung passt', () => {
  for (let n = 0; n <= 5; n++) {
    const w = d.wellen.find((x) => x.nr === n);
    assert.ok(w && w.titel, `Welle ${n} fehlt oder hat keinen Titel`);
    const summe = ['erledigt', 'teilweise', 'arbeit', 'frage', 'offen', 'entfaellt'].reduce((s, k) => s + w.zaehler[k], 0);
    assert.equal(summe, w.pakete.length);
  }
});

test('Statuswörter werden erkannt', () => {
  assert.equal(klasse('erledigt (PR 149)'), 'erledigt');
  assert.equal(klasse('erledigt bis auf den Einstieg-Text'), 'teilweise');
  assert.equal(klasse('Regel erledigt; Anzeige offen'), 'teilweise');
  assert.equal(klasse('in Arbeit (PR 200)'), 'arbeit');
  assert.equal(klasse('Ausfahrende Boote (aufgegangen in P66)'), 'entfaellt');
  assert.equal(klasse('offen, kommt mit P28'), null);
  assert.equal(klasse('neu'), null);
});

test('Einzelpunkte hängen an existierenden Paketen', () => {
  const ids = new Set(d.pakete.map((p) => p.id));
  assert.ok(d.punkte.length > 150);
  for (const x of d.punkte) for (const id of x.pakete) assert.ok(ids.has(id), `${x.code} verweist auf unbekanntes ${id}`);
});

test('Bilder der Roadmap: Datei vorhanden, Paket bekannt, nicht zu groß', async () => {
  const { readdirSync, statSync } = await import('node:fs');
  const { leseBilder } = await import('../tools/roadmap.mjs');
  const bilder = leseBilder();
  const ordner = new URL('../web/roadmap/bilder/', import.meta.url);
  const dateien = new Set(readdirSync(ordner));
  const mit = erzeuge(md, undefined, bilder);
  for (const b of mit.bilder) {
    assert.ok(dateien.has(b.datei), `${b.datei} fehlt in web/roadmap/bilder/`);
    assert.ok(statSync(new URL(b.datei, ordner)).size <= 80_000, `${b.datei} ist größer als 80 KB (bash tools/roadmap-bild.sh)`);
    assert.ok(b.pakete.length, `${b.datei} gehört zu keinem Paket`);
  }
});

// Damit der Ordner nicht mit jedem Screenshot weiter wächst (Repo-Aufräumen Dezember 2026):
// festes Maß aus tools/roadmap-bild.sh, höchstens 3 Bilder je Paket, keine verwaisten Dateien.
function jpegMass(buf) {
  for (let i = 2; i + 9 < buf.length;) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}

test('Bilder der Roadmap: höchstens 800 px, 3 je Paket, keine verwaisten Dateien, Ordner unter 8 MB', async () => {
  const { readdirSync, statSync } = await import('node:fs');
  const { leseBilder } = await import('../tools/roadmap.mjs');
  const bilder = leseBilder();
  const ordner = new URL('../web/roadmap/bilder/', import.meta.url);
  const gelistet = new Set(bilder.map((b) => b.datei));
  let summe = 0;
  for (const datei of readdirSync(ordner)) {
    assert.ok(gelistet.has(datei), `${datei} liegt in web/roadmap/bilder/, steht aber nicht in docs/roadmap-bilder.json`);
    summe += statSync(new URL(datei, ordner)).size;
  }
  assert.ok(summe < 8_000_000, `web/roadmap/bilder/ hat ${Math.round(summe / 1e5) / 10} MB, erlaubt sind 8 MB`);
  const jePaket = new Map();
  for (const b of bilder) {
    const mass = jpegMass(readFileSync(new URL(b.datei, ordner)));
    assert.ok(mass, `${b.datei} ist kein JPEG`);
    assert.ok(Math.max(mass.w, mass.h) <= 800, `${b.datei} ist ${mass.w} x ${mass.h} px, erlaubt sind 800 (bash tools/roadmap-bild.sh)`);
    for (const p of b.pakete) jePaket.set(p, (jePaket.get(p) || 0) + 1);
  }
  for (const [p, n] of jePaket) assert.ok(n <= 3, `${p} hat ${n} Bilder, erlaubt sind 3: das älteste herausnehmen`);
});
