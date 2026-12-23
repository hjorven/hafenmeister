// HUD: zeigt die Zahlen der Spielregeln an und bietet die Aktionen als echte Knöpfe an.
// Die Boote warten draußen an Bojen (3D). #queue ist nur eine Übersicht der Wartenden,
// ein Knopf je Boot (data-boat, aria-pressed), damit Tastatur und Bildschirmleser alles erreichen.
// Daten kommen aus game.sim (web/js/bridge.js), siehe docs/spielregeln.md.

// Namen aller Wünsche (auch Angebote an Land, P19) aus data/wuensche-texte.js
const WISH_LABEL = new Proxy({}, { get: (_, k) => wunschKurz(k) });
// Warum das Hafenbüro ein Boot dem Spieler lässt (sim.officeSpecialCase)
const SONDERFALL_LABEL = {
  mehrrumpf: 'Mehrrumpfboot',
  gross: 'Großes Schiff',
  sondergast: 'Sondergast',
  einzigerPlatz: 'Nur eine Box passt',
  flottille: 'Flottille',
};
const FACILITY_LABEL = { wc: 'Toilette', dusche: 'Dusche', essen: 'Kiosk', diesel: 'Tankstelle', wlan: 'WLAN', waesche: 'Wäscherei', absaugen: 'Absaugstation' };
const REASON_LABEL = {
  length: 'Das Boot ist zu lang für diesen Platz.',
  beam: 'Das Boot ist zu breit für diesen Platz.',
  draft: 'Hier ist das Wasser zu flach für dieses Boot.',
  niedrigwasser: 'Heute ist Niedrigwasser: Hier bleibt gerade zu wenig Wasser unter dem Kiel.',
  tide: 'Ebbe: In der Zufahrt ist zu wenig Wasser für dieses Boot. Es wartet auf die Flut.',
  kiel: 'Die Plate fällt bei Ebbe trocken: Dort liegen nur Boote ohne tiefen Kiel (Kutter, Motorboote, Jollen, Ruder- und Paddelboote).',
  schleuse: 'Die Schleuse ist gerade zu. Mit der nächsten Schleusung läuft das Boot ein.',
  platte: 'Über der Plate steht gerade zu wenig Wasser für dieses Boot. Erst wenn die Flut aufläuft, kommt es hierher.',
  size: 'Dieser Platz ist für andere Schiffsgrößen.',
  reserved: 'Dieser Platz ist fest vergeben.',
  funk: 'Diese Box ist für ein angemeldetes Boot frei gehalten.',
  dauer: 'Das ist ein Dauerplatz.',
  dauerZurueck: 'Der Dauerlieger dieses Platzes kommt vorher zurück.',
  dauerTag: 'Der Dauerlieger ist nur auf Tagestörn: hier darf bis zu seiner Rückkehr nur ein kurzer Halt liegen.',
  dauerBald: 'Der Dauerlieger kommt bald von seinem Tagestörn zurück.',
  nachbar: 'Das Boot am Nachbarplatz lässt nicht genug Platz.',
  occupied: 'Der Platz ist schon belegt.',
  noBerth: 'Diesen Platz gibt es noch nicht.',
  noFreeBerth: 'Gerade ist kein passender Platz frei.',
  money: 'Dafür reicht das Geld noch nicht.',
  stage: 'Das gibt es erst in einer späteren Ausbaustufe.',
  max: 'Schon voll ausgebaut.',
  // Päckchen (P27)
  boxFree: 'Es ist noch eine passende Box frei.',
  bigger: 'Ins Päckchen nur an ein gleich großes oder größeres Boot.',
  innerBusy: 'An dieses Boot kann gerade niemand längsseits.',
  noInner: 'Dort liegt kein Boot mehr.',
  fairway: 'Dort läge das Boot im Fahrwasser.',
  raftOff: 'Päckchen gibt es hier nicht.',
  paeckchen: 'Ein Boot im Päckchen liegt im Weg zu diesem Platz.',
};

import { HAFEN, platzInWelt } from '../data/harbor.js';
import { pixelBild } from './pixel-symbole.js';
import { wunschKurz } from '../data/wuensche-texte.js';
import { regelAn } from '../data/herausforderungen.js';
import { wort } from '../core/geraet.js';
// Namensraum-Import: besteWunschPlaetze kommt mit W2-17 (regeln/zuweisen.js über sim.js); fehlt es, leuchten alle Wunschplätze gold
import * as simRegeln from '../sim.js';

const euro = (n) => `${Math.round(n).toLocaleString('de-DE')} €`;
const num1 = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const meters = (n) => `${num1(n)} m`;

/**
 * Geld kurz für die schmale Statuszeile am Handy hochkant (W2-21, Welle 1 `hoch` B5): ab einer Million
 * "1,2 Mio. €", ab zehn Millionen "12 Mio. €". Abgerundet, damit die Zeile nie mehr zeigt, als in der Kasse ist.
 * Der volle Betrag steht im title und im aria-label.
 */
export function geldKurz(n) {
  if (!(Math.abs(n) >= 1e6)) return euro(n);
  const mio = Math.abs(n) / 1e6;
  const wert = mio < 10 ? Math.floor(mio * 10) / 10 : Math.floor(mio);
  const text = wert.toLocaleString('de-DE', { minimumFractionDigits: mio < 10 ? 1 : 0, maximumFractionDigits: 1 });
  return `${n < 0 ? '−' : ''}${text} Mio. €`;
}

/**
 * Wann ein Sonderfall mit Leitstelle selbst einfährt (W2-21, Welle 1 `barriere` B2): nur, wenn Boote überhaupt selbst
 * einfahren dürfen (Einstellung "Nie" setzt rules.queue.selfEnterAfter auf null, regeln/ankuenfte.js selfEnter bricht dann
 * ganz ab) und die Leitstelle eine Frist hat. Sonst null: dann verspricht die Karte keine Frist.
 */
export function sonderfallFrist(rules) {
  if (rules?.queue?.selfEnterAfter == null) return null;
  const sek = rules?.office?.special?.selfEnterAfter;
  return Number.isFinite(sek) && sek > 0 ? sek : null;
}

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'onclick') e.addEventListener('click', v);
    else if (k === 'class') e.className = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) e.append(c);
  return e;
}

function fill(parent, ...children) {
  parent.replaceChildren(...children.flat().filter((c) => c != null && c !== false));
}

