// Hilfe für alle Geräte (Roadmap P03, J7 und J8): eine Tafel mit den sechs Grundgriffen, je mit
// Pixelbild aus ui/pixel-symbole.js, und dem Knopf „Einstieg wiederholen“ (startet features/einstieg.js neu).
// Der Knopf #btn-hilfe steht im Menü (ui/oberflaeche.js, Liste MENUE). Texte unterscheiden Finger und Maus.
// In Stufe 0 (P98) zeigt sie, was man am Strand tut (STUFE0_KARTEN, W2-20, einstieg B3), im Kreativmodus die
// Kreativ-Karte. Wo die Zeitsteuerung steht, misst sie beim Öffnen (zeitOrt: Linkshänder, Handy quer, quer C9).
//
// Schnittstelle: game.hilfe = { oeffnen(), schliessen(), karten() }

import { pixelBild } from '../ui/pixel-symbole.js';
import { ECONOMY } from '../data/economy.js';

/**
 * Wo ein Bedienelement auf dem Bildschirm steht, als Satzanfang: "Unten links", "Unten rechts", "Links" (W2-20).
 * r: { left, top, width, height } des Elements, w/h: Größe des Fensters.
 */
export function ortText(r, w, h) {
  if (!r || !(r.width > 0) || !(w > 0) || !(h > 0)) return 'Unten links';
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const hor = cx < w * 0.4 ? 'links' : cx > w * 0.6 ? 'rechts' : 'in der Mitte';
  const vert = cy > h * 0.62 ? 'Unten' : cy < h * 0.3 ? 'Oben' : '';
  if (vert) return `${vert} ${hor}`;
  return hor.charAt(0).toUpperCase() + hor.slice(1);
}

/** Wo die Zeitsteuerung (#hm-zeit) gerade steht; ohne Browser oder unsichtbar "Unten links". */
export function zeitOrt() {
  if (typeof document === 'undefined') return 'Unten links';
  const el = document.getElementById('hm-zeit');
  if (!el || el.hidden) return 'Unten links';
  return ortText(el.getBoundingClientRect(), window.innerWidth, window.innerHeight);
}

const ZEIT_PC = ' Taste F schaltet 3x ein und aus, G 8x, die Leertaste pausiert.';
/** Text der Zeit-Karte mit dem echten Ort der Zeitsteuerung. */
export function zeitText(ort = 'Unten links', touch = TOUCH) {
  return `${ort}: Pause, 1x, 3x und 8x.${touch ? '' : ZEIT_PC} Das Tempo bleibt, bis du selbst ein anderes wählst; nur Bauen und Spielstand halten die Zeit kurz an.`;
}

