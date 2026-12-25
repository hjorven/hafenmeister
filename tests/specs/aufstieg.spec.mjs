// Aufstieg feiern (docs/aufstieg.md, P16): Aufstieg zeigt die Feier, Weiter schließt sie,
// das Spiel läuft danach weiter, der Knopf bleibt auf jedem Gerät erreichbar.
import { test, expect, isTouchProject } from '../helpers.mjs';

async function press(locator, testInfo) {
  if (isTouchProject(testInfo)) await locator.tap();
  else await locator.click();
}

// Die Feier hat eine oder zwei Seiten (W2-27: erst Vorher-Nachher, dann was neu ist): Weiter bis sie zu ist.
async function weiterBisZu(page, testInfo) {
  const feier = page.locator('#hm-feier');
  const weiter = page.locator('.hm-feier-weiter');
  for (let i = 0; i < 3 && await feier.isVisible(); i++) {
    if (!await weiter.count()) { await page.waitForTimeout(300); continue; }   // Karte blendet gerade aus
    await expect(weiter).toBeInViewport();
    await press(weiter, testInfo);
    await page.waitForTimeout(350);
  }
  await expect(feier).toBeHidden();
}

async function aufsteigen(page) {
  await page.evaluate(() => {
    const g = window.hafenmeister;
    const st = g.sim.state;
    const ziel = g.sim.ctx.rules.stageGoals[st.stage];
    st.stageGuests = ziel.guests;
    st.ratings = st.ratings.map(() => 5);
    st.money = ziel.cost + 100;
    if (g.paused) g.setPaused(false);
    g.sim.advanceStage();
  });
}

test('Aufstieg: Feier erscheint, Weiter schließt sie und das Spiel läuft weiter', async ({ game }, testInfo) => {
  test.setTimeout(90_000);
  const { page } = game;
  await page.waitForFunction(() => !!window.hafenmeister.sim && !!window.hafenmeister.aufstieg, null, { timeout: 15_000 });
  await page.evaluate(() => {
    const g = window.hafenmeister;
    g.sim.newGame(42);
    g.einstieg?.beenden?.();
    const st = g.sim.state;
    const ziel = g.sim.ctx.rules.stageGoals[st.stage];
    st.stageGuests = ziel.guests;
    st.ratings = st.ratings.map(() => 5);
    st.money = ziel.cost + 100;
    if (g.paused) g.setPaused(false);
    g.sim.advanceStage();
  });
  const feier = page.locator('#hm-feier');
  await expect(feier).toBeVisible();
  await expect(page.locator('.hm-feier-titel')).toHaveText('Dorfhafen am See');
  expect(await page.evaluate(() => window.hafenmeister.paused), 'Spiel pausiert während der Feier').toBe(true);
  await weiterBisZu(page, testInfo);
  expect(await page.evaluate(() => window.hafenmeister.paused)).toBe(false);
  const chronik = await page.evaluate(() => window.hafenmeister.sim.state.modules.aufstieg.stufen);
  expect(chronik.map((s) => s.stufe)).toEqual([1]);
});

test('Aufstieg: neues Spiel ohne Neuladen schließt eine offene Feier', async ({ game }) => {
  test.setTimeout(60_000);
  const { page } = game;
  await page.waitForFunction(() => !!window.hafenmeister.sim && !!window.hafenmeister.aufstieg, null, { timeout: 15_000 });
  await page.evaluate(() => {
    const g = window.hafenmeister;
    g.einstieg?.beenden?.();
    if (g.paused) g.setPaused(false);
    g.aufstieg.zeigeStufe(3);
  });
  await expect(page.locator('#hm-feier')).toBeVisible();
  await page.evaluate(() => window.hafenmeister.sim.newGame(7));
  await expect(page.locator('#hm-feier')).toBeHidden();
  expect(await page.evaluate(() => window.hafenmeister.paused), 'Spiel läuft nach dem Schließen weiter').toBe(false);
  expect(await page.evaluate(() => window.hafenmeister.aufstieg.offen)).toBe(false);
});

