// Hafen als Code (P42, F41, docs/hafencode.md): Unter Spielstände den laufenden Hafen als Code teilen, unter
// Neues Spiel einen Code eingeben oder per Link (?code=) öffnen. Als normaler Hafen kommt dieselbe Welt,
// als Kreativ-Ansicht derselbe Ausbau. Falsche Codes sagen, was nicht stimmt.
import { test, expect, isTouchProject } from '../helpers.mjs';
import { codeLesen, codeVonStand } from '../../web/js/data/hafencode.js';
import { createState } from '../../web/js/state.js';
import * as sim from '../../web/js/sim.js';
import { RULES } from '../../web/js/data/rules.js';

async function press(locator, testInfo) {
  await locator.scrollIntoViewIfNeeded();
  if (isTouchProject(testInfo)) await locator.tap();
  else await locator.click();
}
async function bereit(page) {
  await page.waitForFunction(() => !!window.hafenmeister?.sim?.state && !!window.hafenmeister.spielstand, null, { timeout: 30_000, polling: 100 });
  await page.evaluate(() => window.hafenmeister.einstieg?.beenden?.());
}

/** Code eines ausgebauten Hafens (Stufe 4, Förde, Stegbild 6, zwei Services). */
function vorlage() {
  const s = createState({ seed: 777001 });
  s.modules.gelaende = { nr: 8, seed: 4321 };
  s.modules.stegbild = { nr: 6 };
  sim.applyTestStage(s, { rules: RULES }, 4);
  s.office = 3;
  s.modules.services = { gebaut: { bootsverleih: 2, hafencafe: 1 } };
  return codeVonStand(s);
}

test('Hafen als Code: teilen, falscher Code, Link öffnet Kreativ-Ansicht mit Ausbau', async ({ game }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc' && testInfo.project.name !== 'handy', 'reicht auf PC und Handy');
  test.setTimeout(150_000);
  const { page } = game;
  await bereit(page);

  // Teilen: der Code beschreibt genau den laufenden Hafen
  await page.evaluate(() => window.hafenmeister.spielstand.oeffnen());
  await press(page.locator('#hm-code-teilen'), testInfo);
  const text = (await page.locator('#hm-code-text').textContent()).trim();
  expect(text).toMatch(/^HM-[0-9A-Z-]+$/);
  const lauf = await page.evaluate(() => { const s = window.hafenmeister.sim.state; return { seed: s.seed, g: s.modules.gelaende, sb: s.modules.stegbild?.nr ?? 0 }; });
  const r = codeLesen(text);
  expect(r.ok).toBe(true);
  expect({ seed: r.hafen.seed, g: { nr: r.hafen.form, seed: r.hafen.gseed }, sb: r.hafen.stegbild }).toEqual({ seed: lauf.seed, g: { nr: lauf.g.nr, seed: lauf.g.seed ?? 1 }, sb: lauf.sb });
  await press(page.locator('#hm-code-kopieren'), testInfo);
  await expect(page.locator('#hm-code-status')).not.toBeEmpty();

  // Falscher Code (Tippfehler) im Fenster Neues Spiel: Meldung, Gründen bleibt beim normalen Ablauf
  await page.evaluate(() => window.hafenmeister.spielstand.neuesSpiel());
  await press(page.locator('#hm-neu-code-auf'), testInfo);
  const code = vorlage();
  const falsch = code.slice(0, -1) + (code.endsWith('Z') ? 'Y' : 'Z');
  await page.locator('#hm-neu-code-ein').fill(falsch);
  await press(page.locator('#hm-neu-code-ok'), testInfo);
  await expect(page.locator('#hm-neu-code-fehler')).toContainText('Tippfehler');
  await expect(page.locator('#hm-neu-code-text')).toHaveCount(0);
  await page.locator('#hm-neu-code-ein').fill('<img src=x onerror=alert(1)>');
  await press(page.locator('#hm-neu-code-ok'), testInfo);
  await expect(page.locator('#hm-neu-code-fehler')).toContainText('kein Hafen-Code');
  expect(await page.locator('#hm-neu-code img').count()).toBe(0);

  // Link mit ?code=: Neues Spiel mit dem Code, Küste und Stegbild sind festgelegt
  await page.goto(`./?code=${encodeURIComponent(code)}`);
  await bereit(page);
  await expect(page.locator('#hm-neu-code-text')).toHaveText(code, { timeout: 15_000 });
  expect(new URL(page.url()).search).toBe('');
  await expect(page.locator('#hm-neu-code-info')).toContainText('Förde');
  await expect(page.locator('#hm-neu-kuesten')).toHaveCount(0);
  await expect(page.locator('#hm-neu-steg')).toHaveCount(0);
  await press(page.locator('.hm-sp-k[data-wert="true"]').first(), testInfo);
  await expect(page.locator('#hm-neu-stufen')).toHaveCount(0);
  await page.locator('#hm-neu-name').fill('Codehafen');
  await Promise.all([page.waitForEvent('load'), press(page.locator('#hm-neu-los'), testInfo)]);
  await bereit(page);
  await page.waitForTimeout(1500);
  const st = await page.evaluate(() => {
    const s = window.hafenmeister.sim.state;
    return { seed: s.seed, stufe: s.stage, kreativ: s.modules.kreativ?.an, g: s.modules.gelaende, sb: s.modules.stegbild.nr, buero: s.office,
      svc: s.modules.services?.gebaut, name: s.harborName, test: !!s.testmodus };
  });
  expect(st).toEqual({ seed: 777001, stufe: 4, kreativ: true, g: { nr: 8, seed: 4321 }, sb: 6, buero: 3,
    svc: { bootsverleih: 2, hafencafe: 1 }, name: 'Codehafen', test: false });
  // Der Hafen der Ansicht hat wieder denselben Code (Ort und Ausbau)
  const zurueck = await page.evaluate(async () => (await import('./js/data/hafencode.js')).codeVonStand(window.hafenmeister.sim.state));
  expect(codeLesen(zurueck).hafen.ausbau).toEqual(codeLesen(code).hafen.ausbau);
});

test('Hafen als Code: als normaler Hafen dieselbe Welt ab Stufe 1', async ({ game }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc', 'Ablauf reicht am PC, Bedienung prüft der Test oben');
  test.setTimeout(120_000);
  const { page } = game;
  await bereit(page);
  const code = vorlage();
  await page.evaluate((c) => window.hafenmeister.spielstand.ausCode(c), code);
  await expect(page.locator('#hm-neu-code-text')).toHaveText(code);
  await expect(page.locator('#hm-neu-code')).toContainText('alten Steg');
  await Promise.all([page.waitForEvent('load'), press(page.locator('#hm-neu-los'), testInfo)]);
  await bereit(page);
  await page.waitForTimeout(1000);
  const st = await page.evaluate(() => {
    const s = window.hafenmeister.sim.state;
    return { seed: s.seed, stufe: s.stage, kreativ: !!s.modules.kreativ?.an, g: s.modules.gelaende, sb: s.modules.stegbild.nr };
  });
  expect(st).toEqual({ seed: 777001, stufe: 1, kreativ: false, g: { nr: 8, seed: 4321 }, sb: 6 });
});
