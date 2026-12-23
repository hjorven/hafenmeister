// Abrechnung als Belohnung (W2-38, docs/tagesabschluss.md, docs/klemmbrett.md):
// Zettel zählt hoch, Karte bringt die Zeilen nacheinander (Antippen überspringt, nur beim ersten Öffnen),
// "Weniger Bewegung" zeigt alles sofort, Kassieren-Knopf trägt das Münzsäckchen, das Klemmbrett fliegt zum Zeichen.
import { test, expect } from '../helpers.mjs';

async function bereit(page) {
  await page.waitForFunction(() => !!window.hafenmeister.sim?.state && !!window.hafenmeister.tagesabschluss?.zaehlt && !!window.hafenmeister.klemmbrett, null, { timeout: 30_000, polling: 100 });
  await page.evaluate(() => {
    try { localStorage.setItem('hm-tagesabschluss-auto', 'aus'); } catch {}
    const g = window.hafenmeister;
    g.sim.newGame(42);
    g.einstieg?.beenden?.();
    g.tagesziele?.waehle?.(0);
  });
}

// Ein Tagesende ohne den Tag wirklich zu spielen: Bericht des laufenden Tages mit Einnahmen in mehreren Zeilen
function tagesende(page, { tag = 1, rekord = false } = {}) {
  return page.evaluate(([tag, rekord]) => {
    const g = window.hafenmeister;
    const b = g.sim.tagesbericht();
    Object.assign(b, { tag, laufend: undefined, summe: 1234, einnahmen: { liegegeld: 900, pacht: 200, services: 134 }, details: {}, rekord, besterTag: rekord ? { tag: 0, summe: 500 } : null });
    g.sim.state.stats.verlauf = [...(g.sim.state.stats.verlauf || []).filter((x) => x.tag !== tag), b];
    g.emit('sim:dayEnd', { bericht: b });
    const z = document.querySelector('#hm-ta-zettel .hm-ta-zahl');
    return { zaehlt: g.tagesabschluss.zaehlt(), text: z?.textContent ?? null };
  }, [tag, rekord]);
}

test('Abrechnung: Zettel zählt hoch, Karte Zeile für Zeile, Antippen überspringt, Rekord-Stempel', async ({ game }) => {
  test.setTimeout(90_000);
  const { page } = game;
  await bereit(page);
  const z = await tagesende(page, { rekord: true });
  expect(z.zaehlt).toBe('zettel');
  expect(z.text).toBe('+ 0 €');
  // Hochzählen endet bei der Tagessumme, ohne "NaN" oder "null"
  await expect(page.locator('#hm-ta-zettel .hm-ta-zahl')).toHaveText('+ 1.234 €', { timeout: 10_000 });
  expect(await page.evaluate(() => window.hafenmeister.tagesabschluss.zaehlt())).toBe(null);
  await expect(page.locator('#hm-ta-zettel .hm-ta-rekord')).toHaveClass(/hm-ta-stempel/);
  await expect(page.locator('#hm-ta-zettel')).not.toContainText(/NaN|null|undefined/);

  // Karte: erstes Öffnen zählt, die Zeilen warten und kommen nacheinander
  // Im selben Aufruf öffnen und zählen (unter Last vergehen zwischen zwei Testbefehlen mehrere Bilder)
  const start = await page.evaluate(() => (window.hafenmeister.tagesabschluss.zeige(1), {
    zaehlt: window.hafenmeister.tagesabschluss.zaehlt(),
    wartend: document.querySelectorAll('#hm-tagesabschluss .hm-ta-zeile.hm-ta-wartet').length,
    zeilen: document.querySelectorAll('#hm-tagesabschluss .hm-ta-links .hm-ta-zeile').length,
  }));
  expect(start.zaehlt).toBe('karte');
  expect(start.zeilen).toBeGreaterThanOrEqual(3);
  expect(start.wartend).toBeGreaterThanOrEqual(start.zeilen - 1);
  // Antippen überspringt: alles sofort da, Summe voll
  await page.locator('#hm-tagesabschluss .hm-ta-links').dispatchEvent('pointerdown');
  expect(await page.evaluate(() => window.hafenmeister.tagesabschluss.zaehlt())).toBe(null);
  await expect(page.locator('#hm-tagesabschluss .hm-ta-wartet')).toHaveCount(0);
  await expect(page.locator('#hm-tagesabschluss .hm-ta-summe .hm-ta-zahl')).toHaveText('+ 1.234 €');

  // Zweites Öffnen desselben Tages: kein zweites Hochzählen
  await page.evaluate(() => { const t = window.hafenmeister.tagesabschluss; t.schliesse(); t.zeige(1); });
  expect(await page.evaluate(() => window.hafenmeister.tagesabschluss.zaehlt())).toBe(null);
  await expect(page.locator('#hm-tagesabschluss .hm-ta-wartet')).toHaveCount(0);
  await page.evaluate(() => window.hafenmeister.tagesabschluss.schliesse());
});

