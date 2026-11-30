#!/usr/bin/env node
// Anlegen und Ablegen genau ansehen: in jedem Bild jedes Boot nahe den Stegen gegen die gezeichneten Stege prüfen.
//
//   node tools/anlegen-pruefen.cjs [--stufen 4-7] [--gelaende 1,3,14] [--seed 11] [--revier nordsee]
//                                 [--sekunden 90] [--geraet pc|handy] [--tempo 8] [--bilder ordner]
//
// Anders als tools/fahrwasser-pruefen.cjs nimmt es die Stege, wie sie im Bild stehen (Stegbild des Seeds,
// gebaute Stegprojekte, Stufe 7 Steg E), per Strahl von oben wie der Zeitraffer (tools/zeitraffer/lauf.cjs).
// Gemeldet wird jeder Beginn einer Berührung (Rumpfpunkt bei 85 % auf Planken über 0,15 m), mit Platz,
// Zustand, Aufgabe, Kurs gegen den Platzkurs und Abstand zum Ziel. Ein festgemachtes Boot darf einen Punkt
// berühren (Bug 0,3 m vor dem Steg), wie im Zeitraffer.
// Braucht Playwright (cd tests && npm ci).
const path = require('path');
const fs = require('fs');
const http = require('http');
const { createRequire } = require('module');
const req = createRequire(path.join(__dirname, '../tests/package.json'));
let pw;
try { pw = req('@playwright/test'); } catch { pw = require('playwright'); }
const { chromium, devices } = pw;

const ROOT = path.resolve(__dirname, '../web');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const bereich = (s) => String(s).split(',').flatMap((t) => { const [a, b] = t.split('-').map(Number); return Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i); });
const STUFEN = bereich(arg('stufen', '4-7'));
const GELAENDE = arg('gelaende', '') ? bereich(arg('gelaende', '')) : [null];
const SEED = arg('seed', '');
const REVIER = arg('revier', '');
const SEKUNDEN = Number(arg('sekunden', '90'));
const GERAET = arg('geraet', 'pc');
const TEMPO = Number(arg('tempo', '8'));
const BILDER = arg('bilder', '');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };

function serve() {
  return new Promise((res) => {
    const s = http.createServer((q, r) => {
      let p = decodeURIComponent(q.url.split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      fs.readFile(f, (e, d) => {
        if (e) { r.writeHead(404); r.end(); return; }
        r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
        r.end(d);
      });
    }).listen(0, () => res({ s, url: `http://localhost:${s.address().port}/` }));
  });
}

async function pruefer() {
  const G = window.hafenmeister;
  const T = G.THREE;
  const out = { n: 0, proben: 0, beispiele: [], arten: {} };
  const ray = new T.Raycaster();
  const unten = new T.Vector3(0, -1, 0), oben = new T.Vector3();
  let ziele = [], box = null, zuletzt = -1;
  const sammle = () => {
    ziele = [];
    G.stege?.group?.updateMatrixWorld?.(true);
    G.stege?.group?.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.visible && !(o.material?.transparent && (o.material.opacity ?? 1) < 0.5)) ziele.push(o); });
    box = G.stege?.group ? new T.Box3().setFromObject(G.stege.group).expandByScalar(20) : null;
  };
  const steg = (x, z) => { oben.set(x, 20, z); ray.set(oben, unten); return ray.intersectObjects(ziele, false).find((t) => t.point.y > 0.15) || null; };
  const laufend = new Map();
  const winkel = (a) => { a = ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a; };
  G.onTick(() => {
    if (G.time - zuletzt > 5) { sammle(); zuletzt = G.time; }
    if (!box) return;
    out.proben++;
    for (const a of G.boatAnim.boats) {
      if (!a.model?.parent || a.model.visible === false || !a.info) continue;
      if (a.x < box.min.x || a.x > box.max.x || a.z < box.min.z || a.z > box.max.z) continue;
      const p = a.pose ? a.pose() : { x: a.x, z: a.z, h: a.heading };
      const L = a.info.length, B = a.info.beam ?? L * 0.33, k = 0.85;
      const c = Math.cos(p.h), s = -Math.sin(p.h), l = L * k / 2, w = B * k / 2;
      const E = [[1, 1], [1, -1], [-1, -1], [-1, 1], [1, 0], [-1, 0], [0, 0]].map(([i, j]) => [p.x + c * l * i - s * w * j, p.z + s * l * i + c * w * j]);
      const treffer = E.filter(([x, z]) => steg(x, z));
      const ns = treffer.length;
      const key = a.id ?? a;
      if (!(ns >= 1 && !(a.state === 'moored' && ns === 1))) { if (ns === 0) laufend.delete(key); continue; }
      const alt = laufend.get(key);
      laufend.set(key, G.time);
      if (alt !== undefined && G.time - alt < 2) continue;
      out.n++;
      const task = a.task?.constructor?.name ?? '-';
      const sorte = `${a.info.size} ${a.state}:${task}${a.reverse ? ':rueck' : ''}`;
      out.arten[sorte] = (out.arten[sorte] ?? 0) + 1;
      if (out.beispiele.length < 60) {
        const b = a.berth;
        out.beispiele.push({ t: +G.time.toFixed(1), id: a.id, size: a.info.size, L: +L.toFixed(1), zustand: sorte, platz: b?.id ?? null, art: b?.kind ?? null,
          n: ns, x: +p.x.toFixed(1), z: +p.z.toFixed(1), kurs: +(p.h * 180 / Math.PI).toFixed(0),
          platzKurs: b?.heading != null ? +(b.heading * 180 / Math.PI).toFixed(0) : null,
          abZiel: b?.x != null ? +Math.hypot(b.x - p.x, b.z - p.z).toFixed(1) : null,
          punkte: treffer.map(([x, z]) => [+x.toFixed(1), +z.toFixed(1)]), obj: (steg(treffer[0][0], treffer[0][1])?.object?.name || '') });
      }
    }
  });
  window.__anlegen = out;
  return true;
}

