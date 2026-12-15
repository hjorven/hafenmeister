// Zielbrett (P92, docs/zielbrett.md): drei feste Plätze links unter dem Wetter, Hafenziel, Heute, Auftrag.
// Der Auftrag zeigt den wichtigsten mit Knopf, das Brett liegt nie über Zeit, Kassieren oder Bauen.
import { test, expect, ohneEinstieg, isTouchProject } from '../helpers.mjs';

test.skip(({ projekt }) => projekt.startsWith('tablet'), 'Handy und PC reichen');

const ueberlappt = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

async function druecke(page, sel, testInfo) {
  const l = page.locator(sel);
  if (isTouchProject(testInfo)) await l.tap(); else await l.click();
}

test('Zielbrett: Reihenfolge, Auftrag mit Knopf, Stern der Woche, nichts liegt über der Bedienung', async ({ game }, testInfo) => {
  test.setTimeout(120_000);
  const { page } = game;
  await page.addInitScript(() => { try { localStorage.setItem('hm-tagesabschluss-auto', 'aus'); } catch {} });
  await page.goto('./?stufe=3');
  await page.waitForFunction(() => !!window.hafenmeister?.sim?.state && !!window.hafenmeister.zielbrett && !!window.hafenmeister.fotoauftraege && !!window.hafenmeister.tagesziele,
    null, { timeout: 45_000, polling: 100 });
  await ohneEinstieg(page);
  await page.evaluate(() => window.hafenmeister.setPaused(true));

  // Ohne Auftrag: zwei Plätze, Hafenziel vor Heute, beide im Brett
  const plaetze = () => page.evaluate(() => [...document.querySelectorAll('#hm-zielbrett > *')]
    .filter((e) => !e.hidden).map((e) => e.id || e.className.split(' ')[0]));
  await expect.poll(plaetze).toEqual(['hm-ziel', 'hm-tafel']);

  // Fotoauftrag: dritter Platz erscheint mit blinkendem Punkt
  await page.evaluate(() => window.hafenmeister.fotoauftraege.setze('abendrot'));
  await expect.poll(plaetze).toEqual(['hm-ziel', 'hm-tafel', 'hm-auftrag']);
  const schild = page.locator('.hm-auftrag-knopf');
  await expect(schild).toContainText('Sonnenuntergang');
  await expect(schild).toHaveClass(/hm-auftrag-neu/);

  // Sturm angekündigt: geht vor, der Fotoauftrag steht als +1 dahinter
  const fall = await page.evaluate(async () => {
    const g = window.hafenmeister;
    const sim = await import('./js/sim.js');
    const st = g.sim.state, ctx = g.sim.ctx;
    const offen = sim.availableBerths(st, ctx).find((b) => b.exposed && sim.isFree(st, b.id));
    const id = st.nextId++;
    st.boats[id] = { id, typeId: 'S1', size: 'S', kind: 'motor', length: 4, beam: 1.8, draft: 0.4, stationed: false, nights: 2, wishes: [], status: 'waiting', penalty: 0 };
    st.queue.push(id);
    const r = sim.assign(st, ctx, id, offen.id);
    g.sim.dispatch(r.events);
    const d = st.day;
    g.events.load({ ...g.events.save(), planned: { id: 'sturm', startDay: d + 1, endDay: d + 1, announcedDay: d }, current: null });
    g.emit('event:announce', { event: g.events.planned.event, day: d, startDay: d + 1, endDay: d + 1 });
    return { id, ok: r.ok };
  });
  expect(fall.ok).toBe(true);
  await expect(schild).toContainText('Sturm');
  await expect(schild).toContainText('+1');
  await druecke(page, '.hm-auftrag-knopf', testInfo);
  const panel = page.locator('.hm-auftrag-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('Danach: Foto: Sonnenuntergang');
  await expect(schild).not.toHaveClass(/hm-auftrag-neu/);

  // Brett und offene Tafel liegen nicht über Zeit, Kassieren, Bauen
  const brett = await page.locator('#hm-zielbrett').boundingBox();
  for (const sel of ['#hm-zeit', '#btn-build', '#btn-collect']) {
    const k = await page.locator(sel).boundingBox().catch(() => null);
    const sichtbar = await page.locator(sel).isVisible().catch(() => false);
    if (k && sichtbar) expect(ueberlappt(brett, k), `Brett über ${sel}`).toBe(false);
  }

  // Knopf macht den Hafen sturmklar; danach wird der Fotoauftrag zum Auftrag
  await panel.getByRole('button', { name: 'Sturmklar machen' }).click();
  await expect.poll(() => page.evaluate((id) => {
    const g = window.hafenmeister;
    return !g.sim.ctx.berthById[g.sim.state.boats[id]?.berthId]?.exposed;
  }, fall.id)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.hafenmeister.zielbrett.auftrag()?.quelle)).toBe('foto');
  await expect(schild).toContainText('Sonnenuntergang');

  // Zum Foto öffnet den Fotomodus
  await druecke(page, '.hm-auftrag-knopf', testInfo);
  await panel.getByRole('button', { name: 'Zum Foto' }).click();
  await expect.poll(() => page.evaluate(() => !!window.hafenmeister.foto?.aktiv)).toBe(true);
  await page.evaluate(() => window.hafenmeister.foto.aus());

  // Heute: nach der Wahl "Heute" mit Stand und fünf Sternen
  await page.evaluate(() => window.hafenmeister.tagesziele.waehle(0));
  const heute = page.locator('.hm-tafel > button');
  await expect(heute).toContainText('Heute');
  await expect(heute.locator('.tz-stern-kurz')).toContainText('0/5');
  await heute.click();
  await expect(page.locator('.hm-tafel .tz-woche .tz-sterne > i')).toHaveCount(5);
});

