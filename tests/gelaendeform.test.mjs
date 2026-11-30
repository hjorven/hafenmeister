// Grundform des Geländes: Engpass (Seegatt, Durchstich), Fahrwasser, feste Punkte, Haken für andere Module.
// docs/landschaft.md, Abschnitt "Engpass und feste Punkte".
import test from 'node:test';
import assert from 'node:assert/strict';
import { punkt, warteplaetze, warteplatzTiefe, pricken, molen, PLAN_M, seeAbstandM } from '../web/js/render/landschaft/gelaende.js';
import { festePunkte, festePunkteWelt, karteRaster, engpassBreiteM, art, ART } from '../web/js/render/landschaft/karte.js';
import { REGIONEN } from '../web/js/render/landschaft/regionen.js';
import { anlagenFlaechen } from '../web/js/data/anlagen-flaechen.js';
import { FORMEN, formSetzen, formWaehlen } from '../web/js/render/landschaft/formen.js';
import { HAFEN } from '../web/js/data/harbor.js';
import { leuchttuerme } from '../web/js/render/landschaft/gelaende.js';

const STUFEN = [1, 2, 3, 4, 5, 6, 7];

test('Engpass ist in jeder Stufe und jedem Revier breit genug, auch bei Niedrigwasser', () => {
  for (const name of Object.keys(REGIONEN)) {
    const ebbe = REGIONEN[name].gelaende.gezeiten || 0;
    for (const st of STUFEN) {
      // Stufe 1-2: S und M (bis 1,5 m Tiefgang) brauchen 1,2 m; ab Stufe 3 L mit bis zu 2,5 m
      const tiefe = (st <= 2 ? 1.2 : 2.5) + ebbe;
      const b = engpassBreiteM(st, name, tiefe);
      const min = st <= 2 ? 18 : 30;
      assert.ok(b >= min, `${name} Stufe ${st}: nur ${b} m mit ${tiefe} m Tiefe, mindestens ${min} m`);
    }
  }
});

test('Engpass: die ganze Breite ist Wasser, ohne Landstreifen an den Mündungen', () => {
  for (const name of Object.keys(REGIONEN)) {
    for (const st of STUFEN) {
      const e = festePunkte(st).engpass;
      const rand = st <= 2 ? 0.25 : 0.05;   // Seegatt: flache Ränder, Durchstich: Kaimauer
      for (let py = e.y0 - 12; py <= e.y1 + 6; py += 0.5) {
        for (let px = e.x0 + e.breite * rand; px <= e.x1 - e.breite * rand; px += 1) {
          const ax = st <= 2 ? px : px;
          const h = punkt(ax, py, st, REGIONEN[name]).h;
          assert.ok(h < -0.5, `${name} Stufe ${st}: Land oder Untiefe im Engpass bei (${px.toFixed(0)}, ${py}) h ${h.toFixed(2)}`);
        }
      }
    }
  }
});

test('Fahrwasser von See bis ins Becken ist durchgehend tief und frei von Land', () => {
  for (const st of STUFEN) {
    const f = festePunkte(st);
    const tiefe = st <= 2 ? 1.6 : 3.0;
    for (let i = 0; i + 1 < f.fahrwasser.length; i++) {
      const [ax, ay] = f.fahrwasser[i], [bx, by] = f.fahrwasser[i + 1];
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2);
      for (let k = 0; k <= n; k++) {
        const px = ax + ((bx - ax) * k) / n, py = ay + ((by - ay) * k) / n;
        const h = punkt(px, py, st, REGIONEN.ostsee).h;
        assert.ok(-h >= tiefe, `Stufe ${st}: Fahrwasser bei (${px.toFixed(0)}, ${py.toFixed(0)}) nur ${(-h).toFixed(2)} m tief`);
      }
    }
    for (const p of [f.einfahrt.aussen, f.einfahrt.innen]) assert.equal(art(p[0], p[1], st, 'ostsee'), 'wasser', `Stufe ${st}: Einfahrtspunkt ${p} liegt nicht im Wasser`);
  }
});

