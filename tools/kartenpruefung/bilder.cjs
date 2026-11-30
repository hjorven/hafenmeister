// Kartenprüfung: Bilder je Küste, Seed, Revier, Stufe und Gerät (Startansicht und Draufsicht).
// Server vorher: bash tools/build-pages.sh && (cd tests && node server.mjs 4180)
// Aufruf: node tools/kartenpruefung/bilder.cjs <ordner> --kuesten 7,8,9 --seeds 1,2,3 --stufen 1-7 --reviere ostsee,nordsee --geraete pc,handy [--parallel 3]
const { browser, open } = require('../verdeckung/helfer.cjs');
const fs = require('fs');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const liste = (s) => s.split(',').flatMap((t) => { const [a, b] = t.split('-').map(Number); return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [isNaN(a) ? t : a]; });
const OUT = process.argv[2];
const K = liste(arg('kuesten', '7,8,9')), S = liste(arg('seeds', '1,2,3')), ST = liste(arg('stufen', '1-7'));
const R = arg('reviere', 'ostsee,nordsee').split(','), G = arg('geraete', 'pc,handy').split(',');
const PAR = Number(arg('parallel', 3));
const jobs = [];
for (const k of K) for (const s of S) for (const r of R) for (const st of ST) for (const g of G) jobs.push({ k, s, r, st, g });
(async () => {
  const b = await browser();
  const zeilen = [];
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const j = jobs[next++];
      const dir = `${OUT}/kueste-${j.k}`; fs.mkdirSync(dir, { recursive: true });
      const name = `${dir}/s${j.s}-${j.r}-stufe${j.st}-${j.g}`;
      let o;
      try {
        o = await open(b, j.g, `?gelaende=${j.k}&seed=${j.s}&revier=${j.r}&stufe=${j.st}`, 1);
        await o.page.addStyleTag({ content: '#dauer-hinweis{display:none!important}' });
        await o.page.waitForTimeout(5000);
        await o.page.screenshot({ path: `${name}-start.png` });
        const info = await o.page.evaluate(() => {
          const g = window.hafenmeister;
          const st = g.state ?? {};
          return { stufe: st.stage, region: st.region, hud: document.getElementById('stage')?.innerText?.replace(/\s+/g, ' ').slice(0, 80), boote: Object.keys(st.boats ?? {}).length };
        });
        if (j.g === 'pc') {
          for (const [art, p, w] of [['hafen', 72, 480], ['karte', 80, 800]]) {
            await o.page.evaluate(([p, w]) => { const c = window.hafenmeister.camera; c.setPitch(p, { sofort: true }); c.flyTo(c.target.x, c.target.z, w); }, [p, w]);
            await o.page.waitForTimeout(2500);
            await o.page.screenshot({ path: `${name}-${art}.png` });
          }
        }
        zeilen.push({ ...j, ...info, fehler: o.log.slice(0, 3) });
        process.stderr.write(`${name} ${JSON.stringify(info)} ${o.log.length ? o.log[0] : ''}\n`);
      } catch (e) { zeilen.push({ ...j, abbruch: String(e).slice(0, 200) }); process.stderr.write(`${name} ABBRUCH ${e}\n`); }
      if (o) await o.ctx.close();
    }
  }
  await Promise.all(Array.from({ length: PAR }, worker));
  fs.writeFileSync(`${OUT}/info-${K.join('-')}.json`, JSON.stringify(zeilen, null, 1));
  await b.close();
})();
