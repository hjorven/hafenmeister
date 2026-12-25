// Handy-Bedienung (Prüfwelle 29.11.2026, docs/zusammenspiel.md Abschnitt "Handy-Bedienung"):
// 1. Ab Stufe 7 stehen viele Stegschilder im Hafen. Ein Finger, der auf einem Schild landet und wischt,
//    verschiebt die Karte; ein zweiter Finger dazu zoomt. Kurz antippen fährt weiter zum Steg.
// 2. Quer: Die Bootskarte liegt rechts. Ein gewähltes Boot unter der Karte rückt in die freie Fläche.
import { test, expect, cameraState, touchGesture, lerpFrames, ohneEinstieg, kameraRuhig } from '../helpers.mjs';

test.skip(({ projekt }) => projekt !== 'handy' && projekt !== 'handy-quer', 'Fingerbedienung am Handy');

async function laden(page, query) {
  await page.goto('./' + query);
  await page.waitForFunction(() => window.hafenmeister?.sim?.state && window.hafenmeister.stegschilder && window.hafenmeister.time > 0.3,
    null, { timeout: 45_000, polling: 100 });
  await ohneEinstieg(page);
  await page.evaluate(() => window.hafenmeister.setPaused(true));
  await kameraRuhig(page);
}

// Mitte eines sichtbaren Stegschilds, das nicht am Rand steht.
// zweiter: Punkt (dx, dy) daneben muss auf Karte oder Schild liegen, nicht auf einem Knopf (zweiter Finger beim Kneifen).
// unten: so viele Pixel unter dem Schild gehören noch zu seiner Tippfläche (W2-24: --tipp-u, bis zum Nachbarn).
async function schild(page, { zweiter = null, unten = 0 } = {}) {
  await expect.poll(() => page.evaluate(() => document.querySelectorAll('.hm-stegschild:not([hidden])').length),
    { message: 'Stufe 7 zeigt keine Stegschilder', timeout: 15_000 }).toBeGreaterThan(2);
  return page.evaluate(({ zweiter, unten }) => {
    const W = innerWidth, H = innerHeight;
    const aufKarte = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e.tagName === 'CANVAS' || e.id === 'stage' || !!e.closest('.hm-stegschild')); };
    const s = [...document.querySelectorAll('.hm-stegschild:not([hidden])')].map((e) => {
      const r = e.getBoundingClientRect();
      return { steg: e.dataset.steg, x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height, tippU: parseFloat(e.style.getPropertyValue('--tipp-u')) || 4 };
    }).filter((p) => p.x > 60 && p.x < W - 60 && p.y > 80 && p.y < H - 120)
      .filter((p) => !zweiter || aufKarte(p.x + zweiter[0], p.y + zweiter[1]))
      .filter((p) => p.tippU >= unten);
    return s[0] ?? null;
  }, { zweiter, unten });
}

test('Wischen und Kneifen auf einem Stegschild bewegen die Karte, Antippen fährt hin', async ({ game }) => {
  test.setTimeout(120_000);
  const { page } = game;
  await laden(page, '?stufe=7&seed=7');
  const s = await schild(page);
  expect(s, 'kein Stegschild mitten im Bild').not.toBeNull();

  // Ein Finger auf dem Schild, dann wischen: die Karte folgt
  const vorher = await cameraState(page);
  await touchGesture(page, lerpFrames([{ x: s.x, y: s.y }], [{ x: s.x - 90, y: s.y + 110 }], 16));
  await kameraRuhig(page);
  const nachWischen = await cameraState(page);
  expect(Math.hypot(nachWischen.x - vorher.x, nachWischen.z - vorher.z), 'Wischen ab einem Stegschild verschiebt die Karte nicht').toBeGreaterThan(5);

  // Kneifen mit einem Finger auf einem Schild: zoomt
  const s2 = await schild(page, { zweiter: [50, -50] });
  expect(s2, 'nach dem Wischen kein Stegschild mehr im Bild').not.toBeNull();
  const w0 = (await cameraState(page)).width;
  // Zweiter Finger nach rechts oben: unter dem Hafen liegt am Handy die Meldung (W2-13: Hafen mittig),
  // ein Finger darauf wäre kein Kneifen auf der Karte
  await touchGesture(page, lerpFrames(
    [{ x: s2.x, y: s2.y }, { x: s2.x + 50, y: s2.y - 50 }],
    [{ x: s2.x - 60, y: s2.y + 60 }, { x: s2.x + 140, y: s2.y - 140 }], 16));
  await kameraRuhig(page);
  expect((await cameraState(page)).width, 'Kneifen mit einem Finger auf einem Stegschild zoomt nicht').toBeLessThan(w0 * 0.8);

  // Kurz antippen (knapp unter dem Schild, die Tippfläche ist größer als das Schild): fährt hin
  await page.evaluate(() => { window.__steg = []; window.hafenmeister.on('stegschild', (e) => window.__steg.push(e)); window.hafenmeister.camera.reset(); });
  await kameraRuhig(page);
  const s3 = await schild(page, { unten: 8 });
  expect(s3, 'kein Stegschild mit freiem Platz darunter').not.toBeNull();
  await page.touchscreen.tap(s3.x, s3.y + s3.h / 2 + 6);
  await expect.poll(() => page.evaluate(() => window.__steg.length), { message: 'Antippen eines Stegschilds wirkt nicht' }).toBeGreaterThan(0);
});

