// Kartenprüfung (Prüfwelle 29.11.2026): je Küste, Revier, Stufe und Gerät ein Bild der Startansicht und
// eins der ganzen Küste von oben, dazu Name der Stufe, Name des nächsten Ausbaus und Art des Engpasses.
// Server vorher: bash tools/build-pages.sh && (cd tests && node server.mjs 4180)
// Aufruf: node tools/zusammenspiel/karten-bilder.cjs <ordner> [--kuesten 13-15] [--stufen 1-7] [--seeds 1]
//         [--reviere ostsee,nordsee] [--geraete handy,pc] [--ansichten start,weit]
const { browser, open } = require('../verdeckung/helfer.cjs');
const fs = require('fs');
const path = require('path');
const argv = process.argv.slice(2);
const OUT = argv[0] && !argv[0].startsWith('--') ? argv[0] : 'karten-bilder';
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const liste = (s) => s.split(',').flatMap((t) => { const [a, b] = t.split('-').map(Number); return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a]; });
const KUESTEN = liste(opt('kuesten', '13-15'));
const STUFEN = liste(opt('stufen', '1-7'));
const SEEDS = liste(opt('seeds', '1'));
const REVIERE = opt('reviere', 'ostsee,nordsee').split(',');
const GERAETE = opt('geraete', 'handy,pc').split(',');
const ANSICHTEN = opt('ansichten', 'start,weit').split(',');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await browser();
  const daten = [];
  for (const k of KUESTEN) for (const seed of SEEDS) for (const rev of REVIERE) for (const st of STUFEN) for (const ger of GERAETE) {
    const q = `?gelaende=${k}&seed=${seed}&stufe=${st}${rev === 'nordsee' ? '&revier=nordsee' : ''}`;
    let o;
    try { o = await open(b, ger, q, 1); } catch (e) { process.stderr.write(`${q} ${ger}: ${e.message}\n`); continue; }
    const { page, log } = o;
    await page.evaluate(() => { window.hafenmeister.speed = 0; });
    await page.addStyleTag({ content: '#dauer-hinweis,.hm-einstieg,#einstieg{display:none!important}' });
    const info = await page.evaluate(async () => {
      const G = window.hafenmeister;
      const kn = await import('./js/data/kuestennamen.js');
      const eco = await import('./js/data/economy.js');
      const n = G.sim?.state?.stage ?? G.state?.stufe;
      const s = (eco.ECONOMY.stufen || []).find((x) => x.stufe === n);
      return { stufe: n, stufenName: kn.stufenName(n), ausbau: s ? kn.ausbauName(s) : null, engpass: kn.engpassArt(), revier: kn.aktuellesRevier(), form: G.gelaende?.nr ?? null };
    }).catch((e) => ({ fehler: e.message }));
    const name = `k${k}-s${seed}-${rev}-st${st}-${ger}`;
    for (const a of ANSICHTEN) {
      if (a === 'weit') {
        // ganze Küste von oben: Zoomgrenze kurz anheben, fast senkrecht
        await page.evaluate(() => {
          const cam = window.hafenmeister.camera;
          cam.maxWidth = Math.max(cam.maxWidth, 900);
          cam.setPitch(84, { sofort: true });
          cam.flyTo(cam.target.x, cam.target.z - 60, 900);
        });
        await page.waitForTimeout(2500);
      } else await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(OUT, `${name}-${a}.jpg`), type: 'jpeg', quality: 78 });
    }
    daten.push({ kueste: k, seed, revier: rev, stufe: st, geraet: ger, ...info, fehler: log.slice(0, 5) });
    process.stderr.write(`${name} ${JSON.stringify(info)} ${log.length ? log.length + ' Fehler' : ''}\n`);
    await o.ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'daten.json'), JSON.stringify(daten, null, 1));
  await b.close();
})();