const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Die sechs Karten der Hilfe, in der Reihenfolge des Einstiegs. bild = Name in PIXEL. */
export const KARTEN = [
  {
    bild: 'schiff', titel: 'Boote warten an den Bojen',
    text: `Gastboote kommen übers Wasser und warten an den gelben Bojen. Nach einer Weile fahren sie selbst in eine freie Box; passt keine, fahren sie weiter. Der Ring über dem Boot zeigt seine Geduld, Pfeile am Rand zeigen Boote außerhalb des Bildes; nach dem ${TOUCH ? 'Antippen' : 'Anklicken'} führt derselbe Pfeil zum nächsten wartenden Boot. Ab zwei Stegen zeigen Schilder am Steg die freien Plätze: ${TOUCH ? 'antippen' : 'anklicken'} fährt hin, zweimal zeigt den ganzen Steg.`,
  },
  {
    bild: 'pfeil', titel: 'Boot einweisen',
    text: TOUCH
      ? 'Zieh ein wartendes Boot mit dem Finger auf einen leuchtenden Platz (grünes Schild heißt frei). Oder tipp es an und drück „Einfahren lassen“. Ein liegendes Boot hältst du kurz gedrückt und ziehst es in eine andere Box.'
      : 'Zieh ein wartendes Boot mit der Maus auf einen leuchtenden Platz (grünes Schild heißt frei). Oder klick es an und drück „Einfahren lassen“. Ein liegendes Boot hältst du kurz gedrückt und ziehst es in eine andere Box.',
  },
  {
    bild: 'muenze', titel: 'Liegegeld einstreichen',
    text: TOUCH
      ? 'Liegt ein Boot fest, zahlt es: Tipp auf die Münze oder streich mit dem Finger über mehrere. Was liegen bleibt, holt abends der Hafenmeister, aber nicht ganz. Steht beim Anlegen ein Tau am Steg, tipp es an: Du nimmst die Leinen an, die Crew gibt Trinkgeld.'
      : 'Liegt ein Boot fest, zahlt es: Klick auf die Münze oder fahr mit gedrückter Maustaste über mehrere. Was liegen bleibt, holt abends der Hafenmeister, aber nicht ganz. Steht beim Anlegen ein Tau am Steg, klick es an: Du nimmst die Leinen an, die Crew gibt Trinkgeld.',
  },
  { bild: 'tempo2', titel: 'Zeit', text: zeitText(), zeit: true },
  {
    bild: 'bauen', titel: 'Bauen',
    text: '„Bauen“ hält die Zeit an und zeigt erst eine Vorschau. Gekauft wird mit „Bauen für …“. Neue Liegeplätze, Anlagen für die Gäste und die nächste Ausbaustufe. Das Schild über WC, Dusche und Kiosk zählt, wie viele Boote sie heute versorgt haben.',
  },
  {
    bild: 'ziele', titel: 'Tagesziele und Ausbau',
    text: 'Links liegen jeden Morgen drei Tagesziele zur Wahl, leicht, mittel und schwer. Eins nimmst du; geschafft bringt es Geld, einen Bau-Gutschein, Deko oder besseren Ruf. Darunter steht das Ziel der Ausbaustufe: Ist es geschafft, kann der Hafen wachsen.',
  },
];

/**
 * Stufe 0 "Ein Poller am Strand" (P98): Es gibt noch kein Baumenü und keine Tagesziele, dafür Planken, Boxen,
 * den Verleih und den Bollerwagen. Diese Karten ersetzen dort die sechs Grundgriffe (W2-20, einstieg B3).
 */
export function stufe0Karten(eco = ECONOMY.anfang) {
  const tip = TOUCH ? 'Tipp' : 'Klick';
  const planken = eco?.planken ?? [10, 2];
  const weitere = planken.slice(1);
  const dann = weitere.length && weitere.every((n) => n === weitere[0]) ? `, für jede weitere Box ${weitere[0] === 1 ? 'eine Planke' : `${weitere[0]} Planken`} mehr` : '';
  return [
    {
      bild: 'holzboot', titel: 'Ruderboot verleihen',
      text: `Am Bollerwagen wartet ab und zu ein Gast. ${tip} auf „Rudern?“: Er dreht eine Runde und zahlt danach. Kanus, Kajaks und Jollen am Poller zahlen auch. Münzen ${TOUCH ? 'tippst du an oder streichst mit dem Finger darüber' : 'klickst du an oder fährst mit gedrückter Maustaste darüber'}.`,
    },
    {
      bild: 'bauen', titel: 'Planke für Planke',
      text: `${tip} auf das Schild am Ende des Stegs: Eine Planke kommt dazu (${eco?.planke ?? 2} €). Nach ${planken[0]} Planken kaufst du dort die erste Box (${eco?.box ?? 12} €)${dann}.`,
    },
    {
      bild: 'rettungsring', titel: 'Kleine Käufe',
      text: `„Kaufen“ am Bollerwagen: Rettungsring, zweites Ruderboot, zweiter Poller und Laterne. Jedes Stück bringt mehr Gäste oder mehr Runden.`,
    },
    {
      bild: 'schiff', titel: 'Die ersten Gäste',
      text: `Steht eine Box, kommt ein Gastboot übers Wasser und wartet an der gelben Boje. Zieh es in die Box oder ${tip.toLowerCase()} es an und lass es einfahren. Liegt es fest, zahlt es: ${tip} auf die Münze. Jede neue Box bringt einen Gast mehr.`,
    },
    KARTEN.find((k) => k.zeit),
    {
      bild: 'flagge', titel: 'Ziel von Stufe 0',
      text: `Oben links zählt das Ziel: alle Boxen bauen und ${eco?.ziel?.gaeste ?? 'genug'} Gäste verabschieden. Dann beginnt Stufe 1 mit dem Baumenü, Tagesziele kommen ein paar Tage später.`,
    },
  ];
}

