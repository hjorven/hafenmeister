// Startansicht und gewähltes Boot (W2-13, docs/kamera.md "Startansicht" und "Gewähltes Boot"):
// 1. Die Startansicht zeigt den Hafen gross und mittig, auf jedem Gerät (Welle-1-Funde stufe-2-und-3 A1,
//    welt-grafik B3, handy-quer-und-tablet C7: vorher Stufe 3 am Handy 393 m breit, Hafen im unteren Drittel).
// 2. Ein gewähltes Boot liegt nie unter Bootskarte, Statuszeile oder Menü (handy-quer-und-tablet B1,
//    anlegen-zuweisen B2): Die Ansicht gleitet, bis es frei steht.
// Messwerkzeug für alle Geräte und Stufen: node tools/startansicht/messen.cjs.
import { test, expect, ohneEinstieg, kameraRuhig } from '../helpers.mjs';

// Warten, bis die Stege der Stufe aus ?stufe= gebaut sind (sie entstehen nach 'ready')
async function stegeDa(page, stufe) {
  await page.waitForFunction((s) => Number(window.hafenmeister?.stege?.gebaut?.()?.stufe) === s
    && window.hafenmeister.stege.gebaut().plaetze.size > 0, stufe, { timeout: 30_000, polling: 200 });
}

test('Startansicht Stufe 3: Hafen gross und mittig', async ({ page, problems }, testInfo) => {
  void problems;
  // Hochformat: nur der Hafen. PC und Tablet quer zeigen auch die Wartebojen am Seegatt (bis 2,5-fach).
  const hoch = ['handy', 'tablet'].includes(testInfo.project.name);
  await page.goto('./?stufe=3&gelaende=1&seed=7&ueberblick=0');
  await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('done'), null, { timeout: 30_000 });
  await ohneEinstieg(page);
  await stegeDa(page, 3);
  const r = await page.evaluate(() => {
    const g = window.hafenmeister;
    const c = g.camera;
    c.reset(); c.update(0);
    const pts = [...g.stege.gebaut().plaetze].map((id) => g.stege.platz(id)).filter(Boolean).map((p) => {
      const v = new g.THREE.Vector3(p.x, 0, p.z).project(c.camera);
      return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
    });
    const xs = pts.map((p) => p.x).sort((a, b) => a - b);
    const ys = pts.map((p) => p.y).sort((a, b) => a - b);
    const q = (l, k) => l[Math.floor((l.length - 1) * k)];
    return { n: pts.length, breite: c.viewWidth, spanne: q(xs, 0.95) - q(xs, 0.05), mitte: q(ys, 0.5),
      drin: pts.filter((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1).length };
  });
  const pz = (v) => `${Math.round(v * 100)} %`;
  expect(r.n, 'keine gebauten Liegeplätze').toBeGreaterThanOrEqual(20);
  expect(r.drin / r.n, 'Liegeplätze ausserhalb des Bildes').toBeGreaterThan(0.9);
  // vorher (main bei a298ad7): Handy 393 m, Tablet 398 m, Handy quer 411 m, Tablet quer 538 m, PC 487 m
  expect(r.breite, `Startansicht ${Math.round(r.breite)} m breit: Hafen zu klein`).toBeLessThan(hoch ? 260 : 420);
  expect(r.spanne, `Hafen nur ${pz(r.spanne)} der Bildbreite`).toBeGreaterThan(hoch ? 0.35 : 0.25);
  expect(r.mitte, `Hafen bei ${pz(r.mitte)} der Höhe`).toBeGreaterThan(0.3);
  expect(r.mitte, `Hafen bei ${pz(r.mitte)} der Höhe`).toBeLessThan(hoch ? 0.6 : 0.75);
});

// Wartendes Boot holen, als 3D-Boot unter die Stelle `wohin` (Anteil der Bildgrösse) schieben, wählen
async function bootUnter(page, wohin) {
  await page.waitForFunction(() => !!window.hafenmeister.sim, null, { timeout: 15_000 });
  const id = await page.evaluate(() => {
    const g = window.hafenmeister;
    window.__anBoje = new Set();
    g.on('boot:an-boje', (d) => window.__anBoje.add(String(d?.id).replace(/^b/, '')));
    g.sim.newGame(42);
    for (let i = 0; i < 3000 && !g.sim.waitingBoats().length; i++) g.sim.fastForward(1);
    const b = g.sim.waitingBoats()[0];
    if (!b) return null;
    g.sim.holdBoat?.(b.id, true);
    g.speed = 6;
    return b.id;
  });
  if (id == null) return null;
  await expect.poll(() => page.evaluate((i) => window.__anBoje.has(String(i).replace(/^b/, '')), id), { timeout: 40_000 }).toBe(true);
  await page.evaluate(() => { const g = window.hafenmeister; g.speed = 1; g.setPaused(true); });
  await page.evaluate(({ id, wohin }) => {
    const g = window.hafenmeister;
    const c = g.camera;
    let obj = null;
    g.scene.traverse((o) => { const pk = o.userData?.pick; if (!obj && pk?.type === 'boat' && String(pk.id).replace(/^b/, '') === String(id)) obj = o; });
    const v = obj.getWorldPosition(new g.THREE.Vector3()).project(c.camera);
    c.panBy(wohin.x * c.screenW - (v.x + 1) / 2 * c.screenW, wohin.y * c.screenH - (1 - v.y) / 2 * c.screenH);
    c.update(0);
    window.__vorWahl = { x: c.target.x, z: c.target.z };
    g.sim.select(id);
  }, { id, wohin });
  return id;
}

