// P96 "Anlegen, das sich gut anfühlt" (docs/anlegen.md) im laufenden Spiel, Handy und PC:
// Ein Gast fährt in seine Box. Kontakt mit dem Steg, Leinen, kurze Ruhe, dann fest; danach sind alle Leinen
// straff, hinter dem Boot lag eine Kielwasser-Spur. Mit "Nah beim Anlegen: Alle" fährt die Kamera heran und
// kehrt zurück; jede Berührung bricht die Fahrt ab.
import { test, expect, ohneEinstieg } from '../helpers.mjs';

test.skip(({ projekt }) => projekt !== 'handy' && projekt !== 'pc', 'Anlegen am Handy und am PC geprüft');

async function hafen(page, nah = 'aus') {
  await page.addInitScript((nah) => {
    localStorage.setItem('hafenmeister:einstellungen', JSON.stringify({ nahAnlegen: nah }));
  }, nah);
  await page.goto('./?stufe=2');
  await page.waitForFunction(() => window.hafenmeister?.sim?.state && window.hafenmeister.anlegenGefuehl && window.hafenmeister.time > 0.3,
    null, { timeout: 45_000, polling: 100 });
  await ohneEinstieg(page);
  await page.evaluate(() => {
    const g = window.hafenmeister;
    window.__p96 = { ev: [], spuren: 0 };
    for (const n of ['boat:kontakt', 'boat:moored', 'anlegen:nah']) g.on(n, (d) => window.__p96.ev.push({ n, id: d?.id ?? d?.boot, berth: d?.berth, an: d?.an, t: performance.now() }));
    g.onTick(() => { window.__p96.spuren = Math.max(window.__p96.spuren, g.kielwasser?.spuren ?? 0); });
  });
}

// Ein Gast an der Boje bekommt die nächste freie Box; Kamera schaut weit auf die Box
async function gastInBox(page, breite = 60) {
  await page.evaluate(() => { window.hafenmeister.speed = 8; window.hafenmeister.setPaused?.(false); });
  await page.waitForFunction(() => {
    const g = window.hafenmeister;
    return g.sim.waitingBoats().some((w) => g.boatView.boot(w.id)?.moored);
  }, null, { timeout: 120_000, polling: 200 });
  const r = await page.evaluate((breite) => {
    const g = window.hafenmeister;
    g.speed = 1;
    const w = g.sim.waitingBoats().find((b) => g.boatView.boot(b.id)?.moored);
    const z = g.sim.platzZustaende();
    const boot = g.boatView.boot(w.id);
    const lage = (id) => g.stege?.platz?.(id)?.mesh?.getWorldPosition?.(new g.THREE.Vector3()) ?? { x: 0, z: 0 };
    const frei = Object.keys(z).filter((id) => z[id] === 'frei' && !/^(boje|anker|BF)/.test(id))
      .sort((a, b) => Math.hypot(lage(a).x - boot.x, lage(a).z - boot.z) - Math.hypot(lage(b).x - boot.x, lage(b).z - boot.z));
    for (const id of frei) {
      if (g.sim.assign(w.id, id)?.ok) {
        const pos = lage(id);
        const c = g.camera;
        c.stop?.();
        c._fly = null;
        c.target.set((pos.x + boot.x) / 2, 0, (pos.z + boot.z) / 2);
        c.setPitch?.(60, { sofort: true });
        c.viewWidth = Math.max(breite, Math.hypot(pos.x - boot.x, pos.z - boot.z) * 1.6);
        c.zoomAt(1);
        return { id: w.id, platz: id };
      }
    }
    return null;
  }, breite);
  expect(r, 'kein Gast bekam eine freie Box').not.toBeNull();
  return r;
}

test('Anlegen: Kontakt, Leinen straff, Ruhe, fest; Kielwasser hinter dem Boot', async ({ page, problems }) => {
  test.setTimeout(300_000);
  void problems;
  await hafen(page);
  const { id, platz } = await gastInBox(page);
  await page.waitForFunction(({ id, platz }) => window.__p96.ev.some((e) => e.n === 'boat:moored' && e.id === id && String(platz).startsWith(String(e.berth))),
    { id, platz }, { timeout: 150_000, polling: 100 });
  const ev = await page.evaluate((id) => window.__p96.ev.filter((e) => e.id === id), id);
  const kontakt = ev.find((e) => e.n === 'boat:kontakt');
  const fest = ev.filter((e) => e.n === 'boat:moored').at(-1);
  expect(kontakt, 'Kontakt mit dem Steg').toBeTruthy();
  expect(fest.t - kontakt.t, 'zwischen Kontakt und fest liegen Leinen und Ruhe').toBeGreaterThan(400);
  expect(await page.evaluate(() => window.__p96.spuren), 'Kielwasser-Spur').toBeGreaterThan(0);
  // Kurz danach sind alle Leinen straff und das Boot liegt still
  await page.waitForFunction((id) => {
    const a = window.hafenmeister.boatView.boot(id);
    return a.lines.length > 0 && a.lines.every((l) => l.p >= 1 && l.straff >= 1) && a.bump === 0;
  }, id, { timeout: 10_000, polling: 100 });
  // Kein Wurfknoten bleibt stehen
  expect(await page.evaluate((id) => !window.hafenmeister.boatView.boot(id).knoten?.visible, id)).toBe(true);
});

test('Nah beim Anlegen: Kamera fährt heran und zurück, Einstellung in der Tafel', async ({ page, problems }) => {
  test.setTimeout(300_000);
  void problems;
  await hafen(page, 'alle');
  expect(await page.evaluate(() => window.hafenmeister.einstellungen.wert('nahAnlegen'))).toBe('alle');
  const { id } = await gastInBox(page, 90);
  const vorher = await page.evaluate(() => ({ w: window.hafenmeister.camera.viewWidth }));
  await page.waitForFunction((id) => window.__p96.ev.some((e) => e.n === 'anlegen:nah' && e.id === id && e.an), id, { timeout: 150_000, polling: 100 })
    .catch(async (err) => {
      throw new Error(`${err.message}\n${JSON.stringify(await page.evaluate(() => window.hafenmeister.anlegenGefuehl.nah.lage()))}`);
    });
  // nah dran: Ausschnitt deutlich kleiner
  await page.waitForFunction((w) => window.hafenmeister.camera.viewWidth < w * 0.8, vorher.w, { timeout: 5_000 });
  // nach dem Festmachen zurück an die alte Stelle
  // Ohne Stegkontakt endet die Fahrt erst nach NAH_ANFAHRT_MAX_S (30 s) plus Rückfahrt; unter CI-Last läuft das Boot
  // in Echtzeit langsamer, also mehr als diese Sicherung abwarten
  await page.waitForFunction((id) => window.__p96.ev.some((e) => e.n === 'anlegen:nah' && e.id === id && e.an === false), id, { timeout: 45_000, polling: 100 })
    .catch(async (err) => {
      throw new Error(`${err.message}\n${JSON.stringify(await page.evaluate((id) => ({ ev: window.__p96.ev.filter((e) => e.id === id), lage: window.hafenmeister.anlegenGefuehl.nah.lage() }), id))}`);
    });
  expect(Math.abs(await page.evaluate(() => window.hafenmeister.camera.viewWidth) - vorher.w)).toBeLessThan(vorher.w * 0.1);
  // Einstellung steht in der Tafel und lässt sich ausschalten
  await page.evaluate(() => window.hafenmeister.einstellungen.setze('nahAnlegen', 'aus'));
  expect(await page.evaluate(() => window.hafenmeister.anlegenGefuehl.nah.lage().grund)).toBe('einstellung');
});
