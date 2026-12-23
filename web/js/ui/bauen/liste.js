// Bauen-Menü (ui/bauen/): Karte mit Reitern und Liste, Layout der Liste, Schalter der Leitstelle
// (Automatik, Belegungsplan). zeichne() zeichnet die Karte je nach Zustand: Liste, Vorschau
// (vorschau.js) oder "ist gebaut" (vorschau.js).
// Gehört in Welle 2 dem Paket W2-15 (Baumenü auf Handy und Tablet lesbar).

import { wort } from '../../core/geraet.js';
import { el } from './hilfen.js';
const REITER = [
  { id: 'steg', name: 'Stege' },
  { id: 'versorgung', name: 'Versorgung' },
  { id: 'angebot', name: 'Angebote' },
  { id: 'hafen', name: 'Hafen' },
  { id: 'deko', name: 'Deko' },   // P60: Hafen verschönern (features/verschoenern.js)
];

export function listeTeil(bau) {
  const { game, card, kasseText, preisText } = bau;
  function zeichne() {
    if (!bau.offen) return;
    const sim = game.sim;
    const geld = sim.state.money;
    const liste = bau.eintraege();
    const n = bau.naechsterSchritt();
    bau.tippZiel = n?.ziel ?? null;
    card.classList.add('bau-karte');
    card.hidden = false;
    document.body.classList.add('card-open');
    if (bau.fertig) {
      bau.schilder.hidden = true;
      bau.entferneUmrisse();
      bau.zeichneFertig(geld);
      return;
    }
    if (bau.aktiv) {
      const e = liste.find((x) => x.key === bau.aktiv);
      if (e) { bau.zeichneVorschau(e, geld); bau.schilder.hidden = true; return; }
      bau.aktiv = null;
    }
    bau.schilder.hidden = false;
    zeichneListe(liste, geld, n);
    bau.zeigeUmrisse(liste);
    bau.zeigeSchilder(liste);
  }

  const fuelle = (...k) => card.replaceChildren(...k.flat().filter((c) => c != null && c !== false));

  function zeichneListe(liste, geld, n) {
    const tabs = el('div', { class: 'bau-reiter', role: 'tablist' },
      REITER.map((r) => {
        const zahl = liste.filter((e) => e.art === r.id && !e.gesperrt).length;
        return el('button', { type: 'button', role: 'tab', class: 'bau-tab', 'aria-selected': r.id === bau.reiter ? 'true' : 'false',
          onclick: () => { bau.reiter = r.id; bau.meldung = ''; zeichne(); } },
          r.name, zahl ? el('span', { class: 'bau-zahl' }, String(zahl)) : null);
      }));
    const eigene = liste.filter((e) => e.art === bau.reiter).sort((a, b) => (!!a.gesperrt - !!b.gesperrt) || a.kosten - b.kosten);
    const zeilen = eigene.map((e) => {
      const teuer = e.kosten > geld;
      return el('button', { type: 'button', class: `bau-zeile${e.gesperrt ? ' gesperrt' : ''}${teuer ? ' teuer' : ''}`, 'data-bau': e.key,
        onclick: () => (e.gesperrt && e.key !== 'hafen:stufe' ? null : bau.vorschau(e.key)) },
        el('span', { class: 'bau-zeile-kopf' },
          el('span', { class: 'bau-zeile-name' }, e.name),
          el('span', { class: 'bau-zeile-preis' }, preisText(e.kosten))),
        el('span', { class: 'bau-zeile-text' }, e.gesperrt ? e.gesperrt[0].toUpperCase() + e.gesperrt.slice(1) : e.nutzen[0] ?? ''),
        e.key === bau.tippZiel ? el('span', { class: 'bau-marke' }, 'Empfohlen') : null);
    });
    fuelle(
      el('div', { class: 'bau-kopf' },
        el('h2', {}, 'Bauen'),
        el('span', { class: 'bau-kasse' }, kasseText(geld)),
        // Am Handy ersetzt das Kreuz die Zeile "Schließen" unten (oberflaeche/*.css), die Liste bekommt den Platz
        el('button', { type: 'button', class: 'hm-zu bau-zu', 'aria-label': 'Baumenü schließen', title: 'Schließen', onclick: bau.schliessen }, 'Schließen')),
      n ? el('button', { type: 'button', class: 'bau-rat', onclick: () => n.ziel && bau.vorschau(n.ziel) },
        el('span', { class: 'bau-tipp-titel' }, 'Als Nächstes'), el('span', {}, n.text)) : null,
      bau.meldung ? el('p', { class: 'card-note', role: 'status' }, bau.meldung) : null,
      tabs,
      el('div', { class: 'bau-liste' }, zeilen.length ? zeilen : el('p', { class: 'bau-leer' }, bau.reiter === 'steg' ? 'Gerade gibt es keinen freien Bauplatz für Stege. Die nächste Ausbaustufe bringt neue.' : 'Hier ist gerade nichts zu bauen.')),
      bau.reiter === 'hafen' ? automatikSchalter() : null,
      bau.reiter === 'hafen' ? belegungsplanSchalter() : null,
      el('div', { class: 'card-actions bau-unten' }, el('button', { type: 'button', class: 'hud-btn', onclick: bau.schliessen }, 'Schließen')),
    );
  }

  // Hafenleitstelle (Roadmap P02, E5): Automatik je Größenklasse an oder aus. XL und größer sind
  // immer Sonderfälle und bleiben ohnehin beim Spieler.
  function automatikSchalter() {
    const sim = game.sim;
    const st = sim?.state;
    if (!st) return null;
    if (!sim.setBueroAutomatik || st.office < sim.ctx.rules.office.autoAssign) return null;
    return el('div', { class: 'bau-automatik', role: 'group', 'aria-label': 'Automatik der Hafenleitstelle je Größe' },
      el('span', { class: 'bau-automatik-titel' }, 'Leitstelle weist zu'),
      ...['S', 'M', 'L'].map((k) => {
        const an = sim.bueroAutomatik(k);
        return el('button', { type: 'button', class: 'bau-schalter', 'aria-pressed': an ? 'true' : 'false',
          title: an ? `Größe ${k}: Das Büro weist zu. ${wort('Tippen', 'Klicken')}: selbst zuweisen` : `Größe ${k}: Du weist selbst zu. ${wort('Tippen', 'Klicken')}: Büro übernimmt`,
          onclick: () => { sim.setBueroAutomatik(k, !an); zeichne(); } }, `${k} ${an ? 'an' : 'aus'}`);
      }));
  }

  // Belegungsplan je Steg (P70, features/belegungsplan.js): ab Stufe 4 mit der Hafenleitstelle (P93).
  // Tippen auf einen Steg geht die Pläne durch (Alle, Segler, Motor, L/XL, Dauer).
  function belegungsplanSchalter() {
    const bp = game.belegungsplan;
    if (!bp || !bp.frei()) return null;
    const stege = bp.stege();
    if (!stege.length) return null;
    const fremd = bp.fremd();
    return el('div', { class: 'bau-automatik bau-belegung', role: 'group', 'aria-label': 'Belegungsplan je Steg' },
      el('span', { class: 'bau-automatik-titel' }, 'Belegungsplan'),
      el('span', { class: 'bau-belegung-text' }, 'Wer liegt wo? Die Leitstelle hält sich daran, du darfst jedes Boot überall hinlegen.'),
      ...stege.map((s) => {
        const plan = bp.plan(s.steg);
        const p = bp.PLAENE.find((x) => x.id === plan);
        // kurz wie auf den Stegschildern im Hafen (A, CS, Y, E, Kai), der volle Name steht im Titel
        const kurz = s.steg === 'K' ? 'Kai' : s.steg;
        return el('button', { type: 'button', class: 'bau-schalter', 'aria-pressed': plan === 'alle' ? 'false' : 'true',
          title: `${s.name}: ${p.lang}. ${wort('Tippen', 'Klicken')}: nächster Plan`,
          onclick: () => { bp.weiter(s.steg); zeichne(); } }, `${kurz}: ${p.name}`);
      }),
      fremd ? el('span', { class: 'bau-belegung-text' }, fremd === 1 ? '1 Boot liegt gerade gegen den Plan.' : `${fremd} Boote liegen gerade gegen den Plan.`) : null,
      zuweisungText(bp.zuweisung?.()));
  }
  // P93: Wer hat heute eingewiesen, und wie oft hat der Plan einen Wunsch gekostet (Klemmbrett über dem Boot)?
  function zuweisungText(z) {
    if (!z || !(z.spieler + z.leitstelle)) return null;
    const satz = `Heute: ${z.spieler} von dir eingewiesen, ${z.leitstelle} von der Leitstelle.`;
    const statt = z.statt ? ` ${z.statt === 1 ? 'Einmal' : `${z.statt}-mal`} wäre ein Wunsch an einem anderen Steg frei gewesen (Klemmbrett über dem Boot).` : '';
    return el('span', { class: 'bau-belegung-text' }, satz + statt);
  }
  Object.assign(bau, { zeichne, fuelle, zeichneListe, automatikSchalter, belegungsplanSchalter, zuweisungText });
}