test('Molen, Wartebojen und Ankerplätze halten Abstand zum Fahrwasser', () => {
  const abstand = (px, py, pts) => {
    let d = Infinity;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
      d = Math.min(d, Math.hypot(px - ax - t * dx, py - ay - t * dy));
    }
    return d;
  };
  for (const st of STUFEN) {
    const f = festePunkte(st);
    const frei = f.fahrwasserBreiteM / PLAN_M / 2;
    for (const m of molen(st)) for (const [px, py] of m.punkte) {
      assert.ok(abstand(px, py, f.fahrwasser) > frei, `Stufe ${st}: ${m.name} ragt ins Fahrwasser`);
    }
    const w = warteplaetze(st);
    for (const b of w.bojen) assert.ok(abstand(b.px, b.py, f.fahrwasser) > 12, `Stufe ${st}: Boje ${b.id} liegt im Fahrwasser`);
    for (const a of w.ankerplaetze) assert.ok(abstand(a.px, a.py, f.fahrwasser) > 12, `Stufe ${st}: Ankerplatz ${a.id} liegt im Fahrwasser`);
  }
});

test('Pricken stehen im Wasser am Rand der Rinne, nur in Stufe 1 und 2', () => {
  for (const st of STUFEN) {
    const p = pricken(st);
    if (st >= 3) { assert.equal(p.length, 0); continue; }
    // Pricken nur, wo die Natur flaches Wasser hat; in tiefem, offenem Wasser gibt es keine
    for (const [px, py] of p) {
      const h = punkt(px, py, st, REGIONEN.ostsee).h;
      assert.ok(h < -0.2 && h > -3.0, `Pricke bei (${px.toFixed(0)}, ${py}) steht ${h.toFixed(2)} m`);
    }
  }
});

test('Karte: Raster passt zum Gelände, Uferabstand hat das richtige Vorzeichen', () => {
  const r = karteRaster(3, 'ostsee', 4);
  assert.equal(r.tiefe.length, r.nx * r.ny);
  let land = 0, wasser = 0;
  for (let k = 0; k < r.art.length; k += 37) {
    if (r.art[k] >= ART.FLACH) { wasser++; assert.ok(r.ufer[k] < 0); } else { land++; assert.ok(r.ufer[k] > 0); }
  }
  assert.ok(land > 100 && wasser > 100);
  const mitte = festePunkteWelt(3).engpass.achse[0];
  assert.equal(r.beiWelt(mitte.x, mitte.z).art, 'wasser');
  assert.ok(seeAbstandM(0, -50) > 60);
});

test('Bauflächen und Anlagenflächen liegen nicht im Engpass oder Fahrwasser', () => {
  for (const st of STUFEN) {
    const f = festePunkte(st);
    const flaechen = [...f.bauflaechen, ...anlagenFlaechen(st)];
    for (const fl of flaechen) {
      for (const [px, py] of f.fahrwasser) {
        const xs = fl.poly.map((q) => q[0]), ys = fl.poly.map((q) => q[1]);
        const drin = px > Math.min(...xs) - 8 && px < Math.max(...xs) + 8 && py > Math.min(...ys) - 8 && py < Math.max(...ys) + 8;
        assert.ok(!drin, `Stufe ${st}: Fläche ${fl.id} berührt das Fahrwasser bei (${px}, ${py})`);
      }
      const e = f.engpass;
      const xs = fl.poly.map((q) => q[0]), ys = fl.poly.map((q) => q[1]);
      const ueber = Math.min(...xs) < e.x1 && Math.max(...xs) > e.x0 && Math.min(...ys) < e.y1 && Math.max(...ys) > e.y0;
      assert.ok(!ueber, `Stufe ${st}: Fläche ${fl.id} liegt im Engpass`);
    }
  }
});

