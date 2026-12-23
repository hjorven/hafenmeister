// Speicher und Ruckeln der Boot-Detailstufen (W2-06, web/js/render/boot-lod.js, docs/leistung-boote.md).
// Geprüft: Ebbe und Flut backen kein Boot neu (Leinen und Treffkasten gehen mit); leere Sammelnetze
// verschwinden aus der Szene; Retina/4K schaltet nach Bildschirmgröße; die Prüfleiste ?pruefen=an zeigt
// Messwerte; keine Three-Warnung toNonIndexed beim Start.
import { test, expect } from '../helpers.mjs';

async function hafenFuellen(page) {
  return page.evaluate(async () => {
    const g = window.hafenmeister;
    const H = await import(new URL('js/data/harbor.js', location.href).href);
    const st = g.sim?.state?.stage ?? g.state?.stage;
    const belegt = new Set(g.boatAnim.boats.map((a) => a.berth?.id).filter(Boolean));
    let n = 0, i = 0;
    for (const p of H.plaetzeInStufe(st)) {
      if (belegt.has(p.id) || ['P01', 'MA01', 'MA02', 'SK01', 'K01'].includes(p.id) || (p.art ?? 'box') === 'buoy') continue;
      const b = g.boatView.platzBerth(p.id);
      if (!b) continue;
      const len = b.length;
      const size = len < 7 ? 's' : len < 10.5 ? 'm' : len < 16 ? 'l' : 'xl';
      const types = g.boatTypes[size];
      const passend = types.MODELS.filter((m) => (m.length ?? 0) <= len * 0.98 && (m.length ?? 0) >= len * 0.55);
      const model = (passend.length ? passend : types.MODELS)[i++ % (passend.length || types.MODELS.length)];
      const id = `fuell-${p.id}`;
      const group = types.buildBoat(model, { palette: i % 4, id });
      group.userData.pick = { type: 'boat', id };
      const anim = g.boatAnim.add(group, { id, animate: types.animateBoat, setSails: types.setSails, sails: false });
      anim.moorAt(b);
      n++;
    }
    return n;
  });
}

const verteilung = (s) => [s.nah, s.mittel, s.fern];

async function bereit(page, adresse) {
  await page.goto(adresse);
  await page.waitForFunction(() => window.hafenmeister?.bootLod && window.hafenmeister?.boatView && window.hafenmeister?.sim?.state && window.hafenmeister.time > 0.1, null, { timeout: 40_000 });
}

