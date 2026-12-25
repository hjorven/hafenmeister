// Sammelzeichnen fester Teile an Land (P68 Teil 2, web/js/render/sammler.js, docs/leistung-gebaeude.md).
// Geprüft: Stufe 6 braucht viel weniger Zeichenaufrufe bei gleichem Bild; Gebäude bleiben antippbar;
// ein Modellwechsel beim Aufstieg, ein Anstrich und ein Farbwechsel (Nacht) wirken im selben Bild;
// ?sammeln=aus schaltet alles ab.
import { test, expect } from '../helpers.mjs';

const warte = (page, ms) => page.waitForTimeout(ms);

async function laden(page, query) {
  await page.goto(query);
  await page.waitForFunction(() => window.hafenmeister?.sammler && window.hafenmeister?.buildings && window.hafenmeister?.sim?.state && window.hafenmeister.time > 0.1, null, { timeout: 40_000 });
}

// Wasser, Wetter, Möwen und Zeit anhalten, damit zwei Bilder vergleichbar sind. Wetter, Wind und Pegel
// laufen auch in der Pause nach echter Uhr weiter (Regen setzt ein, Schaum am Strand wandert): darum alle
// Zahlen- und Vektor-Uniforms auf ihrem Stand festhalten und den Wetterschleier ausblenden.
async function anhalten(page) {
  await page.evaluate(() => {
    const g = window.hafenmeister;
    g.setPaused(true);
    g.camera.reset();
    const fest = (v) => ({ get value() { return typeof v === 'number' ? v : v.clone(); }, set value(x) { void x; } });
    g.scene.traverse((o) => {
      const u = o.material?.uniforms;
      if (!u) return;
      for (const k of Object.keys(u)) {
        const v = k === 'uZeit' ? 100 : u[k]?.value;
        if (typeof v === 'number' || v?.isVector2 || v?.isVector3 || v?.isVector4 || v?.isColor) u[k] = fest(v);
      }
    });
    for (const name of ['moewen', 'wetter-effekte', 'wetter-feuerwerk']) {
      const m = g.scene.getObjectByName(name);
      if (m) Object.defineProperty(m, 'visible', { get: () => false, set: () => {}, configurable: true });
    }
  });
}

// Bildpunkte des Spielbilds (ohne Oberfläche) im Browser unter window.__bilder[name] merken. Die Liste
// selbst bleibt im Browser: 1440 x 900 x 4 Zahlen hin und her brauchten auf langsamen Läufern Minuten.
async function bild(page, name) {
  return page.evaluate((name) => {
    const g = window.hafenmeister, ren = g.renderer, gl = ren.getContext();
    ren.render(g.scene, g.camera.camera);
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    (window.__bilder ??= {})[name] = { w, h, px };
    return { w, h };
  }, name);
}

// Anteil sichtbar anderer Bildpunkte zwischen zwei gemerkten Bildern
async function unterschied(page, a, b) {
  return page.evaluate(({ a, b }) => {
    const A = window.__bilder[a], B = window.__bilder[b];
    let anders = 0;
    for (let i = 0; i < A.px.length; i += 4) {
      const d = Math.abs(A.px[i] - B.px[i]) + Math.abs(A.px[i + 1] - B.px[i + 1]) + Math.abs(A.px[i + 2] - B.px[i + 2]);
      if (d > 24) anders++;
    }
    return { anders, anteil: anders / (A.w * A.h) };
  }, { a, b });
}

