// Kreativmodus (P45, docs/kreativ.md): im Fenster "Neues Spiel" Spielart Kreativ mit Startstufe wählen, der
// Hafen startet auf dieser Stufe mit voller Kasse, ohne Tagesziele, mit Chip "Gestalten". Ein Stück frei aufs
// Land setzen, antippen, drehen; es übersteht Neuladen. Ausbau im Baumenü ohne Kosten und ohne Ziel.
import { test, expect, isTouchProject } from '../helpers.mjs';
import { ECONOMY } from '../../web/js/data/economy.js';

async function press(locator, testInfo) {
  if (isTouchProject(testInfo)) await locator.tap();
  else await locator.click();
}
async function tippe(page, p, testInfo) {
  if (isTouchProject(testInfo)) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}
async function bereit(page) {
  await page.waitForFunction(() => !!window.hafenmeister?.sim?.state && !!window.hafenmeister.spielstand && !!window.hafenmeister.kreativ, null, { timeout: 30_000, polling: 100 });
  await page.evaluate(() => window.hafenmeister.einstieg?.beenden?.());
}

// Freie Stelle an Land, auf dem Bildschirm sichtbar und nicht unter einer Leiste oder Tafel
function freieStelle(page, r = 1.3) {
  return page.evaluate((r) => {
    const g = window.hafenmeister;
    const stage = document.getElementById('stage');
    const it = g.buildings.items.find((i) => i.id === 'hafenmeister' && i.mesh?.parent) ?? g.buildings.items.find((i) => i.mesh?.parent);
    const { x, z } = it.mesh.position;
    for (let d = 4; d < 60; d += 2) {
      for (let w = 0; w < 24; w++) {
        const px = x + Math.cos((w / 24) * Math.PI * 2) * d, pz = z + Math.sin((w / 24) * Math.PI * 2) * d;
        const f = g.verschoenern.platzFrei(px, pz, r);
        if (!f.ok) continue;
        const v = new g.THREE.Vector3(px, f.y, pz).project(g.camera.camera);
        const sx = Math.round(((v.x + 1) / 2) * g.camera.screenW), sy = Math.round(((1 - v.y) / 2) * g.camera.screenH);
        if (sx < 10 || sy < 10 || sx > innerWidth - 10 || sy > innerHeight - 10) continue;
        if (document.elementFromPoint(sx, sy) !== stage) continue;
        return { x: sx, y: sy, wx: px, wz: pz };
      }
    }
    return null;
  }, r);
}