test('Alle Geländeformen: Engpass, Fahrwasser, Liegeplätze, Wartebojen und Leuchttürme passen', () => {
  try {
    for (const F of FORMEN) for (const R of ['ostsee', 'nordsee']) {
      formSetzen(F.nr);
      const reg = REGIONEN[R];
      for (const st of STUFEN) {
        assert.ok(engpassBreiteM(st, R, st <= 2 ? 1.2 : 2.5) >= (st <= 2 ? 18 : 30), `Form ${F.nr} ${R} Stufe ${st}: Engpass zu schmal`);
        const f = festePunkte(st);
        for (const [px, py] of f.fahrwasser) assert.ok(-punkt(px, py, st, reg).h >= (st <= 2 ? 1.6 : 3), `Form ${F.nr} ${R} Stufe ${st}: Fahrwasser flach bei ${px},${py}`);
        for (const b of warteplaetze(st, reg).bojen) assert.ok(-punkt(b.px, b.py, st, reg).h > 1.2, `Form ${F.nr} ${R} Stufe ${st}: Boje ${b.id} zu flach`);
        for (const a of warteplaetze(st, reg).ankerplaetze) assert.ok(-punkt(a.px, a.py, st, reg).h > 1.0, `Form ${F.nr} ${R} Stufe ${st}: Ankerplatz ${a.id} zu flach`);
      }
      for (const p of HAFEN.plaetze) for (const [st, l] of Object.entries(p.lage)) {
        const soll = p.tiefe?.[st];
        if (soll == null) continue;
        assert.ok(-punkt(l[0], l[1], Number(st), reg).h >= soll - 0.4, `Form ${F.nr} ${R}: ${p.id} Stufe ${st} zu flach`);
      }
      for (const [x, y] of leuchttuerme()) assert.ok(punkt(x, y, 3, reg).h > 0.3, `Form ${F.nr} ${R}: Leuchtturm bei ${x},${y} steht im Wasser`);
      // Westlich der Einfahrt trägt Land oder ein Wellenbrecher die Anlagen der Stufe 6
      for (let x = -360; x <= -90; x += 30) assert.ok(punkt(x, 212, 6, reg).h > 0, `Form ${F.nr} ${R}: westlich der Einfahrt bei x ${x} weder Land noch Wellenbrecher`);
    }
  } finally { formSetzen(1); }
});

test('Formwahl: URL, Spielstand, Tests und neues Spiel', () => {
  const s = (o) => ({ getItem: (k) => (o[k] ? JSON.stringify(o[k]) : null), setItem() {} });
  assert.equal(formWaehlen({ url: '?gelaende=4', s: s({}) }).nr, 4);
  assert.equal(formWaehlen({ url: '', s: s({ 'hafenmeister.spielstand': { modules: { gelaende: { nr: 7 } } } }) }).nr, 7);
  assert.equal(formWaehlen({ url: '', s: s({ 'hafenmeister.spielstand': { seed: 1 } }) }).nr, 1);
  assert.equal(formWaehlen({ url: '', s: s({}), webdriver: true }).nr, 1);
  assert.equal(formWaehlen({ url: '', s: s({}), zufall: () => 0.99 }).nr, FORMEN[FORMEN.length - 1].nr);
  assert.equal(formWaehlen({ url: '?gelaende=99', s: s({}), webdriver: true }).nr, 1);
});

test('Überblick je Form: enthält Hafen, Einfahrt und alle Landmarken, passt in die Kamera', async () => {
  const { blickRect } = await import('../web/js/render/landschaft/formen.js');
  for (const F of FORMEN) {
    const r = blickRect(F);
    const drin = (x, y) => x * 0.62 >= r.minX && x * 0.62 <= r.maxX && -y * 0.62 >= r.minZ && -y * 0.62 <= r.maxZ;
    assert.ok(drin(178, 268) && drin(-100, 0), `Form ${F.nr}: Einfahrt oder Hafen fehlt`);
    for (const [x, y] of F.leuchttuerme || []) assert.ok(drin(x, y), `Form ${F.nr}: Leuchtturm fehlt`);
    for (const i of [...(F.seeInseln || []), ...(F.seeAussen || [])]) assert.ok(drin(i.x, i.y), `Form ${F.nr}: Insel fehlt`);
    assert.ok(r.maxX - r.minX <= 420, `Form ${F.nr}: Überblick breiter als die Kamera erlaubt`);
  }
});

