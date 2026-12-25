// Startansicht und gewähltes Boot messen (W2-13, docs/kamera.md Abschnitt "Startansicht").
// Server vorher: bash tools/build-pages.sh && (cd tests && node server.mjs 4180)
//
// Aufruf: node tools/startansicht/messen.cjs <ausgabeordner> [geraete] [stufen] [kuesten] [--boot] [--bilder]
//   geraete  kommagetrennt aus GERAETE unten (Standard: alle)
//   stufen   kommagetrennt 0 bis 9 (Standard: 0-9); 0 heißt neues Spiel mit ?stufe0=an
//   kuesten  kommagetrennt 1 bis 15 (Standard: 1)
//   --boot   zusätzlich ein wartendes Boot wählen und prüfen, ob es frei im Bild liegt
//   --bilder Bildschirmfoto je Fall (<ordner>/<gerät>-s<stufe>-k<küste>.png)
//
// Je Fall (Startansicht nach dem Laden, wie der Spieler sie sieht):
//   plaetze   Anteil der gebauten Liegeplätze, die frei im Bild liegen (im Bild und nicht unter Oberfläche)
//   bojen     dasselbe für die Wartebojen
//   oben/unten/links/rechts  Rahmen der gebauten Liegeplätze in Prozent der Bildgröße
//   mitteY    Höhe der Hafenmitte (0 oben, 100 unten)
//   boot      (mit --boot) Boot frei im Bild nach dem Antippen, sonst was darüber liegt
// Am Ende eine Tabelle und <ordner>/ergebnis.json.
const path = require('path');
const fs = require('fs');
const { chromium, devices } = require(path.join(__dirname, '../../tests/node_modules/playwright'));

const GERAETE = {
  handy: devices['iPhone 13'],                                              // 390 x 664
  'handy-se': devices['iPhone SE'],                                         // 320 x 460
  'handy-quer': devices['iPhone 13 landscape'],                             // 750 x 342
  'se-quer': devices['iPhone SE landscape'],                                // 568 x 320
  'ipad-mini': devices['iPad Mini'],                                        // 768 x 1024
  'ipad-quer': devices['iPad (gen 7) landscape'],                           // 1080 x 810
  tablet: devices['Galaxy Tab S4'],                                         // 712 x 1138
  'tablet-quer': devices['Galaxy Tab S4 landscape'],                        // 1138 x 712
  split: { ...devices['iPad (gen 7) landscape'], viewport: { width: 535, height: 810 } },
  pc: { viewport: { width: 1440, height: 900 } },
  'pc-klein': { viewport: { width: 1280, height: 720 } },
};

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flags = new Set(process.argv.slice(2).filter((a) => a.startsWith('--')));
const OUT = args[0] || 'startansicht';
const GER = (args[1] || Object.keys(GERAETE).join(',')).split(',');
const STUFEN = (args[2] || '0,1,2,3,4,5,6,7,8,9').split(',').map(Number);
const KUESTEN = (args[3] || '1').split(',').map(Number);
const PORT = process.env.HM_PORT || 4180;
fs.mkdirSync(OUT, { recursive: true });

// Im Browser: Liegeplätze und Bojen auf den Bildschirm projizieren und prüfen, ob dort die Spielfläche liegt
const MESSEN = () => {
  const g = window.hafenmeister;
  const cam = g.camera;
  const T = g.THREE;
  const c = g.canvas.getBoundingClientRect();
  const frei = (x, y) => {
    if (x < 0 || y < 0 || x > c.width || y > c.height) return false;
    const e = document.elementFromPoint(c.left + x, c.top + y);
    return !e || e === g.canvas || e.id === 'stage' || e === document.body || e.tagName === 'CANVAS';
  };
  const proj = (x, z) => {
    const v = new T.Vector3(x, 0, z).project(cam.camera);
    return { x: (v.x + 1) / 2 * c.width, y: (1 - v.y) / 2 * c.height };
  };
  const ids = [...(g.stege?.gebaut?.()?.plaetze ?? [])];
  const pl = ids.map((id) => g.stege.platz(id)).filter(Boolean).map((p) => proj(p.x, p.z));
  const bojen = (g.landscape?.warteplaetze?.bojen ?? []).map((b) => proj(b.x, b.z));
  const anteil = (l) => (l.length ? Math.round(100 * l.filter((p) => frei(p.x, p.y)).length / l.length) : null);
  const xs = pl.map((p) => p.x), ys = pl.map((p) => p.y);
  const pz = (v, n) => Math.round(100 * v / n);
  return {
    stufe: g.sim?.state?.stage,
    n: pl.length,
    plaetze: anteil(pl),
    bojen: anteil(bojen),
    nb: bojen.length,
    oben: pz(Math.min(...ys), c.height), unten: pz(Math.max(...ys), c.height),
    links: pz(Math.min(...xs), c.width), rechts: pz(Math.max(...xs), c.width),
    mitteY: pz(ys.reduce((a, b) => a + b, 0) / Math.max(1, ys.length), c.height),
    breite: Math.round(cam.viewWidth),
  };
};

