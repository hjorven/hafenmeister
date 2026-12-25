// Einstellungen, Lesbarkeit und Barrierefreiheit (W2-23, Welle 1 barriere C2-C5/C7, quer B2/C2/C8, hoch C3/C4):
// - gespeicherte Werte werden beim Laden geprüft, 'ruhig' nur gespeichert, wenn selbst geschaltet
// - Fokusrahmen nur bei Tastatur; Esc gibt den Fokus an den Menü-Knopf zurück; Wahlen mit Pfeiltasten, ein Tab-Halt
// - Tab-Reihenfolge folgt dem Bild: linke Spalte vor der Zeitsteuerung
// - Tablet/PC: Einstellungen in zwei Spalten, Grafik-Wahl ohne Rollen sichtbar
// - Handy quer: Wetterbericht über die freie Breite, "Fest planen" im Bild
// - Touch: Tippflächen der linken Spalte und der Wahlen mindestens 44 px, Schrift der Einstellungen ab 12 px
import { test, expect, ohneEinstieg } from '../helpers.mjs';

const SCHLUESSEL = 'hafenmeister:einstellungen';

async function oeffneEinstellungen(page) {
  if (!(await page.locator('#btn-einstellungen').isVisible())) await page.locator('#btn-menu').click();
  await page.locator('#btn-einstellungen').click();
  await expect(page.locator('#hm-einstellungen')).toBeVisible();
}

test.describe('kaputte gespeicherte Werte', () => {
  test.skip(({ projekt }) => projekt !== 'handy' && projekt !== 'pc', 'Handy und PC reichen');
  test.beforeEach(async ({ page }) => {
    await page.addInitScript((k) => {
      if (!sessionStorage.getItem('hm-test-einst')) {
        sessionStorage.setItem('hm-test-einst', '1');
        localStorage.setItem(k, JSON.stringify({ einfahren: 'xyz', gross: 'nein', links: 'ja', ankuenfte: 7, formen: true }));
      }
    }, SCHLUESSEL);
  });

  test('werden beim Laden auf Grundwerte gesetzt, ruhig nur nach eigener Wahl gespeichert', async ({ game }) => {
    const { page } = game;
    await page.waitForFunction(() => !!window.hafenmeister.einstellungen, null, { timeout: 30_000 });
    const w = await page.evaluate(() => {
      const e = window.hafenmeister.einstellungen;
      return { einfahren: e.wert('einfahren'), ankuenfte: e.wert('ankuenfte'), gross: e.wert('gross'), links: e.wert('links'), formen: e.wert('formen'),
        klassen: ['hm-gross', 'hand-links', 'hm-formen'].filter((k) => document.body.classList.contains(k)) };
    });
    expect(w).toEqual({ einfahren: 'normal', ankuenfte: 'kamera', gross: false, links: false, formen: true, klassen: ['hm-formen'] });

    // Eine andere Einstellung ändern: 'ruhig' (vom System übernommen) wird nicht mitgespeichert
    await page.evaluate(() => window.hafenmeister.einstellungen.setze('gross', true));
    let roh = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SCHLUESSEL);
    expect(roh.gross).toBe(true);
    expect('ruhig' in roh, 'ruhig ohne eigene Wahl gespeichert').toBe(false);
    // Selbst geschaltet: gespeichert, mit Merker
    await page.evaluate(() => window.hafenmeister.einstellungen.setze('ruhig', true));
    roh = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SCHLUESSEL);
    expect(roh).toMatchObject({ ruhig: true, ruhigSelbst: true });
    await page.evaluate(() => window.hafenmeister.einstellungen.setze('gross', false));
  });
});