test('Zielbrett: alter Spielstand mit Wochenziel lädt, Stern der Woche beginnt am selben Tag', async ({ game }) => {
  test.setTimeout(90_000);
  const { page } = game;
  await page.waitForFunction(() => !!window.hafenmeister?.sim?.state && !!window.hafenmeister.tagesziele && !!window.hafenmeister.spielstand,
    null, { timeout: 45_000, polling: 100 });
  await ohneEinstieg(page);
  // Stand der Version 2 (Wochenziel mit eigener Aufgabe) speichern, ohne dass ein Modul ihn vorher anfasst
  const gespeichert = await page.evaluate(() => {
    const g = window.hafenmeister;
    const st = g.sim.state;
    // Stufe 1 hat Karten erst ab Tag 3 (P95, V02)
    if (st.stage <= 1 && st.day < 3) { st.day = 3; g.emit('sim:change', {}); }
    const karten = g.tagesziele.karten();   // die drei Karten von heute (Version 2 hatte dieselbe Form)
    if (karten.length !== 3) return false;
    st.modules.ziele = {
      version: 2, tag: st.day, karten, gewaehlt: null, frisch: [], hand: {}, gutschein: null, gast: null,
      woche: { art: 'gaeste', soll: 30, ist: 12, erledigt: false, tage: 3, geld: 120, deko: 'bank' }, deko: ['kuebel'], geschafft: 4,
    };
    return !!g.spielstand.speichern();
  });
  expect(gespeichert).toBe(true);
  await page.reload();
  await page.waitForFunction(() => !!window.hafenmeister?.sim?.state && !!window.hafenmeister.tagesziele && !!window.hafenmeister.zielbrett,
    null, { timeout: 45_000, polling: 100 });
  await ohneEinstieg(page);
  await expect.poll(() => page.evaluate(() => window.hafenmeister.tagesziele.woche()?.soll ?? 0)).toBe(5);
  const r = await page.evaluate(() => {
    const z = window.hafenmeister.tagesziele.zustand();
    return { version: z.version, woche: z.woche, deko: z.deko, geschafft: z.geschafft };
  });
  expect(r.version).toBe(3);
  expect(r.woche).toMatchObject({ ist: 0, soll: 5, erledigt: false });
  expect(r.deko).toEqual(['kuebel']);
  expect(r.geschafft).toBe(4);
});
