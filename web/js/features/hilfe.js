// Hilfe für alle Geräte (Roadmap P03, J7 und J8): eine Tafel mit den sechs Grundgriffen, je mit
// Pixelbild aus ui/pixel-symbole.js, und dem Knopf „Einstieg wiederholen“ (startet features/einstieg.js neu).
// Der Knopf #btn-hilfe steht im Menü (ui/oberflaeche.js, Liste MENUE). Texte unterscheiden Finger und Maus.
//
// Schnittstelle: game.hilfe = { oeffnen(), schliessen() }

import { pixelBild } from '../ui/pixel-symbole.js';
import { tr } from '../i18n.js';

const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Die sechs Karten der Hilfe, in der Reihenfolge des Einstiegs. bild = Name in PIXEL. */
export const KARTEN = [
  {
    bild: 'schiff', titel: tr('Boote warten an den Bojen'),
    text: tr('Gastboote kommen übers Wasser und warten an den gelben Bojen. Nach einer Weile fahren sie selbst in eine freie Box; passt keine, fahren sie weiter. Der Ring über dem Boot zeigt seine Geduld, Pfeile am Rand zeigen Boote außerhalb des Bildes; nach dem {x} führt derselbe Pfeil zum nächsten wartenden Boot. Ab zwei Stegen zeigen Schilder am Steg die freien Plätze: {x2} fährt hin, zweimal zeigt den ganzen Steg.', { x: TOUCH ? tr('Antippen') : tr('Anklicken'), x2: TOUCH ? 'antippen' : 'anklicken' }),
  },
  {
    bild: 'pfeil', titel: tr('Boot einweisen'),
    text: TOUCH
      ? tr('Zieh ein wartendes Boot mit dem Finger auf einen leuchtenden Platz (grünes Schild heißt frei). Oder tipp es an und drück „Einfahren lassen“. Ein liegendes Boot hältst du kurz gedrückt und ziehst es in eine andere Box.')
      : tr('Zieh ein wartendes Boot mit der Maus auf einen leuchtenden Platz (grünes Schild heißt frei). Oder klick es an und drück „Einfahren lassen“. Ein liegendes Boot hältst du kurz gedrückt und ziehst es in eine andere Box.'),
  },
  {
    bild: 'muenze', titel: tr('Liegegeld einstreichen'),
    text: TOUCH
      ? tr('Liegt ein Boot fest, zahlt es: Tipp auf die Münze oder streich mit dem Finger über mehrere. Was liegen bleibt, holt abends der Hafenmeister, aber nicht ganz. Steht beim Anlegen ein Tau am Steg, tipp es an: Du nimmst die Leinen an, die Crew gibt Trinkgeld.')
      : tr('Liegt ein Boot fest, zahlt es: Klick auf die Münze oder fahr mit gedrückter Maustaste über mehrere. Was liegen bleibt, holt abends der Hafenmeister, aber nicht ganz. Steht beim Anlegen ein Tau am Steg, klick es an: Du nimmst die Leinen an, die Crew gibt Trinkgeld.'),
  },
  {
    bild: 'tempo2', titel: tr('Zeit'),
    text: TOUCH
      ? tr('Unten links: Pause, 1x, 3x und 8x. Das Tempo bleibt, bis du selbst ein anderes wählst; nur Bauen und Spielstand halten die Zeit kurz an.')
      : tr('Unten links: Pause, 1x, 3x und 8x. Taste F schaltet 3x ein und aus, G 8x, die Leertaste pausiert. Das Tempo bleibt, bis du selbst ein anderes wählst; nur Bauen und Spielstand halten die Zeit kurz an.'),
  },
  {
    bild: 'bauen', titel: tr('Bauen'),
    text: tr('„Bauen“ hält die Zeit an und zeigt erst eine Vorschau. Gekauft wird mit „Bauen für …“. Neue Liegeplätze, Anlagen für die Gäste und die nächste Ausbaustufe. Das Schild über WC, Dusche und Kiosk zählt, wie viele Boote sie heute versorgt haben.'),
  },
  {
    bild: 'ziele', titel: tr('Tagesziele und Ausbau'),
    text: tr('Links liegen jeden Morgen drei Tagesziele zur Wahl, leicht, mittel und schwer. Eins nimmst du; geschafft bringt es Geld, einen Bau-Gutschein, Deko oder besseren Ruf. Darunter steht das Ziel der Ausbaustufe: Ist es geschafft, kann der Hafen wachsen.'),
  },
];

/** Im Kreativmodus (P45) ersetzt diese Karte die Tagesziele: dort gibt es nichts zu verdienen. */
export const KREATIV_KARTE = {
  bild: 'gestalten', titel: tr('Kreativmodus'),
  text: tr('Alles ist kostenlos, Ausbaustufen gehen jederzeit im Baumenü (Reiter Hafen). Links unter „Gestalten“ setzt du Bänke, Bäume, Laternen und Hafenkram frei aufs Land: Stück wählen, aufs Land {x}; ein gesetztes Stück {x2} zum Drehen, Verschieben oder Wegnehmen. Erfolge zählen hier nicht.', { x: TOUCH ? 'tippen' : 'klicken', x2: TOUCH ? 'antippen' : 'anklicken' }),
};