// Münzsäckchen im Kassieren-Knopf (W2-38, Welle-1-Idee buero I6): wächst in drei Stufen mit dem offenen Liegegeld
// und klimpert beim Antippen lauter. Erinnert ohne Meldung an liegendes Geld. Grenzen 200 und 800 €; in großen Häfen
// ein Viertel und drei Viertel des üblichen Liegegelds eines Tages (Schnitt der letzten drei Tage), sonst wäre das
// Säckchen ab Stufe 5 immer voll. Nur Anzeige und Klang, keine Spielzahl (darum nicht in data/zahlen).
export const SAECKCHEN = { grenzen: [200, 800], anteil: [0.25, 0.75], tage: 3, laut: [0.55, 0.8, 1.15] };
export function saeckchenStufe(offen, verlauf = []) {
  const tage = (verlauf || []).slice(-SAECKCHEN.tage).map((b) => Number(b?.einnahmen?.liegegeld) || 0);
  const schnitt = tage.length ? tage.reduce((a, x) => a + x, 0) / tage.length : 0;
  const [g2, g3] = SAECKCHEN.grenzen.map((g, i) => Math.max(g, SAECKCHEN.anteil[i] * schnitt));
  return offen >= g3 ? 3 : offen >= g2 ? 2 : 1;
}

