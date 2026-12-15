// Oberfläche: von Grund auf neu, ein Pixel-Stil für PC, Tablet und Handy.
// Aussehen: web/css/oberflaeche.css. Konzept und Begründung: docs/ui/oberflaeche.md.
//
// Anordnung nach Daumenzonen (Recherche in docs/ui/oberflaeche.md):
//   oben links    .hm-status    Kasse, Ruf und Jahreszeit/Wetter (#weather-chip, P95)
//   oben rechts   .hm-werkzeuge Übersicht, Menü (selten gebraucht)
//   links         #hm-seite     Zielbrett (ui/zielbrett.js, P92): Hafenziel, Heute, Auftrag; darunter klappt der
//                               Wetterbericht auf. Am Handy hochkant liegen die drei Schilder in einer Zeile (P95).
//   unten links   #hm-zeit      Tag, Tagesbalken mit Sonne/Mond als Anzeige, Tempo: Pause, 1x, 3x, 8x (linker Daumen), Taste F = 3x
//   unten Mitte   #btn-collect  Kassieren (abends)
//   unten rechts  #btn-build    Bauen (rechter Daumen, Hauptaktion)
//
// Die Knöpfe anderer Module (Foto, Ton, Spielstand, Tastenhilfe, Wetter, Tagesziele) werden in
// diese Bereiche eingeräumt, ihre IDs bleiben. Die alte Sonne aus ui/gesten.js gibt es nicht mehr;
// das Tempo setzt dieses Modul (game.speed, Ereignis 'ui:vorspulen', wie bisher).

// ------------------------------------------------------------------ Pixel-Grafik
// Symbole (Raster, Farben, SVG) stehen in ui/pixel-symbole.js, damit alle Schilder denselben Satz nutzen.
import { PIXEL, pixelSvg } from './pixel-symbole.js';

