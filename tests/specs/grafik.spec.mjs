// P103 Grafik-Stufen und Akku (docs/grafik-stufen.md): Wahl in den Einstellungen wirkt sofort und bleibt
// nach dem Neuladen, Akku sparen zeichnet höchstens 30 Bilder, Schön baut feines Land mit Schatten,
// Hafen schauen zeichnet immer höchstens 30 Bilder, Drosselung geht auf 30 Bilder.
import { test, expect, ohneEinstieg } from '../helpers.mjs';

test.skip(({ projekt }) => projekt.startsWith('tablet') || projekt === 'handy-quer', 'Handy und PC reichen');

// Kürzester Abstand zwischen zwei gezeichneten Bildern (ms). Sammelt mindestens 1,5 s und mindestens
// 4 Bilder (höchstens 20 s): Software-Grafik in der CI schafft nach einem Geländeneubau anfangs kaum 1 Bild je Sekunde.
async function kuerzesterAbstand(page) {
  return page.evaluate(() => new Promise((fertig) => {
    const zeiten = [];
    const t0 = performance.now();
    let weg = null;
    const ende = () => {
      weg();
      let min = Infinity;
      for (let i = 1; i < zeiten.length; i++) min = Math.min(min, zeiten[i] - zeiten[i - 1]);
      fertig({ min, bilder: zeiten.length });
    };
    weg = window.hafenmeister.nachBild((t) => {
      zeiten.push(t);
      if ((zeiten.length >= 4 && t - t0 >= 1500) || t - t0 > 20000) ende();
    });
    setTimeout(() => { if (zeiten.length < 4) ende(); }, 25000);
  }));
}

async function oeffneEinstellungen(page) {
  // Einstellungen liegen im Menü (ui/oberflaeche.js)
  if (!(await page.locator('#btn-einstellungen').isVisible())) await page.locator('#btn-menu').click();
  await page.locator('#btn-einstellungen').click();
  await expect(page.locator('#hm-einstellungen')).toBeVisible();
}

