// Wege nie über Land (Paket W2-10, Welle-1-Funde Küsten 6-10 A1/B1, Küsten 1-5 B2, Zeitraffer A2).
// 1. Ein Dauerlieger in der engen Gasse von Steg F (Stegbild 8, Stufe 9, Küste 6 Seed 11) findet einen Weg
//    hinaus. Vorher endete die Wegsuche nach dem Ablegen in der Gasse (das Raster schloss sie an einer
//    schrägen Stelle um wenige Zentimeter), und das Boot fuhr von dort gerade über Stege, Kai und Land.
// 2. Kein Ankerplatz, den die Bootsansicht vergibt, liegt im Weg eines Besuchsschiffs (game.besuchsKorridor):
//    ab Stufe 9 drehte das Kreuzfahrtschiff mitten in der Reede für große Gäste.
import { test, expect } from '../helpers.mjs';

test('Dauerlieger kommt aus der engen Gasse von Steg F (Küste 6, Stegbild 8) zum Tagestörn', async ({ page, problems }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc', 'Wege ohne Bedienung, ein Gerät reicht');
  test.setTimeout(120_000);
  void problems;
  await page.goto('./?stufe=9&stegbild=8&gelaende=6&seed=11');
  await page.waitForFunction(() => window.hafenmeister?.fahrwasser?.karte && window.hafenmeister?.state?.stage === 9
    && window.hafenmeister.time > 0.1, null, { timeout: 60_000 });
  await page.evaluate(() => window.hafenmeister.setPaused?.(true));
  const erg = await page.evaluate(async () => {
    const G = window.hafenmeister;
    const F = await import('./js/world/fahrwasser.js');
    const k = G.fahrwasser.karte;
    // Boot M (6,4 x 2,6 m) nach dem Ablegen von F02, Ziel draußen auf freiem Wasser
    const m = F.bootMass({ size: 'M', length: 6.4, beam: 2.6, draft: 0.6 });
    const w = F.route(k, { x: -79, z: -21 }, { x: -24, z: -349 }, { r: m.r, rMin: m.rMin, t: m.t });
    // ganzer Weg in Schritten von 1 m: kein Punkt auf Land
    let land = 0, px = -79, pz = -21;
    for (const q of w.punkte) {
      const d = Math.hypot(q.x - px, q.z - pz), n = Math.max(1, Math.ceil(d));
      for (let i = 1; i <= n; i++) if (!G.landschaft.istWasser(px + (q.x - px) * i / n, pz + (q.z - pz) * i / n)) land++;
      px = q.x; pz = q.z;
    }
    return { ok: w.ok, amZiel: w.amZiel, land };
  });
  expect(erg).toEqual({ ok: true, amZiel: true, land: 0 });
});

test('Ankerplätze, über die ein Besuchsschiff fährt, liegen im Korridor und werden nicht vergeben (Küste 4, Stufe 9)', async ({ page, problems }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc', 'Wege ohne Bedienung, ein Gerät reicht');
  test.setTimeout(150_000);
  void problems;
  await page.goto('./?stufe=9&services=alle&gelaende=4&seed=1');
  await page.waitForFunction(() => window.hafenmeister?.besuchsKorridorFertig && window.hafenmeister?.state?.stage === 9
    && window.hafenmeister?.fahrwasser?.karte && window.hafenmeister?.landschaft?.istWasser && window.hafenmeister.time > 0.1, null, { timeout: 60_000 });
  await page.evaluate(() => window.hafenmeister.setPaused?.(true));
  const erg = await page.evaluate(() => {
    const G = window.hafenmeister;
    G.besuchsKorridorFertig();
    const plaetze = G.landscape.warteplaetze.ankerplaetze;
    // fein abgetastet (alle 0,1 s Fahrt): jeder Ankerplatz, dessen Schwoikreis ein Rumpf streift, muss im
    // Korridor liegen (der Korridor tastet nur alle 2 s ab)
    const gestreift = new Set();
    for (const f of G.besuchsPosen(0.1)) {
      for (const q of f.posen) {
        const fx = Math.cos(q.kurs), fz = -Math.sin(q.kurs);
        plaetze.forEach((a, i) => {
          const dx = a.x - q.x, dz = a.z - q.z, r = a.schwoikreisM ?? 10;
          if (Math.abs(dx * fx + dz * fz) < f.l / 2 + r && Math.abs(-dx * fz + dz * fx) < f.b / 2 + r) gestreift.add(i);
        });
      }
    }
    const nichtImKorridor = [...gestreift].filter((i) => !G.besuchsKorridor(plaetze[i].x, plaetze[i].z, (plaetze[i].schwoikreisM ?? 10) + 2));
    return { gestreift: gestreift.size, nichtImKorridor };
  });
  // Auf Küste 4 dreht das Kreuzfahrtschiff dort, wo die Ankerplätze der großen Gäste liegen
  expect(erg.gestreift).toBeGreaterThan(0);
  expect(erg.nichtImKorridor).toEqual([]);
});