// W2-27 (s6 B1, speichern C5): Wer die Seite in der Feier schließt, sieht sie beim nächsten Start wieder.
test('Aufstieg: offene Feier übersteht Speichern und Neuladen, nach Weiter ist sie weg', async ({ game }, testInfo) => {
  test.setTimeout(120_000);
  const { page } = game;
  await page.waitForFunction(() => !!window.hafenmeister.sim && !!window.hafenmeister.aufstieg && !!window.hafenmeister.spielstand, null, { timeout: 15_000 });
  await page.evaluate(() => { const g = window.hafenmeister; g.sim.newGame(42); g.einstieg?.beenden?.(); });
  await aufsteigen(page);
  await expect(page.locator('#hm-feier')).toBeVisible();
  const titel = await page.locator('.hm-feier-titel').textContent();
  expect(await page.evaluate(() => window.hafenmeister.sim.state.modules.aufstieg.offen)).toEqual([{ art: 'stufe', stufe: 2, from: 1 }]);
  expect(await page.evaluate(() => window.hafenmeister.spielstand.speichern()), 'Spielstand gespeichert').toBeTruthy();
  await page.reload();
  await page.waitForFunction(() => !!window.hafenmeister?.aufstieg && !!window.hafenmeister.sim?.state, null, { timeout: 30_000 });
  await page.evaluate(() => window.hafenmeister.einstieg?.beenden?.());
  await expect(page.locator('#hm-feier')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.hm-feier-titel')).toHaveText(titel);
  await weiterBisZu(page, testInfo);
  expect(await page.evaluate(() => window.hafenmeister.sim.state.modules.aufstieg.offen)).toEqual([]);
  expect(await page.evaluate(() => window.hafenmeister.spielstand.speichern())).toBeTruthy();
  await page.reload();
  await page.waitForFunction(() => !!window.hafenmeister?.aufstieg && !!window.hafenmeister.sim?.state, null, { timeout: 30_000 });
  await page.waitForTimeout(3000);
  await expect(page.locator('#hm-feier')).toBeHidden();
});

// W2-27 (s45 B3, s23 B2): Regel und nächstes Ziel stehen oben, ohne Scrollen; Kreativ ohne Ziele (kreativ B1)
test('Aufstieg: neue Regel und nächstes Ziel ohne Scrollen sichtbar, Kreativ-Feier ohne Ziele', async ({ game }, testInfo) => {
  test.setTimeout(90_000);
  const { page } = game;
  await page.waitForFunction(() => !!window.hafenmeister.sim && !!window.hafenmeister.aufstieg, null, { timeout: 15_000 });
  await page.evaluate(() => { const g = window.hafenmeister; g.einstieg?.beenden?.(); g.aufstieg.zeigeStufe(5); });
  const feier = page.locator('#hm-feier');
  await expect(feier).toBeVisible();
  // Bildseite überspringen, falls es ein Startbild gibt
  if (await page.locator('.hm-vergleich').count()) await press(page.locator('.hm-feier-weiter'), testInfo);
  await expect(page.locator('.hm-feier-regel')).toContainText('Hafensignal');
  await expect(page.locator('.hm-feier-ziel-gross')).toBeInViewport({ ratio: 1 });
  const imInhalt = await page.evaluate(() => {
    const i = document.querySelector('.hm-feier-inhalt').getBoundingClientRect();
    const z = document.querySelector('.hm-feier-ziel-gross').getBoundingClientRect();
    return z.top >= i.top - 1 && z.bottom <= i.bottom + 1;
  });
  expect(imInhalt, 'Nächstes Ziel steht über dem Rand des Inhalts').toBe(true);
  await weiterBisZu(page, testInfo);
  await page.evaluate(() => { const g = window.hafenmeister; g.sim.state.modules.kreativ = { an: true }; g.aufstieg.zeigeStufe(6); });
  await expect(feier).toBeVisible();
  if (await page.locator('.hm-vergleich').count()) await press(page.locator('.hm-feier-weiter'), testInfo);
  await expect(page.locator('.hm-feier-karte')).not.toContainText('Ziel');
  await expect(page.locator('.hm-feier-karte')).not.toContainText('So lief');
  await expect(page.locator('.hm-feier-karte')).toContainText('Weiter ausbauen');
  await weiterBisZu(page, testInfo);
});

// W2-27 (s6 B3, I5, C1): Regionsfeier der Ostsee nennt die Nordsee und bietet sie an
test('Regionsfeier: nennt die Nordsee mit Knopf, Satz zur Startstufe', async ({ game }, testInfo) => {
  test.setTimeout(60_000);
  const { page } = game;
  await page.waitForFunction(() => !!window.hafenmeister.sim && !!window.hafenmeister.aufstieg, null, { timeout: 15_000 });
  await page.evaluate(() => { const g = window.hafenmeister; g.einstieg?.beenden?.(); g.sim.state.testmodus = false; g.aufstieg.zeigeRegion(); });
  await expect(page.locator('#hm-feier')).toBeVisible();
  await expect(page.locator('.hm-feier-unter')).toHaveText(/^Von „.+“ bis „.+“ in /);
  if (await page.locator('.hm-vergleich').count()) await press(page.locator('.hm-feier-weiter'), testInfo);
  await expect(page.locator('.hm-feier-nordsee-kasten')).toContainText('Nordsee');
  await expect(page.locator('.hm-feier-nordsee')).toBeVisible();
  await weiterBisZu(page, testInfo);
});
