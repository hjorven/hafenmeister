// Bauen-Menü (ui/bauen/): Karte mit Reitern und Liste, Layout der Liste, Schalter der Leitstelle
// (Automatik, Belegungsplan). zeichne() zeichnet die Karte je nach Zustand: Liste, Vorschau
// (vorschau.js) oder "ist gebaut" (vorschau.js).
// Gehört in Welle 2 dem Paket W2-15 (Baumenü auf Handy und Tablet lesbar).
//
// Aufbau der Liste (W2-15, damit sie am Handy hochkant, quer und auf flachen Tablets lesbar bleibt):
//   - Reiter in einer Zeile mit Pixel-Symbol, waagerecht wischbar; der gewählte Reiter rollt ins Bild.
//   - "Als Nächstes" eine Zeile (ganzer Satz im Titel; am PC mit Platz zwei Zeilen, stil.js).
//   - Nachrüstungen eines Stegs (Wasser, Laternen, Fingerstege, Baggern, Doppelbox) stehen gebündelt
//     in einer Zeile "<Steg> nachrüsten"; Antippen klappt die Auswahl auf. Neue Stege stehen oben.
//   - Hafenleitstelle (Automatik je Größe) und Belegungsplan haben einen eigenen Reiter "Leitstelle",
//     sobald es sie gibt, statt unter der Liste des Reiters "Hafen" zu hängen.
//   - Kein Knopf "Schließen" unten: das Kreuz im Kopf schließt auf allen Geräten.

import { wort } from '../../core/geraet.js';
import { HAFEN } from '../../data/harbor.js';
import { pixelBild } from '../pixel-symbole.js';
import { el } from './hilfen.js';
const REITER = [
  { id: 'steg', name: 'Stege', sym: 'anker' },
  { id: 'versorgung', name: 'Versorgung', sym: 'rettungsring' },
  { id: 'angebot', name: 'Angebote', sym: 'muenze' },
  { id: 'hafen', name: 'Hafen', sym: 'flagge' },
  { id: 'leitstelle', name: 'Leitstelle', sym: 'raute', nurMit: true },   // nur mit Hafenleitstelle oder Belegungsplan
  { id: 'deko', name: 'Deko', sym: 'baum' },   // P60: Hafen verschönern (features/verschoenern.js)
];

// Name eines Stegs für die gebündelte Zeile (wie in den Einträgen der Features)
const stegName = (id) => HAFEN.stege?.[id] ?? `Steg ${id}`;
// Kurzname einer Nachrüstung in der aufgeklappten Gruppe: "Wasserhähne an Steg C" -> "Wasserhähne",
// "Hauptsteg C ausbaggern" -> "Ausbaggern", "Doppelbox an Steg A zurückbauen" -> "Doppelbox zurückbauen"
export function kurzName(name, steg) {
  const s = stegName(steg);
  let t = String(name).replace(` an ${s}`, '').replace(s, '').replace(/\s+/g, ' ').trim();
  if (!t) t = String(name);
  return t[0].toUpperCase() + t.slice(1);
}

/**
 * Ordnet die Einträge eines Reiters für die Liste (reine Funktion, tests/bauen-liste.test.mjs):
 * frei vor gesperrt; neue Stege und Einzelnes nach Preis, Nachrüstungen je Steg ab zwei Einträgen
 * als Gruppe { gruppe: steg, eintraege, kosten (günstigster freier) } nach den neuen Stegen.
 */
export function ordneListe(eintraege) {
  const frei = eintraege.filter((e) => !e.gesperrt);
  const gesperrt = eintraege.filter((e) => e.gesperrt).sort((a, b) => a.kosten - b.kosten);
  const proSteg = new Map();
  for (const e of eintraege) {
    if (!e.nachruesten || !e.steg) continue;
    if (!proSteg.has(e.steg)) proSteg.set(e.steg, []);
    proSteg.get(e.steg).push(e);
  }
  const gebuendelt = new Set();
  const gruppen = [];
  for (const [steg, liste] of proSteg) {
    if (liste.length < 2) continue;
    liste.forEach((e) => gebuendelt.add(e));
    const sortiert = [...liste].sort((a, b) => (!!a.gesperrt - !!b.gesperrt) || a.kosten - b.kosten);
    const offen = sortiert.filter((e) => !e.gesperrt);
    gruppen.push({ gruppe: steg, eintraege: sortiert, kosten: (offen[0] ?? sortiert[0]).kosten, alleGesperrt: !offen.length });
  }
  const einzeln = frei.filter((e) => !gebuendelt.has(e));
  const neu = einzeln.filter((e) => !e.nachruesten).sort((a, b) => a.kosten - b.kosten);
  const rest = einzeln.filter((e) => e.nachruesten).sort((a, b) => a.kosten - b.kosten);
  const gOffen = gruppen.filter((g) => !g.alleGesperrt).sort((a, b) => a.kosten - b.kosten);
  const gZu = gruppen.filter((g) => g.alleGesperrt).sort((a, b) => a.kosten - b.kosten);
  return [...neu, ...gOffen, ...rest, ...gesperrt.filter((e) => !gebuendelt.has(e)), ...gZu];
}

