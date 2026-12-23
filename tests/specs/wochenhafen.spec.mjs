// Wochenhafen (P42, F42, docs/wochenhafen.md): Spielart unter Neues Spiel, fester Hafen der Kalenderwoche,
// Chip links, nach 30 Spieltagen festes Ergebnis und Ergebniskarte als Bild.
import { test, expect, isTouchProject } from '../helpers.mjs';

async function press(locator, testInfo) {
  await locator.scrollIntoViewIfNeeded();
  if (isTouchProject(testInfo)) await locator.tap();
  else await locator.click();
}
async function bereit(page) {
  await page.waitForFunction(() => !!window.hafenmeister?.sim?.state && !!window.hafenmeister.spielstand, null, { timeout: 30_000, polling: 100 });
  await page.evaluate(() => window.hafenmeister.einstieg?.beenden?.());
}

test('Wochenhafen: gründen, Chip, nach 30 Tagen Ergebniskarte, Ergebnis bleibt fest', async ({ game }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc' && testInfo.project.name !== 'handy', 'reicht auf PC und Handy');
  test.setTimeout(240_000);
  const { page } = game;
  // Feste Kalenderwoche (Mittwoch, KW 24/2026): Die Welt hängt an der Woche, der Test nicht am Tag des Laufs
  // und nicht an einem Wochenwechsel zwischen Erwartung und Spielstart. Nur Date steht, Uhren und Takte laufen.
  await page.clock.setFixedTime(new Date('2026-06-10T12:00:00+02:00'));
  await bereit(page);
  await page.evaluate(() => window.hafenmeister.spielstand.neuesSpiel());
  await press(page.locator('[aria-labelledby="hm-neu-spielart"] [data-wert="woche"]'), testInfo);
  await expect(page.locator('#hm-neu-woche')).toContainText('Wochenhafen KW');
  // Welt und Regeln stehen fest: keine Küsten-, Stegbild- oder Regelwahl, kein Code-Feld
  await expect(page.locator('#hm-neu-hf')).toHaveCount(0);
  await expect(page.locator('#hm-neu-steg')).toHaveCount(0);
  await expect(page.locator('#hm-neu-code')).toHaveCount(0);
  const erwartet = await page.evaluate(async () => {
    const m = await import('./js/data/wochenhafen.js');
    const k = m.isoWoche(new Date());
    return { ...m.wochenWelt(k.jahr, k.woche), kw: k };
  });
  await Promise.all([page.waitForEvent('load'), press(page.locator('#hm-neu-los'), testInfo)]);
  await bereit(page);
  await page.waitForFunction(() => !!window.hafenmeister.wochenhafen, null, { timeout: 30_000 });
  const st = await page.evaluate(() => { const s = window.hafenmeister.sim.state; return { seed: s.seed, w: s.modules.wochenhafen, h: s.modules.herausforderung ?? null }; });
  expect(erwartet.kw).toEqual({ jahr: 2026, woche: 24 });
  expect(st.seed).toBe(erwartet.seed);
  expect(st.w).toEqual({ jahr: erwartet.jahr, woche: erwartet.woche, ergebnis: null });
  expect(st.h?.regeln ?? []).toEqual(erwartet.regeln);
  await expect(page.locator('#hm-woche')).toContainText(`KW ${erwartet.woche} · Tag 1/30`);

  // Bis über Tag 30 hinaus spielen
  await page.evaluate(() => { const g = window.hafenmeister; g.setPaused(true); for (let i = 0; i < 500 && g.sim.state.day <= 30; i++) g.sim.fastForward(10000); });
  // Die Ergebniskarte wartet, bis der Tagesabschluss weg ist (wochenhafen.js). Der schließt nach echter Zeit, bei
  // 1 bis 2 Bildern je Sekunde in der CI aber erst nach über 30 s: wie ein Spieler wegtippen (Welle 1, tests A1).
  await expect.poll(async () => page.evaluate(() => {
    const g = window.hafenmeister;
    if (g.tagesabschluss?.beschaeftigt?.()) g.tagesabschluss.schliesse();
    return !!document.querySelector('#hm-woche-bild');
  }), { timeout: 60_000 }).toBe(true);
  await expect(page.locator('#hm-woche-bild')).toBeVisible();
  const ergebnis = await page.evaluate(() => window.hafenmeister.sim.state.modules.wochenhafen.ergebnis);
  expect(ergebnis.tag).toBe(30);
  expect(ergebnis.gaeste).toBeGreaterThan(0);
  const src = await page.getAttribute('#hm-woche-bild', 'src');
  expect(src.startsWith('data:image/png')).toBe(true);
  await press(page.locator('#hm-woche-weiter'), testInfo);
  await expect(page.locator('.hm-save-backdrop[data-art="wochenhafen"]')).toHaveCount(0);
  await expect(page.locator('#hm-woche')).toContainText('Ergebnis');

  // Weiterspielen ändert das Ergebnis nicht
  await page.evaluate(() => { const g = window.hafenmeister; for (let i = 0; i < 40; i++) g.sim.fastForward(10000); });
  expect(await page.evaluate(() => window.hafenmeister.sim.state.modules.wochenhafen.ergebnis)).toEqual(ergebnis);
});
