// Nordsee: Das Ereignis des Tages (Sommertag, Nebel, Sturm ...) übersteht Speichern und Laden
// (Zeitraffer-Abnahme 30.11.2026 auf b56c868: in jedem Nordsee-Lauf 4 bis 9 von 16 Speicherprüfungen mit
// anderem Ereignis nach dem Laden, an der Ostsee keine).
//
// Ursache: events.js schrieb bei 'region' den Planer in den Spielstand. Beim Laden eines Nordsee-Spielstands
// kommt 'region' noch vor der Übernahme im Takt; der Planer stand da noch auf dem leeren Anfang (Ostsee) und
// überschrieb das gespeicherte Ereignis.
import { test, expect, ohneEinstieg } from '../helpers.mjs';

test.skip(({ projekt }) => projekt !== 'pc', 'Regel ohne Bedienung, am PC geprüft');

async function laden(page, q) {
  await page.goto(q);
  await page.waitForFunction(() => window.hafenmeister?.sim?.state && window.hafenmeister.events && document.getElementById('boot')?.classList.contains('done'),
    null, { timeout: 60_000, polling: 100 });
  await ohneEinstieg(page);
}

test('Nordsee: Ereignis des Tages bleibt nach dem Laden dasselbe', async ({ page, problems }) => {
  test.setTimeout(240_000);
  void problems;
  await laden(page, './?seed=5');
  // Neues Spiel an der Nordsee anlegen wie save/index.js: Revier im Spielstand, speichern, neu laden
  await page.evaluate(() => { const g = window.hafenmeister; g.sim.state.region = 'nordsee'; g.spielstand.speichern(); });
  await laden(page, './?seed=5');
  expect(await page.evaluate(() => window.hafenmeister.sim.state.region)).toBe('nordsee');

  // Vorspulen, bis ein Ereignis läuft (Takt abwarten: events.js zieht den Tag im Takt nach)
  let ereignis = null;
  for (let i = 0; i < 60 && !ereignis; i++) {
    await page.evaluate(() => { const g = window.hafenmeister; g.setPaused(false); for (let n = 0; n < 20; n++) g.sim.fastForward(3); });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    ereignis = await page.evaluate(() => { const g = window.hafenmeister; g.setPaused(true); return g.events.current?.id ?? null; });
  }
  expect(ereignis, 'kein Ereignis in 60 Schritten').not.toBeNull();
  const tag = await page.evaluate(() => { const g = window.hafenmeister; g.spielstand.speichern(); return g.sim.state.day; });

  await laden(page, './?seed=5&testtempo=0.001');
  const nachher = await page.evaluate(() => { const g = window.hafenmeister; g.setPaused(true); return { tag: g.sim.state.day, ereignis: g.events.current?.id ?? null, gespeichert: g.sim.state.modules?.events?.current?.id ?? null }; });
  expect(nachher.tag).toBe(tag);
  expect(nachher.ereignis).toBe(ereignis);
  expect(nachher.gespeichert).toBe(ereignis);
});
