// Meldungs-Ordnung (web/js/ui/meldungen.js): höchstens eine schwebende Meldung zugleich, wichtigere zuerst.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waehle, VORRANG, init } from '../web/js/ui/meldungen.js';

test('höchster Vorrang gewinnt, bei Gleichstand der ältere Wunsch', () => {
  assert.equal(waehle([]), null);
  assert.equal(waehle([{ id: 'tipp', vorrang: VORRANG.tipp, seit: 1 }, { id: 'zettel', vorrang: VORRANG.zettel, seit: 2 }]), 'zettel');
  assert.equal(waehle([{ id: 'a', vorrang: 50, seit: 2 }, { id: 'b', vorrang: 50, seit: 1 }]), 'b');
});

test('Reihenfolge: Feier, Kartenwahl, Karte, Zettel, wartender Dauerlieger, Einstieg, Tipp, andere Dauerplatz-Meldungen', () => {
  const r = ['feier', 'kartenwahl', 'abschluss', 'zettel', 'dauerWartet', 'einstieg', 'tipp', 'dauer'].map((k) => VORRANG[k]);
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1] > r[i], `${i}`);
});

test('wunsch, darf, fertig: der Tipp wartet, bis der Zettel weg ist', () => {
  const game = {};
  init(game);
  const m = game.meldungen;
  m.wunsch('einstieg', VORRANG.tipp);
  assert.equal(m.darf('einstieg'), true);
  m.wunsch('zettel', VORRANG.zettel);
  assert.equal(m.darf('einstieg'), false);
  assert.equal(m.darf('zettel'), true);
  m.fertig('zettel');
  assert.equal(m.darf('einstieg'), true);
  // Der Tipp geht einer Dauerplatz-Meldung vor, ein wartender Dauerlieger mit Frist dem Tipp
  m.wunsch('dauer', VORRANG.dauer);
  assert.equal(m.darf('einstieg'), true);
  m.wunsch('dauer', VORRANG.dauerWartet);
  assert.equal(m.darf('dauer'), true);
  m.fertig('dauer');
  m.fertig('einstieg');
  assert.equal(m.stand().steht, null);
});

test('Kleine Neuigkeiten: nach einer, die gestanden hat, Atempause; wichtigere Meldungen kommen sofort', async () => {
  const { RUHE_MS, ruhig } = await import('../web/js/ui/meldungen.js');
  assert.ok(ruhig({ vorrang: VORRANG.logbuch }) && ruhig({ vorrang: VORRANG.wissen }) && ruhig({ vorrang: VORRANG.gaestebuch }));
  assert.ok(!ruhig({ vorrang: VORRANG.fotoauftrag }) && !ruhig({ vorrang: VORRANG.erfolg }) && !ruhig({ vorrang: VORRANG.funk }));
  const game = {};
  init(game);
  const m = game.meldungen;
  m.wunsch('logbuch', VORRANG.logbuch);
  m.wunsch('hafenwissen', VORRANG.wissen);
  assert.equal(m.darf('logbuch'), true);
  m.fertig('logbuch');
  // Atempause: Hafenwissen wartet, steht aber weiter in der Liste
  assert.equal(m.darf('hafenwissen'), false);
  assert.equal(m.stand().steht, null);
  assert.ok(m.stand().wartet.includes('hafenwissen'));
  // Ein Erfolg oder ein Funkspruch wartet nicht
  m.wunsch('erfolg', VORRANG.erfolg);
  assert.equal(m.darf('erfolg'), true);
  m.fertig('erfolg');
  assert.equal(m.darf('hafenwissen'), false);
  // Eine Neuigkeit, die nie stand, löst keine Pause aus
  const g2 = {};
  init(g2);
  g2.meldungen.wunsch('zettel', VORRANG.zettel);
  g2.meldungen.wunsch('gaestebuch', VORRANG.gaestebuch);
  g2.meldungen.fertig('gaestebuch');
  g2.meldungen.wunsch('logbuch', VORRANG.logbuch);
  g2.meldungen.fertig('zettel');
  assert.equal(g2.meldungen.darf('logbuch'), true);
  assert.ok(RUHE_MS >= 10000);
});

