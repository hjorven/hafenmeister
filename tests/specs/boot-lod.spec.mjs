// Detailstufen und Sammelzeichnen für Boote (P68, web/js/render/boot-lod.js, docs/leistung-boote.md).
// Geprüft: ein voller Hafen der Stufe 6 braucht deutlich weniger Zeichenaufrufe und Dreiecke für die
// Boote; gesammelte Boote schaukeln im Shader genau wie in boat-anim.js; ein gesammeltes Boot wacht
// beim Ablegen sofort auf; ferne Boote lassen sich antippen; eine Zustandsänderung wird neu gebacken;
// die Pixel-Fassung (orthografisch) bekommt immer die echten Modelle.
import { test, expect } from '../helpers.mjs';

// Alle freien Liegeplätze der Stufe mit festgemachten Booten füllen (nur Bild, ohne Spielregeln)
async function hafenFuellen(page) {
  return page.evaluate(async () => {
    const g = window.hafenmeister;
    const H = await import(new URL('js/data/harbor.js', location.href).href);
    const st = g.sim?.state?.stage ?? g.state?.stage;
    const belegt = new Set(g.boatAnim.boats.map((a) => a.berth?.id).filter(Boolean));
    let n = 0, i = 0;
    for (const p of H.plaetzeInStufe(st)) {
      if (belegt.has(p.id) || ['P01', 'MA01', 'MA02', 'SK01', 'K01'].includes(p.id) || (p.art ?? 'box') === 'buoy') continue;
      const b = g.boatView.platzBerth(p.id);
      if (!b) continue;
      const len = b.length;
      const size = len < 7 ? 's' : len < 10.5 ? 'm' : len < 16 ? 'l' : 'xl';
      const types = g.boatTypes[size];
      const passend = types.MODELS.filter((m) => (m.length ?? 0) <= len * 0.98 && (m.length ?? 0) >= len * 0.55);
      const liste = passend.length ? passend : types.MODELS;
      const model = liste[i++ % liste.length];
      const id = `fuell-${p.id}`;
      const group = types.buildBoat(model, { palette: i % 4, id });
      group.userData.pick = { type: 'boat', id };
      const anim = g.boatAnim.add(group, { id, animate: types.animateBoat, setSails: types.setSails, sails: false });
      anim.moorAt(b);
      n++;
    }
    return n;
  });
}

const warte = (page, ms) => page.waitForTimeout(ms);

