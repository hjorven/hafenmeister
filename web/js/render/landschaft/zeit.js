// Spielzeit und Uhrzeit, ohne Three.js (auch für Tests und Spielregeln nutzbar).
//
// Ein Spieltag hat 270 s Tag und 30 s Abend (data/zahlen/zeit.js, docs/bootsgeschichten.md), danach kommt
// der nächste Morgen. Wie die Uhr darauf liegt (W2-32, Welle-1-Fund tagnacht F1):
//
//   Tag    0 bis 10 s     5:30 bis 6:30  Sonnenaufgang (Morgengrauen läuft vom Abend herüber, kein Sprung)
//          10 s bis Ende  6:30 bis 19:00
//   Abend  0 bis 42 %     19:00 bis 21:30 Abendrot und Dämmerung
//          42 bis 88 %    21:30 bis 4:30  Nacht (bei 1x gut 13 s statt früher 4,5 s)
//          88 bis 100 %   4:30 bis 5:30  Morgengrauen
//
// Der Spätankömmling hält die Nacht rules.lateArrival.rest = 4 s vor dem Morgen an (Abend 87 %), das liegt
// noch in der Nacht. Die Gezeiten der Nordsee rechnen weiter mit der alten Abbildung (uhrzeitGezeiten),
// damit Wasserstand und Spielregeln gleich bleiben.

const MORGEN_S = 10;            // so viele Sekunden des Tages (bei 270 s) läuft der Sonnenaufgang
const ABEND_DAEMMERUNG = 0.42;  // Anteil des Abends von 19:00 bis 21:30
const ABEND_NACHT = 0.88;       // bis hier Nacht (21:30 bis 4:30), danach Morgengrauen bis 5:30

/**
 * Uhrzeit aus der Spieluhr des Tages (Sekunden seit Morgen) mit der echten Tages- und Abendlänge der
 * Spielregeln. Tag 5:30 bis 19:00, Abend 19:00 bis 5:30.
 */
export function uhrzeitAusUhr(clock, tag = 90, abend = 30) {
  return uhrzeitAusSpielzeit(clock, tag + abend, abend);
}

export function uhrzeitAusSpielzeit(sek, tagSek = 120, abendSek = 30) {
  const t = ((sek % tagSek) + tagSek) % tagSek;
  const tag = tagSek - abendSek;
  if (t < tag) {
    const morgen = Math.min(tag * 0.25, (MORGEN_S / 270) * tag);
    if (t < morgen) return 5.5 + t / morgen;                               // 5:30 bis 6:30
    return 6.5 + ((t - morgen) / (tag - morgen)) * 12.5;                   // 6:30 bis 19:00
  }
  const a = (t - tag) / abendSek;
  if (a < ABEND_DAEMMERUNG) return 19 + (a / ABEND_DAEMMERUNG) * 2.5;     // 19:00 bis 21:30
  if (a < ABEND_NACHT) {                                                   // 21:30 bis 4:30
    const h = 21.5 + ((a - ABEND_DAEMMERUNG) / (ABEND_NACHT - ABEND_DAEMMERUNG)) * 7;
    return h >= 24 ? h - 24 : h;
  }
  return 4.5 + ((a - ABEND_NACHT) / (1 - ABEND_NACHT));                    // 4:30 bis 5:30
}

/**
 * Frühere Abbildung (bis W2-32): Tag 6:30 bis 19:00, Abend 19:00 bis 22:00, dann kurze Nacht bis 6:30.
 * Nur für die Gezeiten (features/gezeiten-regeln.js): Wasserstand, Zufahrt und Ablegen der Nordsee
 * bleiben damit genau wie vorher, die neue Nacht ist reines Bild.
 */
export function uhrzeitGezeiten(clock, tag = 90, abend = 30) {
  const tagSek = tag + abend;
  const t = ((clock % tagSek) + tagSek) % tagSek;
  if (t < tag) return 6.5 + (t / tag) * 12.5;
  const a = (t - tag) / abend;
  if (a < 0.85) return 19 + (a / 0.85) * 3;
  return 22 + ((a - 0.85) / 0.15) * 8.5;
}