test.describe('Sammelzeichnen fester Teile', () => {
  test('Stufe 6: weniger als die Hälfte der Aufrufe, gleiches Bild', async ({ page, problems }, testInfo) => {
    test.skip(!['pc', 'handy'].includes(testInfo.project.name), 'Messung auf Handy und PC');
    test.setTimeout(150_000);
    void problems;
    await laden(page, './?stufe=6&services=alle');
    await anhalten(page);
    // Ganzer Hafen im Bild wie vor W2-13 (Startansicht damals rund 600 m breit): In der engeren Startansicht
    // fallen einzeln gezeichnete Teile ausserhalb des Bildes weg, Sammelnetze nur als Ganzes, dann waeren
    // die Dreiecke nicht vergleichbar (gemessen 124.892 ohne, 133.493 mit Sammeln, Aufrufe trotzdem halbiert)
    await page.evaluate(() => { const c = window.hafenmeister.camera; c.viewWidth = 600; c._apply(); });
    await warte(page, 2500);
    const messe = async (an) => {
      await page.evaluate((an) => { window.hafenmeister.sammler.an = an; }, an);
      await warte(page, 2000);
      const r = await page.evaluate(() => {
        const g = window.hafenmeister, ren = g.renderer;
        ren.render(g.scene, g.camera.camera);
        return { tri: ren.info.render.triangles, calls: ren.info.render.calls, stand: g.sammler.stand(), fehler: g.sammler.stimmig() };
      });
      await bild(page, an ? 'an' : 'aus');
      return r;
    };
    const aus = await messe(false);
    const an = await messe(true);
    testInfo.annotations.push({ type: 'Messung', description: JSON.stringify({ aus: { tri: aus.tri, calls: aus.calls }, an: { tri: an.tri, calls: an.calls, stand: an.stand } }) });
    expect(an.fehler).toEqual([]);
    expect(an.stand.gesammelt, 'feste Teile werden gesammelt').toBeGreaterThan(400);
    expect(an.calls, `Zeichenaufrufe ${aus.calls} -> ${an.calls}`).toBeLessThan(aus.calls * 0.5);
    expect(an.tri, `Dreiecke ${aus.tri} -> ${an.tri}`).toBeLessThan(aus.tri * 1.03);
    // Gleiches Bild: höchstens 0,3 % der Bildpunkte sichtbar anders (Kanten bei gleicher Tiefe)
    const { anders, anteil } = await unterschied(page, 'aus', 'an');
    expect(anteil, `${anders} Bildpunkte anders`).toBeLessThan(0.003);
  });

  test('Gesammelte Gebäude bleiben antippbar', async ({ page, problems }, testInfo) => {
    test.skip(testInfo.project.name !== 'pc', 'Regel ohne Bedienung, ein Gerät reicht');
    void problems;
    await laden(page, './?stufe=4');
    await anhalten(page);
    await warte(page, 2000);
    const r = await page.evaluate(() => {
      const g = window.hafenmeister;
      g.renderer.render(g.scene, g.camera.camera);
      const THREE = g.THREE;
      const it = g.buildings.items.find((i) => i.mesh.parent && i.id === 'hafenbuero') ?? g.buildings.items.find((i) => i.mesh.parent && i.p);
      let versteckt = 0, teile = 0;
      it.mesh.traverse((o) => { if (o.isMesh) { teile++; if (o.layers.mask === 1 << 30) versteckt++; } });
      // Mitte des Gebäudes auf dem Bildschirm antippen
      const box = new THREE.Box3().setFromObject(it.mesh);
      const p = box.getCenter(new THREE.Vector3()).project(g.camera.camera);
      const x = (p.x + 1) / 2 * g.camera.screenW, y = (1 - p.y) / 2 * g.camera.screenH;
      const pick = g.pick(x, y, { tolerance: 0 });
      return { id: it.id, teile, versteckt, pick: pick && { type: pick.type, id: pick.id } };
    });
    expect(r.versteckt, `${r.id}: Teile gesammelt`).toBeGreaterThan(0);
    expect(r.pick, `Antippen trifft ${r.id}`).toEqual({ type: 'building', id: r.id });
  });

  test('Aufstieg, Anstrich und Farbwechsel wirken im selben Bild', async ({ page, problems }, testInfo) => {
    test.skip(testInfo.project.name !== 'pc', 'Regel ohne Bedienung, ein Gerät reicht');
    void problems;
    await laden(page, './?stufe=5&services=alle');
    await anhalten(page);
    await warte(page, 2000);
    const rendern = () => page.evaluate(() => { const g = window.hafenmeister; g.renderer.render(g.scene, g.camera.camera); return g.sammler.stimmig(); });
    expect(await rendern()).toEqual([]);

    // Aufstieg: Gebäude wechseln ihr Modell; alte Modelle dürfen nicht im Sammelnetz bleiben
    const alt = await page.evaluate(() => {
      const g = window.hafenmeister;
      const alte = [];
      for (const it of g.buildings.items) if (it.modelle && it.mesh.parent) alte.push(it.modell.m);
      window.__alte = alte;
      g.emit('stufe', 6);
      return alte.length;
    });
    expect(alt).toBeGreaterThan(0);
    expect(await rendern()).toEqual([]);
    const reste = await page.evaluate(() => {
      let n = 0;
      for (const m of window.__alte) if (!m.parent || m.parent.parent === null) m.traverse((o) => { if (o.isMesh && o.layers.mask === 1 << 30) n++; });
      return n;
    });
    expect(reste, 'abgelöste Modelle versteckt').toBe(0);
    await warte(page, 2500);   // wachsen (0,9 s) und wieder ruhig
    expect(await rendern()).toEqual([]);
    expect(await page.evaluate(() => window.hafenmeister.sammler.stand().gesammelt)).toBeGreaterThan(300);

    // Anstrich: Wände bekommen ein anderes Material
    await page.evaluate(() => window.hafenmeister.buildings.anstrich('#ff3355'));
    expect(await rendern()).toEqual([]);
    await warte(page, 1500);
    expect(await rendern()).toEqual([]);
    // Wieder gesammelt wird nach RUHE Sekunden ohne Änderung; wer sich kurz vorher (Aufstieg, Wachsen)
    // schon bewegt hat, wartet doppelt so lange. Auf langsamen Läufern dauert das ein paar Bilder länger.
    await expect.poll(() => page.evaluate(() => {
      const g = window.hafenmeister;
      g.renderer.render(g.scene, g.camera.camera);
      let gesammelt = 0;
      for (const it of g.buildings.items) if (it.mesh.parent) it.mesh.traverse((o) => { if (o.isMesh && o.userData.wandVorher && o.layers.mask === 1 << 30) gesammelt++; });
      return gesammelt;
    }), { message: 'angestrichene Wände wieder gesammelt', timeout: 15_000, intervals: [500] }).toBeGreaterThan(0);
    expect(await rendern()).toEqual([]);

    // Farbwechsel eines Materials (wie Glas in der Nacht): wirkt sofort und gilt ab dann als wechselnd
    const vorher = await page.evaluate(() => window.hafenmeister.sammler.stand().wechselnd);
    const farbe = await page.evaluate(() => {
      const g = window.hafenmeister;
      let ziel = null;
      const eigene = new Set(g.scene.getObjectByName('sammler').children.map((n) => n.material));
      g.scene.getObjectByName('gebaeude').traverse((o) => { if (!ziel && o.isMesh && o.layers.mask === 1 << 30 && !eigene.has(o.material)) ziel = o; });
      ziel.material.color.set('#00ff00');
      window.__ziel = ziel;
      g.renderer.render(g.scene, g.camera.camera);
      // Im selben Bild: entweder wieder einzeln oder schon in einem Netz mit dem echten (grünen) Material
      const netz = g.scene.getObjectByName('sammler').children.find((n) => n.material === ziel.material);
      return { einzeln: (ziel.layers.mask & 1) === 1, eigenesNetz: !!netz };
    });
    expect(farbe.einzeln || farbe.eigenesNetz, 'neue Farbe sofort zu sehen').toBe(true);
    await warte(page, 1500);
    expect(await rendern()).toEqual([]);
    const danach = await page.evaluate(() => {
      const g = window.hafenmeister;
      const z = window.__ziel;
      const netz = g.scene.getObjectByName('sammler').children.find((n) => n.material === z.material);
      return { maske: z.layers.mask, wechselnd: g.sammler.stand().wechselnd, eigenesNetz: !!netz };
    });
    expect(danach.maske).toBe(1 << 30);
    expect(danach.wechselnd).toBeGreaterThan(vorher);
    expect(danach.eigenesNetz, 'Netz mit dem echten Material').toBe(true);
  });

  test('?sammeln=aus zeichnet alles einzeln', async ({ page, problems }, testInfo) => {
    test.skip(testInfo.project.name !== 'pc', 'Regel ohne Bedienung, ein Gerät reicht');
    void problems;
    await laden(page, './?stufe=3&sammeln=aus');
    await warte(page, 2000);
    const s = await page.evaluate(() => window.hafenmeister.sammler.stand());
    expect(s.gesammelt).toBe(0);
    expect(s.aufrufe).toBe(0);
  });
});