// Liegt das Boot frei? Bildschirmpunkt und alle Oberflächen-Rechtecke, die es verdecken könnten
const freiheit = (page, id) => page.evaluate((id) => {
  const g = window.hafenmeister;
  const c = g.camera;
  let obj = null;
  g.scene.traverse((o) => { const pk = o.userData?.pick; if (!obj && pk?.type === 'boat' && String(pk.id).replace(/^b/, '') === String(id)) obj = o; });
  const v = obj.getWorldPosition(new g.THREE.Vector3()).project(c.camera);
  const cv = g.canvas.getBoundingClientRect();
  const x = cv.left + (v.x + 1) / 2 * cv.width, y = cv.top + (1 - v.y) / 2 * cv.height;
  const ueber = [];
  const els = [document.getElementById('card'), document.getElementById('btn-menu'),
    ...['hud-top', 'hud-bottom', 'hm-seite', 'hm-zielbrett', 'hm-zeit'].flatMap((i) => [...(document.getElementById(i)?.children ?? [])])];
  for (const e of els) {
    if (!e || e.hidden) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    if (x > r.left && x < r.right && y > r.top && y < r.bottom) ueber.push(e.id || e.className);
  }
  return { x: Math.round(x), y: Math.round(y), imBild: x > cv.left && x < cv.right && y > cv.top && y < cv.bottom, ueber };
}, id);

// Die Gleitfahrt startet erst, wenn die Karte gezeichnet ist. Auf langsamen Rechnern (1 bis 2 Bilder je
// Sekunde im PR-Check) ist die Kamera davor noch ruhig, deshalb bis zum freien Boot nachfragen.
async function bootFrei(page, id) {
  // Läuft die Zeit ab, melden die Prüfungen danach, wo das Boot liegt
  await expect.poll(async () => {
    await kameraRuhig(page);
    const f = await freiheit(page, id);
    return f.imBild && f.ueber.length === 0;
  }, { timeout: 30_000, intervals: [500, 1000] }).toBe(true).catch(() => {});
}

test('Gewähltes Boot gleitet unter der Karte hervor', async ({ game }, testInfo) => {
  test.skip(!['pc', 'tablet-quer', 'handy-quer'].includes(testInfo.project.name), 'PC, Tablet quer, Handy quer');
  test.setTimeout(90_000);
  const { page } = game;
  await ohneEinstieg(page);
  // Rechts oben: dort liegt am PC und auf dem Tablet quer die Bootskarte, am Handy quer die Statuszeile
  const id = await bootUnter(page, { x: 0.86, y: 0.12 });
  expect(id, 'kein wartendes Boot in 3D').not.toBeNull();
  await bootFrei(page, id);
  const f = await freiheit(page, id);
  expect(f.imBild, `Boot ausserhalb des Bildes (${f.x}, ${f.y})`).toBe(true);
  expect(f.ueber, `Boot liegt unter ${f.ueber.join(', ')}`).toEqual([]);
  // Abwählen: Die Ansicht gleitet dorthin zurück, wo sie vor der Wahl stand. Lag das Boot auf einem
  // Gerät schon frei (Leisten im PR-Check etwas anders), ist sie gar nicht erst geglitten.
  await page.evaluate(() => window.hafenmeister.sim.select(null));
  await page.waitForTimeout(200);
  await kameraRuhig(page);
  const zurueck = await page.evaluate(() => { const c = window.hafenmeister.camera, v = window.__vorWahl;
    return Math.hypot(c.target.x - v.x, c.target.z - v.z); });
  expect(zurueck, 'Ansicht gleitet nach dem Abwählen nicht zurück').toBeLessThan(1);
});

test('Gewähltes Boot außerhalb des Bildes kommt herein', async ({ game }, testInfo) => {
  test.skip(!['pc', 'handy-quer'].includes(testInfo.project.name), 'PC und Handy quer');
  test.setTimeout(90_000);
  const { page } = game;
  await ohneEinstieg(page);
  const id = await bootUnter(page, { x: 0.5, y: -0.15 });
  expect(id, 'kein wartendes Boot in 3D').not.toBeNull();
  await bootFrei(page, id);
  const f = await freiheit(page, id);
  expect(f.imBild, `Boot ausserhalb des Bildes (${f.x}, ${f.y})`).toBe(true);
  expect(f.ueber, `Boot liegt unter ${f.ueber.join(', ')}`).toEqual([]);
});