const CSS = tr('\nbody #hm-hilfe.hm-hilfe { position: absolute; z-index: 42; inset: 0; margin: auto; translate: none; height: fit-content;\n  width: min(560px, calc(100% - 24px)); max-height: calc(100% - 24px); overflow-y: auto; box-sizing: border-box;\n  padding: 12px 14px 14px; display: grid; gap: 8px; }\n#hm-hilfe.hm-hilfe[hidden] { display: none; }\n#hm-hilfe.hm-hilfe .hm-karte-kopf { display: flex; align-items: center; justify-content: space-between; gap: 8px; }\n#hm-hilfe.hm-hilfe .hm-klapp-kopf { margin: 0; font-size: calc(var(--hm-s, 14px) + 3px); }\n#hm-hilfe.hm-hilfe ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }\n#hm-hilfe.hm-hilfe li { padding: 8px; background: var(--hm-mulde, rgba(0,0,0,.05)); }\n#hm-hilfe.hm-hilfe summary { display: flex; align-items: center; gap: 10px; list-style: none; cursor: pointer; }\n#hm-hilfe.hm-hilfe summary::-webkit-details-marker { display: none; }\n#hm-hilfe.hm-hilfe li .hm-pixelbild { flex: none; width: 40px; height: 40px; color: var(--hm-tinte, #283648); }\n#hm-hilfe.hm-hilfe li strong { flex: 1; font-size: var(--hm-s, 14px); }\n#hm-hilfe.hm-hilfe li span { display: block; margin: 4px 0 0 50px; font-size: calc(var(--hm-s, 14px) - 1px); line-height: 1.35; }\n#hm-hilfe.hm-hilfe .hm-hilfe-knoepfe { display: flex; justify-content: flex-end; }\n/* Handy: Liste mit Titeln, Pfeil zeigt auf- und zugeklappt; quer zwei Spalten, damit alle Titel ins Bild passen */\n@media (max-width: 599px), (max-height: 499px) {\n  #hm-hilfe.hm-hilfe ol { grid-template-columns: 1fr; gap: 4px; }\n  #hm-hilfe.hm-hilfe li { padding: 4px 8px; }\n  #hm-hilfe.hm-hilfe li .hm-pixelbild { width: 28px; height: 28px; }\n  #hm-hilfe.hm-hilfe summary { min-height: 36px; gap: 8px; }\n  #hm-hilfe.hm-hilfe summary::after { content: \'\'; flex: none; width: 10px; height: 6px; background: currentColor;\n    clip-path: polygon(0 0, 100% 0, 50% 100%); }\n  #hm-hilfe.hm-hilfe details[open] > summary::after { transform: rotate(180deg); }\n  #hm-hilfe.hm-hilfe li span { margin: 2px 0 4px 36px; }\n}\n@media (max-height: 499px) and (orientation: landscape) { #hm-hilfe.hm-hilfe ol { grid-template-columns: 1fr 1fr; } }\nbody.foto #hm-hilfe { display: none !important; }\n');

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

  const tafel = el('div', { id: 'hm-hilfe', class: 'hm-hilfe hm-px hm-tafel-px', role: 'dialog', 'aria-label': tr('Hilfe') });
  tafel.hidden = true;
  const zu = el('button', { type: 'button', class: 'hm-zu', 'aria-label': tr('Hilfe schließen'), onclick: () => schliessen() });
  // Jede Karte klappt auf (details): am Handy stehen erst nur Bild und Titel da, ein Tipp zeigt den Text.
  // Am PC und Tablet sind alle offen wie bisher (oeffnen()).
  const liste = el('ol', {}, ...KARTEN.map((k) => el('li', {},
    el('details', {}, el('summary', {}, pixelBild(k.bild, 40), el('strong', {}, k.titel)), el('span', {}, k.text)))));
  const nochmal = el('button', { type: 'button', class: 'hud-btn hm-knopf', onclick: () => { schliessen(); game.einstieg?.start?.(); } }, tr('Einstieg wiederholen'));
  tafel.append(el('div', { class: 'hm-karte-kopf' }, el('p', { class: 'hm-klapp-kopf' }, tr('So geht der Hafen')), zu), liste, el('div', { class: 'hm-hilfe-knoepfe' }, nochmal));
  // Klicks in der Tafel nicht als Klick auf die Karte durchreichen
  tafel.addEventListener('pointerdown', (e) => e.stopPropagation());
  host.append(tafel);

  // Knopf für das Menü (ui/oberflaeche.js räumt ihn dort ein)
  const knopf = el('button', { type: 'button', id: 'btn-hilfe', class: 'hud-btn', 'aria-haspopup': 'dialog', 'aria-controls': 'hm-hilfe' }, tr('Hilfe'));
  knopf.addEventListener('click', () => { if (tafel.hidden) oeffnen(); else schliessen(); });
  (document.getElementById('hud-top') || host).append(knopf);

  const klein = () => typeof matchMedia === 'function' && matchMedia('(max-width: 599px), (max-height: 499px)').matches;
  // Letzte Karte: im Kreativmodus "Kreativmodus" statt "Tagesziele und Ausbau"
  const letzte = liste.lastElementChild;
  const letzteKarte = KARTEN[KARTEN.length - 1];
  function oeffnen() {
    const k = game.kreativ?.an?.() ? KREATIV_KARTE : letzteKarte;
    const summary = letzte.querySelector('summary');
    if (summary.querySelector('strong').textContent !== k.titel) {
      summary.replaceChildren(pixelBild(k.bild, 40), el('strong', {}, k.titel));
      letzte.querySelector('details > span').textContent = k.text;
    }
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

  game.hilfe = { oeffnen, schliessen };
}
