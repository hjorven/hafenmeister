// P102 Nahbild (docs/landschaft.md, Abschnitt "Nahbild und Bodenstruktur"): Herausgezoomt kein Gras
// (kein Zeichenaufruf), hineingezoomt Gras, Blumen und Steine; Menge bleibt in der Grenze der Grafik-Stufe;
// nichts wächst unter Gebäuden; ?nahbild=aus schaltet ab. In Tests ist es nur mit ?nahbild=an da.
import { test, expect, ohneEinstieg, kameraRuhig } from '../helpers.mjs';

test.skip(({ projekt }) => projekt.startsWith('tablet') || projekt === 'handy-quer', 'Handy und PC reichen');

async function starte(page, adresse = './') {
  await page.goto(adresse);
  await page.waitForFunction(() => !!window.hafenmeister?.nahbild && window.hafenmeister.time > 0.1, null, { timeout: 45_000, polling: 100 });
  await ohneEinstieg(page);
  await page.evaluate(() => window.hafenmeister.setPaused(true));
}

// Kamera an einen Ort fliegen und warten, bis das Nahbild alle Zellen gerechnet hat
async function zeige(page, x, z, breite) {
  await page.evaluate(([x, z, b]) => window.hafenmeister.camera.flyTo(x, z, b), [x, z, breite]);
  await kameraRuhig(page, 20_000);
  await expect.poll(() => page.evaluate(() => window.hafenmeister.nahbild.stand().offen), { timeout: 20_000 }).toBe(0);
  return page.evaluate(() => {
    const g = window.hafenmeister;
    g.renderer.render(g.scene, g.camera.camera);
    return { ...g.nahbild.stand(), sichtbar: g.nahbild.gruppe.visible, tri: g.renderer.info.render.triangles };
  });
}

test('Herausgezoomt kein Nahbild, hineingezoomt Gras, Blumen und Steine', async ({ page, problems }) => {
  await starte(page, './?stufe=1&nahbild=an');
  // Ganz heraus: Nahbild aus, kein Zeichenaufruf
  await page.evaluate(() => window.hafenmeister.camera.flyTo(0, 40, 400));
  await kameraRuhig(page, 20_000);
  await expect.poll(() => page.evaluate(() => window.hafenmeister.nahbild.gruppe.visible)).toBe(false);
  // Nah hinter dem Steg (Wiese)
  const nah = await zeige(page, -15, 30, 28);
  expect(nah.sichtbar).toBe(true);
  expect(nah.gras, 'Grasbüschel nah').toBeGreaterThan(800);
  expect(nah.behalten).toBeGreaterThan(0.3);
  // Weiter heraus: dünner, aber noch da (ausgewogen bis 115 m)
  const mittel = await zeige(page, -15, 30, 80);
  expect(mittel.behalten).toBeLessThan(nah.behalten);
  // Grenze der Grafik-Stufe nie überschritten
  const grenze = await page.evaluate(() => {
    const g = window.hafenmeister;
    return { stufe: g.grafik?.stufe ?? 'ausgewogen', q: g.landschaft.qualitaet };
  });
  const max = { akku: 4000, ausgewogen: 10000, schoen: 18000 }[grenze.stufe] * (grenze.q === 'niedrig' ? 0.55 : 1);
  expect(nah.gras).toBeLessThanOrEqual(Math.round(max));
  expect(mittel.gras).toBeLessThanOrEqual(Math.round(max));
  expect(problems).toEqual([]);
});

test('Unter Gebäuden und Diensten wächst nichts', async ({ page, problems }) => {
  await starte(page, './?stufe=6&services=alle&nahbild=an');
  await zeige(page, -60, 25, 40);
  // Mitte jedes Gebäudes am Boden ist belegt
  const pruefung = await page.evaluate(() => {
    const g = window.hafenmeister;
    const geb = g.scene.getObjectByName('gebaeude');
    const box = new geb.position.constructor();
    let geprueft = 0, falsch = [];
    for (const c of geb.children) {
      let sichtbar = true;
      for (let o = c; o; o = o.parent) if (!o.visible) sichtbar = false;
      if (!sichtbar) continue;
      c.getWorldPosition(box);
      if (Math.abs(box.x + 60) > 40 || Math.abs(box.z - 25) > 40) continue;
      geprueft++;
      if (g.nahbild.frei(box.x, box.z)) falsch.push(c.name || c.uuid);
    }
    return { geprueft, falsch };
  });
  expect(pruefung.geprueft, 'Gebäude in der Nähe').toBeGreaterThan(0);
  expect(pruefung.falsch).toEqual([]);
  expect(problems).toEqual([]);
});

test('?nahbild=aus und automatische Tests ohne ?nahbild=an: kein Nahbild', async ({ page, problems }) => {
  await starte(page, './?stufe=1&nahbild=aus');
  await page.evaluate(() => window.hafenmeister.camera.flyTo(-15, 30, 28));
  await kameraRuhig(page, 20_000);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await page.evaluate(() => window.hafenmeister.nahbild.gruppe.visible)).toBe(false);
  await starte(page, './?stufe=1');
  await page.evaluate(() => window.hafenmeister.camera.flyTo(-15, 30, 28));
  await kameraRuhig(page, 20_000);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await page.evaluate(() => window.hafenmeister.nahbild.an)).toBe(false);
  expect(problems).toEqual([]);
});