test('Anzeigezeit beim Vorspulen: 1x unverändert, 3x und 8x kürzer, nie unter LESEN_S', async () => {
  const { tempoFaktor, LESEN_S } = await import('../web/js/ui/meldungen.js');
  assert.equal(tempoFaktor(1, 25), 1);
  assert.equal(tempoFaktor(0, 25), 1);
  assert.equal(tempoFaktor(8, 5), 1, 'kurze Meldungen bleiben, wie sie sind');
  for (const [speed, sek] of [[3, 25], [8, 25], [3, 9], [8, 9], [8, 14], [8, 20]]) {
    const zeit = sek / tempoFaktor(speed, sek);
    assert.ok(zeit < sek, `${speed}x ${sek} s wird kürzer`);
    assert.ok(zeit >= LESEN_S - 1e-9, `${speed}x ${sek} s bleibt lesbar (${zeit})`);
  }
  assert.ok(Math.abs(25 / tempoFaktor(3, 25) - 25 / Math.sqrt(3)) < 1e-9);
  const game = { speed: 8 };
  init(game);
  assert.ok(Math.abs(game.meldungen.dauer(12) - LESEN_S) < 1e-9);
  assert.equal(game.meldungen.uhr(1, 4), 1);
});

// ------------------------------------------------------------ Meldungsbudget (P94)
test('Meldungsbudget: jede Meldungs-id im Code steht in MELDUNGSARTEN, und es werden nicht mehr', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { MELDUNGSARTEN, BUDGET_ARTEN, FENSTER, PLATZ } = await import('../web/js/ui/meldungen.js');
  const gefunden = new Map();   // id -> Dateien
  const merke = (id, datei) => gefunden.set(id, [...(gefunden.get(id) ?? []), datei]);
  const wurzel = new URL('../web/js/', import.meta.url).pathname;
  const lauf = (dir) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) lauf(p);
      else if (p.endsWith('.js')) {
        const s = fs.readFileSync(p, 'utf8');
        const kon = Object.fromEntries([...s.matchAll(/const\s+([A-Z_]+)\s*=\s*'([^']+)'/g)].map((m) => [m[1], m[2]]));
        const datei = path.relative(wurzel, p);
        for (const m of s.matchAll(/meldungen\??\.wunsch\??\.?\(\s*(?:'([^']+)'|([A-Za-z_]+))/g)) {
          const id = m[1] ?? kon[m[2]];
          if (id) merke(id, datei);
          else if (!['id', 'p'].includes(m[2])) assert.fail(`${datei}: Meldungs-id ${m[2]} nicht lesbar, bitte als Text oder const ... = '...' schreiben`);
        }
        for (const m of s.matchAll(/meldungen\??\.anmelden\??\.?\(\s*'[^']*'\s*,\s*(?:'([^']+)'|([A-Z_]+))/g)) {
          const id = m[1] ?? kon[m[2]];
          assert.ok(id, `${datei}: Meldungs-id ${m[2]} nicht lesbar`);
          merke(id, datei);
        }
      }
    }
  };
  lauf(wurzel);
  for (const f of FENSTER) merke(f.id, 'ui/meldungen.js FENSTER');
  for (const p of PLATZ) merke(p.id, 'ui/meldungen.js PLATZ');
  const fremd = [...gefunden.keys()].filter((id) => !MELDUNGSARTEN.includes(id));
  assert.deepEqual(fremd, [], `Neue Meldungsart ${fremd.map((id) => `${id} (${gefunden.get(id).join(', ')})`).join('; ')}: nur gegen eine alte, die zusammengelegt wird (docs/meldungen.md, Meldungsbudget)`);
  const tot = MELDUNGSARTEN.filter((id) => !gefunden.has(id));
  assert.deepEqual(tot, [], 'Arten in MELDUNGSARTEN, die kein Modul mehr nutzt: aus der Liste nehmen und BUDGET_ARTEN senken');
  assert.equal(new Set(MELDUNGSARTEN).size, MELDUNGSARTEN.length);
  assert.ok(MELDUNGSARTEN.length <= BUDGET_ARTEN, `${MELDUNGSARTEN.length} Arten, Budget ${BUDGET_ARTEN}`);
  assert.ok(BUDGET_ARTEN <= 28, 'Budget nicht erhöhen (Stand 14.12.2026: 28)');
});
