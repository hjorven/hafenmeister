#!/usr/bin/env node
// Prüfwelle Überladung: spielt das echte Spiel mit dem aktiven Spieler aus tools/zusammenspiel/kernschleife.cjs
// und zählt dabei, was die Aufmerksamkeit will: Meldungen (game.meldungen), Fenster, Pausen, Knöpfe im Bild.
// Ergebnis je Spieltag: neue Meldungswünsche je Art, längste Warteschlange, Pausen durch das Spiel, Texte.
//
// Aufruf (im Hauptordner, einmal vorher: cd tests && npm ci && cd ..):
//   node tools/pruefwelle/ueberladung.cjs --geraet handy --minuten 40 --out /tmp/ul/handy
// Optionen wie kernschleife.cjs: --geraet, --tempo, --minuten, --bis, --gelaende, --seed; dazu --spieltempo 3 (Knopf 3x)

const fs = require('fs');
const path = require('path');
const { serve, GERAETE, ladePlaywright } = require('../zeitraffer/lauf.cjs');
const { SPIEL } = require('../zusammenspiel/kernschleife.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : dflt; };
const GERAET = opt('geraet', 'pc');
const TEMPO = Number(opt('tempo', 300));
// --spieltempo 3: das Spieltempo wie mit dem Knopf (game.speed), --tempo ist dann der Zeitraffer darüber (meist 1)
const SPIELTEMPO = Number(opt('spieltempo', 1));
const MINUTEN = Number(opt('minuten', 40));
const BIS = Number(opt('bis', 6));
const WEB = path.resolve(opt('web', path.join(REPO, 'web')));
const OUT = path.resolve(opt('out', path.join(require('os').tmpdir(), 'ueberladung')));
const EXTRA = ['gelaende', 'seed', 'stegbild', 'revier', 'stufe'].filter((k) => opt(k) != null).map((k) => `&${k}=${opt(k)}`).join('');

// Im Browser: Beobachter als Ticker (Spielzeit), unabhängig vom Spieler
const BEOBACHTER = () => {
  const G = window.hafenmeister; const S = G.sim; const M = G.meldungen;
  if (!S || !M) return null;
  const B = window.__ul ||= { tage: {}, texte: {}, steht: null, stehtSeit: 0, wechsel: [], pausen: 0, pausenWer: {}, knoepfe: {} };
  const tagO = () => (B.tage[S.state.day] ||= { stufe: S.state.stage, wuensche: {}, maxWarte: 0, wechsel: 0, stehtSek: {}, sek: 0, fenster: {} });
  const SEL = { feier: '#hm-feier', kartenwahl: '.tz-wahl', statistik: '#hm-statistik', abschluss: '#hm-tagesabschluss', winter: '#hm-winter',
    havarie: '#hm-havarie', funk: '#hm-funk-anmeldung', jugend: '#hm-jugend', ankunft: '#hm-ankunft', spaet: '#hm-spaet', post: '#hm-post-meldung',
    hafenwissen: '#hm-hw-meldung', ereignis: '#ev-vorbereiten', besucher: '#hm-besucher', auszeichnung: '#hm-auszeichnung', einstieg: '.hm-tipp',
    erfolg: '#hm-ef-meldung', logbuch: '#hm-lb-meldung', fotoauftrag: '#hm-fotoauftrag, #hm-fa-zettel', hafenfest: '#hm-fest-karte', preisstufe: '#hm-preis-karte',
    dauer: '#dauer-hinweis', ankuendigung: '#event-banner', zettel: '#hm-ta-zettel', gaestebuch: '#hm-gb-meldungen', bautipp: '#bau-tipp' };
  const sicht = (x) => x && x.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) && x.getBoundingClientRect().width > 0 && !x.classList.contains('zurueck');
  const elVon = (id) => [...document.querySelectorAll(SEL[id] || `#hm-${id}`)].find(sicht) || null;
  const textVon = (id) => {
    const platz = M.platz();
    if (platz && platz.dataset.steht === id) {
      const c = [...platz.children].find((e) => !e.hidden && !e.classList.contains('hm-meldeplatz-zahl') && !e.classList.contains('zurueck') && e.offsetParent);
      if (c) return c.textContent.trim().replace(/\s+/g, ' ').slice(0, 140);
    }
    const e = elVon(id);
    return e ? e.textContent.trim().replace(/\s+/g, ' ').slice(0, 140) : '';
  };
  if (!B.hook) {
    B.hook = true;
    const w = M.wunsch.bind(M); const aktiv = new Set();
    M.wunsch = (id, v) => { if (!aktiv.has(id)) { aktiv.add(id); const t = tagO(); t.wuensche[id] = (t.wuensche[id] || 0) + 1; } return w(id, v); };
    const f = M.fertig.bind(M); M.fertig = (id) => { aktiv.delete(id); return f(id); };
    const sp = G.setPaused.bind(G);
    G.setPaused = (p) => { if (p && !G.paused && !window.__ulSelbst) { B.pausen++; const st = M.stand().steht || '?'; B.pausenWer[st] = (B.pausenWer[st] || 0) + 1; } return sp(p); };
    let acc = 0;
    G.onTick((dt) => {
      if (!dt) return;
      acc += dt; if (acc < 1) return; const d = acc; acc = 0;
      const t = tagO(); t.sek += d;
      const s = M.stand();
      const wartet = s.wartet.filter((x) => x !== s.steht && x !== 'bautipp').length;
      t.maxWarte = Math.max(t.maxWarte, wartet);
      if (s.steht) t.stehtSek[s.steht] = (t.stehtSek[s.steht] || 0) + d;
      // Steht eine Meldung, ohne dass man sie sieht, hält sie alle kleineren auf (Blockierer)
      if (s.steht && !elVon(s.steht)) { t.blind ||= {}; t.blind[s.steht] = (t.blind[s.steht] || 0) + d; }
      t.warteIds ||= {}; for (const x of s.wartet) if (x !== s.steht) t.warteIds[x] = (t.warteIds[x] || 0) + d;
      if (s.steht !== B.steht) {
        B.steht = s.steht; t.wechsel++;
        if (s.steht && s.steht !== 'bautipp') {
          const tx = textVon(s.steht);
          const tt = (B.texte[s.steht] ||= {}); const k = tx.replace(/\d+/g, '#').slice(0, 90);
          tt[k] = (tt[k] || 0) + 1;
          if (B.wechsel.length < 4000) B.wechsel.push({ tag: S.state.day, uhr: Math.round(S.state.clock), id: s.steht, warte: wartet, text: tx.slice(0, 100) });
        }
      }
    });
  }
  return { tag: S.state.day, stufe: S.state.stage };
};

