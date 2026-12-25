// Belegungsplan je Steg im Browser (Roadmap P70). Regeln: features/belegungsplan-regeln.js,
// Beschreibung: docs/hafenstadt.md. Die Schalter stehen im Baumenü (Reiter Hafen) unter der Leitstelle.
// Schnittstelle: game.belegungsplan = { frei(), sperre(), stege(), plan(steg), weiter(steg), setze(steg, plan), fremd(),
//   zuweisung(), dauer(steg), PLAENE }. zuweisung(): heutige Zählung { spieler, leitstelle, selbst, statt } (P93, sim.js moor).
// Ereignis: 'belegungsplan:geaendert' { steg, plan }.
import * as R from './belegungsplan-regeln.js';
import { regelnBereit } from './regeln-bereit.js';

export async function init(game) {
  const api = await regelnBereit(game);
  R.haengeEin(api.addHook, () => game.sim.state);
  const st = () => game.sim.state;
  const ctx = () => game.sim.ctx;
  const setze = (steg, plan) => {
    const r = R.setzePlan(st(), ctx(), steg, plan);
    if (r.ok) {
      game.emit('belegungsplan:geaendert', { steg, plan });
      game.emit('sim:change', { reason: 'belegungsplan' });
    }
    return r;
  };
  game.belegungsplan = {
    PLAENE: R.PLAENE,
    frei: () => R.freigeschaltet(st()),
    sperre: () => R.sperre(st()),
    stege: () => R.planbareStege(st(), ctx()),
    plan: (steg) => R.planVon(st(), steg),
    weiter: (steg) => setze(steg, R.naechsterPlan(R.planVon(st(), steg))),
    setze,
    fremd: () => R.fremdLiegend(st(), ctx()),
    zuweisung: () => R.zuweisungHeute(st()),
    // W2-18: Wie viel ein "Dauer"-Steg für Dauerlieger frei hält { plaetze, gehalten, vermietet, hoechst }
    dauer: (steg) => R.dauerStand(st(), ctx(), steg),
  };
}