/** Im Kreativmodus (P45) ersetzt diese Karte die Tagesziele: dort gibt es nichts zu verdienen. */
export const KREATIV_KARTE = {
  bild: 'gestalten', titel: 'Kreativmodus',
  text: `Alles ist kostenlos, Ausbaustufen gehen jederzeit im Baumenü (Reiter Hafen). Links unter „Gestalten“ setzt du Bänke, Bäume, Laternen und Hafenkram frei aufs Land: Stück wählen, aufs Land ${TOUCH ? 'tippen' : 'klicken'}; ein gesetztes Stück ${TOUCH ? 'antippen' : 'anklicken'} zum Drehen, Verschieben oder Wegnehmen. Erfolge zählen hier nicht.`,
};

const CSS = `
body #hm-hilfe.hm-hilfe { position: absolute; z-index: 42; inset: 0; margin: auto; translate: none; height: fit-content;
  width: min(560px, calc(100% - 24px)); max-height: calc(100% - 24px); overflow-y: auto; box-sizing: border-box;
  padding: 12px 14px 14px; display: grid; gap: 8px; }
#hm-hilfe.hm-hilfe[hidden] { display: none; }
#hm-hilfe.hm-hilfe .hm-karte-kopf { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
#hm-hilfe.hm-hilfe .hm-klapp-kopf { margin: 0; font-size: calc(var(--hm-s, 14px) + 3px); }
#hm-hilfe.hm-hilfe ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
#hm-hilfe.hm-hilfe li { padding: 8px; background: var(--hm-mulde, rgba(0,0,0,.05)); }
#hm-hilfe.hm-hilfe summary { display: flex; align-items: center; gap: 10px; list-style: none; cursor: pointer; }
#hm-hilfe.hm-hilfe summary::-webkit-details-marker { display: none; }
#hm-hilfe.hm-hilfe li .hm-pixelbild { flex: none; width: 40px; height: 40px; color: var(--hm-tinte, #283648); }
#hm-hilfe.hm-hilfe li strong { flex: 1; font-size: var(--hm-s, 14px); }
#hm-hilfe.hm-hilfe li span { display: block; margin: 4px 0 0 50px; font-size: calc(var(--hm-s, 14px) - 1px); line-height: 1.35; }
#hm-hilfe.hm-hilfe .hm-hilfe-knoepfe { display: flex; justify-content: flex-end; }
/* Handy: Liste mit Titeln, Pfeil zeigt auf- und zugeklappt; quer zwei Spalten, damit alle Titel ins Bild passen */
@media (max-width: 599px), (max-height: 499px) {
  #hm-hilfe.hm-hilfe ol { grid-template-columns: 1fr; gap: 4px; }
  #hm-hilfe.hm-hilfe li { padding: 4px 8px; }
  #hm-hilfe.hm-hilfe li .hm-pixelbild { width: 28px; height: 28px; }
  #hm-hilfe.hm-hilfe summary { min-height: 36px; gap: 8px; }
  #hm-hilfe.hm-hilfe summary::after { content: ''; flex: none; width: 10px; height: 6px; background: currentColor;
    clip-path: polygon(0 0, 100% 0, 50% 100%); }
  #hm-hilfe.hm-hilfe details[open] > summary::after { transform: rotate(180deg); }
  #hm-hilfe.hm-hilfe li span { margin: 2px 0 4px 36px; }
}
@media (max-height: 499px) and (orientation: landscape) { #hm-hilfe.hm-hilfe ol { grid-template-columns: 1fr 1fr; } }
body.foto #hm-hilfe { display: none !important; }
`;

