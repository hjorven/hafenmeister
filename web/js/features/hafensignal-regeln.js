// Hafensignal mit Reede (P91, docs/hafensignal.md): wer wann durch die Hafeneinfahrt einlaufen darf.
// Reine Regeln ohne Bild und ohne Spielzustand, damit sie sich ohne Browser prüfen lassen
// (tests/hafensignal.test.mjs). Das Modul features/hafensignal.js misst die Lage an der Einfahrt,
// fragt hier nach und zeigt das Ergebnis am Signalmast.
//
// Vorbild: Verkehrssignale an der Einfahrt größerer Häfen (drei Lichter übereinander; rot: nicht
// einlaufen, grün: frei). Große Schiffe und alle, die nicht dürfen, warten draußen auf der Reede.
//
// Ablauf:
//   anfrage(k, jetzt, { gross })  ein Boot will einlaufen (jedes Bild neu, solange es wartet).
//                                  true heißt: es darf jetzt los (und zählt als unterwegs).
//   takt(jetzt, lage)              Lage an der Einfahrt: { aus: Auslaufende in der Nähe, gross: Großschiff in der Nähe }
//   fertig(k)                      das Boot ist durch die Einfahrt, liegt fest oder ist weg
//   vorrang(k, jetzt)              der Spieler gibt einem wartenden Boot Vorrang
//   zustand                        { farbe: 'gruen' | 'rot', grund, wartend, unterwegs, einPhase }
//
// Regeln (Zahlen in ECONOMY.hafensignal):
//   - Rot, solange Boote auslaufen (Ausfahrende haben Vorrang) oder ein Großschiff in der Nähe fährt.
//   - Grün lässt höchstens `konvoi` Boote zugleich herein, ein XL oder XXL nur allein.
//   - Niemand wartet ewig: Wartet das älteste Boot rotHoechstensS (oder hat es Vorrang vom Spieler), gilt für
//     einPhaseS "Einlaufen", auch wenn Boote auslaufen; danach hat das Auslaufen mindestens ausPhaseS.
//   - Wer nicht mehr fragt (Boot entfernt, anderer Auftrag), fällt nach 3 s aus der Schlange.

export const FARBE = { gruen: 'gruen', rot: 'rot' };

const VERGESSEN_S = 3;

export class Signalsteuerung {
  constructor(cfg = {}) {
    this.cfg = { konvoi: 3, rotHoechstensS: 45, einPhaseS: 30, ausPhaseS: 20, unterwegsHoechstensS: 240, ...cfg };
    this.wartend = new Map();     // k -> { seit, zuletzt, gross, vorrang }
    this.unterwegs = new Map();   // k -> { seit, gross, vorrang }
    this.lage = { aus: 0, gross: false };
    this.einPhaseBis = -Infinity;
    this.naechsteEinPhase = -Infinity;
    this.jetzt = 0;
    this.voll = false;
  }

  /** Lage an der Einfahrt; räumt auf und lässt herein, wer darf. */
  takt(jetzt, lage = {}) {
    this.jetzt = jetzt;
    this.lage = { aus: Math.max(0, lage.aus | 0), gross: !!lage.gross };
    for (const [k, u] of this.unterwegs) if (jetzt - u.seit > this.cfg.unterwegsHoechstensS) this.unterwegs.delete(k);
    this.freigeben(jetzt);
  }

  /** Ein Boot will einlaufen. true: es darf jetzt los. */
  anfrage(k, jetzt, { gross = false } = {}) {
    if (this.unterwegs.has(k)) return true;
    this.jetzt = Math.max(this.jetzt, jetzt);
    const w = this.wartend.get(k);
    if (w) { w.zuletzt = jetzt; w.gross = gross; }
    else this.wartend.set(k, { seit: jetzt, zuletzt: jetzt, gross, vorrang: false });
    this.freigeben(jetzt);
    return this.unterwegs.has(k);
  }

  /** Der Spieler gibt einem wartenden Boot Vorrang: es läuft als Nächstes ein. */
  vorrang(k, jetzt = this.jetzt) {
    const w = this.wartend.get(k);
    if (!w) return false;
    w.vorrang = true;
    w.vorrangSeit = jetzt;
    this.freigeben(jetzt);
    return true;
  }

  /** Das Boot ist durch die Einfahrt, liegt fest oder ist weg. */
  fertig(k) {
    this.unterwegs.delete(k);
    this.wartend.delete(k);
  }

  wartet(k) { return this.wartend.has(k); }
  darf(k) { return this.unterwegs.has(k); }
  /** Hereingelassen mit Vorrang in der Einfahrt (Spieler oder Einlauf-Phase): die Einfahrt lässt es vor Auslaufenden durch. */
  imVorrang(k) { return !!this.unterwegs.get(k)?.vorrang; }

  get einPhase() { return this.jetzt < this.einPhaseBis; }

  get zustand() {
    const l = this.lage;
    const grund = l.gross || this.voll === 'gross' ? 'grossschiff' : l.aus > 0 && !this.einPhase ? 'auslaufen' : this.voll === 'grosswartet' ? 'grosswartet' : this.voll ? 'voll' : null;
    const wartend = [...this.wartend.entries()]
      .sort(([, a], [, b]) => (b.vorrang - a.vorrang) || a.seit - b.seit)
      .map(([k, w]) => ({ k, seit: w.seit, gross: w.gross, vorrang: w.vorrang }));
    return { farbe: grund ? FARBE.rot : FARBE.gruen, grund, wartend, unterwegs: this.unterwegs.size, einPhase: this.einPhase };
  }

  freigeben(jetzt) {
    const c = this.cfg;
    for (const [k, w] of this.wartend) if (jetzt - w.zuletzt > VERGESSEN_S) this.wartend.delete(k);
    this.voll = false;
    if (this.lage.gross) return;
    // Niemand wartet ewig: das älteste Boot (oder eines mit Vorrang) bekommt eine Einlauf-Phase
    if (this.lage.aus > 0 && !this.einPhase && jetzt >= this.naechsteEinPhase && this.wartend.size) {
      let aeltest = Infinity, vorrang = false;
      for (const w of this.wartend.values()) { aeltest = Math.min(aeltest, w.seit); vorrang ||= w.vorrang; }
      if (vorrang || jetzt - aeltest >= c.rotHoechstensS) {
        this.einPhaseBis = jetzt + c.einPhaseS;
        this.naechsteEinPhase = this.einPhaseBis + c.ausPhaseS;
      }
    }
    if (this.lage.aus > 0 && !this.einPhase) return;
    const reihe = [...this.wartend.entries()].sort(([, a], [, b]) => (b.vorrang - a.vorrang) || a.seit - b.seit);
    for (const [k, w] of reihe) {
      const grossUnterwegs = [...this.unterwegs.values()].some((u) => u.gross);
      // in der Reihe bleiben: ein großes Schiff wartet, bis die Einfahrt leer ist, und niemand überholt es
      if (grossUnterwegs || (w.gross && this.unterwegs.size) || this.unterwegs.size >= c.konvoi) { this.voll = grossUnterwegs ? 'gross' : w.gross && this.unterwegs.size < c.konvoi ? 'grosswartet' : true; break; }
      this.wartend.delete(k);
      this.unterwegs.set(k, { seit: jetzt, gross: w.gross, vorrang: w.vorrang || this.lage.aus > 0 });
    }
  }
}
