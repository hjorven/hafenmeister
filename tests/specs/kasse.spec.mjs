// Kasse zum Anfassen (Paket P97, docs/kasse.md): Kasse steht im Hafen (Dose, Kassette, Tresor),
// Münzen fliegen vom Boot hinein und beim Bauen hinaus, Figuren der Gäste von heute, Antippen.
import { test, expect, ohneEinstieg } from '../helpers.mjs';

test.skip(({ projekt }) => projekt !== 'handy' && projekt !== 'pc', 'Die Kasse wird am Handy und am PC geprüft');

async function laden(page, query = '') {
  await page.goto(`./${query}`);
  await page.waitForFunction(() => !!window.hafenmeister?.sim?.state && !!window.hafenmeister.kasse, null, { timeout: 45_000, polling: 100 });
  await ohneEinstieg(page);
  await page.evaluate(() => { try { localStorage.setItem('hm-tagesabschluss-auto', 'aus'); } catch {} window.hafenmeister.tagesziele?.waehle?.(0); });
  await expect.poll(() => page.evaluate(() => !!window.hafenmeister.kasse.ort()), { message: 'Kasse hat keinen Platz im Hafen', timeout: 30_000 }).toBe(true);
}
const kasse = (page) => page.evaluate(() => {
  const k = window.hafenmeister.kasse;
  return { ort: k.ort(), art: k.art, fuellung: k.fuellung, figuren: k.figuren, fluege: k.fluege, sichtbar: k.group.visible };
});

