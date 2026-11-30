// Großschiffwege (Paket P84, render/boat-view.js grosserSeeweg, render/services-besuch.js pose):
// Kreuzfahrtschiff, Korvette, Minenjagdboot, Traditionssegler und Ausflugsschiff fahren ein und aus,
// genau wie im Spiel (game.besuchsPosen), und kein Rumpfpunkt liegt dabei auf Land. Dazu verschwindet
// jedes Schiff erst außerhalb des Spielbereichs, nicht mitten im Bild.
// Fund vor P84 (Härtetest 15.11.): Das 180 m Kreuzfahrtschiff streifte im Seegatt des Boddens das Ufer,
// auf 9 von 15 Küsten berührte ein Schiff Land. Alle 15 Küsten mit mehreren Seeds prüft
// `node tools/grossschiffe/pruefen.cjs` (rund 10 min); hier die engsten Küsten.
import { test, expect } from '../helpers.mjs';

const KUESTEN = [[4, 1], [4, 3], [7, 3], [11, 2], [12, 1], [14, 1]];

function rumpfPruefen() {
  const G = window.hafenmeister;
  const wasser = (x, z) => G.landschaft.istWasser(x, z);
  const funde = [];
  const r = G.gelaende.spielRect();
  for (const f of G.besuchsPosen(0.1)) {
    let schlimmst = null;
    for (const q of f.posen) {
      const fx = Math.cos(q.kurs), fz = -Math.sin(q.kurs);
      const L = f.l * 0.9, B = f.b * 0.9, nl = Math.ceil(L / 4), nb = Math.max(1, Math.ceil(B / 4));
      let land = 0;
      for (let i = 0; i <= nl; i++) for (let j = 0; j <= nb; j++) {
        const u = (i / nl - 0.5) * L, v = (j / nb - 0.5) * B;
        if (!wasser(q.x + fx * u - fz * v, q.z + fz * u + fx * v)) land++;
      }
      if (land && (!schlimmst || land > schlimmst.land)) schlimmst = { land, x: Math.round(q.x), z: Math.round(q.z), art: q.art };
    }
    if (schlimmst) funde.push(`${f.modell} ${schlimmst.art}: ${schlimmst.land} Rumpfpunkte auf Land bei ${schlimmst.x}/${schlimmst.z}`);
    const e = f.weg[f.weg.length - 1];
    if (e.x > r.minX && e.x < r.maxX && e.z > r.minZ && e.z < r.maxZ) funde.push(`${f.modell}: Weg endet im Spielbereich bei ${Math.round(e.x)}/${Math.round(e.z)}`);
  }
  return funde;
}

for (const [k, seed] of KUESTEN) {
  test(`Großschiffe berühren auf Küste ${k} (Seed ${seed}) kein Land`, async ({ page, problems }, testInfo) => {
    test.skip(testInfo.project.name !== 'pc', 'Wege ohne Bedienung, ein Gerät reicht');
    test.setTimeout(150_000);
    void problems;
    await page.goto(`./?stufe=6&services=alle&gelaende=${k}&seed=${seed}`);
    await page.waitForFunction(() => window.hafenmeister?.besuchsPosen && window.hafenmeister?.state?.stage === 6 && window.hafenmeister?.fahrwasser?.karte
      && window.hafenmeister?.landschaft?.istWasser && window.hafenmeister.time > 0.1, null, { timeout: 60_000 });
    await page.evaluate(() => window.hafenmeister.setPaused?.(true));
    const funde = await page.evaluate(rumpfPruefen);
    expect(funde, `Küste ${k}, Seed ${seed}`).toEqual([]);
  });
}

// Vorbeifahrende Großschiffe (render/boats/verkehr.js, fahrwasser.vorbeiWeg): Auf Küste 4 (Bodden) fand
// die Karte keinen Weg, kein großes Schiff fuhr vorbei, das Logbuch blieb bei 5 von 9 Schiffen
// (Abnahme 15.11.). Jetzt fahren sie draußen am Außenring vorbei, ohne flaches Wasser.
test('Großschiffe fahren auch vor dem Bodden (Küste 4) vorbei', async ({ page, problems }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc', 'Wege ohne Bedienung, ein Gerät reicht');
  test.setTimeout(150_000);
  void problems;
  await page.goto('./?stufe=6&gelaende=4&seed=1');
  await page.waitForFunction(() => window.hafenmeister?.fahrwasser?.vorbeiWeg && window.hafenmeister.state && window.hafenmeister?.landscape?.tiefeBei
    && window.hafenmeister.time > 0.1, null, { timeout: 60_000 });
  await page.evaluate(() => window.hafenmeister.setPaused?.(true));
  const erg = await page.evaluate(() => {
    const G = window.hafenmeister;
    return [{ size: 'XXL', length: 180, beam: 29, draft: 7.2 }, { size: 'XXL', length: 90, beam: 12, draft: 5 },
      { size: 'XXL', length: 28, beam: 6.6, draft: 1.9 }].map((info) => {
      const w = G.fahrwasser.vorbeiWeg(info);
      if (!w) return `${info.length} m: kein Weg`;
      const P = [w.start, ...w.punkte];
      for (let j = 1; j < P.length; j++) for (let s = 0; s < 1; s += 0.25) {
        const x = P[j - 1].x + (P[j].x - P[j - 1].x) * s, z = P[j - 1].z + (P[j].z - P[j - 1].z) * s;
        if (G.landscape.tiefeBei(x, z) < 1) return `${info.length} m: flach bei ${Math.round(x)}/${Math.round(z)}`;
      }
      return 'ok';
    });
  });
  expect(erg).toEqual(['ok', 'ok', 'ok']);
});

