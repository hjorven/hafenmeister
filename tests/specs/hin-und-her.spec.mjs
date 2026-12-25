// Gretes Geschichte „Hin und Her“ (P148, docs/hin-und-her.md): Bild, Antippen und Pinnwand im echten Spiel.
import { test, expect } from '../helpers.mjs';

async function oeffne(page, query) {
  await page.goto(`./?${query}`);
  await page.waitForFunction(() => window.hafenmeister?.hinUndHer && window.hafenmeister.sim?.state && window.hafenmeister.time > 0.5, null, { timeout: 45_000, polling: 100 });
}

test('Her auf Platz eins, Hinrichs ab Brief 2, Antippen zeigt Gretes Satz, Hin läuft ein', async ({ page, problems }) => {
  await oeffne(page, 'stufe=3');
  // Ohne Brief: Her und die Schilder, kein Hinrichs, kein Hin
  await expect.poll(() => page.evaluate(() => !!window.hafenmeister.hinUndHer.lage())).toBe(true);
  const vorher = await page.evaluate(() => {
    const g = window.hafenmeister;
    const grp = g.scene.getObjectByName('hin-und-her');
    return { sichtbar: grp.visible, kinder: grp.children.filter((c) => c.visible).length };
  });
  expect(vorher.sichtbar).toBe(true);
  // Her, Schild 1, Schild 2 (Hinrichs, Hin und die zwei am Steg fehlen noch)
  expect(vorher.kinder).toBe(3);

  // Brief 2: Hinrichs liegt daneben. Antippen von Her (echter Klick auf die Stelle im Bild)
  const ziel = await page.evaluate(async () => {
    const g = window.hafenmeister;
    g.setPaused(true);
    g.sim.state.modules.hinUndHer = { brief: 2, tag: g.sim.state.day, gaeste: 0, stufe: g.sim.state.stage };
    const l = g.hinUndHer.lage();
    g.camera.flyTo(l.eins.x, l.eins.z, 24);
    await new Promise((r) => setTimeout(r, 2500));
    // Je nach Blickwinkel steht etwas am Ufer (Windsack, Haus) vor dem Heck: die erste Stelle auf dem
    // Boot nehmen, die man wirklich antippen kann (Mitte zuerst, dann zum Bug und zum Heck hin)
    const r = g.renderer.domElement.getBoundingClientRect();
    let erst = null;
    for (const d of [0, 0.8, -0.8, 1.5, -1.5]) {
      const v = new g.THREE.Vector3(l.eins.x + Math.cos(l.eins.w) * d, 0.3, l.eins.z - Math.sin(l.eins.w) * d).project(g.camera.camera);
      const sx = (v.x + 1) / 2 * g.camera.screenW; const sy = (1 - v.y) / 2 * g.camera.screenH;
      const punkt = { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height, pick: g.pick?.(sx, sy)?.type };
      erst ??= punkt;
      if (punkt.pick === 'hinUndHer') return punkt;
    }
    return erst;
  });
  expect(ziel.pick).toBe('hinUndHer');
  await page.mouse.click(ziel.x, ziel.y);
  const blase = page.locator('.hm-hh-blase');
  await expect(blase).toBeVisible();
  await expect(blase).toContainText('Grete');
  await expect(blase).toContainText('Fischer guckt');

  // Hin kommt: am Morgen nach Brief 6 von See, dann fest auf Platz zwei, Moment und Erfolg
  await page.evaluate(() => {
    const g = window.hafenmeister;
    const s = g.sim.state;
    Object.assign(s.modules.hinUndHer, { brief: 6, hinTag: s.day, hinDa: s.day });
    s.clock = 1;
  });
  await page.waitForTimeout(400);
  const unterwegs = await page.evaluate(() => {
    const g = window.hafenmeister; const l = g.hinUndHer.lage();
    const hin = g.scene.getObjectByName('hin-und-her').children[1];
    return { sichtbar: hin.visible, weit: Math.hypot(hin.position.x - l.zwei.x, hin.position.z - l.zwei.z) };
  });
  expect(unterwegs.sichtbar).toBe(true);
  expect(unterwegs.weit).toBeGreaterThan(40);
  await page.evaluate(() => { window.hafenmeister.sim.state.clock = 200; });
  await expect(page.locator('.hm-moment-band[data-art="hinUndHer"]')).toBeAttached({ timeout: 5_000 });
  const fest = await page.evaluate(() => {
    const g = window.hafenmeister; const l = g.hinUndHer.lage();
    const hin = g.scene.getObjectByName('hin-und-her').children[1];
    return { weit: Math.hypot(hin.position.x - l.zwei.x, hin.position.z - l.zwei.z), gefeiert: g.sim.state.modules.hinUndHer.gefeiert, erfolg: g.erfolge?.erreicht?.('hin-und-her') };
  });
  expect(fest.weit).toBeLessThan(0.01);
  expect(fest.gefeiert).not.toBeUndefined();
  expect(fest.erfolg).toBe(true);
  expect(problems).toEqual([]);
});

test('Pinnwand zeigt Briefe von drüben, Nordsee und Kreativ ohne Geschichte', async ({ page, problems }) => {
  await oeffne(page, 'stufe=5');
  await page.evaluate(async () => {
    const g = window.hafenmeister; const s = g.sim.state;
    g.setPaused(true);
    const R = await import('./js/features/hin-und-her-regeln.js');
    for (let i = 0; i < 3; i++) { if (s.modules.hinUndHer) s.modules.hinUndHer.tag = null; R.nachtHook({ state: s, ctx: g.sim.ctx, events: [] }); }
    g.gaestepost.oeffnen();
  });
  const karten = page.locator('#hm-pinnwand .hm-post-karte.drueben');
  await expect(karten).toHaveCount(3);
  await expect(karten.first()).toContainText('Werft gegenüber');
  await expect(karten.last()).toContainText('Platz eins ist meiner, Platz zwei bleibt leer.');
  expect(problems).toEqual([]);

  await oeffne(page, 'stufe=3&region=nordsee');
  expect(await page.evaluate(() => [window.hafenmeister.sim.state.region, window.hafenmeister.hinUndHer.lage()])).toEqual(['nordsee', null]);
  await oeffne(page, 'stufe=3&kreativ=1');
  await expect.poll(() => page.evaluate(() => window.hafenmeister.sim.state.modules.kreativ?.an === true)).toBe(true);
  expect(await page.evaluate(() => window.hafenmeister.hinUndHer.lage())).toBeNull();
});
