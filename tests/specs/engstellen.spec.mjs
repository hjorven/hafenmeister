// W2-09 Engstellen ohne Verkeilen: Wartebojen im laufenden Spiel.
// Welle 1 (Reede B2): Boote, die von der Boje abgelegt hatten, hielten sie bis 200 m weit weg weiter besetzt,
// und eine einmal vergebene Boje blieb fuer immer reserviert, auch wenn das Boot laengst in seiner Box lag.
// Dann ankerten Wartende weit draussen neben leeren Bojen. Jetzt: hoechstens ein Boot je Boje, verlassene frei.
import { test, expect } from '../helpers.mjs';

test('Wartebojen: verlassene Bojen und alte Vergaben sind wieder frei', async ({ page, problems }, testInfo) => {
  test.skip(testInfo.project.name !== 'pc', 'Regel ohne Bedienung, ein Geraet reicht');
  void problems;
  await page.goto('./?stufe=2');
  await page.waitForFunction(() => window.hafenmeister?.boatView && window.hafenmeister?.landscape?.warteplaetze && window.hafenmeister.time > 0.1, null, { timeout: 30_000 });
  const r = await page.evaluate(() => {
    const G = window.hafenmeister;
    G.setPaused?.(true);
    const bojen = G.boatView.bojen();
    const kommt = (id, boje) => {
      G.emit('boot-kommt', { id, groesse: 'M', art: 'segler', modell: 'M1-1', palette: 1, name: `Test ${id}`, boje, herkunft: 0.5 });
      return G.boatView.boot(id);
    };
    const out = { bojen: bojen.length };
    // 1) A bekommt Boje 0 und liegt danach in einer Box: Boje 0 ist fuer B wieder frei
    const a = kommt(93001, 0);
    out.a = a?.reserviert ?? null;
    a.cancel();
    a.reserviertAm = -1e9;
    a.berth = { id: 'B99', kind: 'box', x: a.x, z: a.z, heading: 0 };
    a.moored = true;
    a.state = 'moored';
    const b = kommt(93002, 0);
    out.b = b?.reserviert ?? null;
    // 2) B legt von Boje 0 ab und faehrt weit weg (abgewiesen): Boje 0 ist fuer C frei
    b.cancel();
    b.reserviertAm = -1e9;
    b.berth = { id: 'boje-0', kind: 'buoy', x: bojen[0].x, z: bojen[0].z, heading: 0 };
    b.moored = false;
    b.state = 'leaving';
    b.x = bojen[0].x + 150; b.z = bojen[0].z;
    const c = kommt(93003, 0);
    out.c = c?.reserviert ?? null;
    // 3) Noch auf der Anfahrt (Seeweg, ohne Platz): C haelt Boje 0, D bekommt eine andere
    const d = kommt(93004, 0);
    out.d = d?.reserviert ?? null;
    return out;
  });
  expect(r.bojen, 'Stufe 2 hat mehrere Wartebojen').toBeGreaterThan(1);
  expect(r.a).toBe('boje-0');
  expect(r.b, 'Boje eines Bootes, das jetzt in seiner Box liegt, ist frei').toBe('boje-0');
  expect(r.c, 'Boje eines Bootes, das weit weg auslaeuft, ist frei').toBe('boje-0');
  expect(r.d, 'zwei Boote nie auf derselben Boje').not.toBe('boje-0');
});