export function init(game) {
  if (typeof document === 'undefined') return;
  const host = document.getElementById('game') || document.body;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const el = (tag, attrs = {}, ...kinder) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'onclick') e.addEventListener('click', v);
      else e.setAttribute(k, v);
    }
    e.append(...kinder);
    return e;
  };

  const tafel = el('div', { id: 'hm-hilfe', class: 'hm-hilfe hm-px hm-tafel-px', role: 'dialog', 'aria-label': 'Hilfe' });
  tafel.hidden = true;
  const zu = el('button', { type: 'button', class: 'hm-zu', 'aria-label': 'Hilfe schließen', onclick: () => schliessen() });
  // Jede Karte klappt auf (details): am Handy stehen erst nur Bild und Titel da, ein Tipp zeigt den Text.
  // Am PC und Tablet sind alle offen wie bisher (oeffnen()).
  const liste = el('ol');
  const karteLi = (k) => el('li', {}, el('details', {}, el('summary', {}, pixelBild(k.bild, 40), el('strong', {}, k.titel)), el('span', {}, k.text)));
  const nochmal = el('button', { type: 'button', class: 'hud-btn hm-knopf', onclick: () => { schliessen(); game.einstieg?.start?.(); } }, 'Einstieg wiederholen');
  tafel.append(el('div', { class: 'hm-karte-kopf' }, el('p', { class: 'hm-klapp-kopf' }, 'So geht der Hafen'), zu), liste, el('div', { class: 'hm-hilfe-knoepfe' }, nochmal));
  // Klicks in der Tafel nicht als Klick auf die Karte durchreichen
  tafel.addEventListener('pointerdown', (e) => e.stopPropagation());
  host.append(tafel);

  // Knopf für das Menü (ui/oberflaeche.js räumt ihn dort ein)
  const knopf = el('button', { type: 'button', id: 'btn-hilfe', class: 'hud-btn', 'aria-haspopup': 'dialog', 'aria-controls': 'hm-hilfe' }, 'Hilfe');
  knopf.addEventListener('click', () => { if (tafel.hidden) oeffnen(); else schliessen(); });
  (document.getElementById('hud-top') || host).append(knopf);

  const klein = () => typeof matchMedia === 'function' && matchMedia('(max-width: 599px), (max-height: 499px)').matches;
  // Welche Karten gerade stimmen: Stufe 0 eigene, im Kreativmodus "Kreativmodus" statt "Tagesziele und Ausbau";
  // die Zeit-Karte nennt den echten Ort der Zeitsteuerung
  function karten() {
    const zeit = { ...KARTEN.find((k) => k.zeit), text: zeitText(zeitOrt()) };
    const basis = game.anfang?.aktiv?.() ? stufe0Karten() : game.kreativ?.an?.() ? [...KARTEN.slice(0, -1), KREATIV_KARTE] : KARTEN;
    return basis.map((k) => (k.zeit ? zeit : k));
  }
  function oeffnen() {
    liste.replaceChildren(...karten().map(karteLi));
    const offen = !klein();
    for (const d of liste.querySelectorAll('details')) d.open = offen;
    tafel.hidden = false;
    knopf.setAttribute('aria-expanded', 'true');
    zu.focus({ preventScroll: true });
  }
  function schliessen() {
    tafel.hidden = true;
    knopf.setAttribute('aria-expanded', 'false');
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !tafel.hidden) schliessen(); });
  document.addEventListener('pointerdown', (e) => { if (!tafel.hidden && !tafel.contains(e.target) && e.target !== knopf) schliessen(); });

  game.hilfe = { oeffnen, schliessen, karten: () => karten().map((k) => ({ titel: k.titel, text: k.text })) };
}