test('Schmaler Überblick (Handy hochkant): Einfahrt drin, nächste Landmarke wenn sie passt, Breite eingehalten', async () => {
  const { blickRect } = await import('../web/js/render/landschaft/formen.js');
  for (const F of FORMEN) {
    const r = blickRect(F, { maxBreiteM: 200 });
    assert.ok(r.maxX - r.minX <= 200 + 1e-6, `Form ${F.nr}: zu breit`);
    assert.ok(178 * 0.62 >= r.minX && 178 * 0.62 <= r.maxX && -268 * 0.62 >= r.minZ, `Form ${F.nr}: Einfahrt fehlt`);
  }
});

test('Menschenwege (Nehrung, Strand, Badestellen) liegen in jeder Geländeform an Land', async () => {
  const { baueNetz } = await import('../web/js/people/netz.js');
  try {
    for (const F of FORMEN) {
      formSetzen(F.nr);
      for (const st of [1, 3, 5]) {
        const reg = REGIONEN.ostsee;
        const istLand = (x, y) => punkt(x, y, st, reg).h > 0.05;
        const netz = baueNetz({ hafen: HAFEN, stufe: st, gebaeude: [] });
        for (const i of netz.duenen) {
          const n = netz.nodes[i];
          assert.ok(istLand(n.x, n.y), `Form ${F.nr} Stufe ${st}: Dünenweg bei (${n.x}, ${n.y}) im Wasser`);
        }
        for (const z of netz.ziele.filter((z) => z.art === 'strand')) {
          const n = netz.nodes[z.node];
          assert.ok(istLand(n.x, n.y), `Form ${F.nr} Stufe ${st}: Strandplatz bei (${n.x.toFixed(0)}, ${n.y.toFixed(0)}) im Wasser`);
        }
      }
    }
  } finally { formSetzen(1); }
});

test('Viele Seeds je Küstentyp: Fahrwasser, Wartebojen, Liegeplätze und Leuchttürme passen', () => {
  // Jeder Seed muss spielbar sein. Im Test ein paar Seeds je Typ, tools/seeds-pruefen.mjs prüft Tausende.
  const reg = REGIONEN.ostsee;
  try {
    for (const F of FORMEN) for (const seed of [2, 3, 17, 4242]) {
      formSetzen(F.nr, seed);
      for (const st of [1, 2, 3, 5, 6]) {
        for (const [px, py] of festePunkte(st).fahrwasser) assert.ok(-punkt(px, py, st, reg).h >= (st <= 2 ? 1.6 : 3), `Typ ${F.nr} Seed ${seed} Stufe ${st}: Fahrwasser flach bei ${px},${py}`);
        for (const b of warteplaetze(st).bojen) assert.ok(-punkt(b.px, b.py, st, reg).h > 1.2, `Typ ${F.nr} Seed ${seed} Stufe ${st}: Boje ${b.id} zu flach`);
        const w = warteplaetze(st);
        for (const o of [...w.bojen, ...w.ankerplaetze]) assert.ok(warteplatzTiefe(o, st, reg) >= 0.8, `Typ ${F.nr} Seed ${seed} Stufe ${st}: Schwoikreis von ${o.id} reicht ans Ufer`);
      }
      for (const p of HAFEN.plaetze) for (const [st, l] of Object.entries(p.lage)) {
        const soll = p.tiefe?.[st];
        if (soll == null) continue;
        assert.ok(-punkt(l[0], l[1], Number(st), reg).h >= soll - 0.4, `Typ ${F.nr} Seed ${seed}: ${p.id} Stufe ${st} zu flach`);
      }
      for (const [x, y] of leuchttuerme()) assert.ok(punkt(x, y, 3, reg).h > 0.3, `Typ ${F.nr} Seed ${seed}: Leuchtturm bei ${x},${y} im Wasser`);
    }
  } finally { formSetzen(1); }
});

