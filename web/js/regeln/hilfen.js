// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// kleine Hilfen, die mehrere Teile brauchen.
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

export function range(v) {
  if (Array.isArray(v)) return [v[0], v[1] ?? v[0]];
  return [v, v];
}
