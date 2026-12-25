// W2-36 Schneller Start und Gelände ohne Hänger (docs/schneller-start.md): Ladebild mit Fortschritt,
// Startdateien als modulepreload, Küstenkarten 11 bis 15 nur bei Bedarf, Gelände-Neubau über mehrere
// Bilder verteilt mit Seenebel beim Aufstieg.
import { test, expect } from '../helpers.mjs';

test.skip(({ projekt }) => projekt.startsWith('tablet') || projekt === 'handy-quer', 'Handy und PC reichen');

test('Ladebild endet bei 100 %, alle Startdateien stehen als modulepreload in der Seite', async ({ game }) => {
  const { page } = game;
  const r = await page.evaluate(() => {
    const links = [...document.querySelectorAll('link[rel="modulepreload"]')].map((l) => new URL(l.href).pathname);
    const geladen = performance.getEntriesByType('resource').map((e) => new URL(e.name).pathname);
    const bahn = document.querySelector('#boot .hm-lade-bahn');
    return {
      links: links.length,
      mitMain: links.some((p) => p.endsWith('/js/main.js')),
      mitThree: links.some((p) => p.includes('/vendor/three-')),
      ungenutzt: links.filter((p) => !geladen.includes(p)),
      wert: bahn?.getAttribute('aria-valuenow'),
      vorbilder: geladen.some((p) => p.endsWith('/kuesten-vorbilder.js')),
    };
  });
  expect(r.links).toBeGreaterThan(200);
  expect(r.mitMain && r.mitThree).toBe(true);
  // Jede vorab geladene Datei braucht das Spiel auch wirklich (sonst lädt der Browser umsonst)
  expect(r.ungenutzt).toEqual([]);
  expect(r.wert).toBe('100');
  // Küste 1 (Tests): die Karten der echten Küsten bleiben ungeladen
  expect(r.vorbilder).toBe(false);
});

test('Ladebild zeigt das Bild des eigenen Hafens', async ({ page, problems }) => {
  void problems;
  // Kleines Bild als Speicherplatz-Vorschau (Format wie save/plaetze.js), Spiel stockt hier nicht
  await page.addInitScript(() => {
    if (sessionStorage.getItem('hm-test-lade')) return;
    sessionStorage.setItem('hm-test-lade', '1');
    const c = document.createElement('canvas');
    c.width = 30; c.height = 20;
    const g = c.getContext('2d'); g.fillStyle = '#62b4c2'; g.fillRect(0, 0, 30, 20);
    localStorage.setItem('hafenmeister.plaetze', JSON.stringify({ format: 1, aktiv: 'p9', naechste: 10, plaetze: [{ id: 'p9', name: 'Testhafen', info: { stufe: 3, tag: 12 } }] }));
    localStorage.setItem('hafenmeister.bild.p9', c.toDataURL('image/jpeg'));
  });
  await page.goto('./');
  const unter = page.locator('#boot .hm-lade-bild figcaption');
  await expect(unter).toHaveText('Testhafen · Stufe 3 · Tag 12');
  await expect(page.locator('#boot .hm-lade-bild img')).toHaveAttribute('src', /^data:image\/jpeg/);
});

test('Küste 13: Karte der echten Küste lädt nach und das Gelände steht', async ({ page, problems }) => {
  void problems;
  await page.goto('./?gelaende=13&seed=4');
  await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('done'), null, { timeout: 45_000 });
  const r = await page.evaluate(() => ({
    nr: window.hafenmeister.gelaende.aktuell().nr,
    vorbilder: performance.getEntriesByType('resource').some((e) => e.name.endsWith('/kuesten-vorbilder.js')),
    netz: !!window.hafenmeister.landschaft.kernNetz,
  }));
  expect(r).toEqual({ nr: 13, vorbilder: true, netz: true });
});

test('Gelände-Neubau läuft verteilt: Grafik wechseln und Aufstieg mit Seenebel', async ({ game }) => {
  const { page } = game;
  // Grafik wechseln: der Aufruf kehrt sofort zurück, das neue Gelände kommt einige Bilder später
  const q = await page.evaluate(() => {
    const l = window.hafenmeister.landschaft;
    const ziel = l.qualitaet === 'niedrig' ? 'mittel' : 'niedrig';
    const alt = l.kernNetz;
    l.setzeQualitaet(ziel);
    return { ziel, laeuft: !!l.neubau, gleichesNetz: l.kernNetz === alt };
  });
  expect(q.laeuft).toBe(true);
  expect(q.gleichesNetz).toBe(true);   // altes Gelände bleibt bis zum Tausch sichtbar
  await page.evaluate(() => window.hafenmeister.landschaft.fertig());
  const nach = await page.evaluate(() => ({ q: window.hafenmeister.landschaft.qualitaet, n: window.hafenmeister.landschaft.letzterNeubau }));
  expect(nach.q).toBe(q.ziel);
  expect(nach.n.grund).toBe('qualitaet');
  expect(nach.n.stuecke).toBeGreaterThan(5);

  // Aufstieg: Daten gelten sofort (Wartebojen der neuen Stufe), Nebel zieht auf und lichtet sich danach
  const s = await page.evaluate(() => {
    const g = window.hafenmeister;
    g.emit('stufe', 3);
    return { nebel: g.gelaendeWechsel.stand().nebel, stufe: g.landschaft.stufe, laeuft: !!g.landschaft.neubau };
  });
  expect(s).toEqual({ nebel: 'an', stufe: 3, laeuft: true });
  await page.evaluate(() => window.hafenmeister.landschaft.fertig());
  await expect.poll(() => page.evaluate(() => window.hafenmeister.gelaendeWechsel.stand().nebel), { timeout: 15_000 }).not.toBe('an');
});