test('Kein Wellenbrecher läuft durch den Yachthafen Ost (Steg E, Stufe 7 und 8)', () => {
  // Fund 30.11.2026: Der Anschluss des Ostwalls lief auf Küste 3 Seed 7, 7/8 und 10/5 bei x 284 über Steg E
  try {
    for (const [nr, seed] of [[3, 7], [7, 8], [10, 5], [1, 1]]) {
      formSetzen(nr, seed);
      for (const st of [7, 8]) for (const m of molen(st)) {
        const xs = m.punkte.map((q) => q[0]), ys = m.punkte.map((q) => q[1]);
        const quer = Math.max(...xs) > 226 && Math.min(...xs) < 362 && Math.min(...ys) < 200;
        assert.ok(!quer, `Typ ${nr} Seed ${seed} Stufe ${st}: ${m.name} liegt im Yachthafen Ost ${JSON.stringify(m.punkte)}`);
      }
    }
  } finally { formSetzen(1); }
});

test('Strandkörbe stehen nur auf ebenem, trockenem Sand, die Seebrücke führt vom Sandufer ins freie Wasser', async () => {
  const { strandLagen, seebrueckeStrecke } = await import('../web/js/render/landschaft/strand.js');
  const { natur } = await import('../web/js/render/landschaft/formen.js');
  const { GROSSE_GAESTE } = await import('../web/js/data/verkehr.js');
  const NASS = ['wasser', 'watt', 'fels', 'kliff', 'schilfrand', 'salzwiese', 'mole', 'pflaster', 'weg', 'steinschuettung', 'waldboden'];
  let koerbe = 0, bruecken = 0;
  const sandkueste = {};
  try {
    for (const f of FORMEN) {
      for (const seed of [1, 7, 99]) {
        formSetzen(f.nr, seed);
        const N = natur();
        for (const stufe of [1, 3, 6]) {
          const boden = (x, y) => punkt(x, y, stufe, REGIONEN.ostsee);
          const wo = `Form ${f.nr} Seed ${seed} Stufe ${stufe}`;
          const lagen = strandLagen(stufe);
          for (const [id, kb] of Object.entries(lagen)) {
            if (!kb || id === 'seebruecke') continue;
            koerbe++;
            if (stufe === 3) sandkueste[f.nr] = (sandkueste[f.nr] ?? 0) + 1;
            const c = Math.cos(kb[2]), sn = Math.sin(kb[2]);
            const hs = [[0, 0], [14, 0], [0, -6], [14, -6], [7, -3]].map(([dx, dy]) => boden(kb[0] + dx * c - dy * sn, kb[1] + dx * sn + dy * c));
            for (const q of hs) assert.ok(!NASS.includes(q.typ) && q.h >= 0.2, `${wo}: ${id} auf ${q.typ} (${q.h.toFixed(2)} m)`);
            assert.equal(boden(kb[0], kb[1]).typ, 'sand', `${wo}: ${id} nicht auf Sand`);
            assert.ok(Math.max(...hs.map((q) => q.h)) - Math.min(...hs.map((q) => q.h)) < 1, `${wo}: ${id} am Hang`);
            assert.ok(!['fels', 'kliff', 'wald'].includes(N.stil.ufer), `${wo}: Strandkörbe an einer Küste ohne Strand (${N.stil.ufer})`);
            for (const [id2, k2] of Object.entries(lagen)) {
              if (k2 && id2 !== id) assert.ok(Math.hypot(k2[0] - kb[0], k2[1] - kb[1]) > 40, `${wo}: ${id} und ${id2} stehen aufeinander`);
            }
          }
          const sb = seebrueckeStrecke(stufe);
          // Die Nehrung ist der Strandtyp: dort gibt es verlässlich Strandkörbe und ab Stufe 3 die Seebrücke
          if (f.nr === 1) {
            const gruppen = Object.entries(lagen).filter(([id, l]) => l && id !== 'seebruecke').length;
            assert.ok(gruppen >= 2, `${wo}: Nehrung mit nur ${gruppen} Gruppen Strandkörben`);
            assert.ok(stufe < 3 || sb, `${wo}: Nehrung ohne Seebrücke`);
          }
          assert.ok(stufe >= 3 || !sb, `${wo}: Seebrücke vor Stufe 3`);
          if (sb) {
            bruecken++;
            const [x, y] = sb.fuss, lang = Math.hypot(sb.kopf[0] - x, sb.kopf[1] - y), ex = (sb.kopf[0] - x) / lang, ey = (sb.kopf[1] - y) / lang;
            assert.equal(boden(x, y).typ, 'sand', `${wo}: Seebrücke beginnt nicht auf Sand`);
            for (let t = 8; t <= lang + 8; t += 5) {
              const px = x + ex * t, py = y + ey * t, q = boden(px, py);
              assert.ok((q.typ === 'wasser' || q.typ === 'watt') && q.h < 0, `${wo}: Seebrücke kreuzt ${q.typ} nach ${t} Einheiten`);
              assert.ok(!(px > -230 && px < 302 && py > -110 && py < 200), `${wo}: Seebrücke ragt ins Hafenwasser`);
              if (stufe >= 6) for (const g of GROSSE_GAESTE) {
                const r = g.rechteck;
                assert.ok(!r || px < r.x0 || px > r.x1 || py < r.y0 || py > r.y1, `${wo}: Seebrücke im Liegeplatz ${g.name}`);
              }
            }
          }
        }
      }
    }
  } finally { formSetzen(1, 1); }
  assert.ok(koerbe >= 30 && bruecken >= 8, `zu wenige Strände gefunden (${koerbe} Körbe, ${bruecken} Brücken)`);
  // Nehrung (1), Offene Bucht (2) und Strandhaken (9) sind Strandküsten: dort gehören Strandkörbe hin
  for (const nr of [1, 2, 9]) assert.ok((sandkueste[nr] ?? 0) >= 3, `Form ${nr}: an der Sandküste fehlen Strandkörbe (${sandkueste[nr] ?? 0})`);
});