// Inselfähre (P71, Stufe 8): Sie liegt dicht an der Westseite der Kreuzfahrtpier und biegt hinter der
// Pierspitze ab. Fund der Kartenprüfung (29.11.): Beim Einlaufen schwang ihr Rumpf über Pier P und die
// Liegewanne des Kreuzfahrtschiffs (Küste 11). Kein Rumpfpunkt darf auf einer Sperre der Fahrwasserkarte
// (Stege, Pieren, Liegeplätze, Seebrücke) oder in der Wanne des Kreuzfahrtschiffs liegen; ausgenommen
// ist nur der eigene Liegeplatz FA01. Alle Küsten prüft `node tools/grossschiffe/pruefen.cjs --stufe 8`.
function faehrePruefen() {
  const G = window.hafenmeister, U = 0.62;
  const f = G.besuchsPosen(0.1).find((e) => e.id === 'faehre');
  if (!f) return ['keine Fähre in Stufe 8'];
  const k = G.fahrwasser.karte;
  const wanne = { x0: -146 * U - 2, x1: -98 * U + 2, z0: -527 * U - 2, z1: -234 * U + 2 };
  const lp = f.posen.filter((q) => q.art === 'rein').at(-1);
  // eigener Platz: der Rumpf am Anleger (4 m Rand) und der Platz FA01 selbst (länger als die Fähre, 2 m Rand
  // wie die Wanne in tools/grossschiffe/pruefen.cjs)
  const fa = G.boatView.hindernisse().rechtecke.filter((r) => r.art === 'faehre');
  const drin = (r, x, z, rand) => { const hx = Math.cos(r.h), hz = -Math.sin(r.h), dx = x - r.x, dz = z - r.z;
    return Math.abs(dx * hx + dz * hz) <= r.l / 2 + rand && Math.abs(-dx * hz + dz * hx) <= r.b / 2 + rand; };
  const eigen = (x, z) => { const dx = x - lp.x, dz = z - lp.z, fx = Math.cos(lp.kurs), fz = -Math.sin(lp.kurs);
    return (Math.abs(dx * fx + dz * fz) < f.l / 2 + 4 && Math.abs(-dx * fz + dz * fx) < f.b / 2 + 4) || fa.some((r) => drin(r, x, z, 2)); };
  const funde = [];
  for (const q of f.posen) {
    const fx = Math.cos(q.kurs), fz = -Math.sin(q.kurs);
    const L = f.l * 0.9, B = f.b * 0.9, nl = Math.ceil(L / 4), nb = Math.max(1, Math.ceil(B / 4));
    for (let i = 0; i <= nl; i++) for (let j = 0; j <= nb; j++) {
      const u = (i / nl - 0.5) * L, v = (j / nb - 0.5) * B;
      const x = q.x + fx * u - fz * v, z = q.z + fz * u + fx * v;
      if (eigen(x, z)) continue;
      const ci = Math.floor((x - k.x0) / k.zelle), cj = Math.floor((z - k.z0) / k.zelle);
      const sperre = ci >= 0 && cj >= 0 && ci < k.nx && cj < k.nz && k.sperre[cj * k.nx + ci];
      const inWanne = x > wanne.x0 && x < wanne.x1 && z > wanne.z0 && z < wanne.z1;
      if (sperre || inWanne) { funde.push(`${q.art} bei ${Math.round(x)}/${Math.round(z)}: ${inWanne ? 'Wanne Kreuzfahrtschiff' : 'Steg oder Platz'}`); break; }
    }
  }
  return [...new Set(funde)].slice(0, 5);
}

for (const [k, seed] of [[4, 1], [9, 1], [11, 1]]) {
  test(`Inselfähre streift auf Küste ${k} (Seed ${seed}) weder Pier noch fremde Liegewanne`, async ({ page, problems }, testInfo) => {
    test.skip(testInfo.project.name !== 'pc', 'Wege ohne Bedienung, ein Gerät reicht');
    test.setTimeout(150_000);
    void problems;
    await page.goto(`./?stufe=8&services=alle&gelaende=${k}&seed=${seed}`);
    // erst wenn die Fahrwasserkarte der Stufe fertig ist (mit den Liegewannen der Großschiffe): vorher
    // rechnet die Fähre ihren Weg ohne Hindernisse und im Spiel neu, sobald 'fahrwasser:karte' kommt
    await page.waitForFunction(() => window.hafenmeister?.besuchsPosen && window.hafenmeister?.fahrwasser?.karte
      && window.hafenmeister.boatView?.hindernisse?.()?.rechtecke?.some((r) => r.art === 'gast')
      && window.hafenmeister.time > 0.1, null, { timeout: 60_000 });
    await page.evaluate(() => window.hafenmeister.setPaused?.(true));
    expect(await page.evaluate(faehrePruefen), `Küste ${k}, Seed ${seed}`).toEqual([]);
  });
}
