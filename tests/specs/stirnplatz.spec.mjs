// Anlegen längsseits am Stirnplatz (Kopf eines Stegs, Prüfwelle 29.11.2026, docs/boote-verkehr.md):
// Ein Gast fährt an einen freien Stirnplatz. Er kommt parallel neben den Platz, geht seitlich an den Steg
// und liegt danach genau im Platzkurs. Vorher blieb der Kurs schräg (13 bis 23 Grad), der Bug lag im Steg.
import { test, expect, ohneEinstieg } from '../helpers.mjs';

test.skip(({ projekt }) => projekt !== 'pc', 'Bootsbewegung, am PC geprüft');

test('Stirnplatz: Boot liegt nach dem Anlegen parallel zum Steg', async ({ page, problems }) => {
  test.setTimeout(600_000);
  await page.goto('./?stufe=5&seed=3');
  await page.waitForFunction(() => window.hafenmeister?.sim?.state && window.hafenmeister.boatView && window.hafenmeister.time > 0.3,
    null, { timeout: 45_000, polling: 100 });
  await ohneEinstieg(page);
  await page.evaluate(() => { window.hafenmeister.speed = 8; window.hafenmeister.setPaused?.(false); });
  const fertig = [];
  for (let runde = 0; runde < 2; runde++) {
    await page.evaluate(() => { window.hafenmeister.speed = 8; });
    // ein wartender Gast, der an einen freien Stirnplatz passt
    const h = await page.waitForFunction(() => {
      const g = window.hafenmeister;
      const art = new Map(g.sim.ctx.berths.map((b) => [b.id, b.kind]));
      for (const w of g.sim.waitingBoats()) {
        if (!g.boatView.boot(w.id)) continue;
        // nur Gäste über Nacht: ein Mittagsgast (nights 0, Geschichte "mittag") reist bei 8x ab, bevor er
        // vom Kartenrand bis an den Platz gefahren ist, und kommt nie fest (seit main 29.11. öfter gezogen)
        // Unter CI-Last (wenige Bilder je Sekunde) rechnete die Sim bei 8x auch einen Gast mit einer Nacht ab,
        // bevor er am Platz war (W2-17, 23.12.): darum mindestens zwei Nächte und das Anlegen in 3-facher Zeit
        if (!(g.sim.state.boats[w.id]?.nights >= 2)) continue;
        const id = g.sim.fittingBerths(w.id).find((p) => art.get(p) === 'stirn');
        if (id && g.sim.assign(w.id, id)?.ok) return { boot: w.id, platz: id };
      }
      return null;
    }, null, { timeout: 120_000, polling: 500 });
    const { boot, platz } = await h.jsonValue();
    await page.evaluate(() => { window.hafenmeister.speed = 3; });
    // fest am zugewiesenen Platz (nicht erst an der Warteboje, an der es vorher kurz festmachen kann)
    await page.waitForFunction(([id, p]) => { const a = window.hafenmeister.boatView.boot(id); return a?.moored && a.berth?.id === p; }, [boot, platz], { timeout: 240_000, polling: 200 });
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
