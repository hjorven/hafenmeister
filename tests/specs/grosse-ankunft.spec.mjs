// Große Ankünfte (P47, docs/grosse-ankuenfte.md): Ein Kreuzfahrtschiff läuft ein, tutet, die Meldung steht im
// Meldeplatz (nie über Zeit, Kassieren oder Bauen), die Kamera fährt kurz hin und wieder zurück. Jede
// Berührung beendet die Fahrt, die Kamera bleibt dann. Mit "Nur Horn" fährt sie nur auf Wunsch ("Mitfahren").
// W2-12: Das Schiff liegt während der Fahrt nicht unter der Meldung (Handy quer), "Mitfahren" bleibt bis zum
// Festmachen und noch 3 s.
import { test, expect, ohneEinstieg, kameraRuhig } from '../helpers.mjs';

// Je Test rund 45 s (Ankunft in Echtzeit): nur Handy und PC, wie kamera.spec.mjs
test.skip(({ projekt }) => projekt.startsWith('tablet'), 'Handy und PC reichen, CI-Zeit');

const ueberlappt = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

// Bildpunkt des Schiffs (CSS-Pixel im Fenster) und ob er frei liegt: im Bild und nicht unter der Ankunft-Meldung
const schiffImBild = (page) => page.evaluate(() => {
  const g = window.hafenmeister;
  // Liegt das Schiff und ist die Meldung weg, ist es kein Kandidat mehr: dann die gemerkte Lage am Platz
  const s = g.ankunft.aktuelle()[0]?.pos ?? window.__schiffAmPlatz;
  if (!s) return { frei: false, grund: 'kein Schiff' };
  const v = new g.THREE.Vector3(s.x, 0, s.z).project(g.camera.camera);
  const c = g.canvas.getBoundingClientRect();
  const x = c.left + (v.x + 1) / 2 * c.width, y = c.top + (1 - v.y) / 2 * c.height;
  const m = document.getElementById('hm-ankunft');
  const r = m && !m.hidden ? m.getBoundingClientRect() : null;
  const unter = !!r && r.width > 0 && x > r.left - 8 && x < r.right + 8 && y > r.top - 8 && y < r.bottom + 8;
  const drin = x > c.left && x < c.right && y > c.top && y < c.bottom;
  return { frei: drin && !unter, x: Math.round(x), y: Math.round(y), unter, drin };
});

async function starte(page, wahl) {
  await page.addInitScript((w) => {
    try { localStorage.setItem('hafenmeister:einstellungen', JSON.stringify({ ankuenfte: w })); } catch {}
    try { localStorage.setItem('hm-tagesabschluss-auto', 'aus'); } catch {}
  }, wahl);
  await page.goto('./?stufe=6&services=alle&ankunft=kreuzfahrt');
  await page.waitForFunction(() => !!window.hafenmeister?.sim?.state && !!window.hafenmeister.ankunft && !!window.hafenmeister.services?.besuche,
    null, { timeout: 45_000, polling: 100 });
  await ohneEinstieg(page);
  await page.evaluate(() => {
    const g = window.hafenmeister;
    g.tagesziele?.waehle?.(0);
    window.__hoerner = [];
    g.on('horn', (d) => window.__hoerner.push(d));
    // Kurz vor das Einlaufen vorspulen (Ankunft ab Tagesanteil 0,03, Spielbereich ab rund 0,07)
    const L = g.sim.ctx?.rules?.dayLength ?? 270;
    const rest = 0.062 * L - (g.sim.state.clock ?? 0);
    if (rest > 0) g.sim.fastForward(rest);
  });
  await expect.poll(() => page.evaluate(() => window.hafenmeister.ankunft.aktuelle().length), { timeout: 20_000 }).toBeGreaterThan(0);
}

