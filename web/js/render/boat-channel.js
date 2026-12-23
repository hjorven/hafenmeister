// Richtungsgebundene Freigabe fuer Engstellen (aus Jorvens Engpass-Patch uebernommen).
// Gleichgerichtete Boote duerfen als kleiner Konvoi passieren; Gegenverkehr wartet,
// bis der aktuelle Konvoi die Engstelle verlassen hat. Reihenfolge nach Ankunft (FIFO).
// Anders als im Patch gilt die Freigabe nur, solange das Boot in der Engstelle ist, nicht fuer die
// ganze Fahrt; welche Stellen eng sind, ergibt sich aus der Karte (world/fahrwasser.js).
export class ChannelLock {
  constructor(maxKonvoi = 3) {
    this.maxKonvoi = Math.max(1, maxKonvoi | 0);
    this.richtung = null;
    this.aktiv = new Set();
    this.queue = [];
  }

  // bild: laufende Nummer des Bildes (game.boatAnim.frame). Wartende fragen jedes Bild neu; wer
  // ein paar Bilder lang nicht mehr fragt (Boot entfernt, Weg neu geplant, Wartezeit abgelaufen),
  // faellt aus der Schlange und haelt den Gegenverkehr nicht mehr auf.
  // vorrang: Auslaufende (Hafenregel). Ist die Engstelle frei, faehrt zuerst die Richtung des
  // aeltesten wartenden Auslaufenden; Einlaufende warten, bis kein Auslaufender mehr ansteht.
  request(boat, richtung = 'ein', bild = null, vorrang = false) {
    if (this.aktiv.has(boat)) return true;
    if (bild != null) this.queue = this.queue.filter((e) => e.boat === boat || e.bild == null || bild - e.bild <= 20);
    const q = this.queue.find((e) => e.boat === boat);
    if (!q) this.queue.push({ boat, richtung, bild, vorrang });
    else { q.richtung = richtung; q.bild = bild; q.vorrang = vorrang; }

    // Ist die Engstelle leer, bestimmt das aelteste wartende Boot mit Vorrang (sonst das aelteste)
    // die Fahrtrichtung.
    if (this.aktiv.size === 0 && this.queue.length) this.richtung = (this.queue.find((e) => e.vorrang) ?? this.queue[0]).richtung;

    // Gleiche Richtung wie der laufende Konvoi: darf mitfahren, solange vor ihm in der Schlange
    // kein Boot der Gegenrichtung wartet (niemand ueberholt den Gegenverkehr) - ausser es hat selbst
    // Vorrang und der Wartende nicht.
    if (richtung !== this.richtung) return false;
    // Flottille (P32): Ist ein Boot derselben Gruppe gerade in der Engstelle, darf der Rest des Konvois
    // mit, auch über die Konvoigröße hinaus (höchstens fünf mehr), damit die Gruppe nicht zerfällt
    const gruppe = boat?.flotte != null && [...this.aktiv].some((a) => a?.flotte === boat.flotte);
    if (this.aktiv.size >= this.maxKonvoi + (gruppe ? 5 : 0)) return false;
    for (const e of this.queue) {
      if (e.boat === boat) break;
      if (e.richtung !== richtung && (e.vorrang || !vorrang)) return false;
    }
    // ohne Vorrang nicht hinein, solange ein Auslaufender der Gegenrichtung irgendwo wartet
    if (!vorrang && this.queue.some((e) => e.vorrang && e.richtung !== richtung)) return false;
    this.queue.splice(this.queue.findIndex((e) => e.boat === boat), 1);
    this.aktiv.add(boat);
    return true;
  }

  release(boat) {
    this.aktiv.delete(boat);
    const i = this.queue.findIndex((q) => q.boat === boat);
    if (i !== -1) this.queue.splice(i, 1);
    if (this.aktiv.size === 0) this.richtung = null;
  }

  get leer() { return this.aktiv.size === 0 && this.queue.length === 0; }
}

/** Alle Engstellen eines Reviers: je Nummer eine Freigabe. */
export class Engstellen {
  // konvoi: abweichende Konvoigroesse je Nummer (breite Hafeneinfahrt, render/boat-view.js)
  constructor(maxKonvoi = 3) { this.maxKonvoi = maxKonvoi; this.locks = new Map(); this.epoche = 0; this.konvoi = new Map(); }
  lock(nr) {
    let l = this.locks.get(nr);
    if (!l) { l = new ChannelLock(this.konvoi.get(nr) ?? this.maxKonvoi); this.locks.set(nr, l); }
    return l;
  }
  request(nr, boat, richtung, bild = null, vorrang = false) { return this.lock(nr).request(boat, richtung, bild, vorrang); }
  release(nr, boat) { this.locks.get(nr)?.release(boat); }
  releaseAll(boat) { for (const l of this.locks.values()) l.release(boat); }
  /** Neue Karte (andere Stufe, neue Stege): alle Freigaben verfallen. */
  reset() { this.locks.clear(); this.konvoi.clear(); this.epoche++; }
}

// Warten vor einer Engstelle (W2-09)
export const WARTE_STAFFEL_M = { einfahrt: 9, innen: 4 };   // je Wartendem davor in derselben Richtung so viel weiter draussen
export const WARTE_STAFFEL_MAX = { einfahrt: 60, innen: 30 };

/**
 * Wie viele Meter wartet b weiter draussen, weil vor ihm schon andere in derselben Richtung auf die
 * Freigabe dieser Engstelle warten? Die Reihenfolge ist die der Schlange (wer zuerst fragte, steht vorn).
 * Boote von verschiedenen Seiten warten so auf ihren eigenen Wegen gestaffelt statt als Traube.
 */
export function wartePlatz(lock, b, dir, einfahrt) {
  let rang = 0;
  for (const q of lock.queue) {
    if (q.boat === b) break;
    if (q.richtung === dir && q.boat?.wartetVorEngstelle) rang++;
  }
  const art = einfahrt ? 'einfahrt' : 'innen';
  return Math.min(WARTE_STAFFEL_MAX[art], rang * WARTE_STAFFEL_M[art]);
}
