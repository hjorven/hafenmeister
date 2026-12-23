// Hafensignal mit Reede (P91, W2-08, docs/hafensignal.md): wer wann durch die Hafeneinfahrt einlaufen darf.
// Reine Regeln ohne Bild und ohne Spielzustand, damit sie sich ohne Browser prüfen lassen
// (tests/hafensignal.test.mjs). Das Modul features/hafensignal.js misst die Lage an der Einfahrt,
// fragt hier nach und zeigt das Ergebnis am Signalmast.
//
// Vorbild: Verkehrssignale an der Einfahrt größerer Häfen (drei Lichter übereinander; rot: nicht
// einlaufen, grün: frei). Große Schiffe und alle, die nicht dürfen, warten draußen auf der Reede.
//
// Ablauf:
//   anfrage(k, jetzt, { gross, bereit })  ein Boot will einlaufen (jedes Bild neu, solange es wartet).
//                                  bereit false: es hat noch nicht abgelegt (Nachbar, Ablegetakt); es behält
//                                  seinen Platz in der Reihe, und die Antwort sagt nur, ob es dran wäre.
//                                  bereit true (Standard): true heißt, es darf jetzt los (und ist freigegeben).
//   takt(jetzt, lage)              Lage an der Einfahrt: { aus: Auslaufende in der Nähe, gross: Großschiff in der
//                                  Nähe, nah: Freigegebene nahe der Einfahrt, steht: Freigegebene, die weit draußen
//                                  stillstehen }
//   fertig(k)                      das Boot ist durch die Einfahrt, liegt fest oder ist weg
//   vorrang(k, jetzt)              der Spieler gibt einem wartenden Boot Vorrang
//   ablegen(k, jetzt)              ein Boot im Hafen will zur See ablegen (jedes Bild neu, solange es wartet).
//                                  true heißt: es darf jetzt los. Es wartet in seiner Box, solange Einlaufende
//                                  zwischen Reede und Einfahrt unterwegs sind oder die Einlauf-Phase gilt.
//   zustand                        { farbe: 'gruen' | 'rot', grund, wartend, unterwegs, einPhase }
//
// Regeln (Zahlen in ECONOMY.hafensignal):
//   - Rot, solange Boote auslaufen (Ausfahrende haben Vorrang) oder ein Großschiff in der Nähe fährt.
//   - Grün: Ein Platz im Konvoi zählt erst nahe der Einfahrt (höchstens `konvoi` Boote dort zugleich). Auf dem
//     Weg von der Reede zählt ein Boot nur bei `freiHoechstens` mit, damit nicht die ganze Reede auf einmal losfährt.
//   - Wer freigegeben ist und weit draußen länger als stehtHoechstensS stillsteht (oder nach unterwegsHoechstensS
//     noch nicht durch ist), zählt nicht mehr mit: das nächste Boot der Reihe darf los.
//   - Ein großes Schiff (XL, XXL) läuft allein ein. Bis es dran ist, dürfen kleine Boote es überholen; wartet es
//     grossVorlaufS, lässt das Signal niemanden mehr los, bis die Einfahrt leer ist, und dann das große Schiff.
//   - Niemand wartet ewig: Wartet das älteste Boot rotHoechstensS (oder hat es Vorrang vom Spieler), gilt für
//     einPhaseS "Einlaufen", auch wenn Boote auslaufen; danach hat das Auslaufen mindestens ausPhaseS.
//   - Ein- und Auslaufen wechseln sich ab (W2-08): Wer im Hafen ablegen will, wartet in seiner Box, solange
//     Freigegebene von der Reede zur Einfahrt unterwegs sind oder die Einlauf-Phase gilt. Wartet ein Ablegender
//     ausWarteS, lässt das Signal niemanden mehr von der Reede los, bis er draußen ist. So treffen sich
//     Einlaufende und Auslaufende nicht mehr vor der Einfahrt.
//   - Wer nicht mehr fragt (Boot entfernt, anderer Auftrag), fällt nach 3 s aus der Schlange.

export const FARBE = { gruen: 'gruen', rot: 'rot' };

const VERGESSEN_S = 3;

export class Signalsteuerung {
  constructor(cfg = {}) {
    this.cfg = {
      konvoi: 3, rotHoechstensS: 45, einPhaseS: 30, ausPhaseS: 20, unterwegsHoechstensS: 240,
      stehtHoechstensS: 60, grossVorlaufS: 20, ausWarteS: 20, ...cfg,
    };
    if (!(this.cfg.freiHoechstens > 0)) this.cfg.freiHoechstens = this.cfg.konvoi * 2;
    this.wartend = new Map();     // k -> { seit, zuletzt, gross, vorrang, bereit, dran }
    this.unterwegs = new Map();   // k -> { seit, gross, vorrang, nah, geparkt }
    this.ablegend = new Map();    // k -> { seit, zuletzt }: will aus dem Hafen ablegen und wartet
    this.ausWartet = false;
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
    const nah = lage.nah ?? null, steht = lage.steht ?? null;
    for (const [k, u] of this.unterwegs) {
      if (nah) u.nah = nah.has(k);
      // weit draußen still (im Verkehr fest) oder zu lange unterwegs: zählt nicht mehr, das nächste Boot darf los
      if (!u.nah && ((steht?.get?.(k) ?? 0) > this.cfg.stehtHoechstensS || jetzt - u.seit > this.cfg.unterwegsHoechstensS)) u.geparkt = true;
    }
    this.freigeben(jetzt);
  }

