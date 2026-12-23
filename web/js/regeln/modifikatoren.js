// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Modifikatoren (Ereignisse, Services, Jahreszeit, Herausforderungen und andere Module).
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { regelModifikator } from '../data/herausforderungen.js';
import { seasonEffect } from './ankuenfte.js';

// Modifikatoren (Ereignisse, Services und andere Module)

export const DEFAULT_MODIFIERS = Object.freeze({
  arrivalFactor: 1, // mehr oder weniger Boote
  seaArrivals: true, // false: niemand kommt über die Ostsee (Sturm)
  extraNights: 0, // zu Tagesbeginn bleiben alle liegenden Boote so viele Nächte länger
  sizeFactor: {}, // { L: 2 } doppelt so viele L-Boote
  kindFactor: {}, // { segelyacht: 3 } nach type.kind oder type.id
  visitorFactor: 1, // Tagesgäste
  serviceIncomeFactor: 1, // Einnahmen der Tagesgäste
  priceFactor: 1, // Hafengeld
  satisfaction: { outer: 0, all: 0 }, // zu Tagesbeginn: Zufriedenheit an ungeschützten Plätzen und überall
  ratingBonus: 0, // wird bei jeder Abreise auf die Bewertung addiert
  unlock: {}, // { kreuzfahrt: true } schaltet Bootsarten mit type.unlock frei
  offers: {}, // { baecker: 1 } gebaute Angebote an Land mit Stufe: erfüllen Wünsche (rules.offerWishes)
  motorGuests: true, // false: Boote mit Motor kommen nicht als Gäste (Herausforderung "Nur Segler", P42)
});

/** Alle Modifikatoren zusammengerechnet: Faktoren werden multipliziert, Zahlen addiert. */
export function modifiers(state, ctx) {
  const m = structuredClone({ ...DEFAULT_MODIFIERS, satisfaction: { ...DEFAULT_MODIFIERS.satisfaction } });
  // Jahreszeit (P20, G5) wirkt wie ein Modifikator vor allen anderen
  const jz = seasonEffect(state, ctx);
  // Sonderregeln einer Herausforderung (P42, data/herausforderungen.js) gelten wie ein Modifikator, auch ohne Browser
  const hf = regelModifikator(state);
  for (const fn of [() => jz, () => hf, ...ctx.hooks.modifiers]) {
    let p;
    try {
      p = fn(state, ctx);
    } catch (err) {
      console.error('Fehler in Modifikator', err);
      continue;
    }
    if (!p) continue;
    for (const k of ['arrivalFactor', 'visitorFactor', 'serviceIncomeFactor', 'priceFactor']) if (p[k] != null) m[k] *= p[k];
    for (const k of ['extraNights', 'ratingBonus']) if (p[k] != null) m[k] += p[k];
    if (p.seaArrivals === false) m.seaArrivals = false;
    if (p.motorGuests === false) m.motorGuests = false;
    for (const k of ['sizeFactor', 'kindFactor']) {
      for (const [key, f] of Object.entries(p[k] || {})) m[k][key] = (m[k][key] ?? 1) * f;
    }
    if (p.satisfaction) {
      m.satisfaction.outer += p.satisfaction.outer || 0;
      m.satisfaction.all += p.satisfaction.all || 0;
    }
    Object.assign(m.unlock, p.unlock || {});
    Object.assign(m.offers, p.offers || {});
  }
  return m;
}
