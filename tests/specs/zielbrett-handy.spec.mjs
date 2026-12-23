// Zielbrett am Handy (W2-26, Welle-1-Bericht ziele B1, C5, C6): Das Schild bleibt beim Aufklappen an seinem
// Platz, ein zweiter Tipp an derselben Stelle schließt die Tafel, quer bleibt die Zeitsteuerung sichtbar,
// hochkant zeigt der Auftrag ein Kurzwort.
import { test, expect, ohneEinstieg, isTouchProject } from '../helpers.mjs';

test.skip(({ projekt }) => projekt.startsWith('tablet'), 'Handy und PC reichen');

test('Zielbrett: Schild bleibt stehen, zweiter Tipp schließt, Zeitsteuerung bleibt', async ({ game }, testInfo) => {
  test.setTimeout(120_000);
  const { page } = game;
  await page.addInitScript(() => { try { localStorage.setItem('hm-tagesabschluss-auto', 'aus'); } catch {} });
  await page.goto('./?stufe=3');
  await page.waitForFunction(() => !!window.hafenmeister?.zielbrett && !!window.hafenmeister.tagesziele && !!window.hafenmeister.fotoauftraege,
    null, { timeout: 45_000, polling: 100 });
  await ohneEinstieg(page);
  await page.evaluate(() => { window.hafenmeister.setPaused(true); window.hafenmeister.fotoauftraege.setze('ganzer-hafen'); });
  await expect(page.locator('.hm-auftrag-knopf')).toBeVisible();

  const tippe = async (x, y) => {
    if (isTouchProject(testInfo)) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
  };
  for (const sel of ['.hm-ziel-knopf', '.hm-tafel > button', '.hm-auftrag-knopf']) {
    const schild = page.locator(sel);
    const r = await schild.boundingBox();
    expect(r, sel).toBeTruthy();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    await tippe(x, y);
    await expect(schild, `${sel} offen`).toHaveAttribute('aria-expanded', 'true');
    const r2 = await schild.boundingBox();
    expect(Math.abs(r2.x - r.x) + Math.abs(r2.y - r.y), `${sel} springt nicht`).toBeLessThan(2);
    // Zeitsteuerung bleibt sichtbar und wird von keiner Tafel verdeckt
    const zeit = await page.evaluate(() => {
      const z = document.getElementById('hm-zeit');
      if (!z || getComputedStyle(z).visibility === 'hidden') return 'versteckt';
      const q = z.getBoundingClientRect();
      const oben = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      return z.contains(oben) ? 'frei' : `verdeckt von ${oben?.className || oben?.id}`;
    });
    expect(zeit, `${sel}: Zeitsteuerung`).toBe('frei');
    await tippe(x, y);
    await expect(schild, `${sel} zweiter Tipp schließt`).toHaveAttribute('aria-expanded', 'false');
  }

  // Hochkant: Auftrag mit Kurzwort, voller Text im aria-label
  if (testInfo.project.name === 'handy') {
    await expect(page.locator('.hm-auftrag-knopf .hm-auftrag-kurz')).toHaveText('Foto: Hafen');
    await expect(page.locator('.hm-auftrag-knopf .hm-auftrag-lang')).toBeHidden();
    await expect(page.locator('.hm-auftrag-knopf')).toHaveAttribute('aria-label', /Der ganze Hafen/);
  }
});
