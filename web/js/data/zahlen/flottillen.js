// ECONOMY.flottillen: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Drei bis fünf Boote einer Art (Feld group in den Bootsdaten) kommen zusammen im Konvoi und wollen am
// selben Steg liegen. Liegen alle an einem Steg, gibt jede Crew zusammen Anker mehr, wird die Gruppe
// aufgeteilt (oder ein Boot weggeschickt), getrennt Anker weniger. Die Flottille ersetzt Boote des Tages,
// es kommen nicht mehr Gäste. Auswahl aus Seed und Tag, verbraucht keinen Spielzufall.
//   anteil      Anteil der Tage mit einer Flottille je Hafenstufe (ab abStufe)
//   fruehestens, spaetestens  Ankunft des ersten Boots als Tagesanteil
//   abstand     Sekunden Spielzeit zwischen zwei Booten im Konvoi
export default {
  abStufe: 3,
  anteil: { 3: 0.15, 4: 0.2, 5: 0.22, 6: 0.25 },
  fruehestens: 0.35, spaetestens: 0.75,
  abstand: 2.5,
  zusammen: 0.5,
  getrennt: 0.5,
};