  /** Ein Boot will einlaufen. bereit true: true heißt, es darf jetzt los. bereit false: true heißt, es wäre dran. */
  anfrage(k, jetzt, { gross = false, bereit = true } = {}) {
    if (this.unterwegs.has(k)) return true;
    this.jetzt = Math.max(this.jetzt, jetzt);
    const w = this.wartend.get(k);
    if (w) { w.zuletzt = jetzt; w.gross = gross; w.bereit = bereit; }
    else this.wartend.set(k, { seit: jetzt, zuletzt: jetzt, gross, vorrang: false, bereit, dran: false });
    this.freigeben(jetzt);
    return this.unterwegs.has(k) || (!bereit && !!this.wartend.get(k)?.dran);
  }

  /** Ein Boot im Hafen will zur See ablegen. true: es darf jetzt los. */
  ablegen(k, jetzt) {
    this.jetzt = Math.max(this.jetzt, jetzt);
    const a = this.ablegend.get(k);
    if (a) a.zuletzt = jetzt; else this.ablegend.set(k, { seit: jetzt, zuletzt: jetzt });
    const b = this.belegt();
    // Einlauf-Phase oder Einlaufende zwischen Reede und Einfahrt: in der Box warten
    if ((this.einPhase && this.wartend.size) || b.frei > 0 || b.nah > 0) return false;
    this.ablegend.delete(k);
    return true;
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
    this.ablegend.delete(k);
  }

  wartet(k) { return this.wartend.has(k); }
  darf(k) { return this.unterwegs.has(k); }
  /** Hereingelassen mit Vorrang in der Einfahrt (Spieler oder Einlauf-Phase): die Einfahrt lässt es vor Auslaufenden durch. */
  imVorrang(k) { return !!this.unterwegs.get(k)?.vorrang; }

  get einPhase() { return this.jetzt < this.einPhaseBis; }

  /** Freigegebene, die gerade zählen: nahe der Einfahrt, und alle auf dem Weg dorthin (ohne die geparkten). */
  belegt() {
    let nah = 0, frei = 0, gross = false;
    for (const u of this.unterwegs.values()) {
      if (u.nah) nah++;
      if (!u.geparkt) frei++;
      if (u.gross && (u.nah || !u.geparkt)) gross = true;
    }
    return { nah, frei, gross };
  }

  get zustand() {
    const l = this.lage;
    const grund = l.gross || this.voll === 'gross' ? 'grossschiff' : (l.aus > 0 || this.ausWartet) && !this.einPhase ? 'auslaufen' : this.voll === 'grosswartet' ? 'grosswartet' : this.voll ? 'voll' : null;
    const wartend = [...this.wartend.entries()]
      .sort(([, a], [, b]) => (b.vorrang - a.vorrang) || a.seit - b.seit)
      .map(([k, w]) => ({ k, seit: w.seit, gross: w.gross, vorrang: w.vorrang }));
    return { farbe: grund ? FARBE.rot : FARBE.gruen, grund, wartend, unterwegs: this.unterwegs.size, einPhase: this.einPhase };
  }

  freigeben(jetzt) {
    const c = this.cfg;
    for (const [k, w] of this.wartend) { w.dran = false; if (jetzt - w.zuletzt > VERGESSEN_S) this.wartend.delete(k); }
    for (const [k, a] of this.ablegend) if (jetzt - a.zuletzt > VERGESSEN_S) this.ablegend.delete(k);
    this.voll = false;
    // Ablegende warten schon länger: erst sie hinaus, dann wieder Einlaufende von der Reede
    this.ausWartet = false;
    for (const a of this.ablegend.values()) if (jetzt - a.seit >= c.ausWarteS) this.ausWartet = true;
    if (this.lage.gross) return;
    // Niemand wartet ewig: das älteste Boot (oder eines mit Vorrang) bekommt eine Einlauf-Phase
    if ((this.lage.aus > 0 || this.ausWartet) && !this.einPhase && jetzt >= this.naechsteEinPhase && this.wartend.size) {
      let aeltest = Infinity, vorrang = false;
      for (const w of this.wartend.values()) { aeltest = Math.min(aeltest, w.seit); vorrang ||= w.vorrang; }
      if (vorrang || jetzt - aeltest >= c.rotHoechstensS) {
        this.einPhaseBis = jetzt + c.einPhaseS;
        this.naechsteEinPhase = this.einPhaseBis + c.ausPhaseS;
      }
    }
    if ((this.lage.aus > 0 || this.ausWartet) && !this.einPhase) return;
    const reihe = [...this.wartend.entries()].sort(([, a], [, b]) => (b.vorrang - a.vorrang) || a.seit - b.seit);
    let b = this.belegt();
    for (const [k, w] of reihe) {
      // ein großes Schiff läuft ein: alle anderen warten, bis es durch ist
      if (b.gross) { this.voll = 'gross'; break; }
      if (w.gross) {
        // allein, und erst, wenn die Einfahrt leer ist; bis dahin überholen kleine Boote, nach grossVorlaufS nicht mehr
        if (b.nah || b.frei) {
          if (jetzt - w.seit >= c.grossVorlaufS || w.vorrang) { this.voll = 'grosswartet'; break; }
          continue;
        }
      } else if (b.nah >= c.konvoi || b.frei >= c.freiHoechstens) { this.voll = true; break; }
      // noch nicht abgelegt (Nachbar, Ablegetakt): behält seinen Platz, die nächsten dürfen vorbei
      if (!w.bereit) { w.dran = true; if (w.gross) break; continue; }
      this.wartend.delete(k);
      this.unterwegs.set(k, { seit: jetzt, gross: w.gross, vorrang: w.vorrang || this.lage.aus > 0, nah: false, geparkt: false });
      b = this.belegt();
    }
  }
}
