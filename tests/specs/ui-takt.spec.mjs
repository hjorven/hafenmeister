// W2-03 Ein Takt für alles (docs/ui-takt.md): game.uiTakt läuft aus der Hauptschleife, auch in der Pause,
// keine eigenen Bildschleifen und Dauer-Intervalle mehr; Ruhe in Pause und großen Fenstern; Taste M und
// Ton-Feld teilen einen Stumm-Zustand (Welle 1 ton A1).
import { test, expect, ohneEinstieg } from '../helpers.mjs';

test.skip(({ projekt }) => projekt.startsWith('tablet') || projekt === 'handy-quer', 'Handy und PC reichen');

test('uiTakt: läuft im Takt, auch in der Pause, und lässt sich abmelden', async ({ game }) => {
  const { page } = game;
  await ohneEinstieg(page);
  const r = await page.evaluate(() => new Promise((fertig) => {
    const g = window.hafenmeister;
    const aufrufe = [];
    const aus = g.uiTakt((dt) => aufrufe.push({ dt, pause: g.paused }), { alle: 0.2 });
    g.setPaused(true);
    setTimeout(() => {
      aus();
      const n = aufrufe.length;
      setTimeout(() => { g.setPaused(false); fertig({ n, danach: aufrufe.length - n, dts: aufrufe.map((a) => a.dt), pause: aufrufe.every((a) => a.pause) }); }, 600);
    }, 3000);
  }));
  // Software-Grafik in der CI zeichnet unter Last teils nur ein Bild je Sekunde (Nachtlauf 23.12.: 2 Aufrufe in 2 s):
  // 3 s warten, mindestens 3 Aufrufe; höchstens 3 s / 0,2 s plus Rand
  expect(r.n).toBeGreaterThanOrEqual(3);
  expect(r.n).toBeLessThanOrEqual(16);
  expect(r.pause).toBe(true);
  expect(r.danach).toBe(0);
  for (const dt of r.dts.slice(1)) { expect(dt).toBeGreaterThanOrEqual(0.19); expect(dt).toBeLessThanOrEqual(1); }
});

test('keine eigene Bildschleife neben der Hauptschleife', async ({ game }) => {
  const { page } = game;
  await ohneEinstieg(page);
  // rAF zählen, die nicht aus three.js kommen (die Hauptschleife ruft three.js selbst)
  const fremde = await page.evaluate(() => new Promise((fertig) => {
    const ra = window.requestAnimationFrame;
    const orte = {};
    window.requestAnimationFrame = function (f) {
      const zeile = (new Error().stack || '').split('\n').slice(2).find((l) => /\/js\//.test(l) && !/vendor|three/.test(l));
      if (zeile) { const m = zeile.match(/\/js\/([^?:)]+):(\d+)/); const k = m ? m[1] : zeile; orte[k] = (orte[k] || 0) + 1; }
      return ra.call(this, f);
    };
    setTimeout(() => { window.requestAnimationFrame = ra; fertig(orte); }, 3000);
  }));
  // Einzelne Bilder (Lage nach einem Ereignis neu legen) sind erlaubt, eine Schleife wären Dutzende
  for (const [ort, n] of Object.entries(fremde)) expect(n, `Bildschleife in ${ort}`).toBeLessThan(10);
});