test.describe('quer', () => {
  test.skip(({ projekt }) => projekt !== 'handy-quer', 'Bootskarte steht nur quer neben dem Hafen');

  test('Gewähltes Boot rückt neben die Bootskarte', async ({ game }) => {
    test.setTimeout(150_000);
    const { page } = game;
    await laden(page, '?stufe=2&seed=7');
    await page.evaluate(() => { const g = window.hafenmeister; g.setPaused(false); g.speed = 8; });
    await page.waitForFunction(() => window.hafenmeister.sim.waitingBoats().some((w) => window.hafenmeister.boatView.boot(w.id)?.moored),
      null, { timeout: 120_000, polling: 200 });
    // Boot festhalten, Kamera so, dass es rechts unter der künftigen Karte liegt
    const id = await page.evaluate(() => {
      const g = window.hafenmeister;
      g.speed = 1; g.setPaused(true);
      const w = g.sim.waitingBoats().find((b) => g.boatView.boot(b.id)?.moored);
      g.sim.holdBoat?.(w.id, true);
      // Boot per Projektion auf rund 80 % der Breite schieben (unter die künftige Karte)
      let o = null;
      g.scene.traverse((x) => { const pk = x.userData?.pick; if (!o && pk?.type === 'boat' && String(pk.id).replace(/^b/, '') === String(w.id)) o = x; });
      const c = g.camera; c.stop?.(); c._fly = null;
      const v = o.getWorldPosition(new g.THREE.Vector3()).project(c.camera);
      c.panBy(c.screenW * 0.8 - (v.x + 1) / 2 * c.screenW, c.screenH * 0.5 - (1 - v.y) / 2 * c.screenH);
      return w.id;
    });
    await kameraRuhig(page);
    const punkt = () => page.evaluate((id) => {
      const g = window.hafenmeister; let o = null;
      g.scene.traverse((x) => { const pk = x.userData?.pick; if (!o && pk?.type === 'boat' && String(pk.id).replace(/^b/, '') === String(id)) o = x; });
      const v = o.getWorldPosition(new g.THREE.Vector3()).project(g.camera.camera);
      return { x: (v.x + 1) / 2 * g.camera.screenW, y: (1 - v.y) / 2 * g.camera.screenH };
    }, id);
    const p = await punkt();
    await page.touchscreen.tap(p.x, p.y);
    await expect(page.locator('#card'), 'Antippen öffnet die Bootskarte nicht').toBeVisible();
    // Die Gleitfahrt startet erst, wenn die Karte gezeichnet ist; im langsamen PR-Check ist die Kamera davor
    // noch ruhig (W2-13), deshalb bis zum Ende der Fahrt nachfragen
    const karte = await page.locator('#card').boundingBox();
    await expect.poll(async () => { await kameraRuhig(page); return (await punkt()).x; },
      { message: 'Boot liegt nach dem Antippen noch unter der Bootskarte', timeout: 30_000, intervals: [500, 1000] })
      .toBeLessThan(karte.x - 20);
  });
});
