// Nordsee mit Ebbe und Flut im Browser (Roadmap P57, docs/nordsee.md). Die Regeln stehen in
// features/gezeiten-regeln.js (ohne DOM, auch für Tests und Balancing); dieses Modul hängt sie in die
// Spielregeln, meldet den Pegel an die Landschaft und gibt game.gezeiten für Anzeige und Bootskarte.
//
// game.gezeiten:
//   aktiv()            hat der Hafen Ebbe und Flut (Nordsee)?
//   wasserstand()      Meter über Seekartennull (mittleres Niedrigwasser)
//   pegel()            Meter um das mittlere Wasser (Wasserlinie der 3D-Szene, y = 0)
//   steigt()           läuft gerade Flut auf?
//   phase()            'hw', 'nw', 'flut' oder 'ebbe' (am Scheitel Hoch- oder Niedrigwasser), ohne Tide null
//   zufahrt()          Tiefe der Zufahrt bei Niedrigwasser (Meter)
//   offen(boatId)      kommt dieses Boot jetzt durch die Zufahrt?
//   abUhr(boatId)      Uhrzeit (Text), ab der es einlaufen kann, oder null
//   scheitel()         Hoch- und Niedrigwasser heute: [{ art: 'hw'|'nw', uhr, hoehe }]
//   tiefgangJetzt()    größter Tiefgang, der jetzt durch die Zufahrt kommt (Meter)
//   chipText()         kurzer Pegel für den Wetterknopf ("Flut 2,4 m", "Hochwasser 3,1 m"), sonst ''
//   kartenSatz(boat)   Satz für die Bootskarte, solange es auf die Flut wartet, sonst null
//   berichtZeile()     Zeile "Gezeiten heute" für den Wetterbericht (Element) oder null
// Ereignisse: 'pegel' (Meter um das Mittel, für die Landschaft) und 'gezeiten' ({ hoehe, steigt, pegel, windstau })
// etwa zweimal je Sekunde, nur in der Nordsee.
// Windstau (P89): Am Sturmtag drückt der Wind das Wasser hoch. Nur im Bild (Pegel für die Landschaft und
// Pegellatte), die Regeln rechnen ohne: von See läuft am Sturmtag ohnehin niemand ein.
import * as G from './gezeiten-regeln.js';
import { regelnBereit } from './regeln-bereit.js';
import { uhrzeitText } from '../ui/vorschau.js';
import { pixelBild } from '../ui/pixel-symbole.js';
import { setzeRevier } from '../data/kuestennamen.js';
import { tr } from '../i18n.js';

// Pegel im Wetterknopf: am Scheitel Hoch- oder Niedrigwasser, dazwischen Flut (steigt) oder Ebbe (fällt)
const PHASE_NAME = { hw: tr('Hochwasser'), nw: tr('Niedrigwasser'), flut: tr('Flut'), ebbe: tr('Ebbe') };
const WINDSTAU = 0.8;          // m höher am Sturmtag (nur Bild)
const meter = (x) => `${(Math.round(x * 10) / 10).toFixed(1).replace('.', ',')} m`;

