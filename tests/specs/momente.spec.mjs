// Paket P104 (docs/momente.md): Momente feiern, Vorher-Nachher beim Aufstieg, Clip und Tages-Zeitraffer.
import { test, expect, ohneEinstieg } from '../helpers.mjs';

test('Moment: Band über dem Hafen, fängt keine Berührung ab, steht danach in der Chronik', async ({ game }) => {
  const { page } = game;
  await page.waitForFunction(() => !!window.hafenmeister?.momente && !!window.hafenmeister.sim?.state, null, { timeout: 30_000 });
  await ohneEinstieg(page);
  await page.evaluate(() => window.hafenmeister.momente.feiere('voll', { plaetze: 12 }));
  const band = page.locator('.hm-moment-band[data-art="voll"]');
  await expect(band).toBeAttached();
  await expect(band).toContainText('Voll bis zur letzten Box');
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('hm-momente')).pointerEvents)).toBe('none');
  // Ganz im Bild
  await expect.poll(async () => {
    const r = await band.boundingBox();
    const v = page.viewportSize();
    return !!r && r.x >= 0 && r.y >= 0 && r.x + r.width <= v.width + 1 && r.y + r.height <= v.height + 1;
  }, { timeout: 3_000 }).toBe(true);
  await expect(band).toHaveCount(0, { timeout: 8_000 });
  const merk = await page.evaluate(() => {
    const s = window.hafenmeister.sim.state.modules.logbuch;
    return [...(s.offen ?? []), ...(s.chronik ?? []).flatMap((z) => z.merk ?? [])].filter((m) => m.art === 'moment').map((m) => m.text);
  });
  expect(merk).toContain('Der Hafen war voll bis zur letzten Box (12 Plätze)');
  // Zweimal am selben Tag gibt es denselben Moment nicht
  expect(await page.evaluate(() => window.hafenmeister.momente.feiere('voll', { plaetze: 12 }))).toBeNull();
});

test('Serie über mehrere Akkorde: zweiter Akkord in Folge ist ein Moment, ein Fehlgriff fängt neu an', async ({ game }) => {
  const { page } = game;
  await page.waitForFunction(() => !!window.hafenmeister?.momente && !!window.hafenmeister.sim?.state, null, { timeout: 30_000 });
  const liste = await page.evaluate(() => {
    const g = window.hafenmeister;
    g.emit('stimmung:akkord', {});
    g.emit('sim:moored', { type: 'moored', boatId: -1, berthId: 'X', hand: true });   // nicht passgenau
    g.emit('stimmung:akkord', {});
    const vorher = g.momente.liste().filter((m) => m.art === 'serie').length;
    g.emit('stimmung:akkord', {});
    return { vorher, nachher: g.momente.liste().filter((m) => m.art === 'serie').map((m) => m.titel) };
  });
  expect(liste.vorher).toBe(0);
  expect(liste.nachher).toEqual(['6 passgenau in Folge']);
});

test('Vorher-Nachher: Bild vom ersten Tag und von heute in der Aufstiegsfeier', async ({ game }) => {
  test.setTimeout(120_000);
  const { page } = game;
  await page.waitForFunction(() => !!window.hafenmeister?.momente && !!window.hafenmeister.aufstieg, null, { timeout: 30_000 });
  await page.evaluate(() => { const g = window.hafenmeister; g.sim.newGame(42); g.einstieg?.beenden?.(); });
  await page.waitForFunction(() => !!window.hafenmeister.momente.startBild(), null, { timeout: 30_000, polling: 200 });
  const bild = await page.evaluate(() => window.hafenmeister.momente.startBild());
  expect(bild.tag).toBe(1);
  expect(bild.url.startsWith('data:image/jpeg')).toBe(true);
  expect(bild.url.length).toBeLessThan(40_000);   // klein genug für den Spielstand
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
  const bilder = page.locator('#hm-feier .hm-vorher-nachher img');
  await expect(bilder).toHaveCount(2);
  await expect.poll(() => bilder.evaluateAll((l) => l.filter((i) => i.src.startsWith('data:image/jpeg') && i.complete && i.naturalWidth > 0).length), { timeout: 10_000 }).toBe(2);
  await expect(page.locator('#hm-feier .hm-vorher-nachher figcaption')).toHaveText(['Tag 1', 'Heute']);
  await expect(page.locator('.hm-feier-weiter')).toBeInViewport();
});

test('Clip im Fotomodus: Knopf, Aufnahme, früher beenden, Video entsteht', async ({ game, projekt }) => {
  test.skip(projekt !== 'pc' && projekt !== 'handy', 'Aufnahme einmal je Bedienart reicht');
  test.setTimeout(120_000);
  const { page } = game;
  await page.waitForFunction(() => !!window.hafenmeister?.clip && !!window.hafenmeister.foto, null, { timeout: 30_000 });
  await ohneEinstieg(page);
  // Chromium kann aufnehmen: kein stilles Überspringen (W2-35)
  expect(await page.evaluate(() => window.hafenmeister.clip.geht), 'Browser kann nicht aufnehmen').toBe(true);
  await page.evaluate(() => window.hafenmeister.foto.an());
  const knopf = page.getByRole('button', { name: /nächsten 15 Sekunden/ });
  await expect(knopf).toBeInViewport();
  await expect(page.getByRole('button', { name: /ganzen Spieltag/ })).toBeInViewport();
  await knopf.click();
  await expect(knopf).toHaveText(/Stopp \d+ s/);
  await page.waitForTimeout(1500);
  await knopf.click();
  // Auf einem ausgelasteten Rechner wartet der frühe Stopp, bis genug Bilder im Video sind (CLIP_MIN_BILDER),
  // spätestens nach den 15 s des Clips. Dann braucht das Speichern noch einen Moment.
  await expect.poll(() => page.evaluate(() => window.hafenmeister.clip._letzter()?.groesse ?? 0), { timeout: 40_000 }).toBeGreaterThan(1000);
  await expect(knopf).toHaveText('Clip');
  const v = await page.evaluate(() => window.hafenmeister.clip._letzter());
  expect(v.art).toBe('clip');
  expect(v.name).toMatch(/^hafenmeister-clip-.*\.(mp4|webm)$/);
});
