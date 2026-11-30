// Nordsee: Boote fahren nie über Land, auch wenn die Wege bei Sturmflut geplant wurden
// (Zeitraffer-Abnahme 29.11.2026 auf 0ae327e8: Küste 1 und 10 bis 20 Landstellen je Spiel, gehäuft an
// Sturmtagen, Segelboote im Gras hinter dem Kai und quer auf der Nehrung).
//
// Ursache: Die Fahrwasserkarte (boat-view.js) wird nur bei Stufe, Stegen oder Gelände neu gebaut, nahm aber
// die Wassertiefe beim Pegel des Augenblicks. Wurde sie bei Hochwasser mit Windstau gebaut (bis +2,5 m),
// galt tief liegendes Land bis zum nächsten Neubau als Wasser. Wege planen deshalb immer mit dem
// niedrigsten Pegel (game.landscape.tiefeNiedrig).
//
// Prüfung: Pegel auf Sturmflut, Karte neu bauen, dann auf Niedrigwasser fallen lassen. Jede Zelle, die die
// Karte befahrbar nennt, und jeder Punkt der Wege von See zu allen Liegeplätzen muss dann noch Wasser sein.
import { test, expect, ohneEinstieg } from '../helpers.mjs';

test.skip(({ projekt }) => projekt !== 'pc', 'Rechnung ohne Bedienung, am PC geprüft');

const FAELLE = [
  { gelaende: 1, seed: 11, stufe: 4 },
  { gelaende: 10, seed: 11, stufe: 6 },
  { gelaende: 7, seed: 22, stufe: 2 },
];

for (const f of FAELLE) {
  test(`Nordsee Küste ${f.gelaende} Stufe ${f.stufe}: bei Sturmflut geplante Wege bleiben bei Niedrigwasser im Wasser`, async ({ page, problems }) => {
    test.setTimeout(180_000);
    await page.goto(`./?revier=nordsee&stufe=${f.stufe}&gelaende=${f.gelaende}&seed=${f.seed}`);
    await page.waitForFunction(() => window.hafenmeister?.sim?.state && window.hafenmeister.fahrwasser?.karte && window.hafenmeister.landscape?.istWasser && window.hafenmeister.time > 0.3,
      null, { timeout: 60_000, polling: 100 });
    await ohneEinstieg(page);
    const r = await page.evaluate(async () => {
      const g = window.hafenmeister;
      g.setPaused?.(true);
      const ruhe = () => new Promise((res) => setTimeout(res, 50));
      // Sturmflut: Springtide plus Windstau (features/gezeiten.js), dann Karte neu
      const HOCH = 2.6, NIEDRIG = -1.75;
      g.emit('pegel', HOCH);
      g.emit('landschaft:geaendert');
      await ruhe();
      const k = g.fahrwasser.karte;
      // Wege von See zu jedem Liegeplatz, solange die Karte bei Sturmflut gilt
      const wege = [];
      const info = { length: 9, beam: 3.2, draft: 1.4, size: 'M' };
      const rand = g.fahrwasser.randPunkt(info);
      for (const b of g.sim.ctx.berths) {
        const p = g.stege?.platz?.(b.id);
        if (!rand || !p || !Number.isFinite(p.x)) continue;
        const w = g.fahrwasser.weg(rand, { x: p.x, z: p.z }, { breiteM: 3.2, tiefgangM: 0.5 });
        if (w?.punkte?.length) wege.push({ id: b.id, punkte: w.punkte });
      }
      // Ebbe
      g.emit('pegel', NIEDRIG);
      const L = g.landscape;
      const land = [];
      let zellen = 0;
      for (let j = 0; j < k.nz; j++) for (let i = 0; i < k.nx; i++) {
        const c = j * k.nx + i;
        if (k.hart[c] || !(k.tiefe[c] >= 0.5)) continue;
        zellen++;
        const x = k.x0 + (i + 0.5) * k.zelle, z = k.z0 + (j + 0.5) * k.zelle;
        if (!L.istWasser(x, z)) land.push([Math.round(x), Math.round(z)]);
      }
      // Wegpunkte: die letzten Meter am Platz zählen nicht (Trockenfallplätze liegen bei Ebbe auf dem Schlick)
      const wegLand = [];
      for (const w of wege) {
        const pts = w.punkte;
        for (let n = 0; n < pts.length - 3; n++) if (!L.istWasser(pts[n].x, pts[n].z)) { wegLand.push(`${w.id}@${Math.round(pts[n].x)},${Math.round(pts[n].z)}`); break; }
      }
      return { zellen, land: land.length, beispiel: land.slice(0, 5), wege: wege.length, wegLand };
    });
    expect(r.zellen, 'Karte hat befahrbare Zellen').toBeGreaterThan(1000);
    expect(r.wege, 'Wege zu Liegeplätzen gefunden').toBeGreaterThan(5);
    expect(r.land, `Karte nennt bei Ebbe trockenes Land befahrbar, z. B. ${JSON.stringify(r.beispiel)}`).toBe(0);
    expect(r.wegLand, 'Wege von See zu Liegeplätzen laufen bei Ebbe über Land').toEqual([]);
    expect(problems).toEqual([]);
  });
}
