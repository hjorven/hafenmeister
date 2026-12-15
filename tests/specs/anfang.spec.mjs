// Stufe 0 "Ein Poller am Strand" (Paket P98, docs/stufe0.md): Start am Strand im echten Spiel.
// Automatische Tests starten sonst mit dem alten Steg (anfang-regeln.js stufe0Standard), hier mit ?stufe0=an.
import { test, expect } from '../helpers.mjs';

async function oeffne(page, query = '') {
  await page.goto(`./?stufe0=an${query}`);
  await page.waitForFunction(() => window.hafenmeister?.anfang && window.hafenmeister.time > 0.5, null, { timeout: 45_000, polling: 100 });
}
const zustand = (page) => page.evaluate(() => {
  const g = window.hafenmeister;
  const a = g.sim.state.modules.anfang;
  return { aktiv: g.anfang.aktiv(), geld: g.sim.state.money, planken: a?.planken, boxen: a?.boxen.length, runden: a?.verleih.runden.length,
    plaetze: g.sim.availableBerths().map((b) => b.id), stufe0: document.body.classList.contains('hm-stufe0') };
});

test('Stufe 0: Start am Strand, Planke, Verleih, Laden, Ziel', async ({ page, problems }) => {
  await oeffne(page);
  let z = await zustand(page);
  expect(z.aktiv).toBe(true);
  expect(z.geld).toBe(0);
  expect(z.plaetze).toEqual([]);
  expect(z.stufe0).toBe(true);
  await expect(page.locator('#btn-build'), 'Bauen gibt es erst ab Stufe 1').toBeHidden();
  await expect(page.locator('#hm-zielbrett')).toContainText('Stufe 0');

  // Begrüßung, dann los
  const gruss = page.locator('.hm-af-gruss');
  await expect(gruss).toBeVisible();
  await expect(gruss).toContainText('Ein Poller am Strand');
  await page.locator('[data-af="los"]').click();
  await expect(gruss).toBeHidden();

  // Erster Gast am Bollerwagen: antippen, Ruderboot dreht eine Runde
  const gast = page.locator('[data-af="gast"]');
  await expect(gast).toBeVisible({ timeout: 20_000 });
  await gast.click({ force: true });
  await expect.poll(async () => (await zustand(page)).runden).toBe(1);

  // Erste Planke: Schild am Steg
  await page.evaluate(() => { window.hafenmeister.sim.state.money = 30; });
  const steg = page.locator('[data-af="steg"]');
  await expect(steg).toBeVisible();
  await expect(steg).toContainText('Planke');
  await steg.click({ force: true });
  await expect.poll(async () => (await zustand(page)).planken).toBe(1);

  // Laden am Bollerwagen öffnet und schließt
  await page.locator('[data-af="wagen"]').click({ force: true });
  await expect(page.locator('.hm-af-laden')).toBeVisible();
  await expect(page.locator('.hm-af-laden')).toContainText('Rettungsring');

  // Steg fertig bauen und Ziel erreichen: danach Stufe 1 wie früher
  await page.evaluate(() => {
    const g = window.hafenmeister;
    g.sim.state.money = 500;
    for (let i = 0; i < 60; i++) g.anfang.kaufen();
  });
  z = await zustand(page);
  expect(z.boxen).toBe(4);
  expect(z.plaetze.length).toBe(4);
  await page.evaluate(() => { window.hafenmeister.sim.state.stageGuests = 99; });
  await expect.poll(async () => (await zustand(page)).aktiv, { timeout: 20_000 }).toBe(false);
  z = await zustand(page);
  expect(z.stufe0).toBe(false);
  await expect(page.locator('#btn-build')).toBeVisible();
  // Seit P95 steht das Ausbau-Ziel erst beim ersten möglichen Schritt im Bild: "Stufe 0" ist nicht mehr zu sehen
  await expect(page.locator('#hm-zielbrett').getByText('Stufe 0')).toBeHidden();
  expect(problems).toEqual([]);
});

test('Stufe 0 bleibt nach dem Neuladen', async ({ page, problems }) => {
  await oeffne(page);
  await page.locator('[data-af="los"]').click();
  await page.evaluate(() => { const g = window.hafenmeister; g.sim.state.money = 40; for (let i = 0; i < 3; i++) g.anfang.kaufen(); g.spielstand?.speichern?.(); });
  await page.waitForTimeout(1200);
  await page.reload();
  await page.waitForFunction(() => window.hafenmeister?.anfang && window.hafenmeister.time > 0.5, null, { timeout: 45_000 });
  const z = await zustand(page);
  expect(z.aktiv).toBe(true);
  expect(z.planken).toBe(3);
  await expect(page.locator('.hm-af-gruss'), 'Begrüßung nur beim ersten Mal').toBeHidden();
  expect(problems).toEqual([]);
});

test('Ohne ?stufe0=an starten Tests mit dem alten Steg', async ({ game }) => {
  await game.page.waitForFunction(() => !!window.hafenmeister.sim?.state, null, { timeout: 15_000 });
  const z = await game.page.evaluate(() => ({ an: window.hafenmeister.sim.state.modules?.anfang, plaetze: window.hafenmeister.sim.availableBerths().length }));
  expect(z.an).toBeUndefined();
  expect(z.plaetze).toBe(4);
});
