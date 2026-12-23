// Baumenü lesbar auf allen Geräten (W2-15, docs/bauen.md): Reiter in einer wischbaren Zeile, eigene
// Seite für die Leitstelle, Nachrüstungen je Steg gebündelt, Liste zeigt mehrere Einträge, "Bauen für ..."
// der Vorschau bleibt im Bild, ein einziger Schließen-Knopf (Kreuz).
import { test, expect, isTouchProject } from '../helpers.mjs';

async function press(locator, testInfo) {
  if (isTouchProject(testInfo)) await locator.tap();
  else await locator.click();
}

async function stufe4(page) {
  await page.goto('./?stufe=4&seed=7');
  await page.waitForFunction(() => !!window.hafenmeister?.sim?.state && !!window.hafenmeister.bauen, null, { timeout: 30_000 });
  await page.evaluate(() => {
    const g = window.hafenmeister;
    g.einstieg?.beenden?.();
    g.sim.state.office = g.sim.ctx.rules.office.autoAssign;   // Hafenleitstelle
    g.sim.state.money = 50_000;
    g.emit('sim:change', {});
  });
}

// Wie viele Zeilen der Liste sind ganz zu sehen (in Liste, Karte und Bildschirm)?
const sichtbareZeilen = (page) => page.evaluate(() => {
  const card = document.querySelector('#card');
  const liste = card.querySelector('.bau-liste');
  const c = card.getBoundingClientRect();
  const l = liste.getBoundingClientRect();
  let n = 0;
  for (const z of liste.querySelectorAll(':scope > .bau-zeile, :scope > .bau-gruppe-box > .bau-zeile')) {
    const r = z.getBoundingClientRect();
    if (r.top >= Math.max(l.top, c.top) - 1 && r.bottom <= Math.min(l.bottom, c.bottom, innerHeight) + 1) n++;
  }
  return n;
});

test('Baumenü Stufe 4: Liste lesbar, Leitstelle eigener Reiter, Ausbau-Knopf im Bild', async ({ game }, testInfo) => {
  test.setTimeout(120_000);
  const { page } = game;
  await stufe4(page);
  await press(page.locator('#btn-build'), testInfo);
  await expect(page.locator('#card.bau-karte')).toBeVisible();

  // Reiter in einer Zeile, sechs mit der Leitstelle; ein einziger Schließen-Knopf (Kreuz oben)
  const tabs = page.locator('#card .bau-tab');
  await expect(tabs).toHaveCount(6);
  const oben = await tabs.evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);
  expect(oben, 'Reiter in einer Zeile').toBe(1);
  await expect(page.locator('#card .bau-zu')).toBeVisible();
  await expect(page.locator('#card .hud-btn', { hasText: 'Schließen' })).toHaveCount(0);

  // Reiter Hafen: nur Bauliste, mindestens zwei Einträge ganz zu sehen (vorher 8 px Liste am Handy)
  await press(page.locator('#card .bau-tab', { hasText: 'Hafen' }), testInfo);
  await expect(page.locator('#card .bau-automatik')).toHaveCount(0);
  await expect(page.locator('#card [data-bau="hafen:stufe"]')).toBeAttached();
  expect(await sichtbareZeilen(page), 'Einträge im Reiter Hafen').toBeGreaterThanOrEqual(2);

  // Reiter Leitstelle: Automatik und Belegungsplan, gewählter Reiter ganz im Bild
  await press(page.locator('#card .bau-tab', { hasText: 'Leitstelle' }), testInfo);
  await expect(page.locator('#card .bau-automatik').first()).toBeVisible();
  const vw = page.viewportSize().width;
  const t = await page.locator('#card .bau-tab[aria-selected="true"]').boundingBox();
  expect(t.x).toBeGreaterThanOrEqual(0);
  expect(t.x + t.width).toBeLessThanOrEqual(vw + 1);
  const s = page.locator('#card .bau-automatik .bau-schalter').first();
  const vorher = await s.getAttribute('aria-pressed');
  await press(s, testInfo);
  await expect(page.locator('#card .bau-automatik .bau-schalter').first()).not.toHaveAttribute('aria-pressed', vorher);

  // Vorschau des Ausbaus: "Bauen für ..." oder der gesperrte Knopf steht im Bild, ohne zu scrollen
  await page.evaluate(() => window.hafenmeister.bauen.vorschau('hafen:stufe'));
  const ja = page.locator('#card .bau-ja');
  await expect(ja).toBeVisible();
  const imBild = await ja.evaluate((b) => {
    const r = b.getBoundingClientRect();
    const c = document.querySelector('#card').getBoundingClientRect();
    return r.top >= c.top - 1 && r.bottom <= Math.min(c.bottom, innerHeight) + 1;
  });
  expect(imBild, 'Bestätigen-Knopf der Vorschau ohne Scrollen im Bild').toBe(true);

  // Zurück: die Liste ist wieder da; Kreuz schließt, Spielzeit läuft weiter wie vorher
  await press(page.locator('#card .hud-btn', { hasText: 'Zurück' }), testInfo);
  await expect(page.locator('#card .bau-liste')).toBeVisible();
  await press(page.locator('#card .bau-zu'), testInfo);
  await expect(page.locator('#card')).toBeHidden();
});

test('Baumenü: Nachrüstungen eines Stegs gebündelt, Auswahl klappt auf', async ({ game }, testInfo) => {
  test.setTimeout(120_000);
  const { page } = game;
  await stufe4(page);
  await press(page.locator('#btn-build'), testInfo);
  await press(page.locator('#card .bau-tab', { hasText: 'Stege' }), testInfo);
  const gruppe = page.locator('#card .bau-gruppe').first();
  await expect(gruppe).toBeVisible();
  await expect(gruppe).toHaveAttribute('aria-expanded', 'false');
  // Je Steg höchstens eine Gruppe, keine Nachrüstung steht doppelt
  const info = await page.evaluate(() => {
    const st = [...document.querySelectorAll('#card .bau-gruppe')].map((g) => g.dataset.gruppe);
    const einzeln = [...document.querySelectorAll('#card .bau-liste > .bau-zeile[data-bau^="nachruesten:"]')].map((z) => z.dataset.bau.split(':')[2]);
    return { st, doppelt: einzeln.filter((s) => st.includes(s)) };
  });
  expect(new Set(info.st).size).toBe(info.st.length);
  expect(info.doppelt).toEqual([]);

  await press(gruppe, testInfo);
  const offen = page.locator('#card .bau-gruppe[aria-expanded="true"]');
  await expect(offen).toHaveCount(1);
  const unter = page.locator('#card .bau-gruppe-inhalt .bau-zeile');
  expect(await unter.count()).toBeGreaterThanOrEqual(2);
  // Vorschau einer Nachrüstung und zurück: die Gruppe bleibt offen
  const key = await unter.first().getAttribute('data-bau');
  await press(unter.first(), testInfo);
  await expect(page.locator('#card .bau-ja')).toBeVisible();
  await press(page.locator('#card .hud-btn', { hasText: 'Zurück' }), testInfo);
  await expect(page.locator(`#card .bau-gruppe-inhalt [data-bau="${key}"]`)).toBeVisible();
  // Zuklappen
  await press(page.locator('#card .bau-gruppe[aria-expanded="true"]'), testInfo);
  await expect(page.locator('#card .bau-gruppe-inhalt')).toHaveCount(0);
});