test('Kreuzfahrtschiff: Horn, Meldung, Kamerafahrt hin und zurück', async ({ game }) => {
  test.setTimeout(150_000);
  const { page } = game;
  await starte(page, 'kamera');
  const vorher = await page.evaluate(() => { const c = window.hafenmeister.camera; return { x: c.target.x, z: c.target.z, w: c.viewWidth }; });
  // Horn beim Einlaufen, und gleich danach fährt die Kamera (die Meldung kann kurz hinter einer anderen warten)
  await expect.poll(() => page.evaluate(() => window.__hoerner.length), { timeout: 60_000 }).toBe(1);
  expect(await page.evaluate(() => window.__hoerner[0].groesse)).toBe('XXL');
  expect(await page.evaluate(() => window.hafenmeister.ankunft.letzterGrund)).toBe(null);
  expect(await page.evaluate(() => window.hafenmeister.ankunft.laeuft)).toBe(true);
  // Solange die Kamera fährt, steht die Meldung vorn, mit "Zurück"
  const meldung = page.locator('#hm-ankunft');
  await expect(meldung).toBeVisible();
  await expect(meldung).toContainText('Kreuzfahrtschiff läuft ein');
  await expect(meldung.locator('button')).toHaveText(['Mitfahren', 'Zurück']);
  // Die Kamera kommt beim Schiff an, und es liegt frei (am Handy quer nicht unter der Meldung, W2-12)
  await expect.poll(async () => (await schiffImBild(page)).frei, { timeout: 15_000 }).toBe(true);
  await page.waitForTimeout(1500);
  if (await page.evaluate(() => window.hafenmeister.ankunft.modus === 'kurz')) expect(await schiffImBild(page)).toMatchObject({ frei: true });
  // ... und von selbst zurück an die alte Stelle
  await expect.poll(() => page.evaluate(() => window.hafenmeister.ankunft.laeuft), { timeout: 30_000 }).toBe(false);
  await kameraRuhig(page);
  const nachher = await page.evaluate(() => { const c = window.hafenmeister.camera; return { x: c.target.x, z: c.target.z, w: c.viewWidth }; });
  // Zurück an die alte Stelle; läge das Schiff an seinem Liegeplatz dort unter einer Leiste oder am Rand (Handy
  // hochkant, P01 oben), rückt sie so wenig wie nötig (W2-12)
  const ziel = await page.evaluate(() => window.hafenmeister.ankunft.rueckZiel);
  expect(Math.hypot(nachher.x - ziel.x, nachher.z - ziel.z)).toBeLessThan(3);
  expect(Math.hypot(ziel.x - vorher.x, ziel.z - vorher.z)).toBeLessThan(vorher.w * 0.6);
  expect(Math.abs(nachher.w - vorher.w) / vorher.w).toBeLessThan(0.03);
  // Kein zweites Horn für denselben Besuch
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__hoerner.length)).toBe(1);
});