export function listeTeil(bau) {
  const { game, card, kasseText, preisText } = bau;
  bau.gruppeOffen = null;   // Steg, dessen Nachrüstungen aufgeklappt sind
  bau.zuletzt = null;       // zuletzt angesehene Vorschau: Liste rollt nach "Zurück" dorthin
  function zeichne() {
    if (!bau.offen) return;
    const sim = game.sim;
    const geld = sim.state.money;
    const liste = bau.eintraege();
    const n = bau.naechsterSchritt();
    bau.tippZiel = n?.ziel ?? null;
    card.classList.add('bau-karte');
    card.classList.remove('bau-karte-liste');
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
      if (e) {
        bau.zuletzt = e.key;
        if (e.nachruesten && e.steg) bau.gruppeOffen = e.steg;
        bau.zeichneVorschau(e, geld); bau.schilder.hidden = true; return;
      }
      bau.aktiv = null;
    }
    bau.schilder.hidden = false;
    zeichneListe(liste, geld, n);
    bau.zeigeUmrisse(liste);
    bau.zeigeSchilder(liste);
  }

  const fuelle = (...k) => card.replaceChildren(...k.flat().filter((c) => c != null && c !== false));

  function zeile(e, geld, { kurz = false } = {}) {
    const teuer = e.kosten > geld;
    return el('button', { type: 'button', class: `bau-zeile${e.gesperrt ? ' gesperrt' : ''}${teuer ? ' teuer' : ''}${kurz ? ' bau-unterzeile' : ''}`, 'data-bau': e.key,
      onclick: () => (e.gesperrt && e.key !== 'hafen:stufe' ? null : bau.vorschau(e.key)) },
      el('span', { class: 'bau-zeile-kopf' },
        el('span', { class: 'bau-zeile-name' }, kurz ? kurzName(e.name, e.steg) : e.name),
        el('span', { class: 'bau-zeile-preis' }, preisText(e.kosten))),
      el('span', { class: 'bau-zeile-text' }, e.gesperrt ? e.gesperrt[0].toUpperCase() + e.gesperrt.slice(1) : e.nutzen[0] ?? ''),
      e.key === bau.tippZiel ? el('span', { class: 'bau-marke' }, 'Empfohlen') : null);
  }

  function gruppenZeile(g, geld) {
    const offen = bau.gruppeOffen === g.gruppe;
    const empfohlen = g.eintraege.some((e) => e.key === bau.tippZiel);
    const frei = g.eintraege.filter((e) => !e.gesperrt);
    const arten = g.eintraege.map((e) => kurzName(e.name, e.steg)).join(', ');
    const kopf = el('button', { type: 'button', class: `bau-zeile bau-gruppe${g.alleGesperrt ? ' gesperrt' : ''}${g.kosten > geld ? ' teuer' : ''}`,
      'data-gruppe': g.gruppe, 'aria-expanded': offen ? 'true' : 'false',
      onclick: () => { bau.gruppeOffen = offen ? null : g.gruppe; game.audio?.sfx?.('klick'); zeichne(); } },
      el('span', { class: 'bau-zeile-kopf' },
        el('span', { class: 'bau-zeile-name' }, `${stegName(g.gruppe)} nachrüsten`, el('span', { class: 'bau-gruppe-zahl', 'aria-label': `${g.eintraege.length} Möglichkeiten` }, `(${g.eintraege.length})`)),
        el('span', { class: 'bau-zeile-preis' }, frei.length ? `ab ${preisText(g.kosten)}` : preisText(g.kosten))),
      el('span', { class: 'bau-zeile-text bau-gruppe-text' }, arten),
      empfohlen && !offen ? el('span', { class: 'bau-marke' }, 'Empfohlen') : null);
    if (!offen) return kopf;
    return el('div', { class: 'bau-gruppe-box' }, kopf,
      el('div', { class: 'bau-gruppe-inhalt', role: 'group', 'aria-label': `${stegName(g.gruppe)} nachrüsten` },
        g.eintraege.map((e) => zeile(e, geld, { kurz: true }))));
  }

  // Leitstelle-Reiter gibt es nur, wenn er etwas zeigt
  const leitstelleDa = () => !!(automatikSchalter() || belegungsplanSchalter());

  function zeichneListe(liste, geld, n) {
    const leit = leitstelleDa();
    if (bau.reiter === 'leitstelle' && !leit) bau.reiter = 'hafen';
    const reiter = REITER.filter((r) => !r.nurMit || leit);
    // Stand der Rollbalken über das Neuzeichnen retten (sim:change zeichnet die Karte neu)
    const alt = card.querySelector('.bau-liste');
    const altReiter = card.querySelector('.bau-reiter');
    const merk = { liste: alt?.scrollTop ?? 0, reiter: altReiter?.scrollLeft ?? 0, war: card.dataset.reiter, karte: card.scrollTop };

    const tabs = el('div', { class: 'bau-reiter', role: 'tablist', 'aria-label': 'Bereiche' },
      reiter.map((r) => {
        const zahl = r.id === 'leitstelle' ? 0 : liste.filter((e) => e.art === r.id && !e.gesperrt).length;
        const sym = pixelBild(r.sym, 16);
        sym.classList.add('bau-tab-sym');
        return el('button', { type: 'button', role: 'tab', class: 'bau-tab', 'data-reiter': r.id, 'aria-selected': r.id === bau.reiter ? 'true' : 'false',
          onclick: () => { if (bau.reiter !== r.id) { bau.reiter = r.id; bau.meldung = ''; bau.zuletzt = null; zeichne(); } } },
          sym, el('span', { class: 'bau-tab-name' }, r.name), zahl ? el('span', { class: 'bau-zahl' }, String(zahl)) : null);
      }));

    let inhalt;
    if (bau.reiter === 'leitstelle') {
      inhalt = el('div', { class: 'bau-liste bau-leitstelle' }, automatikSchalter(), belegungsplanSchalter());
    } else {
      const eigene = ordneListe(liste.filter((e) => e.art === bau.reiter));
      const zeilen = eigene.map((x) => (x.gruppe ? gruppenZeile(x, geld) : zeile(x, geld)));
      inhalt = el('div', { class: 'bau-liste' }, zeilen.length ? zeilen : el('p', { class: 'bau-leer' }, bau.reiter === 'steg' ? 'Gerade gibt es keinen freien Bauplatz für Stege. Die nächste Ausbaustufe bringt neue.' : 'Hier ist gerade nichts zu bauen.'));
    }
    card.classList.add('bau-karte-liste');
    fuelle(
      el('div', { class: 'bau-kopf' },
        el('h2', {}, 'Bauen'),
        el('span', { class: 'bau-kasse' }, kasseText(geld)),
        el('button', { type: 'button', class: 'hm-zu bau-zu', 'aria-label': 'Baumenü schließen', title: 'Schließen', onclick: bau.schliessen }, 'Schließen')),
      n ? el('button', { type: 'button', class: 'bau-rat', title: `Als Nächstes: ${n.text}`, onclick: () => n.ziel && bau.vorschau(n.ziel) },
        el('span', { class: 'bau-tipp-titel' }, 'Als Nächstes'), el('span', { class: 'bau-rat-text' }, n.text)) : null,
      bau.meldung ? el('p', { class: 'card-note', role: 'status' }, bau.meldung) : null,
      tabs,
      inhalt,
    );
    card.dataset.reiter = bau.reiter;
    // Gewählter Reiter ganz im Bild; gleicher Reiter wie vorher: Rollstand behalten
    const neuReiter = card.querySelector('.bau-reiter');
    const neuListe = card.querySelector('.bau-liste');
    if (merk.war === bau.reiter) {
      neuReiter.scrollLeft = merk.reiter;
      neuListe.scrollTop = merk.liste;
      card.scrollTop = merk.karte;
    } else {
      neuReiter.scrollLeft = merk.reiter;
    }
    zeigeReiter(neuReiter);
    randZeichen(neuReiter);
    neuReiter.addEventListener('scroll', () => randZeichen(neuReiter), { passive: true });
    // Nach "Zurück" aus einer Vorschau steht die angesehene Zeile im Bild
    if (bau.zuletzt) {
      const z = neuListe.querySelector(`[data-bau="${CSS.escape(bau.zuletzt)}"]`);
      bau.zuletzt = null;
      if (z) rollIns(neuListe, z);
    }
  }

  function zeigeReiter(leiste) {
    const t = leiste.querySelector('.bau-tab[aria-selected="true"]');
    if (!t) return;
    const l = leiste.getBoundingClientRect();
    const r = t.getBoundingClientRect();
    if (r.left < l.left) leiste.scrollLeft -= l.left - r.left + 16;
    else if (r.right > l.right) leiste.scrollLeft += r.right - l.right + 16;
  }
  // Verlauf am Rand der Reiterzeile, solange dort noch Reiter liegen (stil.js .mehr-links/.mehr-rechts)
  function randZeichen(leiste) {
    const rest = leiste.scrollWidth - leiste.clientWidth - leiste.scrollLeft;
    leiste.classList.toggle('mehr-links', leiste.scrollLeft > 2);
    leiste.classList.toggle('mehr-rechts', rest > 2);
  }
  function rollIns(liste, z) {
    const l = liste.getBoundingClientRect();
    const r = z.getBoundingClientRect();
    if (r.top < l.top) liste.scrollTop -= l.top - r.top + 8;
    else if (r.bottom > l.bottom) liste.scrollTop += r.bottom - l.bottom + 8;
  }

  // Hafenleitstelle (Roadmap P02, E5): Automatik je Größenklasse an oder aus. XL und größer sind
  // immer Sonderfälle und bleiben ohnehin beim Spieler.
  function automatikSchalter() {
    const sim = game.sim;
    const st = sim?.state;
    if (!st) return null;
    if (!sim.setBueroAutomatik || st.office < sim.ctx.rules.office.autoAssign) return null;
    // W2-18 (Welle 1 buero C1): Ausgeschaltete Größen warten wie Sonderfälle auf den Spieler und fahren erst nach
    // office.special.selfEnterAfter selbst ein (bei "Boote fahren selbst ein: Nie" gar nicht)
    const r = sim.ctx.rules;
    const frist = r.queue?.selfEnterAfter == null ? null : r.office?.special?.selfEnterAfter;
    const sonst = Number.isFinite(frist) && frist > 0 ? ` Sonst fährt es nach ${frist} s an der Boje selbst ein.` : '';
    return el('div', { class: 'bau-automatik', role: 'group', 'aria-label': 'Automatik der Hafenleitstelle je Größe' },
      el('span', { class: 'bau-automatik-titel' }, 'Leitstelle weist zu'),
      ...['S', 'M', 'L'].map((k) => {
        const an = sim.bueroAutomatik(k);
        return el('button', { type: 'button', class: 'bau-schalter', 'aria-pressed': an ? 'true' : 'false',
          title: an ? `Größe ${k}: Das Büro weist zu. ${wort('Tippen', 'Klicken')}: selbst zuweisen` : `Größe ${k}: Du weist selbst zu.${sonst} ${wort('Tippen', 'Klicken')}: Büro übernimmt`,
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
      ...stege.filter((s) => bp.plan(s.steg) === 'dauer' && bp.dauer).map((s) => dauerText(s, bp.dauer(s.steg))),
      fremd ? el('span', { class: 'bau-belegung-text' }, fremd === 1 ? '1 Boot liegt gerade gegen den Plan.' : `${fremd} Boote liegen gerade gegen den Plan.`) : null,
      zuweisungText(bp.zuweisung?.()));
  }
  // W2-18 (Welle 1 buero B1): "Dauer" hält nur so viele Plätze, wie Dauerplätze erlaubt sind; der Rest bleibt Gastplatz
  function dauerText(s, d) {
    const kurz = s.steg === 'K' ? 'Kai' : `Steg ${s.steg}`;
    const rest = d.plaetze - d.gehalten;
    const satz = `${kurz}: ${d.gehalten} von ${d.plaetze} Plätzen für Dauerlieger frei gehalten (${d.vermietet} vermietet, im Hafen höchstens ${d.hoechst}).`
      + (rest > 0 ? ` ${rest === 1 ? 'Ein Platz bleibt' : `${rest} Plätze bleiben`} für Gäste.` : '');
    return el('span', { class: 'bau-belegung-text' }, satz);
  }
  // P93: Wer hat heute eingewiesen, und wie oft hat der Plan einen Wunsch gekostet (Klemmbrett über dem Boot)?
  function zuweisungText(z) {
    if (!z || !(z.spieler + z.leitstelle)) return null;
    const satz = `Heute: ${z.spieler} von dir eingewiesen, ${z.leitstelle} von der Leitstelle.`;
    const statt = z.statt ? ` ${z.statt === 1 ? 'Einmal' : `${z.statt}-mal`} wäre ein Wunsch an einem anderen Steg frei gewesen (Klemmbrett über dem Boot).` : '';
    return el('span', { class: 'bau-belegung-text' }, satz + statt);
  }
  // Drehen oder Fenstergröße: Verlauf am Rand und gewählten Reiter neu setzen
  game.on('resize', () => {
    const r = bau.offen ? card.querySelector('.bau-reiter') : null;
    if (r) { zeigeReiter(r); randZeichen(r); }
  });
  Object.assign(bau, { zeichne, fuelle, zeichneListe, automatikSchalter, belegungsplanSchalter, zuweisungText, dauerText });
}
