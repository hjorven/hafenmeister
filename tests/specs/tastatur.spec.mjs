// PC-Tastatur zusammen mit offenen Fenstern (Prüfwelle 29.11.2026, docs/zusammenspiel.md):
// - immer nur ein großes Fenster (ui/fenster.js): N, J, T, B, P und F1 schließen das vorige
// - Pfeiltasten blättern in Logbuch und Statistik und schieben dann nicht die Karte
// - Taste 1 im Baumenü drückt nicht "Schließen"
// - Texte sagen am PC "klicken" statt "tippen"
import { test, expect, ohneEinstieg } from '../helpers.mjs';

test.skip(({ projekt }) => projekt !== 'pc', 'Tastatur gibt es nur am PC');

async function taste(page, k) {
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press(k);
  await page.waitForTimeout(300);
}
const offen = (page) => page.evaluate(() => {
  const g = window.hafenmeister;
  return {
    gaestebuch: !!g.gaestebuch?.offen, logbuch: !!g.logbuch?.offen, statistik: !!g.statistik?.offen?.(),
    bauen: document.body.classList.contains('building'), foto: !!g.foto?.aktiv,
    tastenhilfe: document.querySelector('.pc-help')?.hidden === false,
  };
});

test('Fenster per Taste: immer nur eins offen, Pfeile blättern statt zu schieben', async ({ game }) => {
  test.setTimeout(120_000);
  const { page } = game;
  await ohneEinstieg(page);
  await page.waitForFunction(() => window.hafenmeister.sim?.state && window.hafenmeister.logbuch && window.hafenmeister.statistik, null, { timeout: 30_000 });

  for (const [a, b, soll] of [['n', 'j', 'logbuch'], ['j', 't', 'statistik'], ['t', 'b', 'bauen'], ['b', 'p', 'foto'], ['p', 'F1', 'tastenhilfe'], ['F1', 'n', 'gaestebuch']]) {
    await taste(page, a);
    await taste(page, b);
    const o = await offen(page);
    expect(Object.entries(o).filter(([, v]) => v).map(([k]) => k), `${a} dann ${b}`).toEqual([soll]);
    for (let i = 0; i < 3; i++) await taste(page, 'Escape');
    await page.evaluate(() => { const g = window.hafenmeister; g.foto?.aus?.(); g.setPaused(false); });
  }

  // Pfeiltasten im Logbuch: Karte bleibt stehen
  await taste(page, 'j');
  const x0 = await page.evaluate(() => window.hafenmeister.camera.target.x);
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowLeft');
  const x1 = await page.evaluate(() => window.hafenmeister.camera.target.x);
  expect(Math.abs(x1 - x0), 'Pfeiltaste im Logbuch schiebt die Karte').toBeLessThan(0.1);
  await taste(page, 'Escape');

  // Taste 1 im Baumenü schließt es nicht
  await taste(page, 'b');
  await taste(page, '1');
  expect(await page.evaluate(() => document.body.classList.contains('building')), 'Taste 1 hat das Baumenü geschlossen').toBe(true);
  await taste(page, 'Escape');
});

test('Texte am PC sagen klicken statt tippen', async ({ game }) => {
  const { page } = game;
  await page.waitForFunction(() => !!window.hafenmeister.sim?.state, null, { timeout: 30_000 });
  const t = await page.evaluate(async () => {
    const { wort } = await import('./js/core/geraet.js');
    const { KARTEN } = await import('./js/features/hilfe.js');
    return { wort: wort('Tippe', 'Klicke'), hilfe: KARTEN[0].text };
  });
  expect(t.wort).toBe('Klicke');
  expect(t.hilfe).toContain('anklicken fährt hin');
  expect(t.hilfe).not.toMatch(/antippen/i);
});