export function init(game) {
  const $ = (id) => document.getElementById(id);
  const money = $('money');
  const rep = $('rep');
  const day = $('day');
  const queue = $('queue');
  const card = $('card');
  const buildBtn = $('btn-build');
  if (!money || !queue || !card) return;

  // Kleine Ergänzung zu base.css: gesperrte Knöpfe sichtbar blasser, Kartenknöpfe umbrechen
  const style = document.createElement('style');
  style.textContent = `
    .hud-btn:disabled { opacity: 0.45; cursor: default; }
    #card .card-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    #card .card-note { font-weight: 600; }
    #hud-goal { position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(env(safe-area-inset-bottom, 0px) + 84px); z-index: 5;
      max-width: min(520px, calc(100vw - 250px)); width: max-content; margin: 0; padding: 4px 12px; border-radius: 16px; font-size: 0.85rem; text-align: center;
      background: rgba(16, 42, 60, 0.82); color: #fff; pointer-events: none; }
    @media (max-width: 600px) { #hud-goal { bottom: calc(env(safe-area-inset-bottom, 0px) + 124px); max-width: calc(100vw - 32px); font-size: 0.8rem; } }
    #hud-goal.done { pointer-events: auto; cursor: pointer; background: rgba(32, 110, 62, 0.92); font-weight: 600; }
    #queue .boat-chip[aria-pressed="true"] { outline: 3px solid #f2c14e; }
    #card .hm-sonderfall { color: #8a4206; font-weight: 600; }
    #card .hm-vorschlag { color: #6b4e00; font-weight: 600; }
    #card .hm-sonderfall .hm-pixelbild, #card .hm-vorschlag .hm-pixelbild { vertical-align: -2px; margin-right: 6px; }
    .hm-flugtext { position: fixed; z-index: 6; pointer-events: none; transform: translate(-50%, -100%); white-space: nowrap;
      padding: 2px 8px; border: 2px solid #24364a; background: #fffcf6; color: #24364a; font: 600 14px var(--hm-pixel, sans-serif);
      animation: hm-flug 1.6s ease-out forwards; }
    .hm-flugtext.gold { background: #fde49a; }
    @keyframes hm-flug { 0% { opacity: 0; margin-top: 0; } 15% { opacity: 1; } 75% { opacity: 1; } 100% { opacity: 0; margin-top: -36px; } }
  `;
  document.head.append(style);

  // Knopf "Kassieren" erscheint neben "Bauen", solange Münzen offen sind, aber erst mit dem
  // Hafenmeister (Hafenbüro Stufe 1, rules.office.collectAllButton). Vorher streicht man die
  // Münzen einzeln ein (ui/gesten.js).
  const collectBtn = el('button', { type: 'button', class: 'hud-btn', id: 'btn-collect', hidden: true });
  buildBtn?.before(collectBtn);
  collectBtn.addEventListener('click', () => {
    // Je voller das Säckchen, desto lauter klimpert es (W2-38)
    const stufe = Number(collectBtn.dataset.saeckchen) || 1;
    game.audio?.sfx?.('kasse', { volume: SAECKCHEN.laut[stufe - 1] ?? 0.8 });
    game.sim?.collectAll(false);
  });

  // Knopf "Spielstand" (Sichern, Laden, Installieren) aus dem Speichermodul
  const saveBtn = el('button', { type: 'button', class: 'hud-btn', id: 'btn-save', 'aria-label': 'Spielstand sichern oder laden' }, 'Spielstand');
  document.getElementById('btn-pause')?.before(saveBtn);
  saveBtn.addEventListener('click', () => game.spielstand?.oeffnen?.());
  const updateSaveBtn = () => (saveBtn.hidden = !game.spielstand?.oeffnen);

  // Abschlussziel der letzten Ausbaustufe: kleine Zeile unter der oberen Leiste
  const goalLine = el('p', { id: 'hud-goal', role: 'status', hidden: true });
  document.body.append(goalLine);
  let doneShown = false;
  goalLine.addEventListener('click', () => { if (doneShown) { doneShown = false; goalLine.hidden = true; goalLine.classList.remove('done'); } });

  /** Text zum Abschlussziel, zum Beispiel "Großschiffbesuche 4/8 · Ruf 4,3 von 4,5 · noch 3 Plätze bauen". */
  function goalText(g) {
    const parts = [`Großschiffbesuche ${Math.min(g.visits, g.goal.bigVisits)}/${g.goal.bigVisits}`, `Ruf ${num1(g.reputation)} von ${num1(g.goal.reputation)}`];
    if (g.goal.allBerths) parts.push(g.openBerths > 0 ? `noch ${g.openBerths} ${g.openBerths === 1 ? 'Platz' : 'Plätze'} bauen` : 'alle Plätze gebaut');
    return parts.join(' · ');
  }

  function renderGoal(sim) {
    if (doneShown) return;
    const g = sim.regionGoal?.();
    const show = !!g?.active && !g.done && !g.ok;
    goalLine.hidden = !show;
    if (show) goalLine.textContent = `Ziel: ${goalText(g)}`;
  }

  // Handy hochkant (dieselbe Grenze wie ui-phone.css): dort ist die Statuszeile schmal
  const schmal = typeof matchMedia === 'function' ? matchMedia('(max-width: 599px) and (orientation: portrait)') : null;
  schmal?.addEventListener?.('change', () => schedule());
  // Handy (hochkant und quer): die Geschichte der Bootskarte ist eingeklappt, Zahlen und Wünsche stehen vorn
  const handy = typeof matchMedia === 'function' ? matchMedia('(max-width: 599px), (max-height: 499px)') : null;
  let geschichteOffen = null;   // null: nach Gerät (PC offen, Handy zu); sonst die Wahl des Spielers

  /**
   * Welche Wunschplätze gold leuchten: dieselbe Auswahl wie beim Ziehen (ui/gesten.js, W2-17). Erfüllt mehr als die Hälfte
   * der passenden Plätze einen Wunsch, bleiben nur die besten gold, die übrigen leuchten türkis wie jeder passende Platz.
   * So färbt das Antippen nicht erst alles gold und danach wieder um, und die Karte zählt dieselben goldenen Plätze.
   */
  function goldAuswahl(boatId, passend) {
    const alle = game.sim?.wunschPlaetze?.(boatId) ?? [];
    const beste = simRegeln.besteWunschPlaetze;
    if (typeof beste !== 'function' || !Array.isArray(alle)) return Array.isArray(alle) ? alle : [];
    return beste(alle, passend ?? game.sim?.fittingBerths?.(boatId) ?? [], (id) => game.sim?.platzWert?.(boatId, id));
  }

  let cardMode = null; // 'boat' | 'build' | null
  let note = '';
  let scheduled = false;

  function closeCard() {
    if (cardMode === 'boat') clearRings();
    document.body.classList.remove('card-boat');
    cardMode = null;
    note = '';
    card.hidden = true;
    fill(card);
    document.body.classList.remove('card-open');
  }

  function openCard(mode) {
    cardMode = mode;
    document.body.classList.toggle('card-boat', mode === 'boat');
    card.hidden = false;
    document.body.classList.add('card-open');
    render();
  }

  function renderStats(sim, st) {
    // Kreativmodus (P45): die Kasse ist immer voll, statt einer Zahl steht dort "Kreativ"
    // Handy hochkant: große Beträge kurz ("12 Mio. €"), damit Ruf, Wetter und Pegel in der Zeile ganz zu sehen sind
    const kreativ = st.modules?.kreativ?.an === true;
    const geldText = kreativ ? 'Kreativ' : schmal?.matches ? geldKurz(st.money) : euro(st.money);
    if (money.textContent !== geldText) money.textContent = geldText;
    const geldVoll = kreativ ? 'Kreativmodus' : `Kasse ${euro(st.money)}`;
    if (money.title !== geldVoll) { money.title = geldVoll; money.setAttribute('aria-label', geldVoll); }
    // Der Stern davor steht für den Ruf (oberflaeche/*.css), die Zahl reicht
    rep.textContent = num1(sim.reputation());
    rep.title = `Ruf ${num1(sim.reputation())} von 5,0`;
    rep.setAttribute('aria-label', rep.title);
    const season = sim.season();
    const phase = season.winter ? ' · Winter' : st.phase === 'evening' ? ' · Abend' : '';
    day.textContent = `Tag ${st.day}${phase}`;
    const pending = sim.mooredBoats().reduce((a, b) => a + (b.pendingFee || 0), 0);
    const darfKnopf = st.office >= (sim.ctx?.rules?.office?.collectAllButton ?? 0);
    collectBtn.hidden = pending <= 0 || !darfKnopf;
    const saeckchen = String(saeckchenStufe(pending, st.stats?.verlauf));
    if (collectBtn.dataset.saeckchen !== saeckchen) collectBtn.dataset.saeckchen = saeckchen;
    // Wort und Betrag getrennt: am Handy hochkant steht nur Münze und Betrag (oberflaeche/*.css)
    const kassierText = `Kassieren ${euro(pending)}`;
    if (collectBtn.getAttribute('aria-label') !== kassierText) {
      collectBtn.setAttribute('aria-label', kassierText);
      collectBtn.replaceChildren(el('span', { class: 'hm-kassier-wort' }, 'Kassieren '), el('span', { class: 'hm-kassier-betrag' }, euro(pending)));
    }
    renderGoal(sim);
  }

  function renderQueue(sim) {
    // Sobald die Boote im Wasser an den Bojen zu sehen sind (game.boatsVisible), entfällt die Leiste
    queue.hidden = !!game.boatsVisible;
    if (queue.hidden) return queue.replaceChildren();
    const waiting = sim.waitingBoats();
    const spots = sim.waitSpotCount();
    queue.setAttribute('aria-label', `Wartende Boote: ${waiting.length} von ${spots} Bojen belegt`);
    queue.replaceChildren(
      ...waiting.map((b) =>
        el(
          'button',
          {
            type: 'button',
            class: 'hud-btn boat-chip',
            'data-boat': String(b.id),
            'data-size': b.size,
            'aria-pressed': sim.selected === b.id ? 'true' : 'false',
            title: `${b.name}, ${meters(b.length)} lang`,
            onclick: () => {
              if (sim.selected === b.id) {
                sim.select(null);
                closeCard();
              } else {
                sim.select(b.id);
                openCard('boat');
              }
            },
          },
          `${b.size} ${b.name}${b.flotte ? ' · Flottille' : ''}${b.besuche > 1 ? ' · Stammgast' : ''}${sim.sonderfall?.(b.id) ? ' · für dich' : ''}`,
        ),
      ),
    );
  }

  function boatCard(sim, st) {
    const b = st.boats[sim.selected];
    if (!b || b.status !== 'waiting') {
      clearRings();
      return closeCard();
    }
    const fitting = sim.fittingBerths(b.id);
    // Zuweisen als Entscheidung (P10, Review Bed P2): was das Boot zahlt und wie viele Plätze
    // seinen Platz-Wunsch erfüllen (die leuchten gold)
    const alleWunsch = sim.wunschPlaetze?.(b.id) ?? [];
    const gold = goldAuswahl(b.id, fitting);
    const wert = sim.platzWert?.(b.id) ?? null;
    const platzWunsch = b.wishes.filter((w) => sim.ctx.rules.berthWishes?.[w]).map((w) => WISH_LABEL[w] ?? w);
    const vorschlag = sim.vorschlag?.(b.id) ?? null;
    vorschlagZeigen(vorschlag);
    const flotte = b.flotte ? sim.flottille?.(b.id) ?? null : null;
    // Stege, an denen die Gruppe zusammen liegen kann (dort leuchten die Plätze gold)
    const flotteStege = flotte ? [...new Set(alleWunsch.map((p) => sim.flottillenSteg?.(p)).filter(Boolean))] : [];
    const flotteSteg = flotteStege.length ? (flotteStege.length === 1 ? `Steg ${flotteStege[0]}` : `den Stegen ${flotteStege.slice(0, -1).join(', ')} und ${flotteStege.at(-1)}`) : null;
    const schliessen = () => { sim.select(null); closeCard(); };
    // Kurz und auf einen Blick: Name, Eckdaten als Schilder, ein Satz, zwei Knöpfe.
    // "Einfahren" steht immer groß in der Karte, auf jedem Gerät an derselben Stelle.
    const nacht = b.nights === 0 ? 'Kurzer Halt' : `${b.nights} ${b.nights === 1 ? 'Nacht' : 'Nächte'}`;
    // W2-21 (Welle 1 `quer` B3, `barriere` B3, `buero` C4): Was zu entscheiden ist, steht vorn: Eckdaten mit Wünschen,
    // Sonderfall oder Vorschlag, was das Boot zahlt. Danach Lage (Wind, Flut, Stammgast, Flottille), zuletzt die
    // Geschichte des Boots, am Handy eingeklappt (eine Zeile, Tippen klappt auf). So schneidet die Karte quer und mit
    // "Größerer Schrift" nichts Wichtiges mehr ab, und die Lohnzeile liegt nicht hinter den Knöpfen.
    const geschichte = [
      // Anlass des Boots (Bootsgeschichten, geschichten/geschichten.js)
      { text: game.geschichten?.text(b), klasse: '' },
      // Dienst eines Service (P23: Mast legen, Radtour, Reparatur): darum bleibt das Boot länger
      { text: game.services?.dienstText?.(b), klasse: ' card-dienst' },
    ].filter((g) => g.text);
    const offen = geschichteOffen ?? !handy?.matches;
    const geschichteTeil = geschichte.length
      ? el('details', { class: 'card-erzaehlt', ...(offen ? { open: '' } : {}) },
        el('summary', { class: `card-geschichte${geschichte[0].klasse}`, title: offen ? 'Geschichte einklappen' : 'Ganze Geschichte zeigen' }, geschichte[0].text),
        ...geschichte.slice(1).map((g) => el('p', { class: `card-geschichte${g.klasse}` }, g.text)))
      : null;
    // Nur die Wahl des Spielers merken (Tipp auf die Zeile), nicht das Aufklappen beim Neuzeichnen
    geschichteTeil?.firstChild.addEventListener('click', () => { geschichteOffen = !geschichteTeil.open; });
    const lohn = wert ? zahltTeile(wert.fee, gold.length ? sim.platzWert(b.id, gold[0])?.fee ?? wert.fee : null, gold.length > 0 && gold.length >= fitting.length,
      b.nights === 0 ? 0 : Math.max(1, Math.min(sim.ctx.rules.prepay || 1, b.nights || 1)), !!sim.ctx.rules.tip?.sizes?.includes(b.size)) : null;
    fill(card,
      el('div', { class: 'hm-karte-kopf' },
        el('div', {},
          el('h2', {}, b.name),
          // Name am Heck und Heimathafen (features/stammgaeste.js), falls vorhanden
          b.bootsname ? el('p', { class: 'card-boatname' }, game.stammgaeste?.beschreibung(b) ?? `„${b.bootsname}“`) : null),
        el('button', { type: 'button', class: 'hm-zu', 'aria-label': 'Schließen', title: 'Schließen', onclick: schliessen }, 'Schließen')),
      el('ul', { class: 'hm-fakten', 'aria-label': 'Eckdaten' },
        el('li', { class: 'groesse', title: 'Größenklasse' }, `Größe ${b.size}`),
        el('li', { title: 'Länge und Breite' }, `${meters(b.length)} × ${meters(b.beam)}`),
        el('li', { title: 'Tiefgang' }, `Tiefgang ${meters(b.draft)}`),
        el('li', { title: 'Aufenthalt' }, nacht),
        // Versorgung heute schon voll (Kapazität sichtbar, P19): steht gleich am Wunsch
        ...b.wishes.map((w) => (wert?.full?.includes(w)
          ? el('li', { class: 'wunsch voll', title: 'Für heute ist diese Versorgung voll' }, game.hafenwissen?.flaggeBild?.(w), el('span', { class: 'card-wort' }, 'Wunsch: '), `${WISH_LABEL[w] ?? w} (heute voll)`)
          // Signalflagge des Wunschs (P49): dieselbe weht am Boot. Am Handy steht nur Flagge und Name (gelbes Schild = Wunsch)
          : el('li', { class: 'wunsch', title: 'Wunsch' }, game.hafenwissen?.flaggeBild?.(w), el('span', { class: 'card-wort' }, 'Wunsch: '), `${WISH_LABEL[w] ?? w}`)))),
      flotte ? el('p', { class: 'card-hint hm-flotte' }, pixelBild('rauteGold', 14), flotteLage(flotte, flotteSteg, sim.sonderfall?.(b.id) === 'flottille' && sim.bueroAutomatik?.(b.size))) : null,
      flotte ? null : sonderfallHinweis(sim.sonderfall?.(b.id), fitting.length, sim.bueroAutomatik?.(b.size)),
      vorschlag ? el('p', { class: 'card-hint hm-vorschlag' }, pixelBild('rauteGold', 14), vorschlagText(b, vorschlag)) : null,
      lohn ? el('p', { class: 'card-zahlt' }, lohn[0]) : null,
      // Stammgast (P25): Lieblingsplatz und was diesmal neu ist
      ...(game.stammgaeste?.hinweise?.(b) ?? []).map((h) => el('p', { class: `card-geschichte card-stamm card-stamm-${h.art}${h.frei === false ? ' belegt' : ''}` }, h.text)),
      // Flottille (P32): wer dazugehört und was die Gruppe will
      flotte ? el('p', { class: 'card-geschichte card-flotte' }, flotteKopf(b, flotte)) : null,
      // Starkwind (P34): was Schild, Welle und Windlinien über den Boxen bedeuten
      game.wind?.kartenSatz?.(b) ? el('p', { class: 'card-geschichte card-wind' }, game.wind.kartenSatz(b)) : null,
      // Niedrigwasser (P29): Kiel im Schlick
      game.baggern?.kartenSatz?.(b) ? el('p', { class: 'card-geschichte card-wind' }, game.baggern.kartenSatz(b)) : null,
      // Nordsee (P57): wartet auf die Flut
      game.gezeiten?.kartenSatz?.(b) ? el('p', { class: 'card-geschichte card-wind card-tide' }, game.gezeiten.kartenSatz(b)) : null,
      el('p', { class: 'card-hint' }, !fitting.length
        // Nordsee (P57): bei Ebbe ist die Zufahrt zu, nicht jede Box voll
        ? (game.gezeiten?.kartenSatz?.(b) ? (game.gezeiten.offen(b.id) ? 'Sobald das Schleusentor öffnet, leuchten hier die passenden Plätze.' : 'Sobald die Flut reicht, leuchten hier die passenden Plätze.')
        // Päckchen (P27): ist keine Box frei, darf es längsseits an ein gleich großes oder größeres Boot
        : (sim.paeckchenZiele?.(b.id) ?? []).length
          ? 'Keine Box frei. Ins Päckchen: auf ein Boot mit weißem Rahmen ziehen (halbes Liegegeld, eine Nacht).'
          : 'Gerade ist kein passender Platz frei.')
        : [`${fitting.length} passende ${fitting.length === 1 ? 'Platz leuchtet' : 'Plätze leuchten'}${flotte
          ? (flotteSteg ? `, ${gold.length && gold.length >= fitting.length ? 'alle' : gold.length} gold an ${flotteSteg}` : '')
          // Nur die besten gold (W2-17): dann "3 beste gold", damit niemand glaubt, nur dort gäbe es den Wunsch
          : platzWunsch.length ? `, ${gold.length && gold.length >= fitting.length ? 'alle' : gold.length < alleWunsch.length ? `${gold.length} beste` : gold.length} gold mit ${platzWunsch.join(' und ')}` : ''}.`,
          // Die Anleitung tritt am Handy zurück (der Einstieg erklärt das Ziehen), die Karte bleibt flach
          el('span', { class: 'card-wie' }, ` Zieh das Boot hin oder ${vorschlag ? 'nimm den Vorschlag an' : 'lass es einfahren'}.`)]),
      // Trinkgeld großer Boote: eigener Satz nach dem Betrag, damit der Betrag quer über den Knöpfen bleibt
      lohn?.[1] ? el('p', { class: 'card-zahlt card-trinkgeld' }, lohn[1]) : null,
      geschichteTeil,
      note ? el('p', { class: 'card-note', role: 'status' }, note) : null,
      el(
        'div',
        { class: 'card-actions' },
        vorschlag
          ? el('button', { type: 'button', class: 'hud-btn hm-primaer', 'aria-label': `Vorschlag annehmen: ${vorschlag}`, title: 'Das Boot fährt in die Box, die das Hafenbüro vorschlägt', onclick: () => { game.emit('ui:vorschlag-annehmen', { boot: b.id }); sim.autoEnter(b.id); } }, 'Vorschlag annehmen')
          : el('button', { type: 'button', class: 'hud-btn hm-primaer', 'aria-label': 'Automatisch einfahren', title: 'Das Boot nimmt die nächste passende Box, ohne auf Wünsche zu achten', disabled: !fitting.length, onclick: () => sim.autoEnter(b.id) }, 'Einfahren lassen'),
        el('button', { type: 'button', class: 'hud-btn hm-gefahr', onclick: () => { sim.dismiss(b.id); closeCard(); } }, 'Abweisen'),
      ),
    );
  }

  // Flottille (P32): Kopfzeile und Lage der Gruppe
  function flotteKopf(b, f) {
    const art = sim0()?.flottillenArt?.(f.art);
    return `Flottille „${f.name}“${art ? `, ${art.anlass}` : ''}: ${f.n} ${art?.mehrzahl ?? 'Boote'}, ${b.flotte.nr + 1}. im Konvoi.`;
  }
  function flotteLage(f, steg, leitstelle) {
    const r = sim0()?.ctx?.rules?.flotilla;
    const anker = (x) => String(Math.round(x * 100) / 100).replace('.', ',');
    let satz;
    if (f.zerrissen) satz = `Ein Boot der Gruppe ist weitergefahren: jede Crew gibt ${anker(r?.apart ?? 0.5)} Anker weniger.`;
    else if (f.together === false) satz = `Die Gruppe liegt schon getrennt (Steg ${Object.keys(f.stege).join(' und ')}): jede Crew gibt ${anker(r?.apart ?? 0.5)} Anker weniger.`;
    else if (f.liegen > 0) satz = `${f.liegen} von ${f.n} liegen an Steg ${f.steg}. Alle dorthin: jede Crew gibt ${anker(r?.together ?? 0.5)} Anker mehr.`;
    else satz = `Wollen zusammen an einem Steg liegen${steg ? `, an ${steg} ist Platz für alle` : ''}: jede Crew gibt dann ${anker(r?.together ?? 0.5)} Anker mehr, getrennt ${anker(r?.apart ?? 0.5)} weniger.`;
    const sek = sonderfallFrist(game.sim?.ctx?.rules);
    if (!leitstelle) return satz;
    return sek ? `${satz} Die Leitstelle lässt dir die Wahl, sonst fahren sie nach ${sek} s selbst ein.` : `${satz} Die Leitstelle lässt dir die Wahl.`;
  }

  // Vorschlag des Hafenbüros (ab Bürostufe 3): beste Box, welche Wünsche sie erfüllt
  function vorschlagText(b, platzId) {
    const erfuellt = (sim0()?.platzWuensche?.(b.id, platzId) ?? []).map((w) => WISH_LABEL[w] ?? w);
    return `Vorschlag des Büros: Box ${platzId}${erfuellt.length ? ` mit ${erfuellt.join(' und ')}` : ''}. Sie ist mit einer goldenen Raute markiert.`;
  }
  const sim0 = () => game.sim;

  // Hafenbüro mit Automatik: Sonderfälle bleiben beim Spieler (plan.md Abschnitt 3)
  // Ab Bürostufe 3 (Vorschläge) gilt es schon: Für Sonderfälle schlägt das Büro nichts vor.
  function sonderfallHinweis(grund, frei, automatisch) {
    if (!grund) return null;
    const warum = grund === 'einzigerPlatz' ? 'Nur noch eine Box passt' : SONDERFALL_LABEL[grund] ?? 'Sonderfall';
    if (!automatisch) {
      return el('p', { class: 'card-hint hm-sonderfall' }, pixelBild('raute', 14), `${warum}: Dafür macht das Büro keinen Vorschlag, du entscheidest.`);
    }
    // Nur versprechen, was stimmt: bei "Boote fahren selbst ein: Nie" fährt auch ein Sonderfall nie selbst ein
    const sek = sonderfallFrist(game.sim?.ctx?.rules);
    const sonst = frei && sek ? ` Sonst fährt es nach ${sek} s selbst ein.` : '';
    return el('p', { class: 'card-hint hm-sonderfall' }, pixelBild('raute', 14), `${warum}: Die Leitstelle lässt dir die Wahl.${sonst}`);
  }

  // Kurzer Text, der über einem Boot aufsteigt (Trinkgeld, Nebenkosten, Bonus fürs Einweisen)
  function flugtext(boatId, text, gold = false) {
    const a = game.boatView?.boot(boatId);
    const cam = game.camera;
    if (!a?.model || !cam?.camera || !game.THREE) return;
    const v = a.model.position.clone();
    v.y += 2;
    v.project(cam.camera);
    if (v.z > 1) return;
    const x = (v.x + 1) / 2 * (cam.screenW ?? innerWidth);
    const y = (1 - v.y) / 2 * (cam.screenH ?? innerHeight);
    // Flugtexte stapeln sich nicht (W2-21, Welle 1 `s45` C2): liegt an der Stelle schon ein schwebender Text (auch einer
    // vom Bauen, .bau-flieger aus ui/bauen/vorschau.js), rückt der neue darüber, statt die Schrift zu überdecken.
    const t = el('div', { class: `hm-flugtext hm-px${gold ? ' gold' : ''}`, role: 'status' }, text);
    t.style.left = `${Math.round(x)}px`;
    t.style.top = `${Math.round(y)}px`;
    document.body.append(t);
    t.style.top = `${Math.round(y - flugVersatz(t))}px`;
    setTimeout(() => t.remove(), 1700);
  }
  /** Wie weit ein neuer Flugtext nach oben rücken muss, damit er keinen anderen schwebenden Text überdeckt. */
  function flugVersatz(t) {
    const andere = [...document.querySelectorAll('.hm-flugtext, .bau-flieger')].filter((e) => e !== t && e.isConnected)
      .map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    const r = t.getBoundingClientRect();
    if (!andere.length || !r.width) return 0;
    const luft = 4;
    let dy = 0;
    // Höchstens acht Stufen; danach lieber überlappen als aus dem Bild laufen
    for (let i = 0; i < 8; i++) {
      const top = r.top - dy, bottom = r.bottom - dy;
      const im = andere.find((o) => r.left < o.right && r.right > o.left && top < o.bottom + luft && bottom > o.top - luft);
      if (!im) return dy;
      dy += bottom - (im.top - luft);
    }
    return dy;
  }
  game.flugtext = flugtext;   // auch für andere Module (Anmeldung per Funk)
  // Trinkgeld und Nebenkosten beim Kassieren zeigt die Münzanzeige in render/boat-view.js (P12)
  game.on('sim:moored', (e) => {
    const sim = game.sim;
    const b = sim?.state?.boats?.[e?.boatId];
    // Der Bonus fürs Einweisen zählt immer; gezeigt wird er, sobald das Büro es auch könnte
    if (b?.byHand && sim.state.office >= (sim.ctx.rules.office.propose ?? Infinity) && sim.ctx.rules.handAssignBonus) {
      // Erst zeigen, wenn das Boot in der Box fest ist (vorher ist es oft noch weit draußen)
      clearTimeout(bonusOffen.get(b.id));
      bonusOffen.set(b.id, setTimeout(() => zeigeBonus(b.id), 30000));
    }
  });
  const bonusOffen = new Map();
  function zeigeBonus(id) {
    if (!bonusOffen.has(id)) return;
    clearTimeout(bonusOffen.get(id));
    bonusOffen.delete(id);
    flugtext(id, 'Selbst eingewiesen: +¼ Anker');
  }
  // boat:moored kommt auch an Boje und Ankerplatz; zählen soll nur die Box
  game.on('boat:moored', (e) => {
    if (e?.id == null || !bonusOffen.has(e.id) || /^(boje|anker)-/.test(String(e.berth ?? ''))) return;
    setTimeout(() => zeigeBonus(e.id), 300);
  });

  function buildCard(sim, st) {
    const rows = [];
    const rules = sim.ctx.rules;
    for (const p of sim.openJettyProjects()) {
      rows.push(
        el(
          'button',
          { type: 'button', class: 'hud-btn', disabled: st.money < p.cost, onclick: () => act(sim.buildJettyProject(p.id)) },
          `${p.name} · ${euro(p.cost)}`,
        ),
      );
    }
    for (const key of Object.keys(rules.facilities)) {
      const u = sim.facilityUpgrade(key);
      if (!u || u.reason === 'max' || u.reason === 'stage') continue;
      const label = rules.facilities[key].names?.[u.level] ?? `${rules.facilityNames?.[key] ?? FACILITY_LABEL[key] ?? key} Stufe ${u.level}`;
      rows.push(
        el(
          'button',
          { type: 'button', class: 'hud-btn', disabled: !u.available, title: u.available ? '' : REASON_LABEL[u.reason], onclick: () => act(sim.upgradeFacility(key)) },
          `${label} · ${euro(u.cost)}`,
        ),
      );
    }
    const office = sim.ctx.rules.office;
    const next = st.office + 1;
    if (office.cost[next] && st.stage >= office.fromStage[next] && !regelAn(st, 'ohneBuero')) {
      rows.push(
        el(
          'button',
          { type: 'button', class: 'hud-btn', disabled: st.money < office.cost[next], onclick: () => act(sim.upgradeOffice()) },
          `${office.names?.[next] ?? `Hafenbüro Stufe ${next}`} · ${euro(office.cost[next])}`,
        ),
      );
    }
    const adv = sim.canAdvanceStage();
    let stageLine = null;
    if (adv.goal) {
      stageLine = el(
        'p',
        {},
        `Nächste Ausbaustufe: Gäste ${adv.guests}, nötig ${adv.goal.guests} · Ruf ${num1(adv.reputation)}, nötig ${num1(adv.goal.reputation)}${adv.goal.ferries ? ` · Fährabfahrten ${adv.ferries ?? 0}, nötig ${adv.goal.ferries}` : ''} · Kosten ${euro(adv.goal.cost)}`,
      );
      // Hinweis: Beim Umbau fallen Plätze weg, Gäste dort reisen ab, feste Boote ziehen um
      const umbau = sim.stageUpPreview?.();
      if (umbau && umbau.guests.length + umbau.fixed.length + (umbau.moving?.length || 0) > 0) {
        const teile = [];
        if (umbau.moving?.length) teile.push(`${umbau.moving.length} ${umbau.moving.length === 1 ? 'Gast legt' : 'Gäste legen'} um`);
        if (umbau.guests.length) teile.push(`${umbau.guests.length} ${umbau.guests.length === 1 ? 'Gast reist' : 'Gäste reisen'} ab`);
        if (umbau.fixed.length) teile.push(`${umbau.fixed.length} ${umbau.fixed.length === 1 ? 'festes Boot zieht' : 'feste Boote ziehen'} um`);
        stageLine.append(el('br'), `Beim Umbau fallen ${umbau.gone.length} Plätze weg: ${teile.join(', ')}.`);
      }
      rows.push(
        el('button', { type: 'button', class: 'hud-btn', disabled: !adv.ok, onclick: () => act(sim.advanceStage()) }, `${adv.goal.name ?? 'Hafen erweitern'} · ${euro(adv.goal.cost)}`),
      );
    }
    const rg = sim.regionGoal?.();
    if (!stageLine && rg?.active) {
      stageLine = el('p', {}, rg.done || rg.ok ? 'Region abgeschlossen: Dein Seehafen ist fertig.' : `Abschlussziel: ${goalText(rg)}`);
    }
    fill(card,
      el('h2', {}, 'Bauen'),
      stageLine,
      note ? el('p', { class: 'card-note', role: 'status' }, note) : null,
      el('div', { class: 'card-actions' }, ...rows, el('button', { type: 'button', class: 'hud-btn', onclick: closeCard }, 'Schließen')),
    );
  }

  function act(result) {
    note = result?.ok ? '' : REASON_LABEL[result?.reason] ?? (result?.missing ? 'Ziel noch nicht erreicht.' : '');
    render();
  }

  function render() {
    scheduled = false;
    const sim = game.sim;
    const st = sim?.state;
    if (!st) return;
    // Bauen und Pause funktionieren, sobald die Regeln laufen
    if (buildBtn) buildBtn.hidden = false;
    const pauseBtn = document.getElementById('btn-pause');
    if (pauseBtn) pauseBtn.hidden = false;
    renderStats(sim, st);
    renderQueue(sim);
    rautenAbgleich(sim);
    if (cardMode === 'boat') boatCard(sim, st);
    else if (cardMode === 'build') buildCard(sim, st);
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(render);
  }

  // Orange Raute über wartenden Sonderfällen: Das Hafenbüro weist sie nicht zu, sie warten auf
  // den Spieler. Schwebt über dem Boot, folgt ihm (game.boatView), pulsiert leicht.
  // (Kein Wimpel: Den tragen bezahlte Boote am Bug.)
  const rauten = new Map(); // bootId -> Group
  let rautenTeile = null;
  function rauteBauen(gold = false) {
    const THREE = game.THREE;
    if (!rautenTeile) {
      const form = new THREE.Shape();
      form.moveTo(0, 0.62); form.lineTo(0.62, 0); form.lineTo(0, -0.62); form.lineTo(-0.62, 0); form.lineTo(0, 0.62);
      rautenTeile = {
        stock: new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6),
        punkt: new THREE.CircleGeometry(0.16, 12),
        tuch: new THREE.ShapeGeometry(form),
        stockMat: new THREE.MeshBasicMaterial({ color: '#f4f1e8', depthTest: false, transparent: true }),
        tuchMat: new THREE.MeshBasicMaterial({ color: '#f08a24', side: THREE.DoubleSide, depthTest: false, transparent: true }),
        randMat: new THREE.MeshBasicMaterial({ color: '#7a3a08', side: THREE.DoubleSide, depthTest: false, transparent: true }),
        goldMat: new THREE.MeshBasicMaterial({ color: '#f5c542', side: THREE.DoubleSide, depthTest: false, transparent: true }),
        goldRandMat: new THREE.MeshBasicMaterial({ color: '#8a6300', side: THREE.DoubleSide, depthTest: false, transparent: true }),
      };
    }
    const t = rautenTeile;
    const g = new THREE.Group();
    g.name = 'hafenbuero-raute';
    const stock = new THREE.Mesh(t.stock, t.stockMat);
    stock.position.y = 0.55;
    const raute = new THREE.Group();
    raute.position.y = 1.7;
    const rand = new THREE.Mesh(t.tuch, gold ? t.goldRandMat : t.randMat);
    rand.scale.setScalar(1.18);
    rand.position.z = -0.01;
    const tuch = new THREE.Mesh(t.tuch, gold ? t.goldMat : t.tuchMat);
    const punkt = new THREE.Mesh(t.punkt, t.stockMat);
    punkt.position.z = 0.01;
    for (const m of [stock, rand, tuch, punkt]) m.renderOrder = 12;
    raute.add(rand, tuch, punkt);
    g.add(stock, raute);
    g.userData.raute = raute;
    return g;
  }
  function rautenAbgleich(sim) {
    if (!game.THREE || !game.scene || !game.boatView) return;
    // Raute nur mit Leitstelle: vorher weist ohnehin niemand außer dem Spieler zu
    const soll = new Set(sim.waitingBoats().filter((b) => sim.sonderfall?.(b.id) && sim.bueroAutomatik?.(b.size)).map((b) => b.id));
    for (const [id, g] of rauten) if (!soll.has(id)) { g.parent?.remove(g); rauten.delete(id); }
    for (const id of soll) {
      if (rauten.has(id)) continue;
      const g = rauteBauen();
      g.userData.t0 = game.time ?? 0;
      game.scene.add(g);
      rauten.set(id, g);
    }
  }
  // Goldene Raute über der vorgeschlagenen Box, solange das Boot ausgewählt ist
  let vorschlagMarke = null;
  function vorschlagZeigen(platzId) {
    if (!platzId) { if (vorschlagMarke) vorschlagMarke.visible = false; return; }
    if (!game.THREE || !game.scene) return;
    if (!vorschlagMarke) {
      vorschlagMarke = rauteBauen(true);
      vorschlagMarke.name = 'hafenbuero-vorschlag';
      game.scene.add(vorschlagMarke);
    }
    // Lage aus den gezeichneten Stegen (render/stege.js), sonst aus den Platzdaten
    const platz = HAFEN.plaetze.find((p) => p.id === platzId);
    const w = game.stege?.platz?.(platzId) ?? (platz && platzInWelt(platz, game.sim?.state?.stage ?? 1));
    vorschlagMarke.visible = !!w;
    if (w) vorschlagMarke.userData.ort = w;
  }
  game.onTick?.(() => {
    const blick = game.camera?.camera ?? null;
    if (vorschlagMarke?.visible) {
      const w = vorschlagMarke.userData.ort;
      const tt = performance.now() / 1000;
      vorschlagMarke.position.set(w.x, 1.2 + Math.sin(tt * 2) * 0.15, w.z);
      if (blick) vorschlagMarke.rotation.y = Math.atan2(blick.position.x - w.x, blick.position.z - w.z);
      const weit = blick ? blick.position.distanceTo(vorschlagMarke.position) : 60;
      vorschlagMarke.scale.setScalar(Math.min(6, Math.max(1, weit * 0.022)));
    }
  });
  game.onTick?.(() => {
    if (!rauten.size) return;
    const t = game.time ?? 0;
    const blick = game.camera?.camera ?? null;
    for (const [id, g] of rauten) {
      const a = game.boatView?.boot(id);
      if (!a?.model) { g.visible = false; continue; }
      g.visible = true;
      // Über der Mastspitze: Höhe des Modells einmal messen (Segel und Takelage eingeschlossen)
      if (g.userData.hoehe == null && game.THREE) {
        const box = new game.THREE.Box3().setFromObject(a.model);
        g.userData.hoehe = Number.isFinite(box.max.y) ? box.max.y - a.model.position.y : 0;
      }
      const h = Math.max(2.4, a.model.userData.iconHeight ?? 0, g.userData.hoehe ?? 0) + 1.0;
      g.position.set(a.model.position.x, h + Math.sin(t * 1.6 + id) * 0.12, a.model.position.z);
      // Immer quer zur Kamera, damit die Raute von jeder Seite gleich gut zu sehen ist
      if (blick) g.rotation.y = Math.atan2(blick.position.x - g.position.x, blick.position.z - g.position.z);
      const k = Math.min(1, (t - g.userData.t0) * 3);
      // Etwa gleich groß auf dem Bildschirm, egal wie weit die Kamera weg ist
      const weit = blick ? blick.position.distanceTo(g.position) : 60;
      const groesse = Math.max(0.01, k) * Math.min(6, Math.max(1, weit * 0.022));
      g.scale.setScalar(groesse);
      g.userData.raute.scale.setScalar(1 + Math.max(0, Math.sin(t * 3 + id)) * 0.12);
    }
  });

  // Passende Plätze als Ringe im Wasser markieren, sobald ein Boot gewählt ist.
  // Antippen eines Rings weist das Boot dort zu (pick type 'berth').
  // Mit Stegen in 3D leuchtet die Box selbst (gleiche Form und Drehung wie der Platz),
  // die runden Ringe sind nur der Ersatz ohne render/stege.js.
  let ringGroup = null;
  let leuchtend = [];
  let gold = new Set();
  function showRings(ids, boatId = null) {
    gold = new Set(boatId != null ? goldAuswahl(boatId, ids?.length ? ids : null) : []);
    if (game.stege?.highlight) {
      leuchtend = [...ids];
      game.stege.highlight(leuchtend, '#2a9d8f');
      // Gold: Platz erfüllt einen Wunsch des Boots (Strom), wie beim Ziehen in ui/gesten.js
      for (const id of gold) game.stege.platz?.(id)?.mesh?.material?.color?.set('#f2b01e');
      return;
    }
    const THREE = game.THREE;
    if (!THREE || !game.scene) return;
    if (!ringGroup) {
      ringGroup = new THREE.Group();
      ringGroup.name = 'hud-ringe';
      ringGroup.userData.geo = new THREE.RingGeometry(1.6, 2.4, 40).rotateX(-Math.PI / 2);
      ringGroup.userData.mat = new THREE.MeshBasicMaterial({ color: '#2a9d8f', transparent: true, opacity: 0.85, depthTest: false });
      game.scene.add(ringGroup);
    }
    ringGroup.clear();
    const stufe = game.sim?.state?.stage ?? 1;
    for (const id of ids) {
      const platz = HAFEN.plaetze.find((p) => p.id === id);
      const w = platz && platzInWelt(platz, stufe);
      if (!w) continue;
      const m = new THREE.Mesh(ringGroup.userData.geo, ringGroup.userData.mat);
      m.position.set(w.x, 0.08, w.z);
      m.renderOrder = 10;
      m.userData.pick = { type: 'berth', id };
      ringGroup.add(m);
    }
  }
  const clearRings = () => {
    vorschlagZeigen(null);
    ringGroup?.clear();
    if (leuchtend.length) { leuchtend = []; game.stege?.highlight?.([]); }
  };
  game.onTick(() => {
    if (leuchtend.length) {
      const o = 0.38 + 0.14 * Math.sin(performance.now() / 250);
      for (const id of leuchtend) {
        const mat = game.stege?.platz?.(id)?.mesh?.material;
        if (mat) mat.opacity = gold.has(id) ? o + 0.3 : o;
      }
    }
    if (!ringGroup?.children.length) return;
    const s = 1 + 0.08 * Math.sin(performance.now() / 250);
    for (const m of ringGroup.children) m.scale.setScalar(s);
  });

  // Den Bauen-Knopf uebernimmt ui/bauen/ (Baumodus mit Vorschau); die Liste hier bleibt nur als Rueckfall
  buildBtn?.addEventListener('click', () => { if (game.bauen) return; cardMode === 'build' ? closeCard() : openCard('build'); });
  game.on('sim:change', schedule);
  game.on('sim:regionDone', () => {
    doneShown = true;
    goalLine.hidden = false;
    goalLine.classList.add('done');
    goalLine.textContent = `Geschafft: Das Ziel der Region ist erreicht. ${wort('Antippen', 'Anklicken')} zum Schließen.`;
  });
  game.on('sim:select', ({ boatId, berths }) => {
    note = '';
    if (boatId != null) showRings(berths || [], boatId);
    else clearRings();
    if (boatId != null) openCard('boat');
    else if (cardMode === 'boat') closeCard();
    schedule();
  });
  game.on('sim:moored', ({ boatId }) => {
    if (game.sim?.selected == null) clearRings();
    if (cardMode === 'boat' && game.sim?.selected == null) closeCard();
    schedule();
    return boatId;
  });
  game.on('sim:assignFailed', ({ reason, berthId, boatId }) => {
    note = REASON_LABEL[reason] ?? '';
    // Nordsee (P57): wann das Boot durch die Zufahrt kommt
    if (reason === 'tide') {
      const ab = game.gezeiten?.abUhr?.(boatId);
      if (ab) note = `Ebbe: In der Zufahrt ist zu wenig Wasser für dieses Boot. Es läuft ab etwa ${ab} Uhr ein.`;
    }
    // Baggern (P29): Lässt sich der Steg ausbaggern und passt das Boot dann, sagt die Karte es
    if ((reason === 'draft' || reason === 'niedrigwasser') && berthId != null) {
      const steg = game.sim?.ctx?.berthById?.[berthId]?.jetty;
      const a = steg && game.baggern?.angebote?.().find((x) => x.steg === steg);
      const boot = game.sim?.state?.boats?.[boatId];
      if (a && a.plaetze.includes(berthId) && !(boot?.draft > a.bisTiefgang + (game.baggern?.pegel?.() ?? 0) + 1e-9)) note += ` Ausbaggern im Baumenü macht ${a.name.replace(/ ausbaggern$/, '')} tiefer.`;
    }
    if (cardMode === 'boat') schedule();
  });
  game.on('ui:cancel', () => {
    clearRings();
    game.sim?.select(null);
    closeCard();
  });
  game.on('ready', () => {
    updateSaveBtn();
    schedule();
  });
  updateSaveBtn();
  // Die Uhr läuft auch ohne Ereignis weiter (Tagesbalken)
  game.onTick(() => {
    if (game.sim?.state) day.dataset.progress = String(Math.round(Math.min(1, (game.sim.state.clock - (game.sim.state.nachtHalt || 0)) / (game.sim.ctx.rules.dayLength + game.sim.ctx.rules.eveningLength)) * 100));
  });
  schedule();
}