export async function init(game) {
  const leer = { aktiv: () => false, wasserstand: () => 0, pegel: () => 0, steigt: () => false, phase: () => null, zufahrt: () => 0,
    offen: () => true, abUhr: () => null, scheitel: () => [], tiefgangJetzt: () => Infinity, chipText: () => '', berichtZeile: () => null, kartenSatz: () => null };
  game.gezeiten = leer;
  const api = await regelnBereit(game);
  const st = () => api.state;
  const ctx = () => api.ctx;
  G.haengeEin(api.addHook);

  const boot = (id) => st()?.boats?.[id] ?? null;
  const hub = G.NORDSEE?.gezeiten?.hub ?? 0;
  game.gezeiten = {
    aktiv: () => G.hatTide(st()),
    wasserstand: () => G.wasserstand(st(), ctx()),
    pegel: () => (G.hatTide(st()) ? G.wasserstand(st(), ctx()) - hub / 2 : 0),
    /** Windstau im Bild (m), am Sturmtag bis 0,8 (P89) */
    windstau: () => stau,
    steigt: () => G.hatTide(st()) && G.steigt(st(), ctx()),
    zufahrt: () => G.zufahrtTiefe(st()),
    offen: (id) => G.zufahrtOffen(st(), ctx(), boot(id)),
    abUhr(id) {
      const b = boot(id);
      if (!b || G.zufahrtOffen(st(), ctx(), b)) return null;
      const t = G.naechstesFenster(st(), ctx(), b);
      return t == null ? null : uhrzeitText(t, ctx().rules);
    },
    scheitel: () => G.scheitel(st(), ctx()).map((s) => ({ ...s, uhr: uhrzeitText(s.clock, ctx().rules) })),
    tiefgangJetzt: () => G.tiefgangMoeglich(st(), ctx()),
    phase: () => (G.hatTide(st()) ? G.phase(st(), ctx()) : null),
    chipText: () => (G.hatTide(st()) ? `${PHASE_NAME[G.phase(st(), ctx())]} ${meter(game.gezeiten.wasserstand())}` : ''),
    berichtZeile,
    kartenSatz(b) {
      if (!b || !G.hatTide(st()) || b.status !== 'waiting') return null;
      if (G.zufahrtOffen(st(), ctx(), b)) {
        // Schleuse (Teil 4): Tor gerade zu
        if (G.schleuseOffen(st())) return null;
        return tr('Die Schleuse ist gerade zu. Mit der nächsten Schleusung um etwa {uhrzeitText} Uhr läuft es ein.', { uhrzeitText: uhrzeitText(G.naechsteSchleusung(st()), ctx().rules) });
      }
      const t = G.naechstesFenster(st(), ctx(), b);
      const tief = meter(b.draft);
      return t == null
        ? tr('Ebbe: Mit {tief} Tiefgang kommt es heute nicht mehr durch die Zufahrt. Es wartet ohne Eile bis zur Flut morgen früh.', { tief })
        : tr('Ebbe: Mit {tief} Tiefgang kommt es erst ab etwa {uhrzeitText} Uhr durch die Zufahrt. Bis dahin wartet es ohne Eile.', { tief, uhrzeitText: uhrzeitText(t, ctx().rules) });
    },
  };

  // Wetterbericht: Gezeiten heute mit kleiner Kurve, Hoch- und Niedrigwasser und was jetzt durchkommt
  function berichtZeile() {
    const s = st(), c = ctx();
    if (!G.hatTide(s)) return null;
    const row = document.createElement('div');
    row.className = 'wp-row wp-tide';
    row.append(pixelBild('welle', 24));
    const txt = document.createElement('div');
    const t = document.createElement('strong');
    const ph = G.phase(s, c);
    t.textContent = tr('Gezeiten jetzt: {chipText}{x}', { chipText: game.gezeiten.chipText(), x: ph === 'flut' ? tr(', das Wasser steigt') : ph === 'ebbe' ? tr(', das Wasser fällt') : '' });
    txt.append(t, kurve(s, c));
    const sch = game.gezeiten.scheitel().filter((x) => x.clock <= (c.rules.dayLength ?? 90));   // bei Tageslicht
    if (sch.length) {
      const p = document.createElement('span');
      p.textContent = sch.map((x) => tr('{x} {uhr} Uhr', { x: x.art === 'hw' ? tr('Hochwasser') : tr('Niedrigwasser'), uhr: x.uhr })).join(', ');
      txt.append(p);
    }
    const p2 = document.createElement('span');
    const tg = game.gezeiten.tiefgangJetzt();
    // Bei Niedrigwasser in Stufe 1 und 2 fällt der Priel fast trocken: dann sagen, wann wieder Boote kommen
    const ab = tg < 0.1 ? G.naechstesFenster(s, c, { draft: 0.1 }) : null;
    p2.textContent = tg >= 0.1 ? tr('Zufahrt jetzt bis {meter} Tiefgang.', { meter: meter(tg) })
      : ab != null ? tr('Der Priel ist gerade fast trocken. Ab etwa {uhrzeitText} Uhr kommen wieder Boote herein.', { uhrzeitText: uhrzeitText(ab, c.rules) })
        : tr('Der Priel ist gerade fast trocken. Erst die nächste Flut bringt wieder Boote herein.');
    txt.append(p2);
    row.append(txt);
    return row;
  }

  // Tageskurve des Wasserstands (Tageslicht) als Pixel-Linie, Strich bei "jetzt"
  function kurve(s, c) {
    const ns = 'http://www.w3.org/2000/svg';
    const B = 120, H = 28;
    const ende = c.rules.dayLength ?? 90;   // Tageslicht, wie die Zeiten darunter
    const hub = (G.NORDSEE?.gezeiten?.hub ?? 3) * 1.25;
    const y = (w) => Math.round(H - 2 - ((w + hub * 0.1) / (hub * 1.1)) * (H - 4));
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${B} ${H}`);
    svg.setAttribute('class', 'wp-tide-kurve');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    let d = '';
    for (let x = 0; x <= B; x += 2) {
      const w = G.wasserstand(s, c, (x / B) * ende);
      d += `${x ? 'L' : 'M'}${x} ${y(w)} `;
    }
    const flaeche = document.createElementNS(ns, 'path');
    flaeche.setAttribute('d', `${d}L${B} ${H} L0 ${H} Z`);
    flaeche.setAttribute('class', 'wp-tide-wasser');
    const linie = document.createElementNS(ns, 'path');
    linie.setAttribute('d', d);
    linie.setAttribute('class', 'wp-tide-linie');
    const jetzt = document.createElementNS(ns, 'rect');
    jetzt.setAttribute('x', String(Math.round((Math.min(ende, s.clock ?? 0) / ende) * B) - 1));
    jetzt.setAttribute('y', '0'); jetzt.setAttribute('width', '2'); jetzt.setAttribute('height', String(H));
    jetzt.setAttribute('class', tr('wp-tide-jetzt'));
    svg.append(flaeche, linie, jetzt);
    return svg;
  }

  // Einmal je Spielstand: Das erste Boot, das auf die Flut wartet, erklärt die Tide im Meldeplatz
  function erklaeren() {
    const s = st();
    const m = (s.modules.gezeiten ||= {});
    if (m.erklaert || !(game.speed > 0)) return;
    if (!s.queue.some((id) => s.boats[id]?.flut != null)) return;
    m.erklaert = true;
    game.banner?.zeige?.('welle', tr('Ebbe in der Zufahrt'),
      tr('Tiefgehende Boote warten an der Boje auf die Flut, ohne ungeduldig zu werden. Die Zeiten stehen im Wetterbericht.'), 9);
  }

  // Pegel für die Landschaft (Wasserfläche, trockenfallendes Watt). region.js sendet ohne dieses Modul nichts.
  let warte = 0;
  let warAktiv = false;
  let stau = 0;               // Windstau jetzt (m), gleitet zum Ziel
  const melde = () => {
    setzeRevier(st()?.region);   // Namen der Stufe 3 und ihres Ausbaus (Schleuse) an der Nordsee
    const aktiv = G.hatTide(st());
    if (!aktiv) {
      if (warAktiv) game.emit('pegel', 0);
      warAktiv = false;
      return;
    }
    warAktiv = true;
    erklaeren();
    // Windstau am Sturmtag: steigt und fällt langsam (rund 0,05 m je halbe Sekunde)
    const ziel = game.events?.current?.id === 'sturm' ? WINDSTAU : 0;
    stau += Math.max(-0.05, Math.min(0.05, ziel - stau));
    const p = game.gezeiten.pegel() + stau;
    game.emit('pegel', p);
    game.emit('gezeiten', { hoehe: game.gezeiten.wasserstand() + stau, steigt: game.gezeiten.steigt(), pegel: p, windstau: stau });
  };
  game.onTick?.((dt) => {
    warte -= dt;
    if (warte > 0) return;
    warte = 0.5;
    melde();
  });
  for (const ev of ['region', 'spielstand-geladen', 'ready', 'stufe']) game.on(ev, () => setTimeout(melde, 0));
  melde();
}