test('Kreativmodus: anlegen, Stück frei setzen und drehen, kostenlos ausbauen', async ({ game }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc' && testInfo.project.name !== 'handy', 'reicht auf PC und Handy');
  // Langer Ablauf (zwei Neuladungen, Ausbau auf Stufe 4): in der CI 2,3 bis 2,6 min, auch auf main
  // (Lauf 49515075634, 15.12.2026); lokal rund 1 min. 150 s reichten nicht sicher.
  test.setTimeout(240_000);
  const { page } = game;
  await bereit(page);
  // Im normalen Spiel gibt es weder Chip noch Kreativ-Kasse
  await expect(page.locator('#hm-kreativ')).toBeHidden();

  // Neues Spiel: Spielart Kreativ, Startstufe 3, keine Einführung zur Wahl
  await page.evaluate(() => window.hafenmeister.spielstand.neuesSpiel());
  // Zwei Haken: Einführung und Stufe 0 (P98), beide verschwinden im Kreativmodus
  await expect(page.locator('.hm-sp-haken')).toHaveCount(2);
  await press(page.locator('.hm-sp-k[data-wert="true"]').first(), testInfo);
  await expect(page.locator('#hm-neu-spielart-info')).toContainText('kostenlos');
  await expect(page.locator('.hm-sp-haken')).toHaveCount(0);
  // Beide Reviere frei, ohne erst die Ostsee auszubauen
  await expect(page.locator('.hm-sp-revier[data-revier=nordsee]')).not.toHaveClass(/zu/);
  const stufe3 = page.locator('#hm-neu-stufen [data-wert="3"]');
  await stufe3.scrollIntoViewIfNeeded();
  await press(stufe3, testInfo);
  await expect(stufe3).toHaveAttribute('aria-checked', 'true');
  await page.locator('#hm-neu-name').fill('Spielwiese');
  const los = page.locator('#hm-neu-los');
  await los.scrollIntoViewIfNeeded();
  await Promise.all([page.waitForEvent('load'), press(los, testInfo)]);
  await bereit(page);
  await page.waitForTimeout(1500);

  const st = await page.evaluate(() => { const s = window.hafenmeister.sim.state; return { stufe: s.stage, kreativ: s.modules.kreativ?.an, geld: s.money, test: !!s.testmodus, name: s.harborName }; });
  expect(st).toEqual({ stufe: 3, kreativ: true, geld: ECONOMY.kreativ.kasse, test: false, name: 'Spielwiese' });
  await expect(page.locator('#money')).toHaveText('Kreativ');
  await expect(page.locator('.hm-tafel')).toBeHidden();          // keine Tagesziele
  await expect(page.locator('.hm-ziel-knopf')).toContainText('frei');
  const chip = page.locator('.kg-chip');
  await expect(chip).toBeVisible();

  // Gestalten: Bank wählen, an freie Stelle tippen
  await page.evaluate(() => {
    const g = window.hafenmeister;
    g.setPaused(true);
    const it = g.buildings.items.find((i) => i.id === 'hafenmeister' && i.mesh?.parent) ?? g.buildings.items.find((i) => i.mesh?.parent);
    g.camera.flyTo(it.mesh.position.x, it.mesh.position.z + 4);
    g.camera.viewWidth = 70;
  });
  await page.waitForTimeout(1500);
  await press(chip, testInfo);
  await expect(page.locator('#kg-tafel')).toBeVisible();
  await press(page.locator('.kg-stueck[data-stueck="kuebel"]'), testInfo);
  await expect(page.locator('.kg-stueck[data-stueck="kuebel"]')).toHaveAttribute('aria-checked', 'true');
  const p = await freieStelle(page);
  expect(p, 'freie Stelle an Land im Bild').not.toBeNull();
  await tippe(page, p, testInfo);
  await page.waitForFunction(() => window.hafenmeister.kreativ.stuecke().length === 1, null, { timeout: 5000 });
  const s = (await page.evaluate(() => window.hafenmeister.kreativ.stuecke()))[0];
  expect(s.a).toBe('kuebel');
  expect(Math.hypot(s.x - p.wx, s.z - p.wz)).toBeLessThan(1.5);
  expect(await page.evaluate(() => window.hafenmeister.scene.getObjectByName('kreativ-deko').children.length)).toBe(1);
  await expect(page.locator('.kg-zahl')).toHaveText(`1/${ECONOMY.kreativ.maxStuecke}`);

  // Antippen wählt es aus, Drehen dreht um eine Achteldrehung
  await page.waitForTimeout(500);   // kein Doppeltipp
  const q = await page.evaluate(() => {
    const g = window.hafenmeister;
    const k = g.kreativ.stuecke()[0];
    const v = new g.THREE.Vector3(k.x, g.landschaft.hoeheBei(k.x, k.z), k.z).project(g.camera.camera);
    return { x: Math.round(((v.x + 1) / 2) * g.camera.screenW), y: Math.round(((1 - v.y) / 2) * g.camera.screenH) };
  });
  await tippe(page, q, testInfo);
  await expect(page.locator('.kg-weg')).toBeEnabled();
  await press(page.locator('.kg-drehen'), testInfo);
  const d = await page.evaluate(() => window.hafenmeister.kreativ.stuecke()[0].d);
  expect(Math.abs(d - (s.d + Math.PI / 4) % (Math.PI * 2))).toBeLessThan(0.01);

  // Neuladen: das Stück steht noch da
  await page.waitForTimeout(800);
  await page.reload();
  await bereit(page);
  await page.waitForFunction(() => window.hafenmeister.scene.getObjectByName('kreativ-deko')?.children.length === 1, null, { timeout: 15_000 });
  expect(await page.evaluate(() => window.hafenmeister.kreativ.stuecke().length)).toBe(1);

  // Ausbau im Baumenü: kostenlos, ohne Gäste- und Rufziel
  await press(page.locator('#btn-build'), testInfo);
  await expect(page.locator('#card .bau-kasse')).toHaveText('Kreativ: alles frei');
  await press(page.locator('#card .bau-tab', { hasText: 'Hafen' }), testInfo);
  await press(page.locator('#card [data-bau="hafen:stufe"]'), testInfo);
  const ja = page.locator('#card .bau-ja');
  await expect(ja).toHaveText('Bauen');
  await ja.scrollIntoViewIfNeeded();
  await press(ja, testInfo);
  await page.waitForFunction(() => window.hafenmeister.sim.state.stage === 4, null, { timeout: 10_000 });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.hafenmeister.sim.state.money)).toBe(ECONOMY.kreativ.kasse);
});
