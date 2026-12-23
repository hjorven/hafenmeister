// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Tagesabschluss (docs/tagesabschluss.md): was der Tag gebracht hat, je Quelle.
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { mooredBoats } from './hafengeld.js';
import { availableBerths } from './liegeplaetze.js';
import { reputation } from './ruf.js';

// Tagesabschluss: was der Tag gebracht hat, je Quelle (docs/tagesabschluss.md)

/** Einnahmequellen in der Reihenfolge des Tagesabschlusses. */
export const QUELLEN = ['liegegeld', 'pacht', 'gastro', 'services', 'tagesziele', 'saisonziele', 'sonstiges'];

/** So viele Tage hebt der Spielstand auf (für den Verlauf und den besten Tag). */
export const VERLAUF_TAGE = 30;

function neuerTag(state) {
  return {
    tag: state.day, einnahmen: {}, details: {}, ausgaben: {},
    angelegt: 0, abgereist: 0, bewertungen: [], weggefahren: {}, rufStart: Math.round(reputation(state) * 100) / 100,
  };
}

/** Laufende Buchführung des heutigen Tages (wird nachts zum Bericht). */
export function heute(state) {
  const s = state.stats;
  if (!s.heute || s.heute.tag !== state.day) s.heute = neuerTag(state);
  return s.heute;
}

/**
 * Bericht des Tages bauen: Einnahmen je Quelle, Ausgaben, Boote, Bewertungen, Tagesziele, Ruf und bester Tag.
 * Wird nachts mit dem Ereignis 'dayEnd' geliefert und in state.stats.verlauf aufgehoben.
 */
export function tagesbericht(state, ctx) {
  const h = heute(state);
  const s = state.stats;
  // Geschenke (das erste Bauwerk, ui/bauen/) stehen unter "Sonstiges", zählen aber nicht als verdient
  const geschenkt = h.details?.sonstiges?.startgeschenk || 0;
  const summe = Object.values(h.einnahmen).reduce((a, b) => a + b, 0) - geschenkt;
  const ausgaben = Object.values(h.ausgaben).reduce((a, b) => a + b, 0);
  const ziele = state.modules?.ziele;
  // Tagesziele (features/tagesziele.js, Version 2): die gewählte Karte des Tages
  const gewaehltesZiel = ziele && ziele.tag === state.day && ziele.gewaehlt != null ? ziele.karten?.[ziele.gewaehlt] : null;
  const zielListe = gewaehltesZiel ? [gewaehltesZiel] : [];
  const b = h.bewertungen;
  const vorher = s.besterTag || (s.bestDayIncome > 0 ? { tag: null, summe: s.bestDayIncome } : null);
  return {
    tag: state.day,
    stufe: state.stage,
    einnahmen: { ...h.einnahmen },
    details: JSON.parse(JSON.stringify(h.details)),
    summe,
    geschenkt,
    ausgaben: { ...h.ausgaben },
    ausgabenSumme: ausgaben,
    angelegt: h.angelegt,
    zuweisung: { spieler: 0, leitstelle: 0, selbst: 0, statt: 0, ...h.zuweisung },
    abgereist: h.abgereist,
    bewertung: b.length ? Math.round((b.reduce((x, y) => x + y, 0) / b.length) * 10) / 10 : null,
    weggefahren: { ...h.weggefahren },
    weggefahrenSumme: Object.values(h.weggefahren).reduce((x, y) => x + y, 0),
    ziele: { erledigt: zielListe.filter((z) => z.erledigt).length, gesamt: zielListe.length },
    ruf: { vorher: h.rufStart, nachher: Math.round(reputation(state) * 100) / 100 },
    rekord: summe > 0 && (!vorher || summe > vorher.summe),
    besterTag: vorher,
    liegend: mooredBoats(state).filter((x) => !x.stationed).length,
    plaetze: ctx ? availableBerths(state, ctx).length : null,
  };
}
