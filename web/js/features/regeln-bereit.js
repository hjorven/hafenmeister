// Wartet, bis bridge.js game.sim gesetzt hat. bridge.js lädt die Bootsdaten asynchron und meldet
// 'sim:change' schon beim Laden des Spielstands, also bevor game.sim existiert. Darum hier nachsehen,
// statt auf ein Ereignis zu vertrauen. Kein Listener darf vorher auf game.sim zugreifen.
//
// W2-33 (Zeitraffer-Fund A1): bridge.js meldet 'sim:bereit', sobald game.sim steht. Darauf wartet das
// Versprechen zuerst, damit alle Module ihre Regel-Hooks (Ebbe und Flut, Stammgäste, Preisstufe ...)
// einhängen, bevor das nächste Bild den ersten Spielschritt rechnet. Vorher lagen bis zu 50 ms dazwischen:
// Nach dem Laden eines Nordsee-Hafens legten in diesen Schritten Kurzhalter ohne Flutfenster ab.
// Das Nachsehen alle 50 ms bleibt als Rückfall (Tests ohne bridge.js, späte Module).
export function regelnBereit(game, { timeoutMs = 30000 } = {}) {
  if (game.sim) return Promise.resolve(game.sim);
  return new Promise((resolve, reject) => {
    const start = Date.now();
    let aus = null;
    const fertig = () => {
      clearInterval(t);
      aus?.();
      resolve(game.sim);
    };
    const t = setInterval(() => {
      if (game.sim) fertig();
      else if (Date.now() - start > timeoutMs) { clearInterval(t); aus?.(); reject(new Error('game.sim fehlt')); }
    }, 50);
    aus = game.on?.('sim:bereit', () => { if (game.sim) fertig(); }) ?? null;
  });
}