test('Am Hafen ist der Küstentyp zu sehen: neben den Stegen und in der Nähe unterscheidet sich die Natur', async () => {
  const { bauen, TYPEN } = await import('../web/js/render/landschaft/natur.js');
  // Muster aus Land, Watt und Wasser im Ausschnitt der Startansicht (x -330..330, y -120..260), je Typ und Seed
  const muster = (N) => {
    let s = '';
    for (let y = -120; y <= 260; y += 20) {
      for (let x = -330; x <= 330; x += 20) {
        const q = N.probe(x, y);
        s += q.L > 0 ? '1' : q.stil.watt && -q.d < q.stil.watt * 0.6 ? 'w' : '0';
      }
    }
    return s;
  };
  const verschieden = (a, b) => [...a].filter((c, i) => c !== b[i]).length / a.length;
  for (const seed of [1, 99]) {
    const m = TYPEN.map((t) => muster(bauen(t.nr, seed)));
    for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) {
      // Küsten aus echten Karten (ab 11) sind, wie sie sind: dort reicht ein kleiner Unterschied
      const mindest = j >= 10 ? 0.01 : 0.04;
      assert.ok(verschieden(m[i], m[j]) > mindest, `Seed ${seed}: Typ ${i + 1} und ${j + 1} sehen am Hafen fast gleich aus`);
    }
  }
  // Inselhafen: hinter dem Ort liegt Wasser (Sund)
  for (const seed of [1, 7, 99, 4242]) {
    const N = bauen(10, seed);
    let sund = false;
    for (let y = -130; y >= -500 && !sund; y -= 10) sund = N.landig(0, y) < 0;
    assert.ok(sund, `Inselhafen Seed ${seed}: kein Wasser hinter dem Ort`);
  }
});