test('Nur Horn: Kamera bleibt, "Mitfahren" fährt hin, Berührung beendet die Fahrt', async ({ game, projekt }) => {
  test.setTimeout(150_000);
  const { page } = game;
  await starte(page, 'horn');
  const meldung = page.locator('#hm-ankunft');
  await expect(meldung).toBeVisible({ timeout: 60_000 });
  // Anhalten: die Meldung bleibt dann stehen (ihre Zeit zählt nur, wenn das Spiel läuft)
  await page.evaluate(() => window.hafenmeister.setPaused(true));
  await expect(meldung).toBeVisible();
  expect(await page.evaluate(() => window.__hoerner.length)).toBe(1);
  expect(await page.evaluate(() => window.hafenmeister.ankunft.letzterGrund)).toBe('einstellung');
  expect(await page.evaluate(() => window.hafenmeister.ankunft.laeuft)).toBe(false);
  expect(await page.evaluate(() => window.hafenmeister.meldungen?.imPlatz?.(document.getElementById('hm-ankunft')) ?? true)).toBe(true);
  const kastenVorher = await meldung.boundingBox();
  for (const sel of ['#btn-build', '#btn-pause', '#money', '#btn-menu', '#btn-collect']) {
    const k = await page.locator(sel).boundingBox().catch(() => null);
    if (k && kastenVorher && k.width > 0) expect(ueberlappt(kastenVorher, k), `Meldung über ${sel}`).toBe(false);
  }
  const mit = meldung.locator('.hm-primaer');
  await expect(mit).toHaveText('Mitfahren');
  const start = await page.evaluate(() => { const c = window.hafenmeister.camera.target; return { x: c.x, z: c.z }; });
  await mit.click();
  await expect.poll(() => page.evaluate(() => window.hafenmeister.ankunft.modus)).toBe('mit');
  // Erst ankommen lassen (das Spiel steht, das Schiff auch); auf langsamen Rechnern dauert der Anflug länger
  await expect.poll(async () => (await schiffImBild(page)).frei, { timeout: 20_000 }).toBe(true);
  // Spieler fasst die Karte an: Fahrt aus, die Kamera bleibt, wo sie ist, und fährt nicht zurück
  // (auf die Karte, nicht auf die Meldung: dort zählt es nicht als Eingriff; am Handy quer steht sie über der Mitte)
  const vp = page.viewportSize();
  const kasten = await meldung.boundingBox();
  const mitte = [0.35, 0.6, 0.2].map((f) => ({ x: (vp.width / 2) | 0, y: (vp.height * f) | 0 }))
    .find((p) => !kasten || !ueberlappt({ ...p, width: 1, height: 1 }, kasten));
  if (projekt.startsWith('handy') || projekt.startsWith('tablet')) await page.touchscreen.tap(mitte.x, mitte.y);
  else { await page.mouse.move(mitte.x, mitte.y); await page.mouse.wheel(0, -40); }
  await expect.poll(() => page.evaluate(() => window.hafenmeister.ankunft.laeuft)).toBe(false);
  await kameraRuhig(page);
  const ort = () => page.evaluate(() => { const c = window.hafenmeister.camera.target; return { x: c.x, z: c.z }; });
  const a = await ort();
  await page.waitForTimeout(2500);
  const b = await ort();
  expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(2);
  expect(Math.hypot(b.x - start.x, b.z - start.z)).toBeGreaterThan(100);
});

test('Mitfahren: Kamera folgt bis zum Festmachen und bleibt dann beim Schiff', async ({ game }) => {
  test.setTimeout(180_000);
  const { page } = game;
  await starte(page, 'horn');
  const meldung = page.locator('#hm-ankunft');
  await expect(meldung).toBeVisible({ timeout: 60_000 });
  await meldung.locator('.hm-primaer').click();
  await expect.poll(() => page.evaluate(() => window.hafenmeister.ankunft.modus)).toBe('mit');
  // Im Augenblick des Festmachens fährt sie noch mit (nicht nach 5 s zu Ende wie die kurze Fahrt)
  const beimFest = await page.waitForFunction(() => {
    const g = window.hafenmeister;
    const k = g.ankunft.aktuelle()[0];
    if (k?.fertig) window.__schiffAmPlatz = k.pos;
    return k?.fertig ? { laeuft: g.ankunft.laeuft, modus: g.ankunft.modus } : null;
  }, null, { timeout: 90_000, polling: 100 }).then((h) => h.jsonValue());
  expect(beimFest).toEqual({ laeuft: true, modus: 'mit' });
  await expect(meldung).toContainText('hat festgemacht');
  // ... und endet rund 3 s danach, ohne zurückzufahren: das Schiff liegt frei im Bild
  await expect.poll(() => page.evaluate(() => window.hafenmeister.ankunft.laeuft), { timeout: 15_000 }).toBe(false);
  await kameraRuhig(page);
  expect(await schiffImBild(page)).toMatchObject({ frei: true });
});