test.describe('Detailstufen der Boote', () => {
  test('Voller Hafen Stufe 6: weniger Zeichenaufrufe und Dreiecke für die Boote', async ({ page, problems }, testInfo) => {
    test.skip(!['pc', 'handy'].includes(testInfo.project.name), 'Messung auf Handy und PC');
    test.setTimeout(150_000);
    void problems;
    await page.goto('./?stufe=6&services=alle');
    await page.waitForFunction(() => window.hafenmeister?.bootLod && window.hafenmeister?.boatView && window.hafenmeister?.sim?.state && window.hafenmeister.time > 0.1, null, { timeout: 40_000 });
    const n = await hafenFuellen(page);
    expect(n, 'Plätze gefüllt').toBeGreaterThan(40);
    await page.evaluate(() => { const g = window.hafenmeister; g.setPaused(true); g.camera.reset(); });
    await warte(page, 1500);
    const messe = async (an) => {
      await page.evaluate((an) => { window.hafenmeister.bootLod.an = an; window.__alt = -1; window.__ruhig = 0; }, an);
      await warte(page, 800);
      // Backen hat ein Zeitbudget je Durchgang (W2-06): warten, bis sich die Zahl der gesammelten Boote nicht mehr ändert
      // Drei Sekunden ohne Änderung: unter Last (zwei Tests parallel in CI) backt ein Durchgang auch einmal eine
      // Sekunde lang nichts, ohne dass das Sammeln fertig ist
      if (an) await page.waitForFunction(() => { const n = window.hafenmeister.bootLod.stand().gesammelt; window.__ruhig = n === window.__alt ? (window.__ruhig || 0) + 1 : 0; window.__alt = n; return window.__ruhig >= 3; }, null, { timeout: 60_000, polling: 1000 });
      return page.evaluate(() => {
        const g = window.hafenmeister, ren = g.renderer;
        ren.render(g.scene, g.camera.camera);
        const tri = ren.info.render.triangles, calls = ren.info.render.calls;
        const weg = [];
        for (const a of g.boatAnim.boats) if (a.model.visible) { a.model.visible = false; weg.push(a.model); }
        for (const o of g.scene.children) if (o.name.startsWith('boot-lod') && o.visible) { o.visible = false; weg.push(o); }
        const br = g.scene.getObjectByName('boat-anim');
        if (br?.visible) { br.visible = false; weg.push(br); }
        ren.render(g.scene, g.camera.camera);
        const ohneTri = ren.info.render.triangles, ohneCalls = ren.info.render.calls;
        for (const o of weg) o.visible = true;
        return { bootTri: tri - ohneTri, bootCalls: calls - ohneCalls, stand: g.bootLod.stand() };
      });
    };
    const voll = await messe(false);
    const lod = await messe(true);
    testInfo.annotations.push({ type: 'Messung', description: JSON.stringify({ voll, lod }) });
    expect(lod.stand.gesammelt, 'liegende Boote werden gesammelt').toBeGreaterThan(30);
    expect(lod.bootCalls, `Zeichenaufrufe der Boote ${voll.bootCalls} -> ${lod.bootCalls}`).toBeLessThan(voll.bootCalls * 0.5);
    // Am Handy sind fast alle Boote der Startansicht fern (Block), am PC meist mittel (volles Netz, ein Aufruf)
    const anteil = testInfo.project.name === 'handy' ? 0.5 : 1;
    expect(lod.bootTri, `Dreiecke der Boote ${voll.bootTri} -> ${lod.bootTri}`).toBeLessThanOrEqual(voll.bootTri * anteil);
  });

  test('Gesammelte Boote schaukeln im Shader wie in boat-anim.js', async ({ page, problems }, testInfo) => {
    test.skip(testInfo.project.name !== 'pc', 'Regel ohne Bedienung, ein Gerät reicht');
    void problems;
    await page.goto('./?stufe=4');
    await page.waitForFunction(() => window.hafenmeister?.bootLod && window.hafenmeister?.boatView && window.hafenmeister?.sim?.state && window.hafenmeister.time > 0.1, null, { timeout: 30_000 });
    await hafenFuellen(page);
    await page.evaluate(() => { const S = window.hafenmeister.bootLod.SCHWELLEN; S.fern = 0; S.mittel = 1e9; });
    await warte(page, 1200);
    const r = await page.evaluate(() => {
      const g = window.hafenmeister, THREE = g.THREE;
      g.setPaused(true);
      const boote = g.boatAnim.boats.filter((a) => g.bootLod.gesammelt(a)).slice(0, 12);
      const fehler = [];
      // GLSL hmSchaukeln, Zeile für Zeile in JavaScript
      const schaukeln = (d, p) => {
        const w = d.winkel[Math.round(d.iLage[3])];
        const a = d.see * d.iAmp[3];
        const heave = d.iAmp[0] * a * (Math.sin(w[0] + d.iPh[0]) * 0.7 + Math.sin(w[1] + d.iPh[3]) * 0.3);
        const roll = d.iAmp[1] * a * Math.sin(w[2] + d.iPh[1]);
        const pitch = d.iAmp[2] * a * Math.sin(w[3] + d.iPh[2]);
        const sx = Math.sin(d.sway + d.iPh[0]) * 0.06 * d.iAmp[3];
        let [x, y, z] = p;
        [y, z] = [Math.cos(roll) * y - Math.sin(roll) * z, Math.sin(roll) * y + Math.cos(roll) * z];
        [x, y] = [Math.cos(pitch) * x - Math.sin(pitch) * y, Math.sin(pitch) * x + Math.cos(pitch) * y];
        const ch = Math.cos(d.iLage[2]), sh = Math.sin(d.iLage[2]);
        [x, z] = [ch * x + sh * z, -sh * x + ch * z];
        return [x + d.iLage[0] + ch * sx, y + heave + d.pegel, z + d.iLage[1] - sh * sx];
      };
      for (const T of [123.4, 4567.8, 98765.4]) {
        g.time = T;
        const daten = boote.map((a) => g.bootLod.pruefDaten(a));
        for (let k = 0; k < boote.length; k++) {
          const a = boote[k], d = daten[k];
          if (!d) { fehler.push(`${a.id} nicht gesammelt`); continue; }
          // Zum Vergleich rechnet boat-anim.js dieselbe Lage (kurz geweckt, ohne Zeit vergehen zu lassen)
          a.lodRuht = false;
          a.update(0, T);
          a.model.updateMatrixWorld(true);
          for (const p of [[3, 1.5, 0.8], [-2, 0.2, -1], [0, 6, 0]]) {
            const soll = new THREE.Vector3(...p).applyMatrix4(a.model.matrixWorld);
            const ist = schaukeln(d, p);
            const abw = Math.hypot(soll.x - ist[0], soll.y - ist[1], soll.z - ist[2]);
            if (abw > 0.002) fehler.push(`${a.id} T=${T}: ${abw.toFixed(4)} m`);
          }
          a.lodRuht = true;
        }
      }
      return { n: boote.length, fehler };
    });
    expect(r.n, 'gesammelte Boote').toBeGreaterThan(5);
    expect(r.fehler).toEqual([]);
  });

  test('Ablegen weckt ein gesammeltes Boot, Antippen trifft ferne Boote, Änderungen werden neu gebacken', async ({ page, problems }, testInfo) => {
    test.skip(testInfo.project.name !== 'pc', 'Regel ohne Bedienung, ein Gerät reicht');
    test.setTimeout(120_000);
    void problems;
    await page.goto('./?stufe=4');
    await page.waitForFunction(() => window.hafenmeister?.bootLod && window.hafenmeister?.boatView && window.hafenmeister?.sim?.state && window.hafenmeister.time > 0.1, null, { timeout: 30_000 });
    await hafenFuellen(page);
    await page.evaluate(() => { const g = window.hafenmeister; g.camera.reset(); });
    await warte(page, 1500);

    // 1. Antippen: ein ferner gesammelter Boot an seiner Bildschirmstelle
    const tipp = await page.evaluate(() => {
      const g = window.hafenmeister, cam = g.camera.camera, v = new g.THREE.Vector3();
      const kandidaten = g.boatAnim.boats.filter((a) => g.bootLod.gesammelt(a) && String(a.id).startsWith('fuell-'));
      let geprueft = 0, treffer = 0; const fehlTipps = [];
      for (const a of kandidaten.slice(0, 15)) {
        v.set(a.x, 0.6, a.z).project(cam);
        if (Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.9) continue;
        const x = (v.x + 1) / 2 * g.camera.screenW, y = (1 - v.y) / 2 * g.camera.screenH;
        const p = g.pick(x, y, { types: ['boat'] });
        geprueft++;
        // Ein anderes Boot davor (näher an der Kamera) darf den Tipp abfangen
        const vor = p && p.type === 'boat' && p.id !== a.id && g.boatAnim.boats.find((b) => b.id === p.id);
        const naeher = vor && Math.hypot(vor.x - cam.position.x, vor.z - cam.position.z) < Math.hypot(a.x - cam.position.x, a.z - cam.position.z);
        if (p?.id === a.id || naeher) treffer++;
        else {
          const w = a.model.getWorldPosition(new g.THREE.Vector3());
          const k = a.model.getObjectByName('lod-treffer');
          let shown = true; for (let o = a.model; o; o = o.parent) if (!o.visible) shown = false;
          fehlTipps.push(`${a.id} -> ${p ? p.type + ' ' + p.id : 'nichts'} [pick ${!!a.model.userData.pick} welt ${w.x.toFixed(1)},${w.z.toFixed(1)} a ${a.x.toFixed(1)},${a.z.toFixed(1)} kasten ${k ? k.layers.mask : '-'} shown ${shown} skala ${a.model.scale.x.toFixed(2)} zustand ${a.state ?? a.phase ?? '?'}]`);
        }
      }
      return { geprueft, treffer, fehlTipps, stand: g.bootLod.stand() };
    });
    expect(tipp.geprueft, `gesammelte Boote im Bild (${JSON.stringify(tipp.stand)})`).toBeGreaterThan(3);
    expect(tipp.treffer, `jedes gesammelte Boot lässt sich antippen: ${tipp.fehlTipps.join(', ')}`).toBe(tipp.geprueft);

    // 2. Zustand ändert sich (ein Teil wird unsichtbar): wird kurz darauf neu gebacken
    const vorher = await page.evaluate(() => {
      const g = window.hafenmeister;
      const a = g.boatAnim.boats.find((b) => g.bootLod.gesammelt(b) && String(b.id).startsWith('fuell-') && g.bootLod.pruefDaten(b).teile > 2);
      window.__lodBoot = a;
      const d = g.bootLod.pruefDaten(a);
      let teil = null;
      // Ein Teil, das wirklich zu sehen ist: auch alle Eltern sichtbar (Segelboote haben z. B. versteckte gesetzte Segel)
      const sichtbar = (o) => { for (let p = o; p && p !== a.model; p = p.parent) if (!p.visible) return false; return true; };
      a.model.traverse((o) => { if (!teil && o.isMesh && sichtbar(o) && o.name !== 'lod-treffer' && o.material?.isMeshLambertMaterial) teil = o; });
      teil.visible = false;
      return d.teile;
    });
    await page.waitForFunction((vorher) => {
      const g = window.hafenmeister, d = g.bootLod.pruefDaten(window.__lodBoot);
      return d && d.teile === vorher - 1;
    }, vorher, { timeout: 10_000 });

    // 3. Ablegen: sofort nicht mehr gesammelt (echtes Modell oder in der Ferne das Fahrbild)
    const wach = await page.evaluate(async () => {
      const g = window.hafenmeister, a = window.__lodBoot;
      a.undock([{ x: a.x + Math.cos(a.heading) * -20, z: a.z + Math.sin(a.heading) * 20 }]);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const cam = g.camera.camera;
      let aus = 0;
      a.model.traverse((o) => { if ((o.isMesh || o.isLine) && o.name !== 'lod-treffer' && !o.layers.test(cam.layers)) aus++; });
      // In der Ferne zeigt ein fahrendes Boot sein Fahrbild (gebackene Teile versteckt), sonst alle Teile
      const fahrbild = a.model.children.some((k) => k.userData.lodFahrbild);
      return { gesammelt: g.bootLod.gesammelt(a), ruht: !!a.lodRuht, sichtbar: fahrbild || aus === 0, lineAus: !a.lineObj.layers.test(cam.layers) };
    });
    expect(wach).toEqual({ gesammelt: false, ruht: false, sichtbar: true, lineAus: false });

    // 4. Pixel-Fassung (orthografisch): alle Boote echte Modelle
    const ortho = await page.evaluate(async () => {
      const g = window.hafenmeister;
      g.camera.setProjektion('ortho');
      // Langsame Rechner (CI): auf einige Bilder warten statt einer festen Zeit
      const zaehle = () => g.boatAnim.boats.filter((a) => g.bootLod.gesammelt(a)).length;
      let n = zaehle();
      for (let i = 0; i < 80 && n > 0; i++) { await new Promise((r) => setTimeout(r, 100)); n = zaehle(); }
      g.camera.setProjektion('perspektive');
      return n;
    });
    expect(ortho, 'orthografisch nichts gesammelt').toBe(0);
  });

  test('Fahrende Boote in der Ferne: ein Netz je Art, antippbar, nah wieder echtes Modell', async ({ page, problems }, testInfo) => {
    test.skip(testInfo.project.name !== 'pc', 'Regel ohne Bedienung, ein Gerät reicht');
    test.setTimeout(120_000);
    void problems;
    await page.goto('./?stufe=6&services=alle&testtempo=150');
    // Erst die Startansicht festlegen, dann auf genug fahrende Boote warten: ein späteres camera.reset()
    // holt Boote näher heran, die dann zu Recht wieder ihr echtes Modell zeigen
    await page.waitForFunction(() => window.hafenmeister?.bootLod && window.hafenmeister.camera, null, { timeout: 40_000 });
    await page.evaluate(() => window.hafenmeister.camera.reset());
    // Im selben Augenblick anhalten, sonst laufen die Boote bei Testtempo 150 schon in ihre Boxen
    await page.waitForFunction(() => {
      const g = window.hafenmeister;
      // mindestens zwei Boote mit Fahrbild im Bild (viele fahren noch weit draußen auf See)
      const v = new g.THREE.Vector3();
      const imBild = g.boatAnim.boats.filter((a) => a.model.children.some((k) => k.userData.lodFahrbild)
        && (v.set(a.x, 0.6, a.z).project(g.camera.camera), Math.abs(v.x) < 0.9 && Math.abs(v.y) < 0.9)).length;
      if (imBild < 2) return false;
      g.setPaused(true);
      return true;
    }, null, { timeout: 90_000, polling: 250 });
    await warte(page, 300);
    const r = await page.evaluate(() => {
      const g = window.hafenmeister, cam = g.camera.camera, v = new g.THREE.Vector3();
      const fahrend = g.boatAnim.boats.filter((a) => a.model.children.some((k) => k.userData.lodFahrbild));
      let geprueft = 0, treffer = 0, fehler = [], ziel = null; const fehlTipps = [];
      for (const a of fahrend) {
        // Jedes sichtbare Teil ist entweder im Fahrbild (versteckt) oder nicht backbar (Heckwelle)
        let bild = 0, offen = 0;
        a.model.traverse((o) => {
          if (o.userData.lodFahrbild) { bild++; return; }
          if ((o.isMesh || o.isLine) && o.layers.mask & 1 && o.name !== 'lod-treffer') {
            const m = o.material;
            let sichtbar = true; for (let p = o; p && p !== a.model; p = p.parent) if (!p.visible) sichtbar = false;
            if (sichtbar && m && !m.transparent && !Array.isArray(m)) offen++;
          }
        });
        if (bild > 3 || offen > 0) fehler.push(`${a.id}: ${bild} Netze, ${offen} Teile doppelt`);
        const kasten = a.model.getObjectByName('lod-treffer');
        if (a.model.userData.pick && (!kasten || !(kasten.layers.mask & 1))) fehler.push(`${a.id}: kein Treffkasten`);
        v.set(a.x, 0.6, a.z).project(cam);
        if (Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.9) continue;
        // Ziel für die Nahprüfung: ein Boot im Bild (weit draußen auf See kommt die Kamera nicht hin)
        ziel ??= a;
        // Vorbeifahrende Boote ohne Ziel im Hafen sind auch mit echtem Modell nicht antippbar
        if (geprueft >= 8 || !a.model.userData.pick) continue;
        const x = (v.x + 1) / 2 * g.camera.screenW, y = (1 - v.y) / 2 * g.camera.screenH;
        const p = g.pick(x, y, { types: ['boat'] });
        geprueft++;
        // Ein anderes Boot davor (näher an der Kamera) darf den Tipp abfangen
        const vor = p && p.type === 'boat' && p.id !== a.id && g.boatAnim.boats.find((b) => b.id === p.id);
        const naeher = vor && Math.hypot(vor.x - cam.position.x, vor.z - cam.position.z) < Math.hypot(a.x - cam.position.x, a.z - cam.position.z);
        if (p?.id === a.id || naeher) treffer++;
        else {
          const w = a.model.getWorldPosition(new g.THREE.Vector3());
          const k = a.model.getObjectByName('lod-treffer');
          let shown = true; for (let o = a.model; o; o = o.parent) if (!o.visible) shown = false;
          fehlTipps.push(`${a.id} -> ${p ? p.type + ' ' + p.id : 'nichts'} [pick ${!!a.model.userData.pick} welt ${w.x.toFixed(1)},${w.z.toFixed(1)} a ${a.x.toFixed(1)},${a.z.toFixed(1)} kasten ${k ? k.layers.mask : '-'} shown ${shown} skala ${a.model.scale.x.toFixed(2)} zustand ${a.state ?? a.phase ?? '?'}]`);
        }
      }
      return { n: fahrend.length, geprueft, treffer, fehler, fehlTipps, ziel: ziel && { x: ziel.x, z: ziel.z, id: ziel.id } };
    });
    expect(r.n, 'fahrende Boote mit Fahrbild').toBeGreaterThanOrEqual(2);
    expect(r.fehler).toEqual([]);
    expect(r.treffer, `antippbar (${r.geprueft} geprüft): ${r.fehlTipps.join(', ')}`).toBe(r.geprueft);
    // Ganz nah: wieder das echte Modell, alle Teile auf der normalen Ebene
    expect(r.ziel, 'ein fahrendes Boot im Bild').toBeTruthy();
    await page.evaluate((z) => window.hafenmeister.camera.flyTo(z.x, z.z, 12), r.ziel);
    await page.waitForFunction((id) => {
      const g = window.hafenmeister, a = g.boatAnim.boats.find((b) => b.id === id);
      if (!a) return true;
      if (a.model.children.some((k) => k.userData.lodFahrbild)) return false;
      let versteckt = 0; a.model.traverse((o) => { if ((o.isMesh || o.isLine) && o.name !== 'lod-treffer' && !(o.layers.mask & 1)) versteckt++; });
      return versteckt === 0;
    }, r.ziel.id, { timeout: 10_000 }).catch(async (e) => {
      const d = await page.evaluate((id) => {
        const g = window.hafenmeister, a = g.boatAnim.boats.find((b) => b.id === id), c = g.camera.camera.position;
        const vers = []; a.model.traverse((o) => { if ((o.isMesh || o.isLine) && o.name !== 'lod-treffer' && !(o.layers.mask & 1)) vers.push(`${o.name || o.type}:${o.layers.mask}`); });
        return { fahrbild: a.model.children.filter((k) => k.userData.lodFahrbild).length, vers: vers.slice(0, 8), n: vers.length, cam: [c.x, c.y, c.z].map((x) => x.toFixed(1)), boot: [a.x.toFixed(1), a.z.toFixed(1)], parent: !!a.model.parent, sichtbar: a.model.visible, versteckt: a.versteckt, zustand: a.state, lod: g.bootLod.stand() };
      }, r.ziel.id);
      throw new Error(`${e.message}\n${JSON.stringify(d)}`);
    });
  });
});
