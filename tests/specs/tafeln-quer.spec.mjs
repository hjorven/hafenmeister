// Tafeln quer und auf dem Tablet (W2-22, docs/tagesabschluss.md, docs/logbuch.md):
// Logbuch-Reiter alle erreichbar und nicht unter dem Kreuz, "Übernehmen" in Name und Flagge ohne Rollen
// sichtbar, Spielstand mit Inhalt, Ton-Tafel ganz im Bild. Läuft auf allen Geräten (Handy hoch und quer,
// Tablet hoch und quer, PC); der schmale PC (900 px) steht als eigener Test.
import { test, expect, ohneEinstieg, drueckeDirekt } from '../helpers.mjs';

// Wie viel eines Elements im Bild und in allen rollenden Vorfahren zu sehen ist (0 bis 1)
function anteilSichtbar(page, sel) {
  return page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => {
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return { text: e.textContent.trim(), anteil: 0 };
    let l = Math.max(r.left, 0); let t = Math.max(r.top, 0); let rr = Math.min(r.right, innerWidth); let b = Math.min(r.bottom, innerHeight);
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const q = p.getBoundingClientRect();
        l = Math.max(l, q.left); t = Math.max(t, q.top); rr = Math.min(rr, q.right); b = Math.min(b, q.bottom);
      }
    }
    return { text: e.textContent.trim(), anteil: Math.round(Math.max(0, rr - l) * Math.max(0, b - t) / (r.width * r.height) * 100) / 100 };
  }), sel);
}

async function oeffneImMenue(page, id) {
  await drueckeDirekt(page, '#btn-menu');
  await page.waitForTimeout(250);
  await drueckeDirekt(page, `#${id}`);
}

async function vorbereiten(page) {
  await page.waitForFunction(() => !!window.hafenmeister.sim?.state, null, { timeout: 30_000, polling: 100 });
  await ohneEinstieg(page);
  await page.evaluate(() => { window.hafenmeister.speed = 0; });
}

test('Tafeln: Logbuch-Reiter erreichbar, Kreuz neben der Leiste', async ({ game }) => {
  const { page } = game;
  await vorbereiten(page);
  await page.waitForFunction(() => !!window.hafenmeister.logbuch, null, { timeout: 30_000, polling: 100 });
  await page.evaluate(() => window.hafenmeister.logbuch.oeffnen('boote'));
  await expect(page.locator('#hm-logbuch')).toBeVisible();
  const reiter = await anteilSichtbar(page, '#hm-logbuch .hm-lb-reiter');
  expect(reiter.length, 'mindestens Boote und Chronik').toBeGreaterThanOrEqual(2);
  for (const r of reiter) expect(r.anteil, `Reiter "${r.text}" ganz sichtbar`).toBe(1);
  const unterKreuz = await page.evaluate(() => {
    const zu = document.querySelector('#hm-logbuch .hm-lb-zu').getBoundingClientRect();
    return [...document.querySelectorAll('#hm-logbuch .hm-lb-reiter')].filter((t) => {
      const r = t.getBoundingClientRect();
      return Math.min(r.right, zu.right) - Math.max(r.left, zu.left) > 0 && Math.min(r.bottom, zu.bottom) - Math.max(r.top, zu.top) > 0;
    }).map((t) => t.textContent.trim());
  });
  expect(unterKreuz, 'Reiter unter dem Kreuz').toEqual([]);
});

test('Tafeln: Name und Flagge mit "Übernehmen" ohne Rollen', async ({ game }) => {
  const { page } = game;
  await vorbereiten(page);
  await oeffneImMenue(page, 'btn-hafenflagge');
  await expect(page.locator('#hm-hafenflagge')).toBeVisible();
  const [ok] = await anteilSichtbar(page, '#hm-fl-ok');
  expect(ok.anteil, '"Übernehmen" ganz sichtbar').toBe(1);
  // Name und Flaggen-Vorschau stehen oben im Bild
  for (const sel of ['#hm-hafen-name', '#hm-hafenflagge .hm-fl-vorschau canvas']) {
    const [x] = await anteilSichtbar(page, sel);
    expect(x.anteil, `${sel} sichtbar`).toBe(1);
  }
});

test('Tafeln: Spielstand zeigt Inhalt, Ton-Tafel ganz im Bild', async ({ game }) => {
  const { page } = game;
  await vorbereiten(page);
  await oeffneImMenue(page, 'btn-save');
  const inhalt = page.locator('.hm-save-backdrop .hm-sp-inhalt').first();
  await expect(inhalt).toBeVisible();
  const box = await inhalt.boundingBox();
  // Welle 1: quer nur 240 px Inhalt bei 342 px Bildhöhe
  const hoehe = page.viewportSize().height;
  expect(box.height, 'Inhalt des Spielstand-Fensters').toBeGreaterThanOrEqual(Math.min(260, hoehe * 0.72));
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelector('.hm-save-backdrop')?.remove());

  await oeffneImMenue(page, 'btn-sound');
  const ton = page.locator('#hm-audio-popover');
  await expect(ton).toBeVisible();
  const r = await ton.boundingBox();
  const v = page.viewportSize();
  expect(r.y + r.height, 'Ton-Tafel endet im Bild').toBeLessThanOrEqual(v.height + 0.5);
  expect(r.x + r.width, 'Ton-Tafel endet rechts im Bild').toBeLessThanOrEqual(v.width + 0.5);
  // Ohne Rollen erreichbar: Ton aus und alle vier Regler
  for (const x of await anteilSichtbar(page, '#hm-audio-popover .hm-audio-mute, #hm-audio-popover input[type="range"]')) {
    expect(x.anteil, 'Bedienelement der Ton-Tafel sichtbar').toBe(1);
  }
});

test.describe('schmaler PC', () => {
  test.use({ viewport: { width: 900, height: 800 } });
  test.skip(({ projekt }) => projekt !== 'pc', 'nur am PC');
  test('Tafeln: Logbuch-Reiter bei 900 px Fensterbreite', async ({ game }) => {
    const { page } = game;
    await vorbereiten(page);
    await page.waitForFunction(() => !!window.hafenmeister.logbuch, null, { timeout: 30_000, polling: 100 });
    await page.evaluate(() => window.hafenmeister.logbuch.oeffnen('boote'));
    for (const r of await anteilSichtbar(page, '#hm-logbuch .hm-lb-reiter')) expect(r.anteil, `Reiter "${r.text}" ganz sichtbar`).toBe(1);
  });
});
