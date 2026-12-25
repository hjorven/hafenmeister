// Tagesabschluss: eine kleine Karte am Ende jedes Tages, was der Tag gebracht hat.
// Beschreibung: docs/tagesabschluss.md. Aussehen: web/css/tagesabschluss.css.
//
// - Daten liefern die Spielregeln: Ereignis 'sim:dayEnd' mit e.bericht (sim.tagesbericht), der
//   Verlauf der letzten 30 Tage steht in state.stats.verlauf, der laufende Tag in game.sim.tagesbericht().
// - Karte: Einnahmen je Quelle (Liegegeld, Pacht, Gastronomie, Services, Tagesziele), Ausgaben,
//   Boote (angelegt, abgereist mit Bewertung, weitergefahren), Ruf vorher und nachher, bester Tag,
//   die letzten sieben Tage als Balken und ein Hinweis, was morgen mehr bringt.
// - Am Tagesende kommt nur ein kleiner Zettel mit der Summe in den Meldeplatz (ui/meldungen.js); antippen öffnet
//   die Karte. Von selbst erscheint die Karte nur, wer "Abends zeigen" einschaltet (Schichttest 15.11.: sie lag
//   bis zu 14 s mitten über Bojen und Stegkopf, während das Spiel lief; Jorven: Meldungen klein an einer Stelle).
// - Menü: "Tagesabschluss" öffnet die Karte jederzeit, mit Blättern durch die letzten Tage.
// - Münzen über Gebäuden: Bei der Abrechnung der Services steigt über jeder Anlage eine Münze mit dem Betrag auf.
// - Abendzeile (P94, ui/abendzeile.js): Post, neue Stammgäste und Dauerlieger-Nachrichten sammeln sich über den Tag
//   und stehen abends als eine Zeile auf Zettel und Karte (bericht.abend), statt jede als eigene Meldung.
// - Abrechnung als Belohnung (W2-38, Welle-1-Ideen cozy I2/N9): Auf dem Zettel zählt die Tagessumme hoch, beim
//   ersten Öffnen der Karte eines Tages kommen die Zeilen nacheinander, jede mit einem leisen Münzklick im Takt der
//   Musik, die Summe läuft mit, "Rekord" fällt am Ende als Stempel. Antippen überspringt. "Weniger Bewegung"
//   zeigt alles sofort. Die Standzeit von Zettel und Karte läuft erst nach dem Hochzählen.
//
// Schnittstelle: game.tagesabschluss = { zeige(tag?), schliesse(), offen(), beschaeftigt() }
//   beschaeftigt(): Karte oder Zettel sind zu sehen. Wenn beides wieder weg ist, kommt 'tagesabschluss:fertig'.
//   Andere Morgen-Fenster (Kartenwahl der Tagesziele) warten darauf: erst der Abschluss, dann die Wahl.

import { SERVICE_BY_ID } from '../data/services.js';
import { VORRANG } from './meldungen.js';
import { merke as merkeAbend, kurz as abendKurz, saetze as abendSaetze, PERSON } from './abendzeile.js';
import { wort } from '../core/geraet.js';

const QUELLE_NAME = {
  liegegeld: 'Liegegeld',
  pacht: 'Pacht',
  gastro: 'Gastronomie',
  services: 'Services',
  tagesziele: 'Tagesziele',
  saisonziele: 'Saisonziele',
  sonstiges: 'Sonstiges',
};
const QUELLE_TEXT = {
  pacht: 'Dauerlieger und stationierte Boote',
  gastro: 'Tagesgäste der Fahrgastschiffe',
};
const REIHENFOLGE = ['liegegeld', 'pacht', 'gastro', 'services', 'tagesziele', 'sonstiges'];
// Beim Rundgang und über Nacht zahlen Gäste nur einen Anteil (rules.uncollectedShare); Trinkgeld kommt mit P12
const LIEGEGELD_TEXT = { kassiert: 'selbst eingestrichen', rundgang: 'beim Rundgang', nacht: 'über Nacht', strichtrinkgeld: 'Trinkgeld (Kassierstrich)', trinkgeld: 'Trinkgeld großer Boote', leinen: 'Trinkgeld (Leinen angenommen)', nebenkosten: 'Nebenkosten (Hafenbüro)', boje: 'Bojengeld über Nacht', funk: 'Bonus für frei gehaltene Boxen (Funk)' };
const AUSGABE_NAME = { bau: 'Bauen', ausbau: 'Ausbau des Hafens', services: 'Services', pacht: 'Pacht zurückgezahlt', winter: 'Winterarbeiten', fest: 'Hafenfest vorbereiten' };
// Pacht (features/dauerlieger.js): Saisonpacht im Voraus, sonst die abendliche Pacht der Fischer und Dienste
const PACHT_TEXT = { saison: 'Saisonpacht im Voraus' };
const WEG_TEXT = {
  queueFull: 'Wartebojen voll',
  patience: 'zu lange gewartet',
  evening: 'abends ohne Platz',
  weggeschickt: 'weggeschickt',
};

const AUTO_SCHLIESSEN = 14;          // Sekunden echter Zeit, bis die Karte von selbst geht
const ZETTEL_SEKUNDEN = 5;
const ZETTEL_SEKUNDEN_ABEND = 8;      // mit Abendzeile: eine Zeile mehr zu lesen
const SPEICHER = 'hm-tagesabschluss-auto';
// Hochzählen (W2-38): Abstand der Zeilen ohne Musik, Dauer der Summe, so viele Münzklicks höchstens
const ZAEHL = { schritt: 0.2, schrittMin: 0.14, schrittMax: 0.3, summe: 1, zeilenMax: 12, zettelKlicks: 4, klickLaut: 0.4 };

const ganz = (n) => Math.round(n).toLocaleString('de-DE');
const euro = (n) => `${ganz(n)} €`;
const num1 = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'onclick') e.addEventListener('click', v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}

function leseAuto() {
  try { return localStorage.getItem(SPEICHER) === 'an'; } catch { return false; }
}
function schreibeAuto(an) {
  try { localStorage.setItem(SPEICHER, an ? 'an' : 'aus'); } catch { /* privates Fenster */ }
}