test('Ruhe: Pause und offenes Logbuch zeichnen höchstens 30 Bilder, eine Eingabe gibt frei', async ({ game }) => {
  const { page } = game;
  await ohneEinstieg(page);
  const ruhe = () => page.evaluate(() => window.hafenmeister.ruheBilder);
  expect(await ruhe()).toBe(0);
  await page.evaluate(() => window.hafenmeister.setPaused(true));
  await expect.poll(ruhe, { timeout: 6000 }).toBe(30);
  // Eine Eingabe gibt sofort frei, nach 2 s ohne Eingabe gilt die Ruhe wieder
  // Antippen und Nachsehen in einem Schritt: unter CI-Last liegen zwischen zwei Abfragen sonst mehr als die 2 s Freigabe
  expect(await page.evaluate(() => {
    window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    return window.hafenmeister.ruheBilder;
  })).toBe(0);
  await expect.poll(ruhe, { timeout: 6000 }).toBe(30);
  await page.evaluate(() => window.hafenmeister.setPaused(false));
  expect(await ruhe()).toBe(0);
  // Großes Fenster offen, Spiel läuft. Die Maus ruht mitten im Bild: Chrome schickt dann nach jeder Änderung
  // darunter eigene pointermove ohne Weg, die dürfen die Ruhe nicht aufheben (PR-Check pc, 23.12.)
  const vp = page.viewportSize();
  if (vp) await page.mouse.move(vp.width / 2, vp.height / 2);
  await page.evaluate(() => { window.__bewegt = performance.now(); });
  await page.waitForFunction(() => !!window.hafenmeister.logbuch, null, { timeout: 30_000 });
  await page.evaluate(() => window.hafenmeister.logbuch.oeffnen());
  const lage = () => page.evaluate(() => {
    const g = window.hafenmeister;
    return { ruhe: g.ruheBilder, grund: g.grafik.ruheGrund(), letzte: g.grafik.letzteEingabe(), logbuch: g.logbuch.offen, koerper: document.body.className,
      msSeitBewegung: Math.round(performance.now() - window.__bewegt) };
  });
  // Die Ruhe kommt 2 s nach der letzten Eingabe (RUHE.frei). Unter Last in der CI brauchen Logbuch-Aufbau und jede
  // Abfrage einzeln Sekunden, dann reichten 6 s nur für eine Abfrage innerhalb der 2 s (PR-Check pc 6/6, 23.12.):
  // darum großzügig warten, msSeitBewegung zeigt im Fehlerfall, ob wirklich 2 s ohne Eingabe vergangen sind
  await expect.poll(async () => { const l = await lage(); return l.ruhe === 30 ? 30 : JSON.stringify(l); }, { timeout: 20_000 }).toBe(30);
  await page.evaluate(() => window.hafenmeister.logbuch.schliessen());
  await expect.poll(ruhe, { timeout: 10_000 }).toBe(0);
  // Die gewählte Grafik-Stufe bleibt davon unberührt
  expect(await page.evaluate(() => window.hafenmeister.bildGrenze)).toBe(0);
});

test('Taste M und Ton-Feld teilen einen Zustand: Münze klingt, wenn der Ton an ist', async ({ game, projekt }) => {
  test.skip(projekt !== 'pc', 'Taste M gibt es am PC');
  const { page } = game;
  await ohneEinstieg(page);
  await page.waitForFunction(() => !!window.hafenmeister.audio && !!window.hafenmeister.gesten, null, { timeout: 30_000 });
  // Ton-Feld: "Ton aus" schaltet direkt am Ton-Modul (ohne ui:mute), dann Taste M: Ton ist wieder an
  await page.evaluate(() => window.hafenmeister.audio.setMuted(true));
  await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('m');
  const zustand = await page.evaluate(() => {
    const g = window.hafenmeister;
    const gerufen = [];
    const alt = g.audio.sfx;
    g.audio.sfx = (name, o) => { gerufen.push(name); return alt.call(g.audio, name, o); };
    g.gesten.sound.play('muenze', { combo: 1 });
    g.audio.sfx = alt;
    return { audio: g.audio.muted, gesten: g.gesten.sound.muted, gerufen };
  });
  expect(zustand).toEqual({ audio: false, gesten: false, gerufen: ['muenze'] });
  // Noch einmal M: beide stumm
  await page.keyboard.press('m');
  expect(await page.evaluate(() => [window.hafenmeister.audio.muted, window.hafenmeister.gesten.sound.muted])).toEqual([true, true]);
  await page.keyboard.press('m');
});
