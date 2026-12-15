// Abendzeile (P94, web/js/ui/abendzeile.js): Post, neue Stammgäste und Dauerlieger-Nachrichten kommen nicht mehr
// als eigene Meldung, sondern stehen abends auf dem Zettel und auf der Karte des Tagesabschlusses.
import { test, expect } from '../helpers.mjs';

test('Abendzeile: Post und Stammgast warten bis zum Abend, Zettel und Karte zeigen sie, Antippen öffnet die Pinnwand', async ({ game }) => {
  test.setTimeout(150_000);
  const { page } = game;
  await page.waitForFunction(() => !!window.hafenmeister.sim?.state && !!window.hafenmeister.tagesabschluss?.abendzeile && !!window.hafenmeister.gaestepost, null, { timeout: 30_000, polling: 100 });
  const tag0 = await page.evaluate(() => {
    try { localStorage.setItem('hm-tagesabschluss-auto', 'aus'); } catch {}
    const g = window.hafenmeister;
    g.sim.newGame(42);
    g.einstieg.beenden();
    g.tagesziele?.waehle?.(0);
    g.emit('sim:postNeu', { bootsname: 'Möwe', heimathafen: 'Kappeln' });
    g.emit('sim:stammgastNeu', { bootsname: 'Albatros' });
    g.emit('sim:dauerKuendigung', { berthId: 'A3', von: 'lieger' });
    return g.sim.state.day;
  });
  // Tagsüber keine eigene Meldung: weder Post noch Stammgast-Tipp noch Dauerplatz-Hinweis
  for (let i = 0; i < 6; i++) {
    const st = await page.evaluate(() => [window.hafenmeister.meldungen.stand().wartet.join(','), document.getElementById('hm-post-meldung') ? 'post-da' : '', window.hafenmeister.einstieg.schritt() ?? ''].join('|'));
    expect(st).not.toMatch(/post|einstieg|dauer|hinweis:stammgast/);
    await page.waitForTimeout(150);
  }
  expect((await page.evaluate(() => window.hafenmeister.tagesabschluss.abendzeile())).map((x) => x.art)).toEqual(['kuendigung', 'stammgast', 'post']);

  for (let i = 0; i < 80; i++) {
    const tag = await page.evaluate(() => { const g = window.hafenmeister; g.sim.fastForward(5); return g.sim.state.day; });
    if (tag > tag0) break;
  }
  await expect(page.locator('#hm-ta-zettel')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#hm-ta-zettel .hm-ta-zettel-abend')).toContainText('Kündigung, neuer Stammgast, 1 Brief');
  const bericht = await page.evaluate(() => window.hafenmeister.sim.state.stats.verlauf.at(-1).abend);
  expect(bericht.map((x) => x.art)).toEqual(['kuendigung', 'stammgast', 'post']);
  expect(await page.evaluate(() => window.hafenmeister.tagesabschluss.abendzeile())).toEqual([]);

  // Karte: Kasten "Im Hafenbüro" mit einer Zeile je Art, Antippen öffnet die Pinnwand
  await page.locator('#hm-ta-zettel').click();
  await expect(page.locator('#hm-tagesabschluss .hm-ta-abend')).toBeVisible();
  await expect(page.locator('#hm-tagesabschluss .hm-ta-abend-satz')).toHaveCount(3);
  await expect(page.locator('#hm-tagesabschluss .hm-ta-abend')).toContainText('„Albatros“ wird Stammgast');
  await page.locator('#hm-tagesabschluss .hm-ta-abend').click();
  await expect(page.locator('#hm-tagesabschluss')).toBeHidden();
  await expect(page.locator('#hm-pinnwand')).toBeVisible({ timeout: 10_000 });
});