test('Abrechnung: Weniger Bewegung zeigt alles sofort', async ({ game }) => {
  test.setTimeout(60_000);
  const { page } = game;
  await bereit(page);
  await page.evaluate(() => { window.hafenmeister.ruhig = () => true; });
  const z = await tagesende(page, { tag: 2 });
  expect(z.zaehlt).toBe(null);
  expect(z.text).toBe('+ 1.234 €');
  await page.evaluate(() => window.hafenmeister.tagesabschluss.zeige(2));
  expect(await page.evaluate(() => window.hafenmeister.tagesabschluss.zaehlt())).toBe(null);
  await expect(page.locator('#hm-tagesabschluss .hm-ta-wartet')).toHaveCount(0);
});

test('Kassieren-Knopf trägt das Münzsäckchen, Klemmbrett fliegt zu seinem Zeichen', async ({ game }) => {
  test.setTimeout(90_000);
  const { page } = game;
  await bereit(page);
  // Säckchen: Stufe nach offenem Liegegeld (Knopf ist erst mit dem Hafenmeister da, die Stufe steht trotzdem dran)
  const stufen = await page.evaluate(async () => {
    const g = window.hafenmeister;
    const knopf = document.getElementById('btn-collect');
    const boot = { pendingFee: 0 };
    const alt = g.sim.mooredBoats;
    g.sim.mooredBoats = () => [boot];
    const out = [];
    for (const betrag of [50, 300, 900]) {
      boot.pendingFee = betrag;
      g.emit('sim:change', { reason: 'test' });
      await new Promise((r) => setTimeout(r, 120));
      out.push(knopf.dataset.saeckchen);
    }
    g.sim.mooredBoats = alt;
    g.emit('sim:change', { reason: 'test' });
    return out;
  });
  expect(stufen).toEqual(['1', '2', '3']);

  // Klemmbrett: Zeichen in der Ebene der Wunschreihen, Flug vom Büro dorthin, dann rastet es ein
  const flug = await page.evaluate(() => {
    const g = window.hafenmeister;
    g.speed = 1;
    const ebene = document.getElementById('hm-wunsch-ebene');
    const reihe = document.createElement('div');
    reihe.className = 'hm-wunsch-reihe';
    reihe.style.transform = `translate(${Math.round(innerWidth / 2)}px, ${Math.round(innerHeight / 2)}px)`;
    const zeichen = document.createElement('i');
    zeichen.className = 'hm-wunsch hm-plan';
    zeichen.id = 'test-klemmbrett';
    zeichen.style.width = zeichen.style.height = '24px';
    reihe.append(zeichen);
    ebene.append(reihe);
    return { gestartet: g.klemmbrett.zumZeichen(zeichen), wartet: zeichen.classList.contains('hm-klemmbrett-wartet'), fluege: g.klemmbrett.fluege() };
  });
  expect(flug).toEqual({ gestartet: true, wartet: true, fluege: 1 });
  await expect(page.locator('#test-klemmbrett')).toHaveClass(/hm-klemmbrett-rastet/, { timeout: 10_000 });
  await expect(page.locator('#test-klemmbrett')).not.toHaveClass(/hm-klemmbrett-wartet/);
  await expect.poll(() => page.evaluate(() => window.hafenmeister.klemmbrett.fluege())).toBe(0);
  await expect(page.locator('.hm-klemmbrett-flug')).toHaveCount(0);
  // Weniger Bewegung: kein Flug, das Zeichen bleibt sichtbar
  const ruhig = await page.evaluate(() => {
    const g = window.hafenmeister;
    g.ruhig = () => true;
    const z = document.getElementById('test-klemmbrett');
    z.className = 'hm-wunsch hm-plan';
    return { gestartet: g.klemmbrett.zumZeichen(z), wartet: z.classList.contains('hm-klemmbrett-wartet') };
  });
  expect(ruhig).toEqual({ gestartet: false, wartet: false });
});