/**
 * Preiszeile der Bootskarte (P10): Grundpreis und Preis am Wunschplatz. Erfüllen alle passenden
 * freien Plätze den Wunsch, gibt es den Grundpreis gerade nicht, dann steht nur der Wunschpreis da.
 * Beim Anlegen zahlt der Gast mehrere Nächte auf einmal (rules.prepay), große Boote geben Trinkgeld,
 * wenn man die Münze selbst holt: Die Karte nennt darum den Betrag der Münze (Einzeltest 14.11.:
 * "15 € pro Nacht" stand da, die Münze brachte 69 €).
 */
export function zahltText(fee, wunschFee, alleGold, naechte = 1, trinkgeld = false) {
  const [satz, tg] = zahltTeile(fee, wunschFee, alleGold, naechte, trinkgeld);
  return tg ? `${satz} ${tg}` : satz;
}

/** Lohnzeile in zwei Teilen: Betrag und (falls es das gibt) der Satz zum Trinkgeld. Die Bootskarte stellt den Betrag vorn hin. */
export function zahltTeile(fee, wunschFee, alleGold, naechte = 1, trinkgeld = false) {
  // naechte 0: Kurzhalt am selben Tag (Tagesliegegeld, docs/bootsgeschichten.md)
  const n = naechte === 0 ? 1 : Math.max(1, naechte);
  const summe = (x) => (naechte === 0 ? `${x} € für den kurzen Halt` : n > 1 ? `${x * n} € für ${n} Nächte (je ${x} €)` : `${x} € für eine Nacht`);
  const tg = trinkgeld ? 'Holst du die Münze selbst, gibt es Trinkgeld dazu.' : '';
  if (wunschFee == null) return [`Zahlt beim Anlegen etwa ${summe(fee)}.`, tg];
  if (alleGold) return [`Zahlt beim Anlegen ${summe(wunschFee)}.`, tg];
  return [`Zahlt beim Anlegen etwa ${summe(fee)}, am Wunschplatz ${n > 1 ? `${wunschFee * n} €` : `${wunschFee} €`}.`, tg];
}
