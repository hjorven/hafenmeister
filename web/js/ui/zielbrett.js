// Zielbrett (P92, docs/spielidee.md Abschnitt 5, docs/zielbrett.md): der einzige Ort für Ziele, links unter
// dem Wetter. Drei feste Plätze, nie mehr, immer in derselben Reihenfolge:
//
//   1. Hafenziel  #hm-ziel     nächster Ausbau, Regionsziel oder Saisonziele (ui/oberflaeche.js, features/aufstieg.js)
//   2. Heute      .hm-tafel    Tagesziel aus drei Karten, dahinter der Stern der Woche (features/tagesziele.js)
//   3. Auftrag    #hm-auftrag  höchstens ein besonderer Auftrag zur Zeit (dieses Modul)
//
// Platz 1 und 2 bauen ihre Schilder selbst; dieses Modul stellt sie mit dem Auftrag in ein Brett
// (#hm-zielbrett), das ui/oberflaeche.js in die linke Spalte #hm-seite räumt.
//
// Der Auftrag sammelt, was vorher an drei Stellen stand, und zeigt nur den wichtigsten:
//   - Ereignis vorbereiten (events/vorbereiten-ui.js, game.vorbereitung): Sturm, Regatta, großes Fest
//   - Seltener Besucher (features/besucher.js, game.besucher): angemeldet oder wartet auf den Ehrenplatz
//   - Fotoauftrag (features/fotoauftraege.js, game.fotoauftraege): Sonderauftrag vor dem wechselnden Auftrag
// Reihenfolge: was eine Frist hat und etwas verlangt, zuerst. Die Meldungen der Module bleiben, wie sie sind
// (sie kündigen an); das Brett ist der Ort, an dem man nachsieht, wenn die Meldung weg ist.
// Nichts davon im Spielstand: der Auftrag wird jedes Mal aus den Modulen gelesen.
//
// Schnittstelle: game.zielbrett = { auftrag() -> { quelle, art, kurz, wort (Kurzwort hochkant), titel, text, knopf?, erledigt } | null,
//   weitere() -> Zahl der übrigen Aufträge, oeffnen(platz), zu() }.

import { SYMBOL as EREIGNIS_SYMBOL } from '../events/vorbereiten.js';
import { SCHIFF_TEXTE, TIER_TEXTE } from '../data/besucher.js';
import { MOTIVE } from '../data/fotoauftraege.js';

const euro = (n) => `${Math.round(n).toLocaleString('de-DE')} €`;

// W2-26 (Welle-1-Bericht ziele B1, C5): Am Handy bleiben alle drei Schilder an ihrem Platz, wenn eins
// aufklappt. Vorher traten die anderen mit display: none zurück (css/ui-phone.css), das offene Schild
// rutschte nach links oder oben, und ein zweiter Tipp an derselben Stelle traf die Tafel statt das
// Schild. Jetzt treten die anderen nur blass zurück (antippbar, ein Tipp wechselt die Tafel).
// Quer liegt die offene Tafel rechts neben der Spalte, so bleibt die Zeitsteuerung unten links frei.
// Die Regeln stehen hier, weil ui-phone.css und tafeln.css anderen Paketen gehören; die Selektoren
// sind darum spezifischer als die alten Regeln dort (drei ids).
const CSS = `
@media (max-width: 599px), (max-height: 499px) {
  .hm-neu #hm-seite #hm-zielbrett:has([aria-expanded="true"]) > :is(#hm-ziel, .hm-tafel, #hm-auftrag):not([hidden]) { display: flex !important; }
  .hm-neu #hm-seite #hm-zielbrett:has([aria-expanded="true"]) > :is(#hm-ziel, .hm-tafel, #hm-auftrag):not(:has([aria-expanded="true"])) > button { opacity: .55; }
  :root .hm-neu:has(#hm-seite #hm-zielbrett [aria-expanded="true"]) #hm-zeit { visibility: visible; }
}
@media (max-height: 499px) and (orientation: landscape) {
  .hm-neu #hm-seite #hm-zielbrett :is(.hm-ziel-panel, .hm-auftrag-panel, .hm-tafel > ul).hm-tafel-px {
    position: fixed; z-index: var(--ebene-leiste); box-sizing: border-box;
    left: calc(var(--hm-links) + min(280px, 40vw) + 8px);
    width: min(300px, calc(100vw - var(--hm-links) - min(280px, 40vw) - var(--hm-rand) - var(--hm-safe-right) - var(--hm-bauen) - 24px));
    top: calc(var(--hm-oben) + var(--hm-knopf) + 8px);
    max-height: calc(100dvh - var(--hm-oben) - var(--hm-knopf) - var(--hm-safe-bottom) - 20px);
    overflow-y: auto;
  }
  .hm-neu #hm-seite #hm-zielbrett .hm-tafel > ul.tz-wahl.hm-tafel-px { width: auto; overflow: visible; }
}
/* Handy hochkant (ziele C6): Auftrag als Symbol plus Kurzwort, der volle Text steht in der Tafel */
.hm-neu .hm-auftrag-knopf .hm-auftrag-kurz { display: none; }
@media (max-width: 599px) and (orientation: portrait) {
  .hm-neu #hm-seite .hm-auftrag-knopf .hm-auftrag-lang { display: none; }
  .hm-neu #hm-seite .hm-auftrag-knopf .hm-auftrag-kurz { display: inline; }
}
`;

