// W2-20 "Einstieg erklärt Anlegen und Liegegeld" im echten Spiel (Regeln: tests/einstieg-anlegen.test.mjs).
// Stufe 0 mit ?stufe0=an: Hilfe zeigt den Strand, "Einstieg wiederholen" vor der ersten Box sagt, worauf er wartet,
// die erste Box bringt sofort ein Gastboot, und der Einstieg beginnt mit "Die ersten Gäste" (Zähler: 4 Schritte).
import { test, expect } from '../helpers.mjs';

async function oeffne(page) {
  await page.goto('./?stufe0=an');
  await page.waitForFunction(() => window.hafenmeister?.anfang && window.hafenmeister.einstieg?.laeuft && window.hafenmeister.hilfe
    && window.hafenmeister.time > 0.5, null, { timeout: 45_000, polling: 100 });
}

test('Stufe 0: Hilfe, Einstieg wartet auf die erste Box, dann kommt das erste Gastboot', async ({ page, problems }) => {
  await oeffne(page);
  const los = page.locator('[data-af="los"]');
  if (await los.isVisible()) await los.click();

  // Hilfe kennt Stufe 0 (einstieg B3): Strand-Karten, alle Bilder vorhanden, kein "Bauen"
  const karten = await page.evaluate(() => window.hafenmeister.hilfe.karten().map((k) => k.titel));
  expect(karten).toContain('Planke für Planke');
  expect(karten).toContain('Ruderboot verleihen');
  expect(karten).not.toContain('Bauen');
  const fehlend = await page.evaluate(async () => {
    const { PIXEL } = await import('./js/ui/pixel-symbole.js');
    const { stufe0Karten } = await import('./js/features/hilfe.js');
    return stufe0Karten().map((k) => k.bild).filter((b) => !PIXEL[b]);
  });
  expect(fehlend).toEqual([]);
  await page.evaluate(() => window.hafenmeister.hilfe.oeffnen());
  const tafel = page.locator('#hm-hilfe');
  await expect(tafel).toBeVisible();
  await expect(tafel.locator('li')).toHaveCount(6);
  await expect(tafel).toContainText('Planke für Planke');

  // "Einstieg wiederholen" vor der ersten Box: eine Blase sagt, dass er mit der Box beginnt (einstieg B4)
  await tafel.getByRole('button', { name: 'Einstieg wiederholen' }).click();
  const tipp = page.locator('.hm-tipp');
  await expect(tipp).toBeVisible({ timeout: 30_000 });
  await expect(tipp).toContainText('ersten Box');
  expect(await page.evaluate(() => window.hafenmeister.einstieg.laeuft())).toBe(false);
  await tipp.getByRole('button', { name: 'Gut' }).click();
  await expect(tipp).toBeHidden();

  // Erste Box: Das Gastboot kommt noch heute, der Einstieg beginnt (einstieg A1)
  const tag = await page.evaluate(() => {
    const g = window.hafenmeister;
    g.sim.state.money = 40;
    for (let i = 0; i < 11; i++) g.anfang.kaufen();
    return g.sim.state.day;
  });
  await expect.poll(() => page.evaluate(() => window.hafenmeister.einstieg.laeuft()), { timeout: 20_000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => Object.values(window.hafenmeister.sim.state.boats).filter((b) => !b.stationed).length),
    { timeout: 60_000, intervals: [250] }).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.hafenmeister.sim.state.day), 'das Boot kommt am selben Tag').toBe(tag);
  await expect.poll(() => page.evaluate(() => window.hafenmeister.einstieg.schritt()), { timeout: 30_000 }).toMatch(/willkommen|anlegen/);
  await expect(tipp).toBeVisible();
  const zaehler = await page.evaluate(() => document.querySelector('.hm-tipp .zaehler')?.textContent);
  expect(zaehler).toMatch(/von 4$/);
  // Während des Einstiegs keine zweite Aufforderung (einstieg B5): kein Tau "Leine annehmen"
  expect(await page.evaluate(() => window.hafenmeister.leinen?.angebote?.().length ?? 0)).toBe(0);
  expect(problems).toEqual([]);
});
