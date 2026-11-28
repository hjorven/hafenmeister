// Herausforderungen (P42, F21, docs/herausforderungen.md): unter Neues Spiel Sonderregeln wählen, sie stehen
// fest im Spielstand, die Liste der Häfen nennt sie, das Baumenü sperrt das Hafenbüro, der Code trägt sie weiter.
import { test, expect, isTouchProject } from '../helpers.mjs';
import { codeLesen } from '../../web/js/data/hafencode.js';

async function press(locator, testInfo) {
  await locator.scrollIntoViewIfNeeded();
  if (isTouchProject(testInfo)) await locator.tap();
  else await locator.click();
}
async function bereit(page) {
  await page.waitForFunction(() => !!window.hafenmeister?.sim?.state && !!window.hafenmeister.spielstand, null, { timeout: 30_000, polling: 100 });
  await page.evaluate(() => window.hafenmeister.einstieg?.beenden?.());
}

test('Herausforderung: Regeln wählen, gründen, Liste, Code, keine Motorboote', async ({ game }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc' && testInfo.project.name !== 'handy', 'reicht auf PC und Handy');
  test.setTimeout(150_000);
  const { page } = game;
  await bereit(page);
  await page.evaluate(() => window.hafenmeister.spielstand.neuesSpiel());
  const segler = page.locator('[data-regel="segler"]');
  await press(segler, testInfo);
  await expect(segler).toHaveAttribute('aria-checked', 'true');
  await press(page.locator('[data-regel="ohneBuero"]'), testInfo);
  await press(page.locator('[data-regel="ohneBuero"]'), testInfo);   // wieder ab
  await press(page.locator('[data-regel="doppelt"]'), testInfo);
  await expect(page.locator('#hm-neu-hf-info')).toContainText('Motorboote bleiben weg');
  // Kreativ hat keine Herausforderung
  await press(page.locator('.hm-sp-k[data-wert="true"]').first(), testInfo);
  await expect(page.locator('#hm-neu-hf')).toHaveCount(0);
  await press(page.locator('.hm-sp-k[data-wert="false"]').first(), testInfo);
  await expect(page.locator('[data-regel="doppelt"]')).toHaveAttribute('aria-checked', 'true');
  await Promise.all([page.waitForEvent('load'), press(page.locator('#hm-neu-los'), testInfo)]);
  await bereit(page);
  expect(await page.evaluate(() => window.hafenmeister.sim.state.modules.herausforderung)).toEqual({ regeln: ['segler', 'doppelt'] });

  // Ein paar Spielstunden: kein Gast mit Motor
  await page.evaluate(() => { const g = window.hafenmeister; g.sim.fastForward(400); });
  const motor = await page.evaluate(() => Object.values(window.hafenmeister.sim.state.boats).filter((b) => !b.stationed && b.motor).length);
  expect(motor).toBe(0);

  // Spielstände: Liste nennt die Herausforderung, Code trägt sie
  await page.evaluate(() => window.hafenmeister.spielstand.oeffnen());
  await expect(page.locator('.hm-sp-platz.aktiv .hm-sp-zeile').first()).toContainText('Herausforderung (Nur Segler, Doppelt)');
  await press(page.locator('#hm-code-teilen'), testInfo);
  const code = (await page.locator('#hm-code-text').textContent()).trim();
  expect(codeLesen(code).hafen.regeln).toEqual(['segler', 'doppelt']);

  // Code öffnen: Regeln stehen fest, Knöpfe gesperrt
  await page.evaluate((c) => window.hafenmeister.spielstand.ausCode(c), code);
  await expect(page.locator('#hm-neu-code-info')).toContainText('Herausforderung: Nur Segler, Doppelt');
  await expect(page.locator('[data-regel="segler"]')).toBeDisabled();
  await expect(page.locator('[data-regel="segler"]')).toHaveAttribute('aria-checked', 'true');
});

test('Herausforderung ohne Hafenbüro: Baumenü zeigt es gesperrt', async ({ game }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc', 'Baumenü prüfen die anderen Tests auf allen Geräten');
  const { page } = game;
  await page.goto('./?stufe=3');
  await page.waitForFunction(() => !!window.hafenmeister?.sim?.state && !!window.hafenmeister.bauen, null, { timeout: 30_000 });
  await page.evaluate(() => { const g = window.hafenmeister; g.einstieg?.beenden?.(); g.sim.state.modules.herausforderung = { regeln: ['ohneBuero'] }; g.setPaused(true); });
  await press(page.locator('#btn-build'), testInfo);
  await press(page.locator('#card .bau-tab', { hasText: 'Hafen' }).first(), testInfo);
  await expect(page.locator('#card [data-bau="hafen:buero"]')).toContainText('Herausforderung: ohne Hafenbüro');
  const r = await page.evaluate(() => { const g = window.hafenmeister; g.sim.state.money = 1e6; return g.sim.upgradeOffice(); });
  expect(r.ok).toBe(false);
  expect(await page.evaluate(() => window.hafenmeister.sim.state.office)).toBe(0);
});
