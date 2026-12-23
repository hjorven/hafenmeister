// ECONOMY.platzMix: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Größenmischung nach Plätzen (A10): Boote einer Größe kommen seltener, wenn der Hafen für sie
// wenige Plätze hat (wer vorher funkt, hört "für 12 m sind wir voll"). Faktor je Größe:
// Plätze, an die die kleinste Bootsart der Größe passt, mal auslastung, geteilt durch den Bedarf
// (Ankünfte am Tag mal Anteil mal mittlere Nächte); höchstens 1, mindestens `mindestens`.
export default { auslastung: 1.0, mindestens: 0.3 };
