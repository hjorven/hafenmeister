// Anlegen längsseits am Stirnplatz (Kopf eines Stegs, Prüfwelle 29.11.2026, docs/boote-verkehr.md):
// Ein Gast fährt an einen freien Stirnplatz. Er kommt parallel neben den Platz, geht seitlich an den Steg
// und liegt danach genau im Platzkurs. Vorher blieb der Kurs schräg (13 bis 23 Grad), der Bug lag im Steg.
import { test, expect, ohneEinstieg } from '../helpers.mjs';

test.skip(({ projekt }) => projekt !== 'pc', 'Bootsbewegung, am PC geprüft');

test('Stirnplatz: Boot liegt nach dem Anlegen parallel zum Steg', async ({ page, problems }) => {
  test.setTimeout(300_000);
  await page.goto('./?stufe=5&seed=3');
  await page.waitForFunction(() => window.hafenmeister?.sim?.state && window.hafenmeister.boatView && window.hafenmeister.time > 0.3,
    null, { timeout: 45_000, polling: 100 });
  await ohneEinstieg(page);
  await page.evaluate(() => { window.hafenmeister.speed = 8; window.hafenmeister.setPaused?.(false); });
  const fertig = [];
  for (let runde = 0; runde < 2; runde++) {
    // ein wartender Gast, der an einen freien Stirnplatz passt
    const h = await page.waitForFunction(() => {
      const g = window.hafenmeister;
      const art = new Map(g.sim.ctx.berths.map((b) => [b.id, b.kind]));
      for (const w of g.sim.waitingBoats()) {
        if (!g.boatView.boot(w.id)) continue;
        const id = g.sim.fittingBerths(w.id).find((p) => art.get(p) === 'stirn');
        if (id && g.sim.assign(w.id, id)?.ok) return { boot: w.id, platz: id };
      }
      return null;
    }, null, { timeout: 120_000, polling: 500 });
    const { boot, platz } = await h.jsonValue();
    await page.waitForFunction((id) => window.hafenmeister.boatView.boot(id)?.moored, boot, { timeout: 120_000, polling: 200 });
    const r = await page.evaluate((id) => {
      const a = window.hafenmeister.boatView.boot(id);
      const d = Math.abs(((a.heading - a.berth.heading) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
      return { grad: d * 180 / Math.PI, kind: a.berth.kind };
    }, boot);
    expect(r.kind).toBe('stirn');
    expect(r.grad, `Boot ${boot} an ${platz} liegt ${r.grad.toFixed(1)} Grad schief`).toBeLessThan(1);
    fertig.push(platz);
  }
  expect(fertig.length).toBe(2);
  expect(problems).toEqual([]);
});