/** Kurzwort je Fotomotiv für das Schild hochkant ("Foto: Hafen" statt "Foto: Der ga…"). */
export const FOTO_KURZ = {
  abendrot: 'Abend', morgen: 'Morgen', anlegen: 'Anleger', 'voller-steg': 'Steg', 'ganzer-hafen': 'Hafen',
  winter: 'Schnee', besucher: 'Besuch', grossschiff: 'Schiff', nebel: 'Nebel', sommertag: 'Sommer',
  regatta: 'Regatta', fest: 'Fest',
};

/** Kurzwort für hochkant: das letzte Wort eines Titels, höchstens 9 Zeichen, sonst gekürzt. */
export function kurzwort(t) {
  const w = String(t ?? '').replace(/[„“"]/g, '').trim().split(/\s+/).pop() || '';
  return w.length > 9 ? `${w.slice(0, 8)}.` : w;
}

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

// ------------------------------------------------------------------ Aufträge aus den Modulen
// Jede Quelle liefert eine Liste; rang: kleiner ist wichtiger.

function ausVorbereitung(game) {
  const a = game.vorbereitung?.angebot?.();
  if (!a) return [];
  const symbol = a.art === 'sturm' ? 'sturm' : EREIGNIS_SYMBOL[a.art] ?? 'fest';
  const offen = !a.erledigt && !a.nurInfo && !!a.knopf;
  return [{
    quelle: 'vorbereitung', art: a.art, symbol, rang: offen ? 0 : 5,
    kurz: a.titel, wort: a.erledigt ? 'Bereit' : kurzwort(a.titel), titel: a.titel, text: a.text, erledigt: !!a.erledigt,
    knopf: a.knopf && !a.nurInfo ? { text: a.knopf, tun: () => game.vorbereitung.handle(a.art) } : null,
  }];
}

function ausBesucher(game) {
  const h = game.besucher?.heute?.();
  if (!h || h.tag !== game.sim?.state?.day) return [];
  if (h.phase !== 'angemeldet' && h.phase !== 'wartet') return [];
  const t = SCHIFF_TEXTE[h.art] ?? TIER_TEXTE[h.art];
  if (!t) return [];
  const boot = game.sim.state.boats?.[h.boatId];
  const name = h.name ? `${t.titel} „${h.name}“` : t.titel;
  const gehalten = boot?.funk?.platz;
  return [{
    quelle: 'besucher', art: h.art, symbol: 'schiff', rang: 1,
    kurz: t.titel, wort: kurzwort(t.titel),
    titel: h.phase === 'wartet' ? `${name} wartet` : `${name} kommt heute`,
    text: gehalten ? `Platz ${gehalten} ist freigehalten. Weise das Schiff ein, wenn es da ist.`
      : 'Halte einen Ehrenplatz frei: Das bringt Schaulustige und Ruf.',
    erledigt: false,
    knopf: boot?.funk ? { text: gehalten ? 'Funk ansehen' : 'Platz freihalten', tun: () => game.besucher.zeige(h.boatId) } : null,
  }];
}

function ausFoto(game) {
  const offen = game.fotoauftraege?.offen?.() ?? [];
  return offen.map((a) => {
    const t = MOTIVE[a.motiv];
    return {
      quelle: 'foto', art: a.motiv, symbol: t?.sym ?? 'foto', rang: a.sonder ? 2 : 3,
      kurz: `Foto: ${t?.titel ?? a.motiv}`, wort: `Foto: ${FOTO_KURZ[a.motiv] ?? kurzwort(t?.titel ?? a.motiv)}`,
      titel: `${a.sonder ? 'Sonderauftrag' : 'Fotoauftrag'}: ${t?.titel ?? a.motiv}`,
      text: `${t?.auftrag ?? ''} ${euro(a.honorar)} Honorar. ${a.sonder || a.bis <= game.sim.state.day ? 'Nur heute.' : `Bis Tag ${a.bis}.`}`.trim(),
      erledigt: false,
      knopf: game.fotoauftraege.zumFoto ? { text: 'Zum Foto', tun: () => game.fotoauftraege.zumFoto(a.motiv) } : null,
    };
  });
}

/** Alle Aufträge, wichtigster zuerst. Fehler einer Quelle legen das Brett nicht lahm. */
export function auftraege(game) {
  if (!game.sim?.state) return [];
  const alle = [];
  for (const q of [ausVorbereitung, ausBesucher, ausFoto]) {
    try { alle.push(...q(game)); } catch (err) { console.warn('Zielbrett:', q.name, err); }
  }
  return alle.sort((a, b) => a.rang - b.rang);
}

// ------------------------------------------------------------------ Brett im Browser
/**
 * Baut das Brett und den Platz "Auftrag". ziel ist #hm-ziel aus ui/oberflaeche.js; die Tafel der
 * Tagesziele (.hm-tafel) holt sich ordne(), sobald es sie gibt.
 */
export function initZielbrett(game, { ziel, klappeAndereZu = () => {} }) {
  if (!document.getElementById('hm-zielbrett-stil')) {
    const stil = el('style', { id: 'hm-zielbrett-stil' });
    stil.textContent = CSS;
    document.head.append(stil);
  }
  const knopf = el('button', { type: 'button', class: 'hm-px hm-chip hm-auftrag-knopf', 'aria-expanded': 'false' });
  const panel = el('div', { class: 'hm-px hm-tafel-px hm-auftrag-panel', hidden: true });
  const auftrag = el('div', { id: 'hm-auftrag', class: 'hm-auftrag', hidden: true }, knopf, panel);
  const brett = el('div', { id: 'hm-zielbrett', class: 'hm-zielbrett', role: 'group', 'aria-label': 'Ziele' });

  /** Plätze in fester Reihenfolge: Hafenziel, Heute, Auftrag. */
  function ordne() {
    const tafel = document.querySelector('.hm-tafel');
    const reihe = [ziel, tafel, auftrag].filter(Boolean);
    if (reihe.some((x, i) => brett.children[i] !== x)) reihe.forEach((x) => brett.append(x));
  }

  let jetzt = null;
  let gesehen = '';       // Schlüssel des Auftrags, dessen Tafel schon offen war (dann kein blinkender Punkt)
  let schluessel = '';
  const auf = () => !panel.hidden;

  function zeichne() {
    const liste = auftraege(game);
    jetzt = liste[0] ?? null;
    const sig = JSON.stringify([jetzt && [jetzt.quelle, jetzt.art, jetzt.kurz, jetzt.wort, jetzt.titel, jetzt.text, jetzt.knopf?.text, jetzt.erledigt], liste.length, auf()]);
    if (sig === schluessel) return;
    schluessel = sig;
    auftrag.hidden = !jetzt;
    if (!jetzt) { if (auf()) zuklappen(); return; }
    const key = `${jetzt.quelle}:${jetzt.art}`;
    if (auf()) gesehen = key;
    knopf.classList.toggle('hm-auftrag-neu', key !== gesehen && !jetzt.erledigt);
    knopf.classList.toggle('erledigt', jetzt.erledigt);
    knopf.replaceChildren(...[
      el('i', { class: 'hm-sym', 'aria-hidden': 'true', style: `--sym: var(--px-${jetzt.symbol}, var(--px-hinweis))` }),
      el('span', { class: 'hm-chip-text hm-auftrag-lang' }, jetzt.kurz),
      el('span', { class: 'hm-chip-text hm-auftrag-kurz', 'aria-hidden': 'true' }, jetzt.wort || jetzt.kurz),
      liste.length > 1 ? el('span', { class: 'hm-chip-zahl', title: `${liste.length} Aufträge` }, `+${liste.length - 1}`) : null,
    ].filter(Boolean));   // replaceChildren schreibt null als Text
    knopf.setAttribute('aria-label', `Auftrag: ${jetzt.titel}.${liste.length > 1 ? ` Danach ${liste.length - 1} weitere.` : ''}`);
    if (!auf()) return;
    const danach = liste.slice(1).map((x) => x.kurz);
    panel.replaceChildren(...[
      el('p', { class: 'hm-klapp-kopf' }, jetzt.titel),
      el('p', { class: 'hm-auftrag-text' }, jetzt.text),
      jetzt.knopf ? el('button', {
        type: 'button', class: 'hm-px hm-knopf hm-primaer',
        onclick: (e) => { e.stopPropagation(); const k = jetzt.knopf; zuklappen(); k.tun(); setTimeout(zeichne, 0); },
      }, jetzt.knopf.text) : null,
      danach.length ? el('p', { class: 'hm-auftrag-danach' }, `Danach: ${danach.join(', ')}`) : null,
    ].filter(Boolean));
  }

  function aufklappen() {
    klappeAndereZu('auftrag');
    panel.hidden = false;
    knopf.setAttribute('aria-expanded', 'true');
    schluessel = '';
    zeichne();
  }
  function zuklappen() {
    panel.hidden = true;
    knopf.setAttribute('aria-expanded', 'false');
    schluessel = '';
  }
  knopf.addEventListener('click', (e) => {
    e.stopPropagation();
    if (auf()) { zuklappen(); zeichne(); } else aufklappen();
  });
  // Antippen der Karte klappt zu (wie die Tafel der Tagesziele)
  game.on('tap', () => { if (auf()) { zuklappen(); zeichne(); } });

  // Billig genug für jede Sekunde; dazu sofort bei den Ereignissen, die einen Auftrag ändern
  game.uiTakt?.(() => zeichne(), { alle: 1 });
  for (const ev of ['sim:change', 'sim:dayStart', 'event:announce', 'postkarte:neu', 'fotoauftrag:neu', 'funk:freigehalten']) {
    game.on(ev, () => setTimeout(zeichne, 0));
  }

  game.zielbrett = {
    auftrag: () => auftraege(game)[0] ?? null,
    weitere: () => Math.max(0, auftraege(game).length - 1),
    oeffnen: (platz) => {
      if (platz === 'auftrag' || platz === 3) { if (jetzt || auftraege(game).length) aufklappen(); return; }
      if (platz === 'heute' || platz === 2) { game.tagesziele?.oeffnen?.(); return; }
      ziel.querySelector('button')?.click();
    },
    zu: () => { if (auf()) zuklappen(); },
  };
  zeichne();
  return { brett, auftrag, ordne, zu: () => { if (auf()) { zuklappen(); zeichne(); } } };
}