// Rahmen als 9-Teile-Bild: Umriss, Licht oben, Schatten unten, Pixel-Ecken, harter Schlagschatten.
// 8 breit, 9 hoch; in CSS border-image-slice 3 3 4 3.
function rahmenSvg(fuell, licht, schatten, umriss = '#24364a') {
  const R = ['.kkkkkk.', 'kllllllk', 'kffffffk', 'kffffffk', 'kffffffk', 'kffffffk', 'kssssssk', '.kkkkkk.', '..xxxx..'];
  const F = { k: umriss, l: licht, f: fuell, s: schatten, x: 'rgba(20,32,48,0.3)' };
  let r = '';
  R.forEach((z, y) => [...z].forEach((c, x) => {
    if (c !== '.') r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${F[c]}"/>`;
  }));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="9" viewBox="0 0 8 9" shape-rendering="crispEdges">${r}</svg>`;
}
const RAHMEN = {
  papier: rahmenSvg('#fffaf0', '#ffffff', '#e6dcc6'),
  mulde: rahmenSvg('#e9dfca', '#ddd0b6', '#f3ebdb'),
  koralle: rahmenSvg('#ee6454', '#f79486', '#c4483a'),
  gold: rahmenSvg('#f2c14e', '#fbdc88', '#cf9a2c'),
  meer: rahmenSvg('#23897d', '#3fae9f', '#186a61'),
  tinte: rahmenSvg('#2e4560', '#47627f', '#1c2c3e'),
  hell: rahmenSvg('#fdecea', '#fff6f4', '#f0cfca'),
};

const url = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const num1 = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const ganz = (n) => Math.round(n).toLocaleString('de-DE');
const euro = (n) => `${ganz(n)} €`;

import { initEinstellungen, SCHALTER, WAHLEN } from './einstellungen.js';
import { initZielbrett } from './zielbrett.js';

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'onclick') e.addEventListener('click', v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}

// Tempo: Pause, normal, schnell, sehr schnell (vorher: Sonne ziehen bis 8-fach)
const TEMPO = [
  { id: 'pause', label: 'Pause', speed: 0 },
  { id: 'tempo1', label: 'Normale Geschwindigkeit', speed: 1 },
  { id: 'tempo2', label: 'Dreifach vorspulen', speed: 3 },
  { id: 'tempo3', label: 'Achtfach vorspulen', speed: 8 },
];

export function init(game) {
  const $ = (id) => document.getElementById(id);
  const top = $('hud-top');
  const bottom = $('hud-bottom');
  const root = $('game') || document.body;
  if (!top || !bottom) return;

  // Grafiken als CSS-Variablen
  const vars = [
    ...Object.entries(PIXEL).map(([k, v]) => `--px-${k}: ${url(pixelSvg(v))};`),
    ...Object.entries(RAHMEN).map(([k, v]) => `--rahmen-${k}: ${url(v)};`),
  ].join('\n  ');
  document.head.append(el('style', { id: 'hm-oberflaeche-grafik' }, `:root {\n  ${vars}\n}`));
  document.body.classList.add('hm-neu');

  // Symbol vor den Text eines Knopfs setzen (Text bleibt für Bildschirmleser und PC-Beschriftung)
  const symbol = (knopf, name) => {
    if (!knopf || knopf.querySelector(':scope > .hm-sym')) return;
    knopf.prepend(el('i', { class: 'hm-sym', 'aria-hidden': 'true', style: `--sym: var(--px-${name})` }));
  };

  // ---------------------------------------------------------------- Gerüst
  const status = el('div', { class: 'hm-status hm-px', role: 'group', 'aria-label': 'Kasse, Ruf und Wetter' });
  const werkzeuge = el('div', { class: 'hm-werkzeuge' });
  top.prepend(status);
  top.append(werkzeuge);
  const menueBtn = el('button', {
    type: 'button', class: 'hm-px hm-rund', id: 'btn-menu', 'aria-label': 'Menü', title: 'Menü',
    'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-controls': 'hm-menue',
  });
  symbol(menueBtn, 'menue');
  werkzeuge.append(menueBtn);
  const menue = el('div', { id: 'hm-menue', class: 'hm-px hm-tafel-px', role: 'menu', hidden: true });
  const seite = el('div', { id: 'hm-seite', class: 'hm-seite' });
  root.append(seite, menue);

  // ---------------------------------------------------------------- Zeit: Tag, Balken, Tempo
  const zeit = el('div', { id: 'hm-zeit', class: 'hm-px' });
  const day = $('day');
  const gestirn = el('i', { class: 'hm-gestirn' });
  const abendteil = el('i', { class: 'hm-abendteil' });
  const himmel = el('div', { class: 'hm-himmel', 'aria-hidden': 'true' }, abendteil, gestirn);
  const tempoLeiste = el('div', { class: 'hm-tempo', role: 'group', 'aria-label': 'Zeit' });
  const tempoKnopf = {};
  for (const t of TEMPO) {
    const alt = t.id === 'pause' ? $('btn-pause') : null;
    const b = alt ?? el('button', { type: 'button' });
    b.className = 'hm-tempo-knopf';
    b.dataset.tempo = t.id;
    b.setAttribute('aria-label', t.label);
    b.title = t.id === 'tempo2' ? `${t.label} (Taste F)` : t.id === 'tempo3' ? `${t.label} (Taste G)` : t.label;
    b.hidden = false;
    b.textContent = '';
    symbol(b, t.id);
    // Unsichtbare Beschriftung: Bildschirmleser und Tests lesen "Pause" / "Weiter" am Knopf
    if (t.id === 'pause') b.append(el('span', { class: 'hm-leise' }, game.paused ? 'Weiter' : 'Pause'));
    // Pause: main.js schaltet bei Klick auf #btn-pause schon um; die anderen setzen das Tempo
    if (t.id !== 'pause') b.addEventListener('click', () => waehleTempo(t.speed));
    else if (!alt) b.addEventListener('click', () => game.setPaused?.(!game.paused));
    tempoKnopf[t.id] = b;
    tempoLeiste.append(b);
  }
  zeit.append(el('div', { class: 'hm-zeit-kopf' }, day ?? el('span'), himmel), tempoLeiste);
  bottom.prepend(zeit);

  function waehleTempo(speed) {
    if (game.paused) game.setPaused?.(false);
    const vorher = game.speed || 1;
    game.speed = speed;
    document.body.classList.toggle('vorspulen', speed > 1);
    if (speed > 1 && vorher <= 1) game.audio?.sfx?.('vorspulen-start');
    if (speed <= 1 && vorher > 1) game.audio?.sfx?.('vorspulen-ende');
    game.emit('ui:vorspulen', { speed });
    zeigeTempo();
  }
  // Das gewählte Tempo läuft durch (Jorven, 14.11.): Kein Ereignis, Hinweis oder Boot setzt es zurück.
  // Nur der Spieler ändert es. Hinweise erscheinen trotzdem, ohne das Tempo anzufassen.

  function zeigeTempo() {
    const s = game.speed || 1;
    for (const t of TEMPO) {
      const an = t.id === 'pause' ? !!game.paused : !game.paused && (s === t.speed || (t.speed === 3 && s > 1 && s < 8));
      tempoKnopf[t.id].setAttribute('aria-pressed', String(an));
    }
  }
  game.on('ui:vorspulen', zeigeTempo);
  game.on('pause', (p) => {
    const l = tempoKnopf.pause.querySelector('.hm-leise');
    if (l) l.textContent = p ? 'Weiter' : 'Pause';
    zeigeTempo();
  });

  // Tagesbalken: Sonne wandert, abends färbt sich der Himmel und der Mond kommt
  let letzterAnteil = -1;
  let warPause = null;
  game.onTick?.(() => {
    if (warPause !== !!game.paused) { warPause = !!game.paused; zeigeTempo(); }
    const sim = game.sim;
    if (!sim?.ctx || !sim.state) return;
    const r = sim.ctx.rules;
    const ganzerTag = (r.dayLength || 1) + (r.eveningLength || 0);
    const a = Math.min(1, Math.max(0, sim.tagesAnteil?.() ?? sim.state.clock / ganzerTag));
    if (Math.abs(a - letzterAnteil) < 0.002) return;
    letzterAnteil = a;
    const abendAb = (r.dayLength || 1) / ganzerTag;
    himmel.style.setProperty('--anteil', a.toFixed(4));
    abendteil.style.left = `${(abendAb * 100).toFixed(2)}%`;
    const abend = a >= abendAb;
    gestirn.classList.toggle('mond', abend);
    himmel.classList.toggle('abend', abend);
  });

  // ---------------------------------------------------------------- Ziel der nächsten Stufe
  const zielKnopf = el('button', { type: 'button', class: 'hm-px hm-chip hm-ziel-knopf', 'aria-expanded': 'false' });
  const zielPanel = el('div', { class: 'hm-px hm-tafel-px hm-ziel-panel', hidden: true });
  const ziel = el('div', { id: 'hm-ziel', class: 'hm-ziel', hidden: true }, zielKnopf, zielPanel);
  // Zielbrett (P92): Hafenziel, Heute (Tagesziele) und Auftrag in einem Brett, feste Reihenfolge
  const zielbrett = initZielbrett(game, { ziel, klappeAndereZu: (x) => klappeAndereZu(x) });

  function zielDaten() {
    const sim = game.sim;
    if (!sim?.state) return null;
    // Kreativmodus (P45, features/kreativ.js): kein Gäste-, Ruf- oder Kassenziel, Ausbau jederzeit
    const kreativ = game.kreativ?.zielDaten?.();
    if (kreativ) return kreativ;
    // Stufe 0 (P98, features/anfang.js): Planken, Boxen und die ersten Gäste statt des Ausbauziels
    const anfang = game.anfang?.zielDaten?.();
    if (anfang) return anfang;
    // Nach dem Abschluss der Region: erst der nächste Ausbau (Stufe 7 Hafenstadt, P70), dann die Saisonziele
    // des Endlosspiels (features/aufstieg.js, P16)
    const nachRegion = sim.state.regionDone ? sim.canAdvanceStage?.() : null;
    const ausbauNachRegion = !!nachRegion?.goal;
    const endlos = sim.state.regionDone && !ausbauNachRegion ? game.aufstieg?.zielDaten?.() : null;
    if (endlos) return endlos;
    const rg = ausbauNachRegion ? null : sim.regionGoal?.();
    if (rg?.active) {
      const g = rg.goal;
      const zeilen = [
        { name: 'Große Schiffe zu Besuch', ist: Math.min(rg.visits, g.bigVisits), soll: g.bigVisits, text: `${Math.min(rg.visits, g.bigVisits)} von ${g.bigVisits}` },
        { name: 'Ruf', ist: rg.reputation, soll: g.reputation, text: `${num1(rg.reputation)} von ${num1(g.reputation)}` },
      ];
      if (g.allBerths) zeilen.push({ name: 'Alle Plätze gebaut', ist: rg.openBerths ? 0 : 1, soll: 1, text: rg.openBerths ? `noch ${rg.openBerths}` : 'fertig' });
      const fertig = rg.done || rg.ok;
      return { titel: fertig ? 'Geschafft' : 'Hafenziel', kopf: fertig ? 'Dein Hafen ist fertig ausgebaut.' : 'Letztes Ziel der Region', zeilen, fertig, aktion: null };
    }
    const adv = sim.canAdvanceStage?.();
    if (!adv?.goal) return null;
    // P95 (V03): Am Anfang (Stufe 1) erscheint das Hafenziel erst, wenn sich der Zähler bewegen kann: mit dem
    // ersten Gast, der gezählt ist. Vorher stand "Ausbau 1/3" schon in der ersten Minute im Bild.
    if (zielVerborgen(sim.state, adv)) return null;
    const g = adv.goal;
    const geld = sim.state.money;
    // Ausbau in Bauabschnitten (ui/bauen.js, Roadmap P18): die Kasse zaehlt gegen den naechsten Abschnitt
    const ab = game.bauen?.ausbau?.();
    const abschnitte = ab && ab.n > 1;
    const begonnen = abschnitte && (ab.fertig > 0 || ab.imBau);
    const preis = abschnitte ? ab.preis : g.cost;
    const nr = abschnitte ? Math.min(ab.n, ab.fertig + 1) : 1;
    const kasse = { name: abschnitte ? `Kasse für Abschnitt ${nr}` : 'Kasse', ist: Math.min(geld, preis), soll: preis, text: `${euro(Math.min(geld, preis))} von ${euro(preis)}` };
    const zeilen = begonnen
      ? [
        { name: 'Bauabschnitte', ist: ab.fertig, soll: ab.n, text: `${ab.fertig} von ${ab.n}${ab.imBau ? ', Baustelle läuft' : ''}` },
        ab.imBau ? { name: 'Baustelle', ist: 0, soll: 1, text: 'morgen früh fertig' } : kasse,
      ]
      : [
        // Ausbau nach der Regionsfeier (Yachthafen Ost) hat kein Gästeziel
        g.guests > 0 ? { name: 'Gäste', ist: Math.min(adv.guests, g.guests), soll: g.guests, text: `${ganz(Math.min(adv.guests, g.guests))} von ${ganz(g.guests)}` } : null,
        { name: 'Ruf', ist: Math.min(adv.reputation, g.reputation), soll: g.reputation, text: `${num1(adv.reputation)} von ${num1(g.reputation)}` },
        // Stufe 8 Fährhafen (P72): Abfahrten der Inselfähre
        g.ferries > 0 ? { name: 'Fährabfahrten', ist: Math.min(adv.ferries ?? 0, g.ferries), soll: g.ferries, text: `${Math.min(adv.ferries ?? 0, g.ferries)} von ${g.ferries}` } : null,
        kasse,
      ].filter(Boolean);
    const bereit = begonnen ? !ab.imBau && geld >= preis
      : abschnitte ? adv.missing.every((m) => m === 'money') && geld >= preis : adv.ok;
    return {
      titel: 'Ausbau',   // "Stufe 2" in Stufe 1 las sich wie die aktuelle Stufe
      kopf: `Nächster Ausbau: ${g.name ?? 'Hafen erweitern'}${abschnitte ? `, Abschnitt ${nr} von ${ab.n}` : ''}`,
      zeilen, fertig: bereit,
      // Begonnener Ausbau: das Faehnchen zaehlt Abschnitte ("1/2"), nicht erfuellte Zeilen (las sich wie "nichts gebaut")
      zahl: begonnen && !bereit ? `${ab.fertig}/${ab.n}` : undefined,
      zahlText: begonnen && !bereit ? `${ab.fertig} von ${ab.n} Bauabschnitten fertig` : undefined,
      aktion: game.bauen?.oeffnen ? { text: bereit ? 'Jetzt ausbauen' : 'Im Baumenü ansehen', tun: () => game.bauen.oeffnen('hafen') } : null,
    };
  }

  // Einmal gezeigt, bleibt das Hafenziel (auch wenn ein Umbau die Gästezahl der Stufe zurücksetzt)
  let zielGezeigt = false;
  function zielVerborgen(state, adv) {
    if (zielGezeigt || state.stage > 1 || state.regionDone) return false;
    if ((adv.guests ?? 0) > 0 || adv.ok) { zielGezeigt = true; return false; }
    return true;
  }
  game.on('spielstand-geladen', () => { zielGezeigt = false; });

  let zielSchluessel = '';
  function zeichneZiel() {
    const d = zielDaten();
    ziel.hidden = !d;
    if (!d) return;
    const erfuellt = d.zeilen.filter((z) => z.ist >= z.soll).length;
    const schluessel = JSON.stringify([d.titel, d.kopf, d.zahl, d.fertig, d.zeilen.map((z) => z.text), zielPanel.hidden]);
    if (schluessel === zielSchluessel) return;
    zielSchluessel = schluessel;
    ziel.classList.toggle('fertig', d.fertig);
    zielKnopf.replaceChildren(
      el('i', { class: 'hm-sym', 'aria-hidden': 'true', style: '--sym: var(--px-flagge)' }),
      el('span', { class: 'hm-chip-text' }, d.titel),
      el('span', { class: 'hm-chip-zahl' }, d.zahl ?? (d.fertig ? 'bereit' : `${erfuellt}/${d.zeilen.length}`)),
    );
    zielKnopf.setAttribute('aria-label', `${d.kopf}. ${d.zahlText ?? `${erfuellt} von ${d.zeilen.length} erfüllt`}.`);
    if (zielPanel.hidden) return;
    zielPanel.replaceChildren(
      el('p', { class: 'hm-klapp-kopf' }, d.kopf),
      ...d.zeilen.map((z) => {
        const anteil = z.soll > 0 ? Math.max(0, Math.min(1, z.ist / z.soll)) : 1;
        return el('div', { class: `hm-balken-zeile${anteil >= 1 ? ' ok' : ''}` },
          el('span', { class: 'hm-balken-name' }, z.name),
          el('span', { class: 'hm-balken-wert' }, z.text),
          el('span', { class: 'hm-balken' }, el('i', { style: `width:${Math.round(anteil * 100)}%` })));
      }),
      // replaceChildren schreibt null als Text "null" (Stufe 6 hat keine Aktion): leere Liste statt null
      ...(d.aktion ? [el('button', { type: 'button', class: 'hm-px hm-knopf hm-primaer', onclick: () => { klappeZu(); d.aktion.tun(); } }, d.aktion.text)] : []),
    );
  }
  zielKnopf.addEventListener('click', (e) => {
    e.stopPropagation();
    const auf = zielPanel.hidden;
    klappeAndereZu('ziel');
    zielPanel.hidden = !auf;
    zielKnopf.setAttribute('aria-expanded', String(auf));
    zielSchluessel = '';
    zeichneZiel();
  });

  // ---------------------------------------------------------------- Menü
  const MENUE = [
    ['btn-tagesabschluss', 'Tagesabschluss', 'abschluss'],   // ui/tagesabschluss.js
    ['btn-statistik', 'Statistik', 'statistik'],             // ui/statistik.js (P41)
    ['btn-foto', 'Fotomodus', 'foto'],
    ['btn-sound', null, 'ton'],      // Text setzt das Ton-Modul (Ton / Stumm)
    ['btn-save', 'Spielstand', 'spielstand'],
    ['btn-hafenflagge', 'Name und Flagge', 'flagge'],    // P44 (ui/hafenflagge.js)
    ['btn-hilfe', 'Hilfe', 'hilfe'],
    ['btn-help', 'Maus und Tastatur', 'tasten'],
    ['btn-einstellungen', 'Einstellungen', 'zahnrad'],
  ];

  // ---------------------------------------------------------------- Einstellungen (P50)
  const einst = initEinstellungen(game);
  const einstBtn = el('button', { type: 'button', id: 'btn-einstellungen', 'aria-haspopup': 'dialog', 'aria-controls': 'hm-einstellungen' }, 'Einstellungen');
  top.append(einstBtn);
  const einstTafel = el('div', { id: 'hm-einstellungen', class: 'hm-px hm-tafel-px', role: 'dialog', 'aria-label': 'Einstellungen', hidden: true });
  const einstZu = el('button', { type: 'button', class: 'hm-zu', 'aria-label': 'Einstellungen schließen', onclick: () => einstAuf(false) });
  const touch = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
  const schalterKnopf = {};
  einstTafel.append(el('div', { class: 'hm-karte-kopf' }, el('p', { class: 'hm-klapp-kopf' }, 'Einstellungen'), einstZu));
  for (const sch of SCHALTER) {
    if (sch.nurTouch && !touch) continue;
    const k = el('button', {
      type: 'button', role: 'switch', class: 'hm-schalter', 'aria-checked': String(einst.wert(sch.name)),
      onclick: () => einst.setze(sch.name, !einst.wert(sch.name)),
    }, el('span', { class: 'hm-schalter-text' }, el('strong', {}, sch.titel), el('span', {}, sch.text)), el('i', { class: 'hm-schalter-griff', 'aria-hidden': 'true' }));
    schalterKnopf[sch.name] = k;
    einstTafel.append(k);
  }
  const wahlKnoepfe = [];
  for (const w of WAHLEN) {
    const gruppe = el('div', { class: 'hm-wahl-stufen', role: 'radiogroup', 'aria-label': w.titel });
    for (const [id, name] of w.stufen) {
      const k = el('button', { type: 'button', role: 'radio', 'aria-checked': String(einst.wert(w.name) === id), onclick: () => einst.setze(w.name, id) }, name);
      wahlKnoepfe.push([w.name, id, k]);
      gruppe.append(k);
    }
    const textTeile = [el('strong', {}, w.titel), el('span', {}, w.text)];
    // P103: unter der Grafik-Wahl steht, wie viele Bilder das Gerät gerade schafft (für Messungen am echten Handy)
    if (w.name === 'grafik') textTeile.push(el('span', { id: 'hm-grafik-info', class: 'hm-grafik-info' }));
    einstTafel.append(el('div', { class: 'hm-wahl' }, el('span', { class: 'hm-schalter-text' }, ...textTeile), gruppe));
  }
  function grafikInfo() {
    const info = $('hm-grafik-info');
    const g = game.grafik;
    if (!info || !g) return;
    const teile = [];
    if (!g.gewaehlt) teile.push('Vom Spiel nach deinem Gerät gewählt.');
    if (g.gedrosselt) teile.push('Das Gerät wurde warm: jetzt 30 Bilder je Sekunde, bis zum nächsten Start.');
    const rate = g.bildrate();
    if (rate > 0) teile.push(`Gerade ${rate} Bilder je Sekunde.`);
    info.textContent = teile.join(' ');
  }
  let grafikUhr = null;
  game.on('grafik', grafikInfo);
  // Ton und Musik haben eigene Regler im Ton-Fenster (audio.js): von hier aus dorthin
  const tonKnopf = el('button', { type: 'button', class: 'hud-btn hm-knopf', onclick: (e) => { e.stopPropagation(); einstAuf(false); $('btn-sound')?.click(); } }, 'Ton und Musik einstellen');
  // Gleich unter die Überschrift: am Handy hochkant passt die Tafel nicht ganz auf den Bildschirm, der Knopf läge sonst unter dem Rand
  einstTafel.firstElementChild.after(tonKnopf);
  root.append(einstTafel);
  game.on('einstellungen', () => {
    for (const [n, k] of Object.entries(schalterKnopf)) k.setAttribute('aria-checked', String(einst.wert(n)));
    for (const [n, id, k] of wahlKnoepfe) k.setAttribute('aria-checked', String(einst.wert(n) === id));
    grafikInfo();
  });
  function einstAuf(auf) {
    einstTafel.hidden = !auf;
    clearInterval(grafikUhr);
    grafikUhr = null;
    if (auf) { grafikInfo(); grafikUhr = setInterval(grafikInfo, 1000); }
    einstBtn.setAttribute('aria-expanded', String(auf));
    if (auf) einstTafel.querySelector('.hm-schalter')?.focus({ preventScroll: true });
  }
  einstBtn.addEventListener('click', (e) => { e.stopPropagation(); klappeAndereZu('einstellungen'); einstAuf(einstTafel.hidden); });
  // Passt das Menü nicht ganz ins Bild (Handy quer), zeigt ein Streifen unten, dass weitere Zeilen folgen
  const mehrUnten = () => menue.classList.toggle('hm-mehr', !menue.hidden && menue.scrollTop + menue.clientHeight < menue.scrollHeight - 4);
  menue.addEventListener('scroll', mehrUnten, { passive: true });
  window.addEventListener('resize', mehrUnten);
  function menueAuf(auf) {
    menue.hidden = !auf;
    menueBtn.setAttribute('aria-expanded', String(auf));
    if (auf) { menue.scrollTop = 0; mehrUnten(); }
  }
  menueBtn.addEventListener('click', (e) => { e.stopPropagation(); const auf = menue.hidden; klappeAndereZu('menue'); menueAuf(auf); });
  // Capture: Knöpfe anderer Module (Ton) stoppen ihren Klick, das Menü soll trotzdem zuklappen und nichts verdecken
  menue.addEventListener('click', (e) => { if (e.target.closest('button')) setTimeout(() => menueAuf(false), 0); }, true);

  // Immer nur ein Aufklapper offen: Menü, Wetter, Tagesziele, Ziel
  function klappeAndereZu(ausser) {
    if (ausser !== 'menue') menueAuf(false);
    if (ausser !== 'einstellungen') einstAuf(false);
    if (ausser !== 'ziel') { zielPanel.hidden = true; zielKnopf.setAttribute('aria-expanded', 'false'); }
    if (ausser !== 'auftrag') zielbrett.zu();
    const liste = document.querySelector('.hm-tafel ul');
    if (ausser !== 'tafel' && liste && !liste.hidden) { liste.hidden = true; liste.parentNode.querySelector('button')?.setAttribute('aria-expanded', 'false'); }
    const w = $('weather-chip');
    if (ausser !== 'wetter' && w?.getAttribute('aria-expanded') === 'true') w.click();
  }
  const klappeZu = () => klappeAndereZu(null);
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest?.('#hm-menue, #btn-menu, #hm-seite, #weather-chip, #hm-audio-popover, .hm-save-backdrop, #hm-einstellungen')) return;
    menueAuf(false);
    einstAuf(false);
    zielPanel.hidden = true;
    zielKnopf.setAttribute('aria-expanded', 'false');
    zielbrett.zu();
  }, true);
  seite.addEventListener('click', (e) => {
    const b = e.target.closest('.hm-tafel > button');
    if (b) setTimeout(() => klappeAndereZu('tafel'), 0);
  }, true);
  status.addEventListener('click', (e) => {
    if (e.target.closest('#weather-chip')) setTimeout(() => klappeAndereZu('wetter'), 0);
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') klappeZu(); });

  // ---------------------------------------------------------------- Einräumen
  function ordnen() {
    for (const id of ['money', 'rep']) {
      const x = $(id);
      if (x && x.parentNode !== status) status.append(x);
    }
    // Jahreszeit und Wetter (P95, V01/V82): kein eigenes Schild mehr in der linken Spalte, sondern ein
    // Feld in der Statuszeile neben Geld und Ruf. Am Handy nur das Symbol (und der Pegel an der Nordsee),
    // ab Tablet mit Text. Der Bericht klappt weiter in der linken Spalte auf.
    const wetterKnopf = $('weather-chip');
    if (wetterKnopf && (wetterKnopf.parentNode !== status || status.lastElementChild !== wetterKnopf)) status.append(wetterKnopf);
    if (wetterKnopf && !wetterKnopf.classList.contains('stat')) wetterKnopf.classList.add('stat', 'hm-wetter-stat');
    const ov = $('btn-overview');
    if (ov && ov.parentNode !== werkzeuge) werkzeuge.prepend(ov);
    if (ov && !ov.classList.contains('hm-rund')) { ov.className = 'hm-px hm-rund'; symbol(ov, 'uebersicht'); }
    if (werkzeuge.lastElementChild !== menueBtn) werkzeuge.append(menueBtn);
    // Kompass aus ui/kamera.js (nur sichtbar, wenn die Kamera gedreht oder geneigt ist)
    const kompass = $('btn-kompass');
    if (kompass && kompass.nextElementSibling !== menueBtn) werkzeuge.insertBefore(kompass, menueBtn);
    if (kompass && !kompass.classList.contains('hm-px')) kompass.classList.add('hm-px', 'hm-rund');
    for (const [id, text, sym] of MENUE) {
      const x = $(id);
      if (!x) continue;
      if (x.parentNode !== menue) {
        menue.append(x);
        x.classList.remove('hud-btn', 'hm-audio-btn');
        x.classList.add('hm-zeile');
        x.setAttribute('role', 'menuitem');
        if (text) x.textContent = text;
      }
      // Das Ton-Modul schreibt seinen Text neu (Ton / Stumm) und löscht dabei das Symbol
      const name = id === 'btn-sound' && x.classList.contains('hm-audio-off') ? 'stumm' : sym;
      const da = x.querySelector(':scope > .hm-sym');
      if (da && da.dataset.sym !== name) da.remove();
      if (!x.querySelector(':scope > .hm-sym')) { symbol(x, name); x.querySelector(':scope > .hm-sym').dataset.sym = name; }
      if (id === 'btn-sound' && !x.dataset.hmBeobachtet) { x.dataset.hmBeobachtet = '1'; beobachter.observe(x, { childList: true, attributes: true, attributeFilter: ['class'] }); }
    }
    const soll = MENUE.map(([id]) => $(id)).filter((x) => x && x.parentNode === menue);
    if (soll.some((x, i) => menue.children[i] !== x)) soll.forEach((x) => menue.append(x));
    const leer = !menue.querySelector('button:not([hidden])');
    if (menueBtn.hidden !== leer) menueBtn.hidden = leer;

    const wetterPanel = $('weather-panel');
    const tafel = document.querySelector('.hm-tafel');
    zielbrett.ordne();   // Hafenziel, Heute (.hm-tafel), Auftrag
    const reihe = [wetterPanel, zielbrett.brett, $('hm-kreativ')].filter(Boolean);   // hm-kreativ: Gestalten im Kreativmodus (P45)
    if (reihe.some((x, i) => seite.children[i] !== x)) reihe.forEach((x) => seite.append(x));
    if (wetterPanel && !wetterPanel.classList.contains('hm-tafel-px')) wetterPanel.classList.add('hm-px', 'hm-tafel-px');
    const tk = tafel?.querySelector(':scope > button');
    if (tk && !tk.classList.contains('hm-chip')) tk.classList.add('hm-px', 'hm-chip', 'hm-tafel-knopf');
    const tl = tafel?.querySelector('ul');
    if (tl && !tl.classList.contains('hm-tafel-px')) tl.classList.add('hm-px', 'hm-tafel-px');

    // Kassieren und Bauen: Pixel-Knöpfe
    const kassieren = $('btn-collect');
    if (kassieren && !kassieren.classList.contains('hm-px')) { kassieren.classList.add('hm-px'); kassieren.classList.remove('hud-btn'); }
    const bauen = $('btn-build');
    if (bauen && !bauen.classList.contains('hm-px')) { bauen.classList.add('hm-px'); bauen.classList.remove('hud-btn'); }
    if (bauen && !bauen.querySelector(':scope > .hm-sym')) symbol(bauen, 'bauen');
    if (bottom.firstElementChild !== zeit) bottom.prepend(zeit);
  }
  let wartet = false;
  const beobachter = new MutationObserver(() => {
    if (wartet) return;
    wartet = true;
    queueMicrotask(() => { wartet = false; ordnen(); });
  });
  beobachter.observe(top, { childList: true });
  beobachter.observe(bottom, { childList: true });
  beobachter.observe(root, { childList: true });
  ordnen();

  // ---------------------------------------------------------------- Laufend
  let geplant = false;
  const plane = () => {
    if (geplant) return;
    geplant = true;
    requestAnimationFrame(() => { geplant = false; zeichneZiel(); });
  };
  game.on('sim:change', plane);
  game.on('sim:stageUp', () => { zielSchluessel = ''; plane(); });
  game.on('sim:regionDone', () => { zielSchluessel = ''; plane(); });
  game.on('sim:seasonEnd', () => { zielSchluessel = ''; plane(); });
  game.on('sim:seasonStart', () => { zielSchluessel = ''; plane(); });
  game.on('spielstand-geladen', plane);
  for (const ev of ['bauen:abschnitt', 'bauen:abschnittFertig', 'bauen:zurueck']) game.on(ev, plane);
  game.on('ready', () => { ordnen(); plane(); zeigeTempo(); setTimeout(ordnen, 600); });
  game.on('tap', () => klappeZu());
  plane();
  zeigeTempo();

  game.oberflaeche = { ordnen, klappeZu, tempo: waehleTempo, menue: (auf) => menueAuf(auf !== false) };
}
