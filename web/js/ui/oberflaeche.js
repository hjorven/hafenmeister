// Oberfläche: von Grund auf neu, ein Pixel-Stil für PC, Tablet und Handy.
// Aussehen: web/css/oberflaeche/. Konzept und Begründung: docs/ui/oberflaeche.md.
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
import { tastaturModus, fokusZurueck, pfeilWahl } from './fenster.js';
import { LESBARKEIT_CSS } from './lesbarkeit-stil.js';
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
  // Lesbarkeit und Barrierefreiheit (W2-23): Fokus nur bei Tastatur, Tippflächen 44 px, Schrift ab 12 px, Kontrast
  document.head.append(el('style', { id: 'hm-lesbarkeit' }, LESBARKEIT_CSS));
  document.body.classList.add('hm-neu');
  tastaturModus();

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
    // Kein Ausbau mehr: nur noch Saisonziele. Bevor sie angelegt sind, kein Schild (nicht kurz "Geschafft", W2-25)
    if (sim.state.regionDone && !ausbauNachRegion) return game.aufstieg?.zielDaten?.() ?? null;
    const rg = ausbauNachRegion ? null : sim.regionGoal?.();
    if (rg?.active) {
      const g = rg.goal;
      const zeilen = [
        // Es zählen nur Kreuzfahrtschiffe und Flottenbesuche (data/services.js GROSSSCHIFF_BESUCHE), nicht Windjammer oder Fähre
        { name: 'Kreuzfahrt- und Flottenbesuche', ist: Math.min(rg.visits, g.bigVisits), soll: g.bigVisits, text: `${Math.min(rg.visits, g.bigVisits)} von ${g.bigVisits}` },
        { name: 'Ruf', ist: rg.reputation, soll: g.reputation, text: `${num1(rg.reputation)} von ${num1(g.reputation)}` },
      ];
      if (g.allBerths) zeilen.push({ name: 'Alle Plätze gebaut', ist: rg.openBerths ? 0 : 1, soll: 1, text: rg.openBerths ? `noch ${rg.openBerths}` : 'fertig' });
      const fertig = rg.done || rg.ok;
      return { titel: fertig ? 'Geschafft' : 'Hafenziel', kopf: fertig ? 'Das Ziel der Region ist geschafft.' : 'Letztes Ziel der Region. Große Schiffe heißt: Kreuzfahrtschiffe und Flottenbesuche.', zeilen, fertig, aktion: null };
    }
    const adv = sim.canAdvanceStage?.();
    if (!adv?.goal) return null;
    // P95 (V03): Am Anfang (Stufe 1) erscheint das Hafenziel erst, wenn sich der Zähler bewegen kann: mit dem
    // ersten Gast, der gezählt ist. Vorher stand "Ausbau 1/3" schon in der ersten Minute im Bild.
    if (zielVerborgen(sim.state, adv)) return null;
    const g = adv.goal;
    const geld = sim.state.money;
    // Ausbau in Bauabschnitten (ui/bauen/, Roadmap P18): die Kasse zaehlt gegen den naechsten Abschnitt
    const ab = game.bauen?.ausbau?.();
    const abschnitte = ab && ab.n > 1;
    const begonnen = abschnitte && (ab.fertig > 0 || ab.imBau);
    const preis = abschnitte ? ab.preis : g.cost;
    const nr = abschnitte ? Math.min(ab.n, ab.fertig + 1) : 1;
    const kasse = { name: 'Kasse', ist: Math.min(geld, preis), soll: preis, text: `${euro(Math.min(geld, preis))} von ${euro(preis)}` };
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
    // Schild mit einer Bedeutung je Titel (W2-25, Welle 1 s23 C2, ziele C1): "Ausbau" mit Punkten für die
    // erfüllten Bedingungen, "Baustelle 1/2" für fertige Abschnitte. Vorher hieß beides "Ausbau 1/3" bzw. "0/2".
    return {
      titel: begonnen ? 'Baustelle' : 'Ausbau',   // "Stufe 2" in Stufe 1 las sich wie die aktuelle Stufe
      kopf: `Nächster Ausbau: ${g.name ?? 'Hafen erweitern'}${abschnitte ? `, Abschnitt ${nr} von ${ab.n}` : ''}`,
      zeilen, fertig: bereit,
      zahl: begonnen && !bereit ? `${ab.fertig}/${ab.n}` : undefined,
      punkte: !begonnen && !bereit ? zeilen.map((z) => z.ist >= z.soll) : undefined,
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

  let zielSchluessel = '';
  function zeichneZiel() {
    const d = zielDaten();
    ziel.hidden = !d;
    if (!d) return;
    const gezaehlt = d.zeilen.filter((z) => !z.ohneBalken);
    const erfuellt = gezaehlt.filter((z) => z.ok ?? z.ist >= z.soll).length;
    const schluessel = JSON.stringify([d.titel, d.kopf, d.zahl, d.punkte, d.fertig, d.zeilen.map((z) => z.text), d.wahl?.karten?.map((k) => k.soll), zielPanel.hidden]);
    if (schluessel === zielSchluessel) return;
    zielSchluessel = schluessel;
    ziel.classList.toggle('fertig', d.fertig);
    // Punkte statt "2/3": erfüllte Bedingungen des Ausbaus (eine Bedeutung, kein Verwechseln mit Abschnitten)
    const zahl = d.punkte
      ? el('span', { class: 'hm-chip-zahl hm-ziel-punkte', 'aria-hidden': 'true', style: 'display:inline-flex;gap:3px;align-items:center' },
        d.punkte.map((an) => el('i', { style: `display:inline-block;width:6px;height:6px;background:${an ? 'currentColor' : 'transparent'};box-shadow:inset 0 0 0 1px currentColor` })))
      : el('span', { class: 'hm-chip-zahl' }, d.zahl ?? (d.fertig ? 'bereit' : `${erfuellt}/${gezaehlt.length}`));
    zielKnopf.replaceChildren(
      el('i', { class: 'hm-sym', 'aria-hidden': 'true', style: '--sym: var(--px-flagge)' }),
      el('span', { class: 'hm-chip-text' }, d.titel),
      zahl,
    );
    zielKnopf.setAttribute('aria-label', `${d.titel}. ${d.kopf}. ${d.zahlText ?? `${erfuellt} von ${gezaehlt.length} erfüllt`}.`);
    if (zielPanel.hidden) return;
    zielPanel.replaceChildren(
      el('p', { class: 'hm-klapp-kopf' }, d.kopf),
      ...d.zeilen.map((z) => {
        // Zeilen ohne Balken (Vorschau im Winter): nur Name und Text
        if (z.ohneBalken) return el('div', { class: 'hm-balken-zeile' }, el('span', { class: 'hm-balken-name', style: 'white-space:nowrap' }, z.name), el('span', { class: 'hm-balken-wert' }, z.text));
        const anteil = z.soll > 0 ? Math.max(0, Math.min(1, z.ist / z.soll)) : 1;
        const ok = z.ok ?? anteil >= 1;
        return el('div', { class: `hm-balken-zeile${ok ? ' ok' : ''}` },
          // kein Umbruch in Name und Wert (s23 C3); die Kasse heißt nur "Kasse", der Abschnitt steht im Kopf
          el('span', { class: 'hm-balken-name', style: 'white-space:nowrap' }, z.name),
          el('span', { class: 'hm-balken-wert', style: 'white-space:nowrap' }, z.text),
          el('span', { class: 'hm-balken' }, el('i', { style: `width:${Math.round(anteil * 100)}%` })));
      }),
      // Saisonkarten zur Wahl (W2-25, features/saisonziele-regeln.js): drei Knöpfe mit Titel, Satz und Soll
      ...(d.wahl ? [el('p', { class: 'hm-klapp-kopf' }, d.wahl.titel), ...d.wahl.karten.map((k) =>
        el('button', { type: 'button', class: 'hm-px hm-knopf hm-ziel-karte', style: `display:block;width:100%;text-align:left;white-space:normal;margin:${innerHeight < 500 ? 2 : 4}px 0;padding:${innerHeight < 500 ? '3px 8px' : '6px 8px'}`, 'data-karte': k.id,
          onclick: (e) => { e.stopPropagation(); k.tun(); zielSchluessel = ''; zeichneZiel(); } },
        el('b', { style: 'display:block' }, k.titel),
        // quer am Handy (wenig Höhe) nur das Soll, damit alle drei Karten ohne Rollen passen
        el('span', { style: 'display:block;font-size:0.9em' }, innerHeight < 500 ? k.soll : `${k.soll}. ${k.text}`)))] : []),
      // replaceChildren schreibt null als Text "null" (Stufe 6 hat keine Aktion): leere Liste statt null
      ...(d.aktion ? [el('button', { type: 'button', class: 'hm-px hm-knopf hm-primaer', onclick: () => { klappeZu(); d.aktion.tun(); } }, d.aktion.text)] : []),
    );
    passeZielHoehe();
  }
  // Quer am Handy (320 bis 342 px Höhe) lief die Tafel unter die Zeitsteuerung, der Knopf war weg (quer B5).
  // Die Tafel endet über der Zeitsteuerung (oder dem Bildrand) und rollt, wenn der Inhalt nicht passt.
  function passeZielHoehe() {
    zielPanel.style.maxHeight = '';
    zielPanel.style.overflowY = '';
    const p = zielPanel.getBoundingClientRect();
    const r = zeit.getBoundingClientRect();
    const zeitDa = r.height > 0 && zeit.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) !== false;
    const unterKante = zeitDa && r.left < p.right && r.right > p.left && r.top > p.top ? r.top : innerHeight;
    const platz = Math.floor(unterKante - p.top - 6);
    // Nur wenn die Tafel sonst unten anstößt (quer, kleine Fenster); sonst gilt die Höhe aus dem CSS
    if (platz > 80 && (p.bottom > unterKante - 6 || innerHeight < 500)) {
      zielPanel.style.maxHeight = `${platz}px`;
      zielPanel.style.overflowY = 'auto';
    }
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
  // Zwei Spalten (W2-23, quer C2): links die Schalter, rechts die Wahlen mit der Grafik zuerst. Am Handy hochkant
  // sind die Spalten unsichtbar (display: contents), dort bleibt es eine Liste; ab 700 px Breite und quer
  // stehen sie nebeneinander, damit die Grafik-Wahl auf Tablet und PC ohne Rollen zu sehen ist.
  const spalteSchalter = el('div', { class: 'hm-einst-spalte hm-einst-schalter' });
  const spalteWahlen = el('div', { class: 'hm-einst-spalte hm-einst-wahlen' });
  einstTafel.append(spalteSchalter, spalteWahlen);
  for (const sch of SCHALTER) {
    if (sch.nurTouch && !touch) continue;
    const k = el('button', {
      type: 'button', role: 'switch', class: 'hm-schalter', 'aria-checked': String(einst.wert(sch.name)),
      onclick: () => einst.setze(sch.name, !einst.wert(sch.name)),
    }, el('span', { class: 'hm-schalter-text' }, el('strong', {}, sch.titel), el('span', {}, sch.text)), el('i', { class: 'hm-schalter-griff', 'aria-hidden': 'true' }));
    schalterKnopf[sch.name] = k;
    spalteSchalter.append(k);
  }
  const wahlKnoepfe = [];
  const grafikZuerst = [...WAHLEN.filter((w) => w.name === 'grafik'), ...WAHLEN.filter((w) => w.name !== 'grafik')];
  for (const w of grafikZuerst) {
    const gruppe = el('div', { class: 'hm-wahl-stufen', role: 'radiogroup', 'aria-label': w.titel });
    for (const [id, name] of w.stufen) {
      // Ein Tab-Halt je Wahl (der gewählte Knopf), Pfeiltasten wechseln die Stufe (barriere C4, Roving Tabindex)
      const an = einst.wert(w.name) === id;
      const k = el('button', { type: 'button', role: 'radio', 'aria-checked': String(an), tabindex: an ? '0' : '-1', onclick: () => einst.setze(w.name, id) }, name);
      wahlKnoepfe.push([w.name, id, k]);
      gruppe.append(k);
    }
    pfeilWahl(gruppe, (k) => k.click());
    const textTeile = [el('strong', {}, w.titel), el('span', {}, w.text)];
    // P103: unter der Grafik-Wahl steht, wie viele Bilder das Gerät gerade schafft (für Messungen am echten Handy)
    if (w.name === 'grafik') textTeile.push(el('span', { id: 'hm-grafik-info', class: 'hm-grafik-info' }));
    spalteWahlen.append(el('div', { class: 'hm-wahl' }, el('span', { class: 'hm-schalter-text' }, ...textTeile), gruppe));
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
    for (const [n, id, k] of wahlKnoepfe) {
      k.setAttribute('aria-checked', String(einst.wert(n) === id));
      k.tabIndex = einst.wert(n) === id ? 0 : -1;
    }
    grafikInfo();
  });
  // Verlauf unten, solange noch Zeilen unter dem Rand liegen (CSS in ui/lesbarkeit-stil.js)
  const einstMehr = () => einstTafel.classList.toggle('hm-mehr', !einstTafel.hidden && einstTafel.scrollTop + einstTafel.clientHeight < einstTafel.scrollHeight - 4);
  einstTafel.addEventListener('scroll', einstMehr, { passive: true });
  window.addEventListener('resize', einstMehr);
  // Fokus beim Schließen zurück auf den Menü-Knopf (barriere C4): die Tafel kam aus dem Menü
  const einstFokus = fokusZurueck(einstTafel, () => menueBtn);
  function einstAuf(auf, perTastatur = false) {
    const war = !einstTafel.hidden;
    einstTafel.hidden = !auf;
    clearInterval(grafikUhr);
    grafikUhr = null;
    if (auf) { grafikInfo(); grafikUhr = setInterval(grafikInfo, 1000); }
    einstBtn.setAttribute('aria-expanded', String(auf));
    // Fokus in die Tafel nur bei Tastatur (C4, quer C8): nach einem Fingertipp stand sonst ein gelber Rahmen
    // um "Schilder mit Form", der wie eine Auswahl aussah
    if (auf) { einstTafel.scrollTop = 0; einstMehr(); }
    if (auf && perTastatur) einstTafel.querySelector('.hm-schalter')?.focus({ preventScroll: true });
    if (!auf && war) einstFokus();
  }
  einstBtn.addEventListener('click', (e) => { e.stopPropagation(); klappeAndereZu('einstellungen'); einstAuf(einstTafel.hidden, e.detail === 0); });
  // Passt das Menü nicht ganz ins Bild (Handy quer), zeigt ein Streifen unten, dass weitere Zeilen folgen
  const mehrUnten = () => menue.classList.toggle('hm-mehr', !menue.hidden && menue.scrollTop + menue.clientHeight < menue.scrollHeight - 4);
  menue.addEventListener('scroll', mehrUnten, { passive: true });
  window.addEventListener('resize', mehrUnten);
  window.addEventListener('resize', () => { if (!zielPanel.hidden) passeZielHoehe(); });
  const menueFokus = fokusZurueck(menue, () => menueBtn);
  function menueAuf(auf, perTastatur = false) {
    const war = !menue.hidden;
    menue.hidden = !auf;
    menueBtn.setAttribute('aria-expanded', String(auf));
    if (auf) { menue.scrollTop = 0; mehrUnten(); }
    // Per Tastatur geöffnet: erster Eintrag hat den Fokus, Pfeiltasten wandern (Menü-Muster)
    if (auf && perTastatur) menue.querySelector('button:not([hidden])')?.focus({ preventScroll: true });
    if (!auf && war) menueFokus();
  }
  menueBtn.addEventListener('click', (e) => { e.stopPropagation(); const auf = menue.hidden; klappeAndereZu('menue'); menueAuf(auf, e.detail === 0); });
  menue.addEventListener('keydown', (e) => {
    const knoepfe = [...menue.querySelectorAll('button:not([hidden])')];
    const i = knoepfe.indexOf(document.activeElement);
    const ziel = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: knoepfe.length - 1 }[e.key];
    if (ziel === undefined || !knoepfe.length) return;
    e.preventDefault();
    knoepfe[(ziel + knoepfe.length) % knoepfe.length].focus();
  });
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
  // Wetterbericht quer: Höhe bis über die Zeitsteuerung (quer B2), wie die Ziel-Tafel
  const wetterHoehe = () => {
    const wp = $('weather-panel');
    if (!wp) return;
    wp.style.maxHeight = '';
    if (wp.hidden || innerHeight >= 500 || innerWidth <= innerHeight) return;
    const p = wp.getBoundingClientRect();
    const r = zeit.getBoundingClientRect();
    const unten = r.height > 0 && r.top > p.top ? r.top : innerHeight;
    const platz = Math.floor(unten - p.top - 6);
    if (platz > 80) wp.style.maxHeight = `${platz}px`;
  };
  status.addEventListener('click', (e) => { if (e.target.closest('#weather-chip')) setTimeout(wetterHoehe, 0); });
  window.addEventListener('resize', wetterHoehe);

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

    // Tab-Reihenfolge folgt dem Bild (barriere C7): oben (Kasse, Ruf, Wetter, Übersicht, Menü), dann die linke
    // Spalte (Ziel, Heute, Auftrag), dann unten (Zeit, Kassieren, Bauen). Vorher kam die Spalte nach Bauen.
    // Die Spalte hat ihre eigene Ebene (z-index 15, offen 36, kein Geschwister teilt sie): Verschieben ändert die Überdeckung nicht.
    if (top.parentNode === seite.parentNode && top.nextElementSibling !== seite) top.after(seite);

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
  for (const ev of ['bauen:abschnitt', 'bauen:abschnittFertig', 'bauen:zurueck']) game.on(ev, plane);
  game.on('ready', () => { ordnen(); plane(); zeigeTempo(); setTimeout(ordnen, 600); });
  game.on('tap', () => klappeZu());
  plane();
  zeigeTempo();

  game.oberflaeche = { ordnen, klappeZu, tempo: waehleTempo, menue: (auf) => menueAuf(auf !== false) };
}
