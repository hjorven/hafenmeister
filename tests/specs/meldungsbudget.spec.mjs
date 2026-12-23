// Meldungsbudget zur Laufzeit (docs/meldungen.md, seit Welle 2 W2-01): Im laufenden Spiel melden alle Module ihre
// Meldungsart selbst an (game.meldungen.art). Gezählt wird nach dem Start: nicht mehr als BUDGET_ARTEN Arten, genau
// die Arten, die der Code nutzt (tests/meldungen.test.mjs sucht sie im Quelltext), und kein Wunsch ohne Art.
import fs from 'node:fs';
import path from 'node:path';
import { test, expect, WEB } from '../helpers.mjs';
import { meldungsArtenImCode } from '../meldungsarten.mjs';

test.skip(({ projekt }) => projekt !== 'handy', 'Zählt nur Module, nicht das Layout: ein Gerät reicht');

test('Meldungsbudget: alle Arten sind zur Laufzeit angemeldet, nicht mehr als das Budget', async ({ game }) => {
  const { page } = game;
  const { FENSTER, PLATZ, BUDGET_ARTEN } = await import('../../web/js/ui/meldungen.js');
  const { angemeldet } = meldungsArtenImCode(fs, path, path.join(WEB, 'js'), FENSTER, PLATZ);
  // Nachgeladene Module (Havarie, Jugendtraining) melden ihre Art im Feature selbst, also schon beim Start
  await page.waitForFunction(() => window.hafenmeister.meldungen?.arten?.().length > 0, null, { timeout: 30_000 });
  const lauf = await page.evaluate(() => ({
    arten: window.hafenmeister.meldungen.arten(),
    unbekannt: window.hafenmeister.meldungen.unbekannt(),
  }));
  const ids = lauf.arten.map((a) => a.id).sort();
  expect(ids, 'Arten im Spiel wie im Code (game.meldungen.art in init jedes Moduls)').toEqual([...angemeldet.keys()].sort());
  const budget = lauf.arten.reduce((s, a) => s + (a.budget ?? 1), 0);
  expect(budget, `Meldungsbudget ${BUDGET_ARTEN}`).toBeLessThanOrEqual(BUDGET_ARTEN);
  expect(lauf.unbekannt, 'Wünsche ohne angemeldete Art').toEqual([]);
});