test('Kasse: Blechdose in Stufe 1, Münzen fliegen hinein und hinaus, Figuren, Antippen', async ({ game }) => {
  test.setTimeout(150_000);
  const { page } = game;
  await laden(page);
  const k = await kasse(page);
  expect(k.art).toBe('dose');
  expect(k.sichtbar).toBe(true);
  expect(k.ort.gebaeude).toBeNull();
  expect(await page.evaluate((o) => window.hafenmeister.landscape.istWasser(o.x, o.z), k.ort), 'Kasse steht im Wasser').toBe(false);

  // Liegegeld eines Boots: Münzen fliegen vom Boot in die Kasse und kommen an
  await page.evaluate(() => {
    const g = window.hafenmeister;
    const b = g.boatView.boote.find((x) => x.anim?.model);
    g.emit('sim:collected', { boatId: b?.id ?? null, amount: 40 });
  });
  await expect.poll(() => kasse(page).then((x) => x.fluege), { message: 'keine Münze fliegt zur Kasse', timeout: 5_000 }).toBeGreaterThan(0);
  await expect.poll(() => kasse(page).then((x) => x.fluege), { message: 'Münzen kommen nicht an', timeout: 10_000 }).toBe(0);

  // Nachts streicht niemand ein: keine Münzen
  await page.evaluate(() => window.hafenmeister.emit('sim:collected', { boatId: 1, amount: 40, night: true }));
  expect((await kasse(page)).fluege).toBe(0);

  // Andere Einnahme ohne Boot: eine Münze fällt von oben hinein
  await page.evaluate(() => { window.hafenmeister.sim.state.money += 60; });
  await expect.poll(() => kasse(page).then((x) => x.fluege), { message: 'Einnahme ohne Boot zeigt keine Münze', timeout: 5_000 }).toBeGreaterThan(0);
  await expect.poll(() => kasse(page).then((x) => x.fluege), { timeout: 10_000 }).toBe(0);

  // Bauen: Münzen fliegen aus der Kasse zur Baustelle, auch in der Pause (Baumodus hält die Zeit an)
  await page.evaluate(() => window.hafenmeister.setPaused(true));
  await page.evaluate(() => {
    const g = window.hafenmeister, o = g.kasse.ort();
    g.emit('bauen:gebaut', { key: 'test', name: 'Test', kosten: 800, ort: { x: o.x + 25, y: 0, z: o.z - 25 } });
  });
  await expect.poll(() => kasse(page).then((x) => x.fluege), { message: 'beim Bauen fliegen keine Münzen', timeout: 5_000 }).toBeGreaterThanOrEqual(3);
  await expect.poll(() => kasse(page).then((x) => x.fluege), { timeout: 10_000 }).toBe(0);

  // Füllung folgt dem Geld (weiter in der Pause, damit keine Einnahme dazwischenkommt): leer, halb, übergelaufen
  for (const [geld, min, max] of [[0, 0, 0], [375, 0.45, 0.55], [3000, 1, 1.25]]) {
    await page.evaluate((m) => { window.hafenmeister.sim.state.money = m; }, geld);
    // die Kasse rechnet zweimal je Sekunde neu
    await expect(async () => {
      const f = (await kasse(page)).fuellung;
      expect(f, `Füllung bei ${geld} €`).toBeGreaterThanOrEqual(min);
      expect(f, `Füllung bei ${geld} €`).toBeLessThanOrEqual(max);
    }).toPass({ timeout: 10_000 });
  }

  // Gäste heute: eine Figur je fünf, höchstens 16, keine Zahl
  for (const [gaeste, figuren] of [[4, 0], [12, 2], [500, 16]]) {
    await page.evaluate((n) => {
      const st = window.hafenmeister.sim.state;
      const h = st.stats.heute;
      if (h && h.tag === st.day) h.angelegt = n;
      else st.stats.heute = { tag: st.day, einnahmen: {}, details: {}, ausgaben: {}, angelegt: n, abgereist: 0, bewertungen: [], weggefahren: {}, rufStart: 4 };
    }, gaeste);
    await expect.poll(() => kasse(page).then((x) => x.figuren), { message: `${gaeste} Gäste` }).toBe(figuren);
  }

  await page.evaluate(() => window.hafenmeister.setPaused(false));

  // Antippen: die Kasse klimpert und meldet sich
  await page.evaluate(() => { window.__kasse = []; window.hafenmeister.on('kasse:tipp', (e) => window.__kasse.push(e.geld)); });
  await page.evaluate(() => {
    const g = window.hafenmeister, o = g.kasse.ort();
    g.camera.target.x = o.x; g.camera.target.z = o.z; g.camera.viewWidth = 30; g.camera._apply?.();
  });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const punkt = await page.evaluate(() => {
    const g = window.hafenmeister, o = g.kasse.ort();
    const v = new g.THREE.Vector3(o.x, o.y + 1.1, o.z).project(g.camera.camera);
    const r = g.canvas.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  });
  await page.mouse.click(punkt.x, punkt.y);
  await expect.poll(() => page.evaluate(() => window.__kasse.length), { message: 'Antippen der Kasse tut nichts' }).toBeGreaterThan(0);
});

test('Kasse: Geldkassette am Hafenmeister, Tresor am Hafenbüro', async ({ game }) => {
  test.setTimeout(120_000);
  const { page } = game;
  for (const [stufe, art, gebaeude] of [[2, 'kassette', 'hafenmeister'], [4, 'tresor', 'hafenbuero']]) {
    await laden(page, `?stufe=${stufe}&buero=${stufe === 2 ? 1 : 3}`);
    await expect.poll(() => kasse(page).then((x) => x.art), { message: `Kasse in Stufe ${stufe}` }).toBe(art);
    const k = await kasse(page);
    expect(k.ort.gebaeude).toBe(gebaeude);
    expect(await page.evaluate((o) => window.hafenmeister.landscape.istWasser(o.x, o.z), k.ort), 'Kasse steht im Wasser').toBe(false);
    // nicht in einem Gebäude
    const drin = await page.evaluate((o) => {
      const g = window.hafenmeister, B = new g.THREE.Box3();
      return g.buildings.items.filter((i) => i.mesh.parent && i.p).filter((i) => { B.setFromObject(i.mesh); return o.x > B.min.x && o.x < B.max.x && o.z > B.min.z && o.z < B.max.z; }).map((i) => i.id);
    }, k.ort);
    expect(drin, 'Kasse steht in einem Gebäude').toEqual([]);
  }
});
