// Bootskarte und Statuszeile am Handy (W2-21, Welle 1 `quer` B3, `barriere` B3, `hoch` B5, `s45` C2):
// 1. Quer und mit "Größerer Schrift" ist "Einfahren lassen" ganz zu lesen und die Lohnzeile liegt über den Knöpfen.
// 2. Hochkant mit großer Kasse an der Nordsee stehen Ruf und Pegel ganz in der Statuszeile.
// 3. Flugtexte am selben Boot überdecken sich nicht.
import { test, expect, ohneEinstieg } from '../helpers.mjs';

async function laden(page, query, einstellungen = null) {
  if (einstellungen) await page.addInitScript((w) => localStorage.setItem('hafenmeister:einstellungen', JSON.stringify(w)), einstellungen);
  await page.goto('./' + query);
  await page.waitForFunction(() => window.hafenmeister?.sim?.state && window.hafenmeister.time > 0.3, null, { timeout: 45_000, polling: 100 });
  await ohneEinstieg(page);
}

async function bootWaehlen(page) {
  const id = await page.evaluate(async () => {
    const g = window.hafenmeister; g.speed = 8;
    for (let i = 0; i < 600 && !g.sim.waitingBoats().length; i++) await new Promise((r) => setTimeout(r, 100));
    g.setPaused(true);
    const b = g.sim.waitingBoats()[0];
    if (b) g.sim.select(b.id);
    return b?.id ?? null;
  });
  expect(id, 'kein wartendes Boot').not.toBeNull();
  await expect(page.locator('#card .card-actions .hm-primaer')).toBeVisible();
  // Karte fährt mit steps() herein: warten, bis sie steht
  await page.waitForTimeout(400);
}

const kartenLage = (page) => page.evaluate(() => {
  const c = document.getElementById('card');
  c.scrollTop = 0;
  const knoepfe = [...c.querySelectorAll('.card-actions > .hud-btn')];
  const aktionen = c.querySelector('.card-actions').getBoundingClientRect();
  const zahlt = c.querySelector('.card-zahlt')?.getBoundingClientRect() ?? null;
  const fakten = c.querySelector('.hm-fakten').getBoundingClientRect();
  return {
    abgeschnitten: knoepfe.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent),
    ausserhalb: knoepfe.filter((b) => b.getBoundingClientRect().right > innerWidth + 1).map((b) => b.textContent),
    zahltUnten: zahlt ? Math.round(zahlt.bottom) : null,
    aktionenOben: Math.round(aktionen.top),
    faktenUnten: Math.round(fakten.bottom),
    geschichteZu: !!c.querySelector('details.card-erzaehlt:not([open])') || !c.querySelector('details.card-erzaehlt'),
  };
});

test.describe('Bootskarte am Handy', () => {
  test.skip(({ projekt }) => projekt !== 'handy' && projekt !== 'handy-quer', 'Handy');
  for (const gross of [false, true]) test(`Bootskarte am Handy${gross ? ' mit Größerer Schrift' : ''}: Knöpfe ganz, Lohnzeile über den Knöpfen`, async ({ game }) => {
    test.setTimeout(120_000);
    const { page } = game;
    await laden(page, '?stufe=3&seed=7', gross ? { gross: true } : null);
    await bootWaehlen(page);
    const l = await kartenLage(page);
    expect(l.abgeschnitten, 'Knopftext abgeschnitten').toEqual([]);
    expect(l.ausserhalb, 'Knopf ragt aus dem Bild').toEqual([]);
    expect(l.faktenUnten, 'Eckdaten und Wünsche liegen hinter den Knöpfen').toBeLessThanOrEqual(l.aktionenOben);
    if (l.zahltUnten != null) expect(l.zahltUnten, 'Lohnzeile liegt hinter den Knöpfen').toBeLessThanOrEqual(l.aktionenOben);
    expect(l.geschichteZu, 'am Handy ist die Geschichte eingeklappt').toBe(true);
    // Aufklappen per Tipp bleibt offen, auch wenn die Karte neu gezeichnet wird
    const sum = page.locator('#card details.card-erzaehlt > summary');
    if (await sum.count()) {
      await sum.click();
      await page.evaluate(() => window.hafenmeister.emit?.('sim:change'));
      await page.waitForTimeout(300);
      await expect(page.locator('#card details.card-erzaehlt')).toHaveAttribute('open', '');
    }
  });
});

test.describe('Statuszeile hochkant', () => {
  test.skip(({ projekt }) => projekt !== 'handy', 'Handy hochkant');
  test('große Kasse an der Nordsee: Ruf und Pegel ganz', async ({ game }) => {
  const { page } = game;
  await laden(page, '?stufe=6&seed=7&revier=nordsee');
  await page.evaluate(() => { window.hafenmeister.sim.state.money = 12345678; window.hafenmeister.emit?.('sim:change'); });
  await expect(page.locator('#money')).toHaveText('12 Mio. €');
  await expect(page.locator('#money')).toHaveAttribute('aria-label', 'Kasse 12.345.678 €');
  const r = await page.evaluate(() => {
    const s = document.querySelector('.hm-status').getBoundingClientRect();
    return ['rep', 'weather-chip'].map((id) => { const e = document.getElementById(id).getBoundingClientRect(); return { id, rechts: e.right, grenze: s.right }; });
  });
  for (const x of r) expect(x.rechts, `${x.id} ragt aus der Statuszeile`).toBeLessThanOrEqual(x.grenze + 1);
  });
});

test.describe('Flugtexte', () => {
  test.skip(({ projekt }) => projekt !== 'pc', 'einmal reicht');
  test('am selben Boot überdecken sich nicht', async ({ game }) => {
  const { page } = game;
  await laden(page, '?stufe=3&seed=7');
  const r = await page.evaluate(async () => {
    const g = window.hafenmeister; g.speed = 8;
    for (let i = 0; i < 600 && !g.sim.mooredBoats().length; i++) await new Promise((res) => setTimeout(res, 100));
    g.setPaused(true);
    const id = g.sim.mooredBoats()[0]?.id;
    if (id == null) return null;
    g.flugtext(id, 'Erster Text +4 €'); g.flugtext(id, 'Zweiter Text', true); g.flugtext(id, 'Dritter');
    const t = [...document.querySelectorAll('.hm-flugtext')].map((e) => e.getBoundingClientRect());
    let ueber = 0;
    for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) if (t[i].left < t[j].right && t[i].right > t[j].left && t[i].top < t[j].bottom && t[i].bottom > t[j].top) ueber++;
    return { n: t.length, ueber };
  });
  expect(r, 'kein Boot am Steg').not.toBeNull();
  if (r.n < 3) test.skip(true, 'Boot nicht im Bild');
  expect(r.ueber).toBe(0);
});
});