// Knöpfe und Tafeln, die gerade im Bild sind (ohne Karte und Bauen offen)
const ZAEHLE_UI = () => {
  const sicht = (e) => e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 0;
  const kn = [...document.querySelectorAll('button, [role=button], summary')].filter(sicht);
  const txt = kn.map((e) => (e.getAttribute('aria-label') || e.title || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30) || e.id || e.className);
  const W = innerWidth * innerHeight;
  let flaeche = 0;
  for (const e of document.querySelectorAll('#hud-top > *, #hm-seite > *, #hm-zeit, #btn-build, #btn-collect, #hm-meldeplatz, #hm-funk, .hm-tafel'))
    if (sicht(e)) { const r = e.getBoundingClientRect(); flaeche += Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)); }
  return { knoepfe: kn.length, texte: txt, anteil: Math.round(100 * flaeche / W) };
};

if (require.main !== module) { module.exports = { BEOBACHTER, ZAEHLE_UI }; return; }

const { chromium } = ladePlaywright();
(async () => {
  fs.mkdirSync(path.join(OUT, 'bilder'), { recursive: true });
  const { s, url } = await serve(WEB);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ ...GERAETE[GERAET], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const R = { geraet: GERAET, tempo: TEMPO, start: new Date().toISOString(), fehler: [], ui: {}, bilder: [] };
  page.on('pageerror', (e) => R.fehler.push(String(e.message).slice(0, 300)));
  await page.goto(url + `?testtempo=${TEMPO}${EXTRA}`);
  await page.waitForFunction(() => window.hafenmeister?.sim && window.hafenmeister?.meldungen && document.getElementById('boot')?.classList.contains('done'), null, { timeout: 90000 });
  // Einstieg bleibt an: er gehört zum Spiel. Nur die Kamera zurück.
  await page.evaluate(`(${BEOBACHTER})()`);
  if (SPIELTEMPO !== 1) await page.evaluate((v) => { window.hafenmeister.speed = v; window.hafenmeister.emit?.('ui:vorspulen', { speed: v }); }, SPIELTEMPO);
  const t0 = Date.now(); const ende = t0 + MINUTEN * 60000;
  let stufe = 0; let naechstesBild = 0; let letzt = null;
  while (Date.now() < ende) {
    let z;
    try { z = await page.evaluate(`(${SPIEL})("aktiv")`); } catch (e) { R.fehler.push('Spieler: ' + e.message.slice(0, 200)); break; }
    if (!z) break;
    letzt = z;
    if (z.stufe !== stufe) {
      stufe = z.stufe;
      await page.waitForTimeout(300);
      R.ui[stufe] = await page.evaluate(`(${ZAEHLE_UI})()`);
    }
    if (Date.now() > naechstesBild) {
      naechstesBild = Date.now() + 45000;
      const datei = `bilder/${GERAET}-s${z.stufe}-t${z.tag}.jpg`;
      await page.evaluate(() => { window.__ulSelbst = true; window.hafenmeister.setPaused(true); window.__ulSelbst = false; });
      try { await page.screenshot({ path: path.join(OUT, datei), type: 'jpeg', quality: 70, timeout: 60000 }); R.bilder.push(datei); } catch { /* egal */ }
      await page.evaluate(() => { window.hafenmeister.setPaused(false); });
    }
    // Wie ein Mensch: Fenster mit Knopf schließen (Feier weiter, Tagesabschluss weiter usw.)
    await page.evaluate(() => {
      const G = window.hafenmeister;
      for (const sel of ['.hm-feier-weiter', '#hm-tagesabschluss button.ta-weiter', '#hm-tagesabschluss button', '#hm-winter button', '#hm-preis-karte button']) {
        const b = document.querySelector(sel); if (b && b.offsetParent) { b.click(); break; }
      }
      if (G.paused) G.setPaused(false);
    });
    if (SPIELTEMPO !== 1) await page.evaluate((v) => { if (window.hafenmeister.speed !== v) window.hafenmeister.speed = v; }, SPIELTEMPO);
    if (process.env.UL_DEBUG || Date.now() >= (R._log || 0)) { R._log = Date.now() + 60000; console.log(`${Math.round((Date.now() - t0) / 60000)} min: Stufe ${z.stufe}, Tag ${z.tag}`); }
    if (z.stufe >= BIS && z.ziel?.ok) break;
    await page.waitForTimeout(500);
  }
  const B = await page.evaluate(() => {
    const b = window.__ul;
    // Abendzeile (P94): was statt einer Meldung abends im Tagesabschluss stand, je Tag
    const abend = (window.hafenmeister.sim.state.stats?.verlauf || []).filter((x) => x.abend?.length).map((x) => ({ tag: x.tag, abend: x.abend.map((y) => `${y.art} ${y.n}`) }));
    return { tage: b.tage, texte: b.texte, wechsel: b.wechsel, pausen: b.pausen, pausenWer: b.pausenWer, abend };
  });
  Object.assign(R, B, { ende: letzt ? `Stufe ${letzt.stufe}, Tag ${letzt.tag}` : '?', dauerMin: +((Date.now() - t0) / 60000).toFixed(1) });
  fs.writeFileSync(path.join(OUT, 'ergebnis.json'), JSON.stringify(R, null, 1));
  console.log(`fertig: ${R.ende}, ${R.fehler.length} Fehler`);
  await browser.close(); s.close();
})().catch((e) => { console.error(e); process.exit(1); });
