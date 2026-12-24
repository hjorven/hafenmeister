// Schiffe aus Helling (P149, docs/schiffspass.md): Link ?schiff=, Feld an der Pinnwand, Ankunft mit Bootskarte.
import { test, expect } from '../helpers.mjs';

const YACHT = 'HL-2AJ4-03W0-1KJ5-970W-4GW9-3G02-0MJ0-28E2-841E-7W0';     // Königin der Förde, Yacht, Nummer 412
const RETTER = 'HL-2EDP-03G0-15N1-H788-2J8F-3RE4-64';                   // Süderoog, Retter, 301 (ab Stufe 4)

async function oeffne(page, query) {
  await page.goto(`./?${query}`);
  await page.waitForFunction(() => window.hafenmeister?.helling && window.hafenmeister.sim?.state && window.hafenmeister.time > 0.5, null, { timeout: 45_000, polling: 100 });
}

test('Link ?schiff= meldet das Schiff an, Pinnwand zeigt die Karte, die Adresse ist danach sauber', async ({ page, problems }) => {
  await oeffne(page, `stufe=3&schiff=${YACHT}`);
  await expect(page.locator('.hm-post-karte[data-art="helling"]')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.hm-post-karte[data-art="helling"]')).toContainText('„Königin der Förde“ kommt morgen früh');
  await expect(page.locator('.hm-post-karte[data-art="helling"]')).toContainText('aus Helling');
  expect(new URL(page.url()).searchParams.get('schiff')).toBeNull();

  // Feld: Tippfehler, derselbe Pass noch einmal, ein Schiff, das noch nicht passt
  const feld = page.locator('#hm-hp-eingabe');
  await expect(feld).toBeVisible();
  const antwort = page.locator('.hm-hp-antwort');
  await feld.fill(`${YACHT.slice(0, 12)}${YACHT[12] === 'A' ? 'B' : 'A'}${YACHT.slice(13)}`);
  await page.locator('.hm-hp-los').click();
  await expect(antwort).toContainText('Tippfehler');
  await feld.fill(YACHT);
  await feld.press('Enter');
  await expect(antwort).toContainText('nur einmal');
  await feld.fill(RETTER);
  await page.locator('.hm-hp-los').click();
  await expect(page.locator('.hm-hp-antwort')).toContainText('wartet, bis dein Hafen groß genug ist (Stufe 4)');
  // Helling ist noch privat (HELLING_URL leer): kein Link unter den Karten (P150)
  expect(await page.locator('.hm-post-helling').count()).toBe(0);
  // Fremder Name nur als Text: kein Element aus dem Pass
  expect(await page.locator('.hm-post-karte[data-art="helling"] img, .hm-post-karte[data-art="helling"] script').count()).toBe(0);
  expect(problems).toEqual([]);
});

test('Am Morgen danach: Schiff mit Name, Modell und Bootskarte „Gebaut in Helling“, nach der Abreise ein Gruß', async ({ page, problems }) => {
  await oeffne(page, 'stufe=3');
  const r = await page.evaluate((pass) => window.hafenmeister.helling.einreichen(pass), YACHT);
  expect(r.ok).toBe(true);
  // Die Regeln einen Tag weiter rechnen (Spielzeit in CI ist langsam): bis zum Morgen danach
  const boot = await page.evaluate(async () => {
    const g = window.hafenmeister;
    const sim = await import('./js/sim.js');
    g.setPaused(true);
    const st = g.sim.state, ctx = g.sim.ctx;
    const tag = st.day;
    for (let i = 0; i < 5000 && (st.day === tag || st.phase !== 'day'); i++) g.sim.dispatch(sim.tick(st, ctx, 1));
    g.sim.dispatch(sim.tick(st, ctx, 1));
    const b = st.upcoming.find((x) => x.helling === 412);
    return b ? { id: b.id, name: b.bootsname, modell: b.modelId, heimat: b.heimathafen, zeile: g.stammgaeste?.hinweise?.(b)?.map((h) => h.text) } : null;
  });
  expect(boot).not.toBeNull();
  expect(boot.name).toBe('Königin der Förde');
  expect(boot.modell).toBe('L1-1');
  expect(boot.heimat).toBe('Helling');
  expect(boot.zeile).toContain('Gebaut in Helling, Bootswerft an der Förde, 4 Sterne');
  // Abreise: Gruß-Code an der Pinnwand mit Kopieren
  await page.evaluate(() => {
    const g = window.hafenmeister;
    const p = g.helling.paesse().find((x) => x.nummer === 412);
    Object.assign(p, { stand: 'abgereist', gruss: 'HG-2005-HD3P-JG' });
    g.gaestepost.oeffnen();
  });
  const karte = page.locator('.hm-post-karte[data-art="helling"]');
  await expect(karte).toContainText('wieder ausgelaufen');
  await expect(karte.locator('.hm-hp-gruss code')).toHaveText('HG-2005-HD3P-JG');
  expect(problems).toEqual([]);
});