/** Ein Hinweis, was morgen mehr bringt (oder null). Reihenfolge: was am meisten Geld kostet zuerst. */
export function hinweis(b, rules = {}) {
  const share = rules.uncollectedShare ?? 0.5;
  const d = b.details?.liegegeld ?? {};
  const halb = (d.rundgang || 0) + (d.nacht || 0);
  const voll = (b.weggefahren?.queueFull || 0) + (b.weggefahren?.evening || 0);
  if (halb > 0 && share > 0 && share < 1) {
    const entgangen = Math.round(halb / share - halb);
    return `${euro(entgangen)} Liegegeld sind liegen geblieben. Wer die Münzen am Tag selbst einstreicht, bekommt den vollen Betrag.`;
  }
  if (voll > 0) return `${voll === 1 ? 'Ein Boot ist' : `${voll} Boote sind`} weitergefahren, weil keine Box frei war. Mehr Liegeplätze bringen mehr Gäste.`;
  if (b.weggefahren?.patience > 0) {
    const n = b.weggefahren.patience;
    return `${n === 1 ? 'Ein Boot hat' : `${n} Boote haben`} zu lange an der Boje gewartet. Zieh wartende Boote früher in eine Box.`;
  }
  if (b.bewertung != null && b.bewertung < 3) return 'Die Gäste waren unzufrieden. Wünsche wie Strom und Wasser bringen bessere Bewertungen.';
  if (b.ziele?.gesamt > 0 && b.ziele.erledigt === 0) return 'Dein Tagesziel links an der Tafel bringt eine Belohnung, wenn du es schaffst.';
  return null;
}

/**
 * Takt der Musik für die Münzklicks (W2-38): { erst, schritt } in Sekunden ab jetzt. Spielt ein Stück, liegen die
 * Klicks auf seinen Achteln (bei schnellen Stücken auf jedem zweiten), sonst gleichmäßig im Abstand ZAEHL.schritt.
 * Liest den Zustand der Musik nur (audio.js und musik.js bleiben unverändert, W2-30): _mus.naechster ist der Beginn
 * des nächsten geplanten Takts, e die Dauer eines Achtels.
 */
export function musikRaster(audio) {
  const ohne = { erst: 0, schritt: ZAEHL.schritt };
  try {
    const m = audio?._mus;
    const jetzt = audio?.ctx?.currentTime;
    if (!m?.stueck || !Number.isFinite(jetzt) || !Number.isFinite(m.naechster) || audio.settings?.stumm) return ohne;
    const takt = m.stueck.takte?.[Math.max(0, (m.idx ?? 1) - 1)] ?? m.stueck;
    let e = Number(takt?.e ?? m.stueck.e);
    if (!(e > 0.05)) return ohne;
    let schritt = e;
    while (schritt < ZAEHL.schrittMin) schritt += e;
    if (schritt > ZAEHL.schrittMax) return ohne;
    // nächster Achtel-Schlag nach jetzt: Raster liegt auf naechster (Taktbeginn), Abstand e
    const ab = (((m.naechster - jetzt) % e) + e) % e;
    return { erst: ab, schritt };
  } catch {
    return ohne;
  }
}

