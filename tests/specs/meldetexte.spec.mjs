// Meldeplatz: Ankündigungen und Erklärungen (game.banner.zeige, Ereignisse aus data/events.js) passen
// ganz hinein und werden nicht mitten im Satz abgeschnitten (Abnahme vor Stufe 9, 30.11.2026).
// Gemessen wird am echten Schild #event-banner bei der Bildschirmbreite des Geräts.
import { test, expect } from '../helpers.mjs';

// Feste Texte aus den Modulen (Platzhalter mit langen Werten gefüllt)
const FEST = [
  ['Niedrigwasser: 35 cm unter Mittel', 'Westwind drückt das Wasser hinaus. Boote mit viel Tiefgang passen nur an tiefe Plätze.'],
  ['Ebbe in der Zufahrt', 'Tiefgehende Boote warten an der Boje auf die Flut, ohne ungeduldig zu werden. Die Zeiten stehen im Wetterbericht.'],
  ['Was wird aus dem Schilf am Ufer?', 'Schützen oder bebauen? Entscheide im Baumenü unter Hafen.'],
  ['Starkwind aus Nordnordwest', 'Offene Plätze werden unruhig (−0,4), geschützte bringen +0,2 Anker.'],
  ['Die Nordsee ist frei', 'Unter Spielstände, Neues Spiel: ein Hafen an der Nordsee mit Ebbe, Flut und Watt. Dein Ruf bringt Startgeld mit.'],
];

test('Meldeplatz: Ankündigungen werden nicht abgeschnitten', async ({ game }, testInfo) => {
  const { page } = game;
  // Handy hochkant zusätzlich so schmal wie ein iPhone SE (375 px), das schmalste übliche Handy
  if (testInfo.project.name === 'handy') await page.setViewportSize({ width: 375, height: 667 });
  await page.waitForFunction(() => !!window.hafenmeister.banner, null, { timeout: 15_000 });
  await page.evaluate(() => { window.hafenmeister.einstieg?.beenden?.(); window.hafenmeister.banner.zeige('welle', 'Test', 'x', 600); });
  await page.waitForFunction(() => !!document.querySelector('#event-banner span'), null, { timeout: 10_000 });
  const zu = await page.evaluate(async (fest) => {
    const m = await import('./js/data/events.js');
    const alle = [...fest];
    for (const e of Object.values(m.EVENTS)) {
      alle.push([e.title, e.text]);
      for (const f of Object.values(e.fassung || {})) alle.push([f.title ?? e.title, f.text ?? e.text]);
    }
    const b = document.querySelector('#event-banner');
    b.hidden = false; b.classList.remove('zurueck', 'leaving');
    const out = [];
    for (const [t, x] of alle) {
      b.querySelector('strong').textContent = t;
      const sp = b.querySelector('span');
      sp.textContent = x;
      if (!sp.offsetParent) return ['Schild nicht sichtbar'];
      if (sp.scrollHeight > sp.clientHeight + 2) out.push(`${t}: ${sp.scrollHeight}/${sp.clientHeight} px`);
    }
    return out;
  }, FEST);
  expect(zu, 'abgeschnittene Texte im Meldeplatz').toEqual([]);
});