(async () => {
  const { s, url } = await serve();
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const geraete = { pc: { viewport: { width: 1440, height: 900 } }, handy: { ...devices['Pixel 7'] } };
  let summe = 0;
  const alle = [];
  for (const gf of GELAENDE) for (const st of STUFEN) {
    const ctx = await browser.newContext({ ...geraete[GERAET], deviceScaleFactor: 1, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const log = [];
    page.on('pageerror', (e) => log.push(e.message));
    const q = [`stufe=${st}`, gf ? `gelaende=${gf}` : '', SEED ? `seed=${SEED}` : '', REVIER ? `revier=${REVIER}` : ''].filter(Boolean).join('&');
    await page.goto(`${url}?${q}`);
    await page.waitForFunction(() => window.hafenmeister?.sim && window.hafenmeister?.boatAnim && window.hafenmeister?.stege, null, { timeout: 60000 });
    await page.waitForTimeout(2000);
    await page.evaluate(pruefer);
    await page.evaluate((v) => { const G = window.hafenmeister; G.speed = v; G.paused = false; }, TEMPO);
    const t0 = Date.now();
    let n = 0;
    while (Date.now() - t0 < SEKUNDEN * 1000) {
      await page.waitForTimeout(1500);
      await page.evaluate((n) => {
        const G = window.hafenmeister;
        const P = (window.__getestet ||= new Set());
        for (const w of G.sim.waitingBoats?.() ?? []) {
          // jeden Platz einmal anfahren lassen: erst Plätze, die noch keiner angefahren hat
          const frei = G.sim.fittingBerths?.(w.id) ?? [];
          const neu = frei.map((b) => b.id ?? b).find((id) => !P.has(id));
          if (neu != null) { const r = G.sim.assign(w.id, neu); if (r?.ok) P.add(neu); }
          else if ((n + w.id) % 3 === 0) G.sim.autoEnter?.(w.id);
        }
        G.sim.collectAll?.(true);
      }, n++);
    }
    const r = await page.evaluate(() => ({ ...window.__anlegen, getestet: [...(window.__getestet ?? [])] }));
    summe += r.n;
    const zeile = { gelaende: gf, stufe: st, revier: REVIER || 'ostsee', proben: r.proben, plaetzeAngefahren: r.getestet.length, beruehrt: r.n, seitenfehler: log.length };
    console.log(JSON.stringify(zeile));
    console.log('   ', JSON.stringify(Object.entries(r.arten).sort((a, b) => b[1] - a[1])));
    for (const b of r.beispiele.slice(0, Number(process.env.BEISPIELE ?? 8))) console.log('   ', JSON.stringify(b));
    for (const l of log.slice(0, 3)) console.log('    Seitenfehler:', l);
    alle.push({ ...zeile, beispiele: r.beispiele, arten: r.arten });
    if (BILDER && r.beispiele.length) {
      const b = r.beispiele[0];
      await page.evaluate(({ x, z }) => { const G = window.hafenmeister; G.speed = 0; G.camera?.flyTo?.(x, z, 40); }, b);
      await page.waitForTimeout(2000);
      fs.mkdirSync(BILDER, { recursive: true });
      await page.screenshot({ path: path.join(BILDER, `anlegen-${REVIER || 'ostsee'}-g${gf ?? 0}-s${st}-${GERAET}.png`) });
    }
    await ctx.close();
  }
  if (BILDER) fs.mkdirSync(BILDER, { recursive: true });
  if (BILDER) fs.writeFileSync(path.join(BILDER, `anlegen-${GERAET}.json`), JSON.stringify(alle, null, 1));
  await browser.close();
  s.close();
  console.log(summe ? `Anlegen: ${summe} Berührungen.` : 'Anlegen: keine Berührungen.');
  process.exit(summe ? 1 : 0);
})();
