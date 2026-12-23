// Großschiffe und Besucher kommen richtig an (W2-11, Welle 1 gross A2, B6):
// - Kai K01 gehört dem Ausflugsschiff, sobald der Fahrgastanleger steht. Die Sperre hängte sich vorher nie in
//   die Spielregeln ein (render/services.js versuchte es, bevor game.sim stand): Die Königsyacht bekam K01 als
//   Ehrenplatz angeboten und kreiste den ganzen Tag vor dem Ausflugsschiff.
// - Das Rettungsboot fährt bei Sturm als echtes Boot mit Wegsuche hinaus bis hinter den Bildrand und kommt
//   bis an seinen Platz zurück (render/havarie-bild.js), statt einen festen Weg bis vor die Mole.
import { test, expect, ohneEinstieg } from '../helpers.mjs';

test('Königsyacht bekommt K01 nicht, wenn das Ausflugsschiff dort liegt', async ({ game }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc' && testInfo.project.name !== 'handy', 'Regeln ohne Bedienung, zwei Geräte reichen');
  test.setTimeout(120_000);
  const { page } = game;
  await page.goto('./?stufe=5&services=alle&besucher=koenigsyacht');
  await page.waitForFunction(() => !!window.hafenmeister?.sim?.state && !!window.hafenmeister.besucher && window.hafenmeister.services?.stufeVon?.('fahrgastanleger') > 0,
    null, { timeout: 60_000, polling: 100 });
  await ohneEinstieg(page);
  await expect.poll(() => page.evaluate(() => window.hafenmeister.besucher.heute()?.art ?? null), { timeout: 30_000 }).toBe('koenigsyacht');
  const r = await page.evaluate(() => {
    const g = window.hafenmeister;
    const h = g.besucher.heute();
    return { zustand: g.sim.platzZustand('K01'), frei: g.sim.freihaltbar(h.boatId), boot: h.boatId };
  });
  expect(r.zustand).toBe('reserviert');
  expect(r.frei).not.toContain('K01');
  // Auch direkt freihalten geht nicht
  const direkt = await page.evaluate((id) => window.hafenmeister.sim.freihalten(id, 'K01'), r.boot);
  expect(direkt?.ok).toBeFalsy();
  // Das Ausflugsschiff fährt heute (K01 ist für es frei)
  expect(await page.evaluate(() => window.hafenmeister.services.besuche.besucheHeute())).toContain('fahrgastanleger');
  expect(game.problems).toEqual([]);
});

test('Seenotretter läuft bei Sturm hinter den Bildrand aus und kommt an seinen Platz zurück', async ({ game }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc', 'Fahrt ohne Bedienung, ein Gerät reicht');
  test.setTimeout(180_000);
  const { page } = game;
  await page.goto('./?stufe=6&services=alle&testtempo=6');
  await page.waitForFunction(() => !!window.hafenmeister?.sim?.state && window.hafenmeister.time > 0.1 && !!window.hafenmeister.services?.seenotBoot?.()
    && !!window.hafenmeister.havarieBild?.rettung && !!window.hafenmeister.fahrwasser?.karte, null, { timeout: 60_000, polling: 100 });
  await ohneEinstieg(page);
  await page.evaluate(() => {
    const g = window.hafenmeister;
    const sv = g.events.save();
    const d = g.sim.state.day;
    g.events.load({ ...sv, current: { id: 'sturm', startDay: d, endDay: d }, planned: null });
    g.emit('sturm', { tag: d });
  });
  const start = await page.evaluate(() => {
    const r = window.hafenmeister.havarieBild.rettung();
    return r ? { heim: r.heim, sturm: r.sturm, imVerkehr: window.hafenmeister.boatAnim.boats.includes(r.anim), modell: window.hafenmeister.services.seenotBoot().visible } : null;
  });
  expect(start, 'Rettungsboot fährt als Boot').not.toBeNull();
  expect(start.sturm).toBe(true);
  expect(start.imVerkehr).toBe(true);        // andere Boote weichen ihm aus
  expect(start.modell).toBe(false);          // das Modell an der Station ist solange aus
  let draussen = false, weit = 0;
  await expect.poll(async () => {
    const s = await page.evaluate(() => {
      const g = window.hafenmeister;
      const r = g.havarieBild.rettung();
      if (!r) return null;
      return { d: Math.hypot(r.x - r.heim.x, r.z - r.heim.z), bild: g.boatAnim.imBild(r.x, r.z, 10) };
    });
    if (s) { weit = Math.max(weit, s.d); if (!s.bild) draussen = true; }
    return s === null;
  }, { timeout: 150_000, intervals: [500] }).toBe(true);
  expect(draussen, 'war hinter dem Bildrand').toBe(true);
  expect(weit).toBeGreaterThan(120);
  // Zurück: das Modell an der Station ist wieder da
  expect(await page.evaluate(() => window.hafenmeister.services.seenotBoot().visible)).toBe(true);
  expect(game.problems).toEqual([]);
});