test('Reede liegt an der offenen See: wo die Natur sie einschließt, führt ein tiefer Seeweg hinaus', async () => {
  const { SEE_NORD } = await import('../web/js/render/landschaft/natur.js');
  const { natur } = await import('../web/js/render/landschaft/formen.js');
  let mitSeeweg = 0;
  try {
    for (const f of FORMEN) {
      for (const seed of [1, 7, 99]) {
        formSetzen(f.nr, seed);
        const N = natur();
        const wo = `Form ${f.nr} Seed ${seed}`;
        // Reedebojen und Ankerfelder liegen in der Pflicht-See; deren Mitte gehört zur offenen See
        const cx = (SEE_NORD.x0 + SEE_NORD.x1) / 2, cy = SEE_NORD.y1 - 80;
        assert.ok(N.landig(cx, cy) < -50, `${wo}: Reede liegt nicht in weitem Wasser`);
        // Ein ganz geschlossener Bodden ohne offene See in der Nähe bleibt für sich (Schiffe kommen über den Bodden);
        // sonst gehört die Reede zur offenen See, nötigenfalls über den Seeweg
        if (!N.seeweg) continue;
        assert.equal(N.probe(cx, cy).offenAbstand, 0, `${wo}: Reede ist trotz Seeweg von der offenen See abgeschnitten`);
        mitSeeweg++;
        const [[ax, ay], [bx, by]] = N.seeweg.punkte, lang = Math.hypot(bx - ax, by - ay);
        for (let t = 0; t <= lang - 60; t += 20) {
          const px = ax + ((bx - ax) * t) / lang, py = ay + ((by - ay) * t) / lang;
          for (const q of [-40, 0, 40]) {
            const x = px - ((by - ay) / lang) * q, y = py + ((bx - ax) / lang) * q;
            assert.ok(N.landig(x, y) < 0, `${wo}: Land im Seeweg bei (${x.toFixed(0)}, ${y.toFixed(0)})`);
            if (y < 880 && Math.abs(x) < 880) {
              const h = punkt(x, y, 3, REGIONEN.ostsee).h;
              assert.ok(h <= -4.2, `${wo}: Seeweg bei (${x.toFixed(0)}, ${y.toFixed(0)}) nur ${(-h).toFixed(1)} m tief`);
            }
          }
        }
      }
    }
  } finally { formSetzen(1, 1); }
  assert.ok(mitSeeweg >= 2, 'kein Küstentyp mit Seeweg geprüft');
});

// Funde aus dem Wasserbild-Vergleich (P87): Rechnung und gezeichnetes Netz dürfen nicht auseinanderlaufen.
test('Stufe 6: kein Wasserspalt zwischen Nehrungsstraße und den Anlagenflächen dahinter', () => {
  const R = REGIONEN.ostsee;
  try {
    for (const f of FORMEN) {
      formSetzen(f.nr, f.nr * 13 + 1);
      for (let x = -340; x <= 3; x += 1) {
        if (punkt(x, 194, 6, R).h < 0 || punkt(x, 196.5, 6, R).h < 0) continue;
        for (const y of [195.25, 195.6, 195.9, 196.2]) {
          assert.ok(punkt(x, y, 6, R).h >= 0, `Küste ${f.nr}: Wasser bei ${x}/${y} zwischen Straße und Anlage`);
        }
      }
    }
  } finally { formSetzen(1, 1); }
});

test('Ab Stufe 3 bleibt am Hafenbecken kein schmaler Sandstreifen und kein einzelner Landpunkt stehen', () => {
  const R = REGIONEN.ostsee;
  try {
    formSetzen(3, 40);
    for (let y = 166; y <= 178; y++) for (let x = -80; x <= -56; x++) {
      assert.ok(punkt(x, y, 3, R).h < 0, `Küste 3: Land bei ${x}/${y} im Hafenwasser`);
    }
    formSetzen(10, 131);
    for (const st of STUFEN) assert.ok(punkt(-170, 70, st, R).h < 0, `Küste 10 Stufe ${st}: einzelner Landpunkt bei -170/70`);
  } finally { formSetzen(1, 1); }
});
