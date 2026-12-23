// Kreuzen gegen den Wind (Welle 2, Paket W2-37, docs/segeln.md): Schlaege links und rechts der geplanten
// Bahn, Wende durch den Wind. Ohne Three, damit tests/segeln.test.mjs ein Boot auf fester Bahn kreuzen lassen
// kann. render/boat-anim.js (PathTask) haelt je Fahrt einen Kreuzen-Zustand und fragt ihn je Schritt.
//
// Modell: Das Boot bleibt auf der geplanten Bahn (Fahrweg aus world/fahrwasser.js, frei von Land und Stegen)
// und faehrt mit einem seitlichen Versatz q dazu. Auf einem Schlag steht der Bug KREUZ_GRAD zum Wind, also
// schraeg zur Bahn: es kommt mit cos(d) auf der Bahn voran und mit sin(d) seitlich. Ist der Versatz so gross
// wie die Breite des Kreuzfelds oder liegt voraus kein freies Wasser, geht es durch den Wind auf den anderen
// Bug. So bleibt jeder Schlag nah an einem Weg, den die Wegsuche schon geprueft hat.
import { wrap, schlagKurs, mussKreuzen } from './segeln.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Mindestens so viele Sekunden zwischen zwei Wenden (kein Hin und Her an einer engen Stelle). */
export const WENDE_PAUSE_S = 4;
/** Zwei erzwungene Wenden (voraus kein Platz) so kurz nacheinander: kein Platz zum Kreuzen, eine Weile Motor. */
export const ENGE_S = 10;
/** So lange faehrt ein Boot unter Motor weiter, wenn zum Kreuzen kein Platz ist oder es andere aufhaelt. */
export const KREUZ_PAUSE_S = 25;

/** Halbe Breite des Kreuzfelds (m): grosse Boote machen laengere Schlaege. */
export function kreuzBreite(laenge) {
  return clamp(8 + 1.5 * (Number(laenge) || 0), 12, 32);
}

/** So viel Weg muss bis zum Ende der Fahrt (oder bis zur Hafeneinfahrt) bleiben, um noch zu kreuzen. */
export function kreuzEnde(laenge, breite = kreuzBreite(laenge)) {
  return 2.5 * breite + 2 * (Number(laenge) || 0) + 10;
}

export class Kreuzen {
  constructor(breite = 20) {
    this.breite = breite;
    this.q = 0;               // seitlicher Versatz zur Bahn (m), gleiches Mass wie lane in boat-anim.js
    this.seite = 0;           // +1 Steuerbordbug, -1 Backbordbug, 0 = kreuzt nicht
    this.kreuzt = false;
    this.seitWende = 1e9;     // Sekunden seit der letzten Wende
    this.erzwungen = -1e9;    // Spielzeit der letzten Wende, zu der voraus kein Platz war
    this.pauseBis = -1e9;
    this.wenden = 0;
    this.anstoss = false;
  }

  /**
   * Je Schritt vor dem Fahren. k: { jetzt, darf, windVon, bahnKurs, kurs, frei(seite) }.
   * darf: Boot, Wind, Ort und Restweg erlauben Kreuzen (boat-anim.js). bahnKurs: Richtung der Bahn voraus.
   * frei(seite): liegt voraus auf diesem Bug freies Wasser? Gibt 'wende' zurueck, wenn das Boot jetzt wendet.
   */
  schritt(dt, k) {
    this.seitWende += Math.max(0, dt);
    const darf = !!k.darf && k.jetzt >= this.pauseBis && mussKreuzen(k.windVon, k.bahnKurs);
    if (!darf) { this.kreuzt = false; this.seite = 0; return null; }
    if (!this.kreuzt) {
      // mit dem Bug beginnen, der dem jetzigen Kurs naeher liegt (kein unnoetiger Schlag durch den Wind)
      const a = Math.abs(wrap(schlagKurs(k.windVon, 1) - k.kurs));
      const c = Math.abs(wrap(schlagKurs(k.windVon, -1) - k.kurs));
      this.seite = a <= c ? 1 : -1;
      this.kreuzt = true;
      // das Anluven oder Abfallen auf den ersten Schlag zaehlt wie eine Wende (ruhig drehen, nicht gleich wenden)
      this.seitWende = 0;
    }
    // anstoss: der Schlag haette das Boot eben an Land oder in einen Liegeplatz gefuehrt (boat-anim.js)
    const stoss = !!this.anstoss;
    if (this.seitWende < (stoss ? 1.5 : WENDE_PAUSE_S)) return null;
    this.anstoss = false;
    // auf diesem Bug waechst q in diese Richtung (dq = -weg * sin(kurs - bahn))
    const wachs = -Math.sign(Math.sin(schlagKurs(k.windVon, this.seite) - k.bahnKurs)) || 1;
    const ausgereizt = wachs * this.q >= this.breite;
    const zu = !ausgereizt && (stoss || (typeof k.frei === 'function' && !k.frei(this.seite)));
    if (!ausgereizt && !zu) return null;
    if (zu) {
      // gerade erst wegen Enge gewendet und schon wieder zu: hier ist kein Platz, eine Weile Motor
      if (k.jetzt - this.erzwungen < ENGE_S) {
        this.pauseBis = k.jetzt + KREUZ_PAUSE_S;
        this.kreuzt = false;
        this.seite = 0;
        return null;
      }
      this.erzwungen = k.jetzt;
    }
    this.seite = -this.seite;
    this.seitWende = 0;
    this.wenden++;
    return 'wende';
  }

  /** Kreuzen fuer eine Weile lassen (es haelt andere auf): zurueck auf die Bahn, unter Motor. */
  pause(jetzt, s = KREUZ_PAUSE_S) {
    this.pauseBis = Math.max(this.pauseBis, jetzt + s);
    this.kreuzt = false;
    this.seite = 0;
  }

  /** Kurs, den das Boot steuern soll. hd: Richtung der Bahn hier. */
  sollKurs(windVon, hd) {
    if (this.kreuzt) return schlagKurs(windVon, this.seite);
    // zurueck auf die Bahn: schraeg darauf zu, je naeher, desto flacher
    if (Math.abs(this.q) > 0.05) return wrap(hd + clamp(this.q * 0.06, -0.45, 0.45));
    return hd;
  }

  /** Braucht die Fahrt den Versatz (kreuzt oder ist noch nicht zurueck auf der Bahn)? */
  aktiv() { return this.kreuzt || Math.abs(this.q) > 0.05; }

  /**
   * Weg aufteilen: weg (m) mit Kurs kurs auf einer Bahn mit Richtung hd. Gibt { entlang, dq } zurueck.
   * Wer zur Bahn zurueckfaehrt, schiesst nicht ueber sie hinaus.
   */
  bewegen(weg, kurs, hd) {
    const d = wrap(kurs - hd);
    const entlang = weg * Math.max(0, Math.cos(d));
    let dq = -weg * Math.sin(d);
    if (!this.kreuzt && this.q !== 0 && Math.sign(this.q + dq) !== Math.sign(this.q)) dq = -this.q;
    return { entlang, dq };
  }
}