test.describe('mit Pixeldichte 2', () => {
  // Am PC kleineres Fenster: 1440 x 900 mit Dichte 2 sind 5,2 Mio. Bildpunkte je Bild in Software-WebGL. Damit sprengte
  // der Test in 5 von 6 Nachtläufen die Zeit (Welle 1, tests A4). Geprüft wird die Dichte, nicht die Fenstergröße.
  test.use({
    deviceScaleFactor: 2,
    viewport: async ({ viewport }, use, testInfo) => { await use(testInfo.project.name === 'pc' ? { width: 960, height: 600 } : viewport); },
  });

  test('Vorwahl nach Gerät, Akku sparen wirkt sofort und bleibt nach dem Neuladen', async ({ game }) => {
    test.setTimeout(180_000);
    const { page } = game;
    await ohneEinstieg(page);
    const start = await page.evaluate(() => {
      const g = window.hafenmeister;
      return { stufe: g.grafik.stufe, gewaehlt: g.grafik.gewaehlt, pixel: g.renderer.getPixelRatio(), grenze: g.bildGrenze };
    });
    // Tests haben keinen Touch auf dem PC und wenige Kerne im Container: Vorwahl ist Ausgewogen oder Schön
    expect(['ausgewogen', 'schoen']).toContain(start.stufe);
    expect(start.gewaehlt).toBe(null);
    expect(start.grenze).toBe(0);
    expect(start.pixel).toBe(start.stufe === 'schoen' ? 2 : 1.5);

    await oeffneEinstellungen(page);
    const gruppe = page.getByRole('radiogroup', { name: 'Grafik' });
    await expect(gruppe.getByRole('radio', { name: start.stufe === 'schoen' ? 'Schön' : 'Ausgewogen' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#hm-grafik-info')).toContainText('nach deinem Gerät');
    await expect(page.locator('#hm-grafik-info')).toContainText('Bilder je Sekunde');
    await gruppe.getByRole('radio', { name: 'Akku sparen' }).click();
    await expect(gruppe.getByRole('radio', { name: 'Akku sparen' })).toHaveAttribute('aria-checked', 'true');
    await expect.poll(() => page.evaluate(() => window.hafenmeister.landschaft.qualitaet)).toBe('niedrig');
    const akku = await page.evaluate(() => ({ pixel: window.hafenmeister.renderer.getPixelRatio(), grenze: window.hafenmeister.bildGrenze }));
    expect(akku).toEqual({ pixel: 1, grenze: 30 });
    await expect(page.locator('#hm-grafik-info')).not.toContainText('nach deinem Gerät');
    const { min, bilder } = await kuerzesterAbstand(page);
    expect(bilder).toBeGreaterThan(2);
    expect(min).toBeGreaterThanOrEqual(1000 / 30 - 3 - 0.5);

    await page.reload();
    await page.waitForFunction(() => !!window.hafenmeister?.grafik && window.hafenmeister.time > 0.1, null, { timeout: 45_000, polling: 100 });
    const nachher = await page.evaluate(() => {
      const g = window.hafenmeister;
      return { stufe: g.grafik.stufe, gewaehlt: g.grafik.gewaehlt, gelaende: g.landschaft.qualitaet, pixel: g.renderer.getPixelRatio(), grenze: g.bildGrenze };
    });
    expect(nachher).toEqual({ stufe: 'akku', gewaehlt: 'akku', gelaende: 'niedrig', pixel: 1, grenze: 30 });
  });
});

test('Schön baut feines Land mit Schatten, zurück auf Ausgewogen ohne Schatten', async ({ game }) => {
  const { page } = game;
  await ohneEinstieg(page);
  await oeffneEinstellungen(page);
  const gruppe = page.getByRole('radiogroup', { name: 'Grafik' });
  await gruppe.getByRole('radio', { name: 'Schön' }).click();
  await expect.poll(() => page.evaluate(() => window.hafenmeister.landschaft.qualitaet)).toBe('hoch');
  expect(await page.evaluate(() => {
    const g = window.hafenmeister;
    return { schatten: g.renderer.shadowMap.enabled, sonne: g.landschaft.licht.sonne.castShadow, grenze: g.bildGrenze };
  })).toEqual({ schatten: true, sonne: true, grenze: 0 });
  // Spiel läuft nach dem Neubau weiter (Bilder kommen, Boote antippbar bleiben über game.pick)
  expect((await kuerzesterAbstand(page)).bilder).toBeGreaterThan(2);
  await gruppe.getByRole('radio', { name: 'Ausgewogen' }).click();
  await expect.poll(() => page.evaluate(() => window.hafenmeister.renderer.shadowMap.enabled)).toBe(false);
  expect(await page.evaluate(() => window.hafenmeister.landschaft.licht.sonne.castShadow)).toBe(false);
  expect(['mittel', 'niedrig']).toContain(await page.evaluate(() => window.hafenmeister.landschaft.qualitaet));
});

test('Hafen schauen zeichnet höchstens 30 Bilder, danach wieder frei', async ({ game }) => {
  const { page } = game;
  await ohneEinstieg(page);
  expect(await page.evaluate(() => window.hafenmeister.bildGrenze)).toBe(0);
  await page.evaluate(() => window.hafenmeister.emit('schauen:an'));
  expect(await page.evaluate(() => window.hafenmeister.bildGrenze)).toBe(30);
  expect((await kuerzesterAbstand(page)).min).toBeGreaterThanOrEqual(1000 / 30 - 3 - 0.5);
  await page.evaluate(() => window.hafenmeister.emit('schauen:aus'));
  expect(await page.evaluate(() => window.hafenmeister.bildGrenze)).toBe(0);
});

test('Drosselung: automatisch auf 30 Bilder, eigene Wahl hebt sie auf', async ({ game }) => {
  const { page } = game;
  await ohneEinstieg(page);
  await page.evaluate(() => window.hafenmeister.grafik.setzeGedrosselt(true));
  expect(await page.evaluate(() => window.hafenmeister.bildGrenze)).toBe(30);
  await oeffneEinstellungen(page);
  await expect(page.locator('#hm-grafik-info')).toContainText('warm');
  await page.getByRole('radiogroup', { name: 'Grafik' }).getByRole('radio', { name: 'Ausgewogen' }).click();
  await expect.poll(() => page.evaluate(() => window.hafenmeister.grafik.gedrosselt)).toBe(false);
  expect(await page.evaluate(() => window.hafenmeister.bildGrenze)).toBe(0);
  await expect(page.locator('#hm-grafik-info')).not.toContainText('warm');
});

test('Adresse ?grafik=akku gilt nur für die Ansicht', async ({ page, problems }) => {
  await page.goto('./?grafik=akku');
  await page.waitForFunction(() => !!window.hafenmeister?.grafik && window.hafenmeister.time > 0.1, null, { timeout: 45_000, polling: 100 });
  expect(await page.evaluate(() => ({ s: window.hafenmeister.grafik.stufe, g: window.hafenmeister.bildGrenze, q: window.hafenmeister.landschaft.qualitaet })))
    .toEqual({ s: 'akku', g: 30, q: 'niedrig' });
  expect(await page.evaluate(() => localStorage.getItem('hafenmeister:einstellungen') || '')).not.toContain('grafik');
  expect(problems).toEqual([]);
});