test('Tastatur: Menü, Einstellungen, Pfeiltasten, Esc und Tab-Reihenfolge', async ({ game, projekt }) => {
  test.skip(projekt !== 'pc', 'Tastatur gibt es nur am PC');
  test.setTimeout(90_000);
  const { page } = game;
  await ohneEinstieg(page);
  await page.waitForFunction(() => !!window.hafenmeister.einstellungen && !!document.getElementById('btn-menu'), null, { timeout: 30_000 });

  // Mit der Maus geöffnet: kein Fokus in der Tafel, kein Fokusrahmen
  await oeffneEinstellungen(page);
  const nachKlick = await page.evaluate(() => ({
    inTafel: !!document.activeElement?.closest('#hm-einstellungen'),
    tastatur: document.body.classList.contains('hm-tastatur'),
  }));
  expect(nachKlick).toEqual({ inTafel: false, tastatur: false });
  await page.keyboard.press('Escape');
  await expect(page.locator('#hm-einstellungen')).toBeHidden();

  // Per Tastatur: Menü-Knopf, Enter, Pfeil zu "Einstellungen", Enter
  await page.locator('#btn-menu').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#hm-menue')).toBeVisible();
  const erster = await page.evaluate(() => document.activeElement?.closest('#hm-menue') ? document.activeElement.textContent.trim() : null);
  expect(erster, 'Fokus auf dem ersten Menüeintrag').toBeTruthy();
  // Ende springt auf den letzten Eintrag (Gästebuch und Logbuch hängen sich hinten an), von dort aufwärts
  await page.keyboard.press('End');
  const letzter = await page.evaluate(() => [...document.querySelectorAll('#hm-menue button:not([hidden])')].pop()?.id);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe(letzter);
  for (let i = 0; i < 6 && await page.evaluate(() => document.activeElement?.id) !== 'btn-einstellungen'; i++) await page.keyboard.press('ArrowUp');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('btn-einstellungen');
  await page.keyboard.press('Enter');
  await expect(page.locator('#hm-einstellungen')).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.classList.contains('hm-schalter')), 'Fokus auf dem ersten Schalter').toBe(true);
  expect(await page.evaluate(() => document.activeElement.matches(':focus-visible') && document.body.classList.contains('hm-tastatur'))).toBe(true);

  // Wahlen: ein Tab-Halt je Gruppe, Pfeiltasten wechseln die Stufe
  const halte = await page.evaluate(() => [...document.querySelectorAll('#hm-einstellungen [role="radiogroup"]')]
    .map((g) => [...g.querySelectorAll('[role="radio"]')].filter((k) => k.tabIndex >= 0).length));
  expect(halte.every((n) => n === 1), `Tab-Halte je Wahl: ${halte}`).toBe(true);
  const gruppe = page.getByRole('radiogroup', { name: 'Boote fahren selbst ein' });
  await gruppe.getByRole('radio', { name: 'Normal' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(gruppe.getByRole('radio', { name: 'Langsam' })).toHaveAttribute('aria-checked', 'true');
  await expect(gruppe.getByRole('radio', { name: 'Langsam' })).toBeFocused();
  expect(await page.evaluate(() => window.hafenmeister.einstellungen.wert('einfahren'))).toBe('langsam');
  await page.keyboard.press('ArrowLeft');
  expect(await page.evaluate(() => window.hafenmeister.einstellungen.wert('einfahren'))).toBe('normal');

  // Esc: Tafel zu, Fokus zurück auf dem Menü-Knopf
  await page.keyboard.press('Escape');
  await expect(page.locator('#hm-einstellungen')).toBeHidden();
  await expect(page.locator('#btn-menu')).toBeFocused();

  // Mausklick danach: Fokusrahmen aus
  await page.mouse.click(5, 450);
  expect(await page.evaluate(() => document.body.classList.contains('hm-tastatur'))).toBe(false);

  // Tab-Reihenfolge folgt dem Bild: linke Spalte (Zielbrett) vor der Zeitsteuerung unten
  const reihe = await page.evaluate(() => {
    const seite = document.getElementById('hm-seite');
    const zeit = document.getElementById('hm-zeit');
    return !!(seite.compareDocumentPosition(zeit) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(reihe, '#hm-seite steht vor #hm-zeit').toBe(true);
});

test('Tablet und PC: Einstellungen in zwei Spalten, Grafik ohne Rollen sichtbar', async ({ game, projekt }) => {
  test.skip(projekt !== 'pc' && !projekt.startsWith('tablet'), 'nur breite Bildschirme');
  const { page } = game;
  await ohneEinstieg(page);
  await oeffneEinstellungen(page);
  const m = await page.evaluate(() => {
    const t = document.getElementById('hm-einstellungen');
    const sp = [...t.querySelectorAll('.hm-einst-spalte')].map((s) => s.getBoundingClientRect());
    const tr = t.getBoundingClientRect();
    const grafik = t.querySelector('[role="radiogroup"][aria-label="Grafik"]').getBoundingClientRect();
    return { spalten: sp.length, nebeneinander: sp.length === 2 && sp[1].left >= sp[0].right - 1, grafikImBild: grafik.bottom <= Math.min(tr.bottom, innerHeight) };
  });
  expect(m).toEqual({ spalten: 2, nebeneinander: true, grafikImBild: true });
});

test('Handy quer: Wetterbericht nutzt die Breite, Fest planen bleibt im Bild', async ({ game, projekt }) => {
  test.skip(projekt !== 'handy-quer', 'nur Handy quer');
  const { page } = game;
  await ohneEinstieg(page);
  await page.waitForFunction(() => window.hafenmeister.sim?.state && document.getElementById('weather-chip'), null, { timeout: 30_000 });
  await page.locator('#weather-chip').click();
  await expect(page.locator('#weather-panel')).toBeVisible();
  const m = await page.evaluate(() => {
    const p = document.getElementById('weather-panel').getBoundingClientRect();
    const z = document.getElementById('hm-zeit').getBoundingClientRect();
    const knopf = [...document.querySelectorAll('#weather-panel button')].find((b) => /Fest/.test(b.textContent));
    const k = knopf?.getBoundingClientRect();
    return { breit: p.width, unterZeit: p.bottom <= z.top + 1, knopf: k ? k.bottom <= p.bottom + 1 && k.top >= p.top && k.bottom <= innerHeight : null };
  });
  expect(m.breit, 'Bericht schmal wie vorher (265 px)').toBeGreaterThan(400);
  expect(m.unterZeit, 'Bericht reicht in die Zeitsteuerung').toBe(true);
  if (m.knopf !== null) expect(m.knopf, '"Fest planen" außerhalb des Bilds').toBe(true);
});

test('Touch: Tippflächen ab 44 px, Schrift der Einstellungen ab 12 px', async ({ game, projekt }) => {
  test.skip(projekt !== 'handy', 'Handy hochkant reicht');
  const { page } = game;
  await ohneEinstieg(page);
  const chips = await page.evaluate(() => [...document.querySelectorAll('#hm-seite .hm-chip')]
    .filter((c) => c.getBoundingClientRect().height > 0 && !c.closest('[hidden]')).map((c) => Math.round(c.getBoundingClientRect().height)));
  for (const h of chips) expect(h, 'Schild der linken Spalte').toBeGreaterThanOrEqual(44);
  await oeffneEinstellungen(page);
  const m = await page.evaluate(() => {
    const t = document.getElementById('hm-einstellungen');
    const klein = [...t.querySelectorAll('span, strong, button')].filter((e) => e.textContent.trim() && e.getBoundingClientRect().height > 0)
      .map((e) => parseFloat(getComputedStyle(e).fontSize)).filter((f) => f < 12);
    // Trefferfläche der Wahl-Knöpfe: Mitte plus/minus 21 px trifft noch den Knopf
    const k = t.querySelector('[role="radio"]');
    k.scrollIntoView({ block: 'center' });
    const r = k.getBoundingClientRect();
    const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
    const trifft = [cy - 21, cy + 21].every((y) => { const e = document.elementFromPoint(cx, y); return e === k || k.contains(e); });
    return { klein: klein.length, trifft };
  });
  expect(m).toEqual({ klein: 0, trifft: true });
});