export function init(game) {
  if (typeof document === 'undefined') return;
  const root = document.getElementById('game') || document.body;

  // Eigene Stile, relativ zu diesem Modul (Pages-Pfad /hafenmeister/ bleibt richtig)
  if (!document.getElementById('hm-tagesabschluss-css')) {
    document.head.append(el('link', { id: 'hm-tagesabschluss-css', rel: 'stylesheet', href: new URL('../../css/tagesabschluss.css', import.meta.url).href }));
  }

  const karte = el('section', { id: 'hm-tagesabschluss', class: 'hm-ta hm-px', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'hm-ta-titel', hidden: true });
  const zettel = el('button', { type: 'button', id: 'hm-ta-zettel', class: 'hm-ta-zettel hm-px', hidden: true });
  const menueKnopf = el('button', { type: 'button', id: 'btn-tagesabschluss', class: 'hm-zeile' }, 'Tagesabschluss');
  const muenzen = el('div', { class: 'hm-ta-muenzen', 'aria-hidden': 'true' });
  // Ins Menü räumt ui/oberflaeche.js den Knopf ein (Liste MENUE)
  root.append(karte, zettel, muenzen, menueKnopf);

  let gezeigt = null;           // Tag des gezeigten Berichts (null = laufender Tag)
  let restzeit = 0;             // Sekunden bis zum Schließen, 0 = bleibt offen
  let zettelZeit = 0;
  let angefasst = false;

  const sim = () => game.sim;
  const verlauf = () => sim()?.verlauf?.() ?? sim()?.state?.stats?.verlauf ?? [];

  // tag: Nummer eines abgeschlossenen Tages oder 'jetzt' für den laufenden Tag
  function berichtFuer(tag) {
    if (tag === 'jetzt') {
      const b = sim()?.tagesbericht?.();
      return b ? { ...b, laufend: true } : null;
    }
    return verlauf().find((b) => b.tag === tag) ?? null;
  }

  // ------------------------------------------------------------ Karte zeichnen
  function zeile(name, betrag, { klein = null, klasse = '', zusatz = null } = {}) {
    return el('div', { class: `hm-ta-zeile ${klasse}` },
      el('span', { class: 'hm-ta-name' }, name, klein ? el('small', {}, klein) : null),
      zusatz ? el('span', { class: 'hm-ta-zusatz' }, zusatz) : null,
      el('span', { class: 'hm-ta-betrag' }, betrag));
  }

  function balken(b) {
    const tage = verlauf().filter((x) => x.tag <= b.tag).slice(-7);
    if (b.laufend) tage.push(b);
    if (tage.length < 2) return null;
    const max = Math.max(1, ...tage.map((x) => x.summe));
    const bestTag = sim()?.state?.stats?.besterTag?.tag;
    // Antippen öffnet die Statistik der letzten 30 Tage (ui/statistik.js, P41) mit diesem Tag
    const statistik = game.statistik?.oeffnen ? () => { const tag = b.laufend ? null : b.tag; schliesse(); game.statistik.oeffnen(tag); } : null;
    return el(statistik ? 'button' : 'div', statistik
      ? { type: 'button', class: 'hm-ta-balken hm-ta-zur-statistik', title: 'Statistik der letzten 30 Tage', 'aria-label': `Einnahmen der letzten ${tage.length} Tage, Statistik öffnen`, onclick: statistik }
      : { class: 'hm-ta-balken', role: 'img', 'aria-label': `Einnahmen der letzten ${tage.length} Tage` },
      ...tage.map((x) => el('div', { class: `hm-ta-saeule${x.tag === b.tag ? ' heute' : ''}${x.tag === bestTag ? ' best' : ''}`, title: `Tag ${x.tag}: ${euro(x.summe)}` },
        el('i', { style: { height: `${Math.max(4, Math.round((x.summe / max) * 100))}%` } }),
        el('span', {}, String(x.tag)))));
  }

  function zeichne(b) {
    const rules = sim()?.ctx?.rules ?? {};
    const laufend = !!b.laufend;
    // Rekord erst, wenn es einen Tag davor zu schlagen gab
    const rekord = !laufend && b.rekord && b.besterTag?.summe > 0;
    const titel = laufend ? `Tag ${b.tag} bis jetzt` : `Tag ${b.tag} geschafft`;
    const alle = verlauf();
    const idx = laufend ? alle.length : alle.findIndex((x) => x.tag === b.tag);
    const vor = idx > 0 ? alle[idx - 1] : null;
    const nach = laufend ? null : idx >= 0 && idx < alle.length - 1 ? alle[idx + 1] : { tag: 'jetzt' };

    const kopf = el('header', { class: 'hm-ta-kopf' },
      el('button', { type: 'button', class: 'hm-ta-blaettern', 'aria-label': 'Tag davor', disabled: !vor, onclick: () => zeige(vor.tag) }, el('i', { class: 'hm-sym hm-ta-links-sym', 'aria-hidden': 'true', style: '--sym: var(--px-pfeil)' })),
      el('div', { class: 'hm-ta-kopftext' },
        el('h2', { id: 'hm-ta-titel' }, titel),
        el('p', { class: 'hm-ta-summe' + (b.summe > 0 ? '' : ' null') },
          el('i', { class: 'hm-ta-muenze-sym', 'aria-hidden': 'true' }),
          el('span', { class: 'hm-ta-zahl' }, `+ ${euro(b.summe)}`),
          rekord ? el('span', { class: 'hm-ta-rekord' }, 'Rekord') : null)),
      el('button', { type: 'button', class: 'hm-ta-blaettern', 'aria-label': 'Tag danach', disabled: !nach, onclick: () => zeige(nach.tag) }, el('i', { class: 'hm-sym', 'aria-hidden': 'true', style: '--sym: var(--px-pfeil)' })),
      el('button', { type: 'button', class: 'hm-zu', 'aria-label': 'Schließen', onclick: () => schliesse() }));

    // Einnahmen je Quelle
    const einnahmen = el('div', { class: 'hm-ta-block' });
    const quellen = REIHENFOLGE.filter((q) => (b.einnahmen?.[q] || 0) > 0);
    for (const q of Object.keys(b.einnahmen || {})) if (!quellen.includes(q) && b.einnahmen[q] > 0) quellen.push(q);
    if (!quellen.length) einnahmen.append(el('p', { class: 'hm-ta-leer' }, laufend ? 'Noch nichts eingenommen.' : 'Heute kam kein Geld herein.'));
    for (const q of quellen) {
      let klein = QUELLE_TEXT[q] ?? null;
      let zusatz = null;
      const d = b.details?.[q];
      if (q === 'liegegeld' && d) {
        const teile = Object.entries(LIEGEGELD_TEXT).filter(([k]) => d[k] > 0).map(([k, t]) => `${euro(d[k])} ${t}`);
        if (teile.length > 1 || (teile.length === 1 && !d.kassiert)) klein = teile.join(', ');
      }
      if (q === 'pacht' && d) {
        const teile = Object.entries(PACHT_TEXT).filter(([k]) => d[k] > 0).map(([k, t]) => `${t} ${euro(d[k])}`);
        if (teile.length) klein = teile.join(', ');
      }
      if (q === 'services' && d) {
        const top = Object.entries(d).sort((x, y) => y[1] - x[1]);
        const namen = top.slice(0, 3).map(([id, v]) => `${SERVICE_BY_ID[id]?.name ?? id} ${euro(v)}`);
        if (top.length > 3) namen.push(`${top.length - 3} weitere`);
        klein = namen.join(', ');
      }
      if (q === 'sonstiges' && d?.startgeschenk) klein = 'Geschenk fürs erste Bauwerk';
      if (q === 'sonstiges' && d?.verleih) klein = [klein, `Ruderboot-Verleih ${euro(d.verleih)}`].filter(Boolean).join(', ');   // features/anfang.js (P98)
      if (q === 'sonstiges' && d?.strand) klein = [klein, `Kanus am Poller ${euro(d.strand)}`].filter(Boolean).join(', ');
      if (q === 'sonstiges' && d?.regatta) klein = [klein, `Startgeld der Regatta ${euro(d.regatta)}`].filter(Boolean).join(', ');   // events/vorbereiten.js
      if (q === 'sonstiges' && d?.havarie) klein = [klein, `Schlepplohn für Havaristen ${euro(d.havarie)}`].filter(Boolean).join(', ');   // features/havarie.js (P37)
      if (q === 'sonstiges' && d?.hansewoche) klein = [klein, `Festgeld der Hanse-Woche ${euro(d.hansewoche)}`].filter(Boolean).join(', ');
      if (q === 'sonstiges' && d?.kutterkorso) klein = [klein, `Festgeld vom Kutterkorso ${euro(d.kutterkorso)}`].filter(Boolean).join(', ');
      // features/hafenfest-regeln.js (P38): Standgeld der Marktstände, Erstattung beim Absagen
      if (q === 'sonstiges' && d?.hafenfest) klein = [klein, `Standgeld beim Hafenfest ${euro(d.hafenfest)}`].filter(Boolean).join(', ');
      if (q === 'sonstiges' && d?.postkarte) klein = [klein, `Honorar für Postkarten ${euro(d.postkarte)}`].filter(Boolean).join(', ');   // features/fotoauftraege.js (P43)
      if (q === 'sonstiges' && d?.festAbgesagt) klein = [klein, `Hafenfest abgesagt, zurück ${euro(d.festAbgesagt)}`].filter(Boolean).join(', ');
      if (q === 'sonstiges' && d?.parkplatz) klein = [klein, `Parkplatz am Ufer ${euro(d.parkplatz)}`].filter(Boolean).join(', ');   // features/naturecke.js (P52)
      if (q === 'tagesziele' && b.ziele?.gesamt) zusatz = `${b.ziele.erledigt} von ${b.ziele.gesamt}`;
      einnahmen.append(zeile(QUELLE_NAME[q] ?? q, euro(b.einnahmen[q]), { klein, zusatz }));
    }
    if (!(b.einnahmen?.tagesziele > 0) && b.ziele?.gesamt) {
      einnahmen.append(zeile('Tagesziele', '0 €', { zusatz: `${b.ziele.erledigt} von ${b.ziele.gesamt}`, klasse: 'leise' }));
    }

    // Ausgaben
    const ausgaben = b.ausgabenSumme > 0
      ? el('div', { class: 'hm-ta-block hm-ta-aus' },
        ...Object.entries(b.ausgaben).filter(([, v]) => v > 0)
          .map(([k, v]) => zeile(AUSGABE_NAME[k] ?? k, `− ${euro(v)}`, { klasse: 'minus' })),
        zeile('Kasse heute', `${b.summe + (b.geschenkt || 0) - b.ausgabenSumme >= 0 ? '+' : '−'} ${euro(Math.abs(b.summe + (b.geschenkt || 0) - b.ausgabenSumme))}`, { klasse: 'saldo' }))
      : null;

    // Boote und Ruf
    const boote = [];
    boote.push(el('span', {}, el('b', {}, String(b.angelegt)), b.angelegt === 1 ? ' Boot angelegt' : ' Boote angelegt'));
    if (b.abgereist || !laufend) {
      boote.push(el('span', {}, el('b', {}, String(b.abgereist)), b.abgereist === 1 ? ' Gast abgereist' : ' Gäste abgereist',
        b.bewertung != null ? `, ${num1(b.bewertung)} Sterne` : ''));
    }
    if (b.weggefahrenSumme > 0) {
      const gruende = Object.entries(b.weggefahren).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${WEG_TEXT[k] ?? k}`).join(', ');
      boote.push(el('span', { class: 'warn' }, el('b', {}, String(b.weggefahrenSumme)), ' weitergefahren', el('small', {}, gruende)));
    }
    // Unterschied aus den gezeigten (gerundeten) Werten, damit "2,2 auf 2,1" auch "(−0,1)" zeigt
    const r1 = (x) => Math.round((x ?? 0) * 10) / 10;
    const rufDiff = Math.round((r1(b.ruf?.nachher) - r1(b.ruf?.vorher)) * 10) / 10;
    const ruf = b.ruf
      ? el('span', { class: rufDiff > 0 ? 'auf' : rufDiff < 0 ? 'ab warn' : '' },
        'Ruf ', el('b', {}, num1(b.ruf.vorher)), ' auf ', el('b', {}, num1(b.ruf.nachher)),
        rufDiff ? ` (${rufDiff > 0 ? '+' : '−'}${num1(Math.abs(rufDiff))})` : '')
      : null;

    // Bester Tag
    let best = null;
    if (rekord) {
      best = `Neuer Rekord, ${euro(b.summe - b.besterTag.summe)} mehr als ${b.besterTag.tag ? `an Tag ${b.besterTag.tag}` : 'am besten Tag davor'}.`;
    } else if (b.rekord && !laufend) {
      best = null;
    } else if (b.besterTag?.summe > 0) best = b.besterTag.tag ? `Bester Tag bisher: Tag ${b.besterTag.tag} mit ${euro(b.besterTag.summe)}` : `Bester Tag bisher: ${euro(b.besterTag.summe)}`;

    const tipp = laufend ? null : hinweis(b, rules);
    const auto = leseAuto();
    const fuss = el('footer', { class: 'hm-ta-fuss' },
      el('label', { class: 'hm-ta-auto' },
        el('input', { type: 'checkbox', checked: auto, onclick: (e) => { schreibeAuto(e.target.checked); } }),
        el('span', {}, ' Abends zeigen')),
      el('button', { type: 'button', class: 'hm-knopf hm-primaer hm-px hm-ta-weiter', onclick: () => schliesse() }, 'Weiter'));

    // Zwei Spalten (Handy quer): links das Geld, rechts Boote, Verlauf und Hinweis
    karte.replaceChildren(
      kopf,
      el('div', { class: 'hm-ta-spalten' },
        el('div', { class: 'hm-ta-links' },
          el('h3', { class: 'hm-ta-unter' }, 'Einnahmen'),
          einnahmen,
          ausgaben,
          // Abendzeile (P94) links unter dem Geld: am Handy quer ist dort Platz, hochkant und am PC steht sie vor den Booten
          abendzeile(b),
          // Bei sehr wenig Höhe steht der Hinweis links unter dem Geld (CSS .sehr-eng)
          tipp ? el('p', { class: 'hm-ta-tipp hm-ta-tipp-links' }, tipp) : null),
        el('div', { class: 'hm-ta-rechts' },
          el('div', { class: 'hm-ta-boote' }, ...boote, ruf),
          balken(b),
          best ? el('p', { class: 'hm-ta-best' + (rekord ? ' rekord' : '') }, best) : null,
          chronik(b),
          tipp ? el('p', { class: 'hm-ta-tipp' }, tipp) : null,
          fuss)),
      el('div', { class: 'hm-ta-uhr', 'aria-hidden': 'true' }, el('i')),
    );
    karte.dataset.tag = String(b.tag);
  }

  // Abendzeile (P94): was heute im Hafenbüro ankam. Antippen öffnet die Pinnwand, wenn Post oder Stammgäste dabei sind.
  function abendzeile(b) {
    const liste = b.laufend ? heute : b.abend;
    const s = abendSaetze(liste ?? [], wort('antippen', 'anklicken'));
    if (!s.length) return null;
    const pinnwand = s.some((x) => x.pinnwand) && game.gaestepost?.oeffnen;
    const inhalt = [el('b', { class: 'hm-ta-abend-kopf' }, el('i', { class: 'hm-ta-abend-sym', 'aria-hidden': 'true' }), 'Im Hafenbüro'),
      ...s.map((x) => el('span', { class: `hm-ta-abend-satz ${x.art}` }, x.text))];
    return pinnwand
      ? el('button', { type: 'button', class: 'hm-ta-abend', title: 'Pinnwand im Gästebuch öffnen', onclick: () => { schliesse(); game.gaestepost.oeffnen(); } }, ...inhalt)
      : el('div', { class: 'hm-ta-abend' }, ...inhalt);
  }

  // Eine Zeile aus der Hafenchronik (ui/logbuch.js, P21), antippen öffnet die Chronik
  function chronik(b) {
    const satz = game.logbuch?.tagesSatz?.(b.tag);
    if (!satz) return null;
    return el('button', {
      type: 'button', class: 'hm-ta-chronik', title: 'Chronik im Logbuch öffnen',
      onclick: () => { schliesse(); game.logbuch.oeffnen('chronik'); },
    }, satz);
  }

  // ------------------------------------------------------------ Öffnen und Schließen
  // Ohne Angabe: der letzte abgeschlossene Tag, am ersten Tag der laufende
  function zeige(tag = null, { auto = false } = {}) {
    const b = berichtFuer(tag ?? verlauf().at(-1)?.tag ?? 'jetzt') ?? berichtFuer('jetzt');
    if (!b) return false;
    gezeigt = b.laufend ? null : b.tag;
    zaehlenStopp(false);
    zeichne(b);
    zettel.hidden = true;
    karte.hidden = false;
    platziere();
    requestAnimationFrame(() => platziere());
    karte.classList.remove('rein'); void karte.offsetWidth; karte.classList.add('rein');
    angefasst = !auto;
    restzeit = auto ? AUTO_SCHLIESSEN : 0;
    karte.style.setProperty('--ta-dauer', `${AUTO_SCHLIESSEN}s`);
    document.body.classList.add('ta-offen');
    if (!auto) game.oberflaeche?.klappeZu?.();
    // Abrechnung (W2-38): beim ersten Öffnen eines abgeschlossenen Tages zählt die Karte hoch. Die Standzeit
    // (Uhr unten) läuft erst danach.
    karte.classList.remove('laeuft');
    const zaehlt = !b.laufend && !gefeiert.has(b.tag) && zaehleKarte(b, { auto });
    if (!zaehlt) {
      karte.classList.toggle('laeuft', auto);
      if (auto) game.audio?.sfx?.(endKlang(b));
    }
    return true;
  }
  // Schließt Karte und Zettel (auch von außen, z. B. wenn der Spieler die Tafel der Tagesziele antippt)
  function schliesse() {
    zaehlenStopp(false);
    if (karte.hidden) {
      if (!zettel.hidden) { zettel.hidden = true; zettelZeit = 0; meldeFertig(); }
      return;
    }
    zettel.hidden = true;
    zettelZeit = 0;
    karte.hidden = true;
    restzeit = 0;
    document.body.classList.remove('ta-offen');
    game.emit('tagesabschluss:zu', { tag: gezeigt });
    meldeFertig();
  }
  // Anfassen hält die Karte offen
  const festhalten = () => {
    if (zaehlen?.art === 'karte') zaehlenStopp(true);   // Antippen überspringt das Hochzählen
    if (angefasst) return;
    angefasst = true;
    restzeit = 0;
    karte.classList.remove('laeuft');
  };
  karte.addEventListener('pointerdown', festhalten);
  karte.addEventListener('keydown', (e) => { if (e.key === 'Escape') schliesse(); else festhalten(); });
  karte.addEventListener('wheel', festhalten, { passive: true });

  // ------------------------------------------------------------ Platz für die Karte
  // Die Karte darf keine Bedienknöpfe verdecken. Gemessen wird, wo Statusleiste, Seitenleiste,
  // Zeit, Kassieren, Bauen und die Knöpfe oben rechts liegen; die Karte nimmt den freien Bereich dazwischen.
  const handyMedia = window.matchMedia?.('(max-width: 599px), (max-height: 499px)');
  const istHandy = () => !!handyMedia?.matches;
  function rechteck(sel) {
    const x = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (!x || x.hidden || x.offsetParent === null) return null;
    const r = x.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r : null;
  }
  function platziere() {
    if (karte.hidden) return;
    const huelle = (karte.offsetParent ?? root).getBoundingClientRect();
    const W = huelle.width;
    const H = huelle.height;
    const rand = 8;
    const quer = W > H;
    let links = rand;
    let rechts = W - rand;
    let oben = rand;
    let unten = H - rand;
    const status = rechteck('.hm-status');
    const werkzeuge = rechteck('.hm-werkzeuge');
    const unteres = ['#hm-zeit', '#btn-collect', '#btn-build'].map(rechteck).filter(Boolean);
    if (quer && istHandy()) {
      // Rechts neben die Zeitsteuerung und vor Bauen (W2-22). Statuszeile und Schilder (Wetter, Tagesziele,
      // Ausbau) darf die offene Karte überdecken: sie zeigen nur etwas an. Früher galt die Statuszeile als
      // linke Grenze; dann blieben auf iPhone quer 230 px und "Weiter" fiel aus der Karte.
      const zeit = rechteck('#hm-zeit');
      if (zeit) links = Math.max(links, zeit.right - huelle.left + rand);
      const bauen = rechteck('#btn-build');
      if (bauen) rechts = Math.min(rechts, bauen.left - huelle.left - rand);
      // Knöpfe oben rechts (Vollbild, Menü): entweder die Karte endet links davor (volle Höhe)
      // oder sie beginnt darunter (volle Breite). Genommen wird, was mehr Fläche gibt.
      if (werkzeuge && werkzeuge.left - huelle.left - rand < rechts) {
        const nutz = (b, h) => Math.min(b, 560) * h;
        const rechtsA = werkzeuge.left - huelle.left - rand;
        const obenB = werkzeuge.bottom - huelle.top + rand;
        if (nutz(rechtsA - links, unten - oben) >= nutz(rechts - links, unten - obenB)) rechts = rechtsA;
        else oben = obenB;
      }
      const kassieren = rechteck('#btn-collect');
      if (kassieren && kassieren.right - huelle.left > links && kassieren.left - huelle.left < rechts) unten = Math.min(unten, kassieren.top - huelle.top - rand);
    } else {
      // Unter die Statusleiste und über Zeit, Kassieren und Bauen. Hochkant und am Handy auch unter die linke
      // Spalte (Wetter, Tagesziele, Ausbau): sie ist bedienbar und darf nicht verdeckt werden.
      const spalte = istHandy() || !quer ? ['#weather-chip', '#weather-panel', '.hm-tafel > button', '.hm-tafel ul', '#hm-ziel > *'].flatMap((x) => [...document.querySelectorAll(x)].map(rechteck)) : [];
      for (const r of [status, werkzeuge, ...spalte]) if (r) oben = Math.max(oben, r.bottom - huelle.top + rand);
      for (const r of unteres) unten = Math.min(unten, r.top - huelle.top - rand);
    }
    // Höchstens die freie Breite; nur wenn gar kein Platz bleibt (sehr schmale Fenster), mindestens 200 px
    const breite = Math.max(Math.min(200, W - 2 * rand), Math.min(quer && istHandy() ? 560 : 380, rechts - links));
    // Unter 300 px passen die zwei Spalten (Handy quer) nicht nebeneinander
    karte.classList.toggle('schmal', breite < 300);
    karte.style.left = `${Math.round(Math.min(W - rand - breite, Math.max(rand, links + (rechts - links - breite) / 2)))}px`;
    karte.style.top = `${Math.round(oben)}px`;
    karte.style.width = `${Math.round(breite)}px`;
    karte.style.maxHeight = `${Math.max(160, Math.round(unten - oben))}px`;
    karte.classList.toggle('eng', unten - oben < 520);
    // Sehr wenig Höhe (Handy quer, Kassieren unten sichtbar): Säulen und Unterzeilen weglassen
    karte.classList.toggle('sehr-eng', unten - oben < 300);
    karte.classList.remove('ohne-tipp');
    if (karte.scrollHeight > karte.clientHeight + 4) karte.classList.add('sehr-eng');
    // Reicht es dann immer noch nicht, entfällt der Hinweis (Zahlen gehen vor)
    if (karte.scrollHeight > karte.clientHeight + 4) karte.classList.add('ohne-tipp');
  }
  window.addEventListener('resize', () => platziere());
  // Schilder und Knöpfe erscheinen oft ein Bild später (Ziel, Kassieren): dann neu messen
  let neuGeplant = false;
  game.on('sim:change', () => {
    if (karte.hidden || neuGeplant) return;
    neuGeplant = true;
    requestAnimationFrame(() => { neuGeplant = false; platziere(); });
  });
  game.on('resize', () => platziere());

  function zeigeZettel(b) {
    const rekord = b.rekord && b.besterTag?.summe > 0;
    const abend = abendKurz(b.abend);
    zettel.replaceChildren(...[
      el('i', { class: 'hm-ta-muenze-sym', 'aria-hidden': 'true' }),
      el('span', { class: 'hm-ta-zettel-tag' }, `Tag ${b.tag}: `),
      el('span', { class: 'hm-ta-zahl' }, `+ ${euro(b.summe)}`),
      rekord ? el('span', { class: 'hm-ta-rekord' }, 'Rekord') : null,
      abend ? el('span', { class: 'hm-ta-zettel-abend' }, el('i', { class: 'hm-ta-abend-sym', 'aria-hidden': 'true' }), abend) : null,
    ].filter(Boolean));
    zettel.classList.toggle('mit-abend', !!abend);
    zettel.setAttribute('aria-label', `Tag ${b.tag}: ${euro(b.summe)} eingenommen${abend ? `. Im Hafenbüro: ${abend}` : ''}. Tagesabschluss öffnen`);
    zettel.dataset.tag = String(b.tag);
    zettel.hidden = false;
    // Meldungs-Ordnung (ui/meldungen.js): Kartenwahl und Feier gehen vor, Tipps und Dauerplatz-Meldungen warten
    game.meldungen?.wunsch('zettel', VORRANG.zettel);
    platziereZettel();
    zettel.classList.remove('rein'); void zettel.offsetWidth; zettel.classList.add('rein');
    zettelZeit = abend ? ZETTEL_SEKUNDEN_ABEND : ZETTEL_SEKUNDEN;
    // W2-38: die Summe zählt hoch, die Standzeit läuft erst danach
    if (!zaehleZettel(b)) game.audio?.sfx?.(endKlang(b));
  }
  // Freie Stelle für den Zettel: nichts von Statusleiste, Schildern, Banner, Hinweisen und Knöpfen verdecken.
  // Versucht oben Mitte, dann rechts unter den Knöpfen oben, jeweils erst lang ("Tag 3: + 40 €"), dann kurz ("+ 40 €").
  const ZETTEL_MEIDEN = ['.hm-status', '.hm-werkzeuge', '#event-banner', '.hm-tipp', '#weather-chip', '#weather-panel', '.hm-tafel > button', '.hm-tafel ul', '#hm-ziel > *', '#hm-zeit', '#btn-collect', '#btn-build'];
  function platziereZettel() {
    // Im gemeinsamen Meldeplatz (ui/meldungen.js) legt der Platz die Lage fest
    if (game.meldungen?.imPlatz?.(zettel)) { zettel.classList.remove('kurz'); return; }
    const huelle = (zettel.offsetParent ?? root).getBoundingClientRect();
    const hindernisse = ZETTEL_MEIDEN.flatMap((sel) => [...document.querySelectorAll(sel)].map(rechteck)).filter(Boolean);
    const unterkante = (r) => r.bottom - huelle.top + 8;
    // Oberkante: unter allem, was oben in der Mitte liegt
    let obenMitte = rand0();
    for (const sel of ['.hm-status', '.hm-werkzeuge', '#event-banner', '.hm-tipp']) {
      const r = rechteck(sel);
      if (r && r.left < huelle.left + huelle.width * 0.75 && r.right > huelle.left + huelle.width * 0.25) obenMitte = Math.max(obenMitte, unterkante(r));
    }
    const werkzeuge = rechteck('.hm-werkzeuge');
    let obenRechts = werkzeuge ? unterkante(werkzeuge) : rand0();
    const banner = rechteck('#event-banner');
    if (banner && banner.right > huelle.right - 120) obenRechts = Math.max(obenRechts, unterkante(banner));
    const frei = () => {
      const z = zettel.getBoundingClientRect();
      return z.right <= huelle.right && z.left >= huelle.left &&
        !hindernisse.some((r) => Math.min(z.right, r.right) - Math.max(z.left, r.left) > 0 && Math.min(z.bottom, r.bottom) - Math.max(z.top, r.top) > 0);
    };
    const lagen = [];
    for (const kurz of [false, true]) {
      lagen.push({ kurz, stil: { top: `${Math.round(obenMitte)}px`, left: '', right: '', transform: '' } });
      lagen.push({ kurz, stil: { top: `${Math.round(obenRechts)}px`, left: 'auto', right: '8px', transform: 'none' } });
    }
    for (const l of lagen) {
      zettel.classList.toggle('kurz', l.kurz);
      Object.assign(zettel.style, l.stil);
      if (frei()) return;
    }
    // Nirgends ganz frei: kurz rechts unter den Knöpfen (deckt am wenigsten zu)
    Object.assign(zettel.style, lagen[3].stil);
  }
  function rand0() { return 8; }
  zettel.addEventListener('click', () => zeige(Number(zettel.dataset.tag)));
  menueKnopf.addEventListener('click', () => {
    if (!karte.hidden) { schliesse(); return; }
    zeige();
  });

  // ------------------------------------------------------------ Hochzählen (W2-38)
  // Ein Ablauf zur Zeit: auf dem Zettel nur die Summe, auf der Karte Zeile für Zeile plus Summe.
  // Die Zeit ist echte Zeit aus dem UI-Takt (läuft auch in der Pause, die Karte hält das Spiel nicht an).
  const gefeiert = new Set();     // Tage, deren Karte schon einmal hochgezählt hat (nur in dieser Sitzung)
  let zaehlen = null;             // { art, t, dauer, ziel, zahlEl, zeilen, klicks, naechster, b }
  const endKlang = (b) => (b.rekord && b.besterTag?.summe > 0 ? 'fertig' : 'kasse');
  const istRekord = (b) => !b.laufend && b.rekord && b.besterTag?.summe > 0;

  function zaehleZettel(b) {
    if (game.ruhig?.() || !(b.summe > 0)) return false;
    const zahl = zettel.querySelector('.hm-ta-zahl');
    if (!zahl) return false;
    const r = musikRaster(game.audio);
    const klicks = [];
    for (let i = 0; i < ZAEHL.zettelKlicks; i++) klicks.push(r.erst + i * r.schritt);
    const dauer = Math.max(ZAEHL.summe, (klicks.at(-1) ?? 0) + 0.05);
    starte({ art: 'zettel', dauer, ziel: b.summe, zahlEl: zahl, zeilen: [], klicks, b, wurzel: zettel });
    return true;
  }

  function zaehleKarte(b, { auto = false } = {}) {
    if (game.ruhig?.()) return false;
    gefeiert.add(b.tag);
    const zahl = karte.querySelector('.hm-ta-summe .hm-ta-zahl');
    if (!zahl || !(b.summe > 0)) return false;
    // Zeilen der linken Spalte: Einnahmen, dann Ausgaben und Saldo. Sehr viele Zeilen: nur die ersten nacheinander.
    const zeilen = [...karte.querySelectorAll('.hm-ta-links .hm-ta-zeile')].slice(0, ZAEHL.zeilenMax);
    const r = musikRaster(game.audio);
    const klicks = zeilen.map((_, i) => r.erst + i * r.schritt);
    for (const z of zeilen) z.classList.add('hm-ta-wartet');
    const dauer = Math.max(ZAEHL.summe, (klicks.at(-1) ?? 0) + r.schritt);
    starte({ art: 'karte', dauer, ziel: b.summe, zahlEl: zahl, zeilen, klicks, b, wurzel: karte, auto });
    return true;
  }

  function starte(z) {
    zaehlenStopp(false);
    zaehlen = { ...z, t: 0, naechster: 0 };
    z.wurzel.classList.add('zaehlt');
    z.wurzel.querySelector('.hm-ta-rekord')?.classList.add('hm-ta-wartet');
    // Breite der fertigen Zahl festhalten: die Ziffern laufen, ohne dass Zettel oder Kopf mitwackeln
    z.zahlEl.style.minWidth = `${Math.ceil(z.zahlEl.getBoundingClientRect().width)}px`;
    z.zahlEl.textContent = `+ ${euro(0)}`;
  }

  // Ein Bild weiter. Klicks werden kurz vor ihrem Schlag mit genauer Verzögerung bestellt (Web Audio plant sie
  // dann exakt auf den Schlag der Musik, auch wenn ein Bild etwas später kommt).
  function zaehlSchritt(dt) {
    const z = zaehlen;
    if (!z) return;
    if (z.wurzel.hidden) { zaehlenStopp(false); return; }
    // Steht gerade eine wichtigere Meldung vor dem Zettel, wartet sein Hochzählen (kein Klicken ohne Bild)
    if (z.art === 'zettel' && game.meldungen && !game.meldungen.darf('zettel')) return;
    z.t += dt;
    while (z.naechster < z.klicks.length && z.t >= z.klicks[z.naechster] - 0.06) {
      const i = z.naechster++;
      game.audio?.sfx?.('muenze', { combo: i + 1, volume: ZAEHL.klickLaut, delay: Math.max(0, z.klicks[i] - z.t) });
      const zeile = z.zeilen[i];
      if (zeile) { zeile.classList.remove('hm-ta-wartet'); zeile.classList.add('hm-ta-kommt'); }
    }
    const k = Math.min(1, z.t / z.dauer);
    const weich = 1 - (1 - k) * (1 - k) * (1 - k);
    z.zahlEl.textContent = `+ ${euro(z.ziel * weich)}`;
    if (k >= 1) zaehlenStopp(true);
  }

  // Ende des Hochzählens. fertig: zu Ende gezählt oder übersprungen (Endklang, Stempel, Standzeit beginnt);
  // sonst abgebrochen (Karte oder Zettel geht zu, ein anderer Tag wird gezeigt): nur aufräumen, kein Klang.
  function zaehlenStopp(fertig) {
    const z = zaehlen;
    if (!z) return;
    zaehlen = null;
    z.wurzel.classList.remove('zaehlt');
    z.zahlEl.textContent = `+ ${euro(z.ziel)}`;
    z.zahlEl.style.minWidth = '';
    for (const zeile of z.zeilen) zeile.classList.remove('hm-ta-wartet');
    const stempel = z.wurzel.querySelector('.hm-ta-rekord');
    stempel?.classList.remove('hm-ta-wartet');
    if (!fertig) return;
    if (stempel && istRekord(z.b)) { stempel.classList.remove('hm-ta-stempel'); void stempel.offsetWidth; stempel.classList.add('hm-ta-stempel'); }
    game.audio?.sfx?.(endKlang(z.b));
    if (z.art === 'karte' && z.auto && !angefasst) karte.classList.add('laeuft');
  }

  // ------------------------------------------------------------ Abendzeile sammeln (P94)
  // Was über den Tag im Hafenbüro ankommt. Post kommt morgens an (nach dem Tagesende der Nacht davor) und zählt
  // damit zum neuen Tag. Bleibt der Tagesabschluss aus (Winter wird übersprungen), wartet die Liste bis zum nächsten.
  let heute = [];
  const abend = (e) => { merkeAbend(heute, e); };
  game.on('sim:postNeu', (e = {}) => abend({ art: 'post', name: e.von ? `${PERSON}${e.von}` : e.bootsname }));
  game.on('sim:stammgastNeu', (e = {}) => abend({ art: 'stammgast', name: e.bootsname }));
  game.on('sim:dauerBewerber', (e = {}) => {
    // Die erste Anfrage beim Freischalten erklärt den Dauerplatz und bleibt eine Meldung (features/dauerlieger.js)
    if (e.start) return;
    abend({ art: 'anfrage', name: e.bootsname ?? e.name });
  });
  game.on('sim:dauerKuendigung', (e = {}) => { if (e.von === 'lieger') abend({ art: 'kuendigung', platz: e.berthId }); });
  game.on('sim:dauerAufgehoben', (e = {}) => {
    if (e.grund === 'umbau') abend({ art: 'umbau', platz: e.berthId });
    else if (e.grund) abend({ art: 'abschied', platz: e.berthId });
  });
  game.on('sim:change', (d) => { if (d?.reason === 'load' || d?.reason === 'new') heute = []; });

  // Tagesende: Bericht kommt mit dem Ereignis der Spielregeln
  game.on('sim:dayEnd', (e) => {
    const b = e?.bericht;
    if (!b) return;
    if (game.winter?.springt) return;   // Winter überspringen (features/winter.js): keine Karte je Wintertag, die Abendzeile wartet
    // Abendzeile an den Bericht hängen: er liegt in state.stats.verlauf und wird mit dem Spielstand gespeichert
    if (heute.length) { b.abend = heute; heute = []; }
    const einstieg = game.einstieg?.schritt?.();
    const foto = document.body.classList.contains('foto');
    if (foto) return;
    // Am Handy kommt von selbst nur der Zettel: die Karte würde sonst Zeit, Kassieren und Bauen verdecken
    // Der Klang (Kasse, beim Rekord Fanfare) kommt jetzt am Ende des Hochzählens (W2-38)
    if (leseAuto() && !einstieg && !istHandy()) zeige(b.tag, { auto: true });
    else zeigeZettel(b);
  });
  game.on('foto', () => schliesse());

  // Uhr: echte Zeit, damit die Karte auch bei Pause und Vorspulen gleich lange bleibt
  let messUhr = 0;
  // Läuft im gemeinsamen UI-Takt (game.uiTakt, jedes Bild: die Münzen fliegen flüssig)
  function uhr(schritt) {
    const dt = Math.min(0.25, schritt);
    zaehlSchritt(dt);
    if (restzeit > 0 && !karte.hidden && zaehlen?.art !== 'karte') {
      restzeit -= dt;
      if (restzeit <= 0) schliesse();
    }
    // Steht gerade eine wichtigere Meldung, tritt der Zettel zurück und seine Zeit läuft nicht ab
    const zettelDarf = !game.meldungen || game.meldungen.darf('zettel');
    zettel.classList.toggle('zurueck', !zettel.hidden && !zettelDarf);
    if (zettelZeit > 0 && zettelDarf && zaehlen?.art !== 'zettel') {
      zettelZeit -= dt;
      if (zettelZeit <= 0) { zettel.hidden = true; meldeFertig(); }
    }
    if (zettel.hidden) game.meldungen?.fertig('zettel');
    // Schilder links klappen auf und zu, Kassieren erscheint und geht: Lage regelmäßig nachmessen
    messUhr += dt;
    if (messUhr > 0.3) {
      messUhr = 0;
      if (!karte.hidden) platziere();
      if (!zettel.hidden) platziereZettel();
    }
    bewegeMuenzen(dt);
  }
  game.uiTakt((dt) => uhr(dt));

  // ------------------------------------------------------------ Münzen über Gebäuden
  // Die Services rechnen zu Beginn des Abends ab (services:abrechnung). Über jeder Anlage, die etwas
  // eingebracht hat, steigt eine Münze mit dem Betrag auf. Liegt die Anlage außerhalb des Bildes, entfällt sie.
  const fliegend = [];
  const THREE = game.THREE;
  const v = THREE ? new THREE.Vector3() : null;
  const box = THREE ? new THREE.Box3() : null;
  game.on('services:abrechnung', (a = {}) => {
    if (!THREE || !game.services?.gruppe || document.body.classList.contains('foto')) return;
    const posten = (a.einnahmen || []).filter((x) => x.betrag > 0);
    posten.forEach((p, i) => {
      const obj = game.services.gruppe.getObjectByName(`service-${p.id}`);
      if (!obj) return;
      box.setFromObject(obj);
      if (box.isEmpty()) return;
      const welt = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y + 1.5, (box.min.z + box.max.z) / 2);
      const m = el('div', { class: 'hm-ta-flug' }, el('i', { class: 'hm-ta-muenze-sym' }), `+${euro(p.betrag)}`);
      m.style.opacity = '0';
      muenzen.append(m);
      fliegend.push({ m, welt, t: -i * 0.18, dauer: 2.6 });
    });
  });
  function bewegeMuenzen(dt) {
    if (!fliegend.length) return;
    const cam = game.camera?.camera;
    const r = game.canvas?.getBoundingClientRect?.();
    for (let i = fliegend.length - 1; i >= 0; i--) {
      const f = fliegend[i];
      f.t += dt;
      if (f.t >= f.dauer || !cam || !r) { f.m.remove(); fliegend.splice(i, 1); continue; }
      if (f.t < 0) continue;
      v.copy(f.welt).project(cam);
      const x = (v.x + 1) / 2 * r.width + r.left;
      const y = (1 - v.y) / 2 * r.height + r.top;
      const sichtbar = v.z < 1 && x > -40 && y > -40 && x < r.width + 40 && y < r.height + 40;
      const k = f.t / f.dauer;
      f.m.style.transform = `translate(${Math.round(x)}px, ${Math.round(y - 46 * k)}px) translate(-50%, -100%)`;
      f.m.style.opacity = sichtbar ? String(k < 0.15 ? k / 0.15 : k > 0.7 ? (1 - k) / 0.3 : 1) : '0';
    }
  }

  function meldeFertig() {
    if (karte.hidden && zettel.hidden) game.emit('tagesabschluss:fertig', {});
  }
  game.tagesabschluss = {
    zeige: (tag) => zeige(tag ?? null),
    schliesse,
    offen: () => !karte.hidden,
    beschaeftigt: () => !karte.hidden || !zettel.hidden,
    /** Abendzeile des laufenden Tages bis jetzt (P94), Liste aus ui/abendzeile.js */
    abendzeile: () => heute.map((x) => ({ ...x })),
    /** Hochzählen läuft gerade (W2-38): 'zettel', 'karte' oder null */
    zaehlt: () => zaehlen?.art ?? null,
  };
}