// Wartendes Boot holen, das als 3D-Boot im Bild ist, und wählen
const BOOT = async () => {
  const g = window.hafenmeister;
  const hat = (id) => { let f = false; g.scene.traverse((o) => { const pk = o.userData?.pick; if (pk?.type === 'boat' && String(pk.id).replace(/^b/, '') === String(id)) f = true; }); return f; };
  g.speed = 8;
  for (let i = 0; i < 600; i++) {
    const w = g.sim.waitingBoats().find((b) => hat(b.id) && b.state !== 'arriving');
    if (w) { g.speed = 0; g.sim.holdBoat?.(w.id, true); g.sim.select(w.id); return w.id; }
    await new Promise((r) => setTimeout(r, 100));
  }
  g.speed = 0;
  return null;
};
const BOOTPUNKT = (id) => {
  const g = window.hafenmeister;
  const T = g.THREE;
  let obj = null;
  g.scene.traverse((o) => { const pk = o.userData?.pick; if (!obj && pk?.type === 'boat' && String(pk.id).replace(/^b/, '') === String(id)) obj = o; });
  if (!obj) return { frei: false, ueber: 'fehlt' };
  const v = obj.getWorldPosition(new T.Vector3()).project(g.camera.camera);
  const c = g.canvas.getBoundingClientRect();
  const x = (v.x + 1) / 2 * c.width, y = (1 - v.y) / 2 * c.height;
  if (x < 0 || y < 0 || x > c.width || y > c.height) return { frei: false, ueber: 'außerhalb', x: Math.round(x), y: Math.round(y) };
  const e = document.elementFromPoint(c.left + x, c.top + y);
  const frei = !e || e === g.canvas || e.tagName === 'CANVAS' || e.id === 'stage';
  let t = e; while (t && t.parentElement && t.parentElement !== document.body && !t.id) t = t.parentElement;
  return { frei, ueber: frei ? '' : (t?.id ? '#' + t.id : String(t?.className || t?.tagName).split(' ')[0]), x: Math.round(x), y: Math.round(y) };
};

async function fall(b, ger, stufe, kueste) {
  const ctx = await b.newContext({ ...GERAETE[ger], deviceScaleFactor: 1, serviceWorkers: 'block', locale: 'de-DE' });
  const page = await ctx.newPage();
  const q = stufe === 0 ? `?stufe0=an&seed=7&gelaende=${kueste}` : `?stufe=${stufe}&seed=7&gelaende=${kueste}`;
  try {
    await page.goto(`http://localhost:${PORT}/hafenmeister/${q}`);
    await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('done'), null, { timeout: 90000 });
    await page.waitForFunction(() => window.hafenmeister && window.hafenmeister.time > 0.1, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    const r = await page.evaluate(MESSEN);
    const name = `${ger}-s${stufe}-k${kueste}`;
    if (flags.has('--bilder')) await page.screenshot({ path: path.join(OUT, name + '.png') });
    if (flags.has('--boot') && stufe > 0) {
      // Einstieg und Meldungen zu, damit nur die Bootskarte zählt
      const id = await page.evaluate(BOOT);
      await page.waitForTimeout(1200);
      r.boot = id == null ? { frei: null, ueber: 'kein Boot' } : await page.evaluate(BOOTPUNKT, id);
      if (flags.has('--bilder')) await page.screenshot({ path: path.join(OUT, name + '-boot.png') });
    }
    return r;
  } catch (err) {
    return { fehler: String(err.message).split('\n')[0] };
  } finally {
    await ctx.close();
  }
}

(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const faelle = [];
  for (const ger of GER) for (const s of STUFEN) for (const k of KUESTEN) faelle.push({ ger, s, k });
  const erg = {};
  let i = 0;
  const parallel = Number(process.env.HM_PARALLEL || 3);
  await Promise.all(Array.from({ length: parallel }, async () => {
    while (i < faelle.length) {
      const f = faelle[i++];
      const r = await fall(b, f.ger, f.s, f.k);
      erg[`${f.ger}|${f.s}|${f.k}`] = r;
      const boot = r.boot ? ` boot ${r.boot.frei ? 'frei' : 'NICHT frei (' + r.boot.ueber + ')'}` : '';
      console.log(`${f.ger.padEnd(11)} s${f.s} k${f.k}  ` + (r.fehler ? 'FEHLER ' + r.fehler
        : `plaetze ${r.plaetze}% (${r.n}) bojen ${r.bojen ?? '-'}% oben ${r.oben} unten ${r.unten} links ${r.links} rechts ${r.rechts} mitteY ${r.mitteY} breite ${r.breite}${boot}`));
    }
  }));
  fs.writeFileSync(path.join(OUT, 'ergebnis.json'), JSON.stringify(erg, null, 1));
  await b.close();
})();