test.describe('Detailstufen ohne Speicherleck', () => {
  test('Ebbe und Flut backen nichts neu, leere Sammelnetze verschwinden', async ({ page, problems }, testInfo) => {
    test.skip(testInfo.project.name !== 'pc', 'Regel ohne Bedienung, ein Gerät reicht');
    test.setTimeout(120_000);
    void problems;
    await bereit(page, './?stufe=4');
    expect(await hafenFuellen(page)).toBeGreaterThan(20);
    await page.evaluate(() => { const g = window.hafenmeister; g.setPaused(true); g.camera.reset(); });
    // warten, bis alle ruhigen Boote gesammelt sind (Budget je Durchgang: mehrere Durchgänge)
    // Ruhe heißt: drei Prüfungen hintereinander (2 s) wurde nichts mehr gesammelt (auf langsamen Rechnern dauert das)
    await page.waitForFunction(() => {
      const s = window.hafenmeister.bootLod.stand();
      const k = `${s.gesammelt}/${s.gesammeltZahl}`;
      window.__ruhe = k === window.__alt ? (window.__ruhe ?? 0) + 1 : 0;
      window.__alt = k;
      return s.gesammelt > 20 && window.__ruhe >= 2;
    }, null, { timeout: 60_000, polling: 1000 });
    const vorher = await page.evaluate(() => {
      const g = window.hafenmeister;
      const a = g.boatAnim.boats.find((b) => g.bootLod.gesammelt(b) && b.lines.length);
      const h = a.model.getObjectByName('lod-treffer');
      const w = new g.THREE.Vector3();
      h.getWorldPosition(w);
      window.__boot = a;
      return { stand: g.bootLod.stand(), trefferY: w.y, leineY: a.linePos[1] };
    });
    // Flut: 0,8 m höher
    await page.evaluate(() => window.hafenmeister.emit('pegel', 0.8));
    await page.waitForTimeout(1500);
    const nachher = await page.evaluate(() => {
      const g = window.hafenmeister, a = window.__boot;
      const w = new g.THREE.Vector3();
      a.model.getObjectByName('lod-treffer').getWorldPosition(w);
      return { stand: g.bootLod.stand(), gesammelt: g.bootLod.gesammelt(a), trefferY: w.y, leineY: a.linePos[1] };
    });
    // vorher wurden bei jeder Pegeländerung alle gesammelten Boote neu gebacken (hier über 20)
    expect(nachher.stand.gesammeltZahl - vorher.stand.gesammeltZahl, 'Pegel backt kein Boot neu').toBeLessThan(3);
    expect(nachher.gesammelt, 'Boot bleibt gesammelt').toBe(true);
    expect(nachher.trefferY - vorher.trefferY, 'Treffkasten geht mit dem Wasser').toBeCloseTo(0.8, 1);
    expect(nachher.leineY - vorher.leineY, 'Leine am Boot geht mit dem Wasser').toBeCloseTo(0.8, 1);
    await page.evaluate(() => window.hafenmeister.emit('pegel', 0));

    // Detailstufen aus: alle Boote frei, die Sammelnetze leer; nach wenigen Sekunden sind sie fort
    const netze = () => page.evaluate(() => {
      const l = window.hafenmeister.scene.children.filter((o) => /^boot-lod-(licht|basis|linie)$/.test(o.name));
      return { alle: l.length, leer: l.filter((o) => o.geometry.instanceCount === 0).length };
    });
    expect((await netze()).alle).toBeGreaterThan(0);
    await page.evaluate(() => { window.hafenmeister.bootLod.an = false; });
    // alle Boote frei: jedes Netz leer (oder schon fort), spätestens nach 4 s echter Zeit ohne Boot freigegeben
    await expect.poll(async () => { const n = await netze(); return n.leer === n.alle; }, { message: 'Netze leer', timeout: 10_000 }).toBe(true);
    await expect.poll(async () => (await netze()).alle, { message: 'leere Sammelnetze freigegeben', timeout: 15_000 }).toBe(0);
    // wieder an: es wird neu gesammelt
    await page.evaluate(() => { window.hafenmeister.bootLod.an = true; });
    await page.waitForFunction(() => window.hafenmeister.bootLod.stand().gesammelt > 20, null, { timeout: 30_000 });
  });

  test('Retina/4K: Detailstufen nach Bildschirmgröße, nicht nach Pixeldichte', async ({ page, problems }, testInfo) => {
    test.skip(testInfo.project.name !== 'pc', 'Messung, ein Gerät reicht');
    test.setTimeout(90_000);
    void problems;
    await bereit(page, './?stufe=4');
    expect(await hafenFuellen(page)).toBeGreaterThan(20);
    await page.evaluate(() => { const g = window.hafenmeister; g.setPaused(true); g.camera.reset(); });
    const stufen = async (dichte) => {
      await page.evaluate((d) => { window.hafenmeister.renderer.setPixelRatio(d); window.__alt = ''; }, dichte);
      await page.waitForTimeout(1000);
      await page.waitForFunction(() => { const s = window.hafenmeister.bootLod.stand(); const k = `${s.nah}/${s.mittel}/${s.fern}/${s.gesammelt}`; const ok = k === window.__alt; window.__alt = k; return ok; }, null, { timeout: 30_000, polling: 1000 });
      return page.evaluate(() => { const s = window.hafenmeister.bootLod.stand(); return { nah: s.nah, mittel: s.mittel, fern: s.fern }; });
    };
    const d15 = await stufen(1.5);
    const d2 = await stufen(2);
    const d3 = await stufen(3);
    expect(verteilung(d2), 'Dichte 2 wie 1,5').toEqual(verteilung(d15));
    expect(verteilung(d3), 'Dichte 3 wie 1,5').toEqual(verteilung(d15));
  });

  test('Prüfleiste mit ?pruefen=an, keine Warnung toNonIndexed', async ({ page, problems }) => {
    void problems;
    const warnungen = [];
    page.on('console', (m) => { if (m.type() === 'warning' && /toNonIndexed/.test(m.text())) warnungen.push(m.text()); });
    await bereit(page, './?stufe=2&pruefen=an');
    await expect(page.locator('#hm-pruefleiste')).toBeVisible();
    await page.waitForFunction(() => window.hafenmeister.pruefleiste?.werte().fps > 0, null, { timeout: 15_000 });
    const w = await page.evaluate(() => window.hafenmeister.pruefleiste.werte());
    expect(w.geometrien).toBeGreaterThan(0);
    expect(w.aufrufe).toBeGreaterThan(0);
    expect(w.boote).toBeGreaterThanOrEqual(0);
    await expect(page.locator('#hm-pruefleiste')).toContainText('B/s');
    expect(warnungen).toEqual([]);
  });

  test('Ohne ?pruefen=an keine Prüfleiste', async ({ game }) => {
    await expect(game.page.locator('#hm-pruefleiste')).toHaveCount(0);
  });
});
