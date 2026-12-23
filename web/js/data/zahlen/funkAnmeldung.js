// ECONOMY.funkAnmeldung: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Ab "Hafenmeister mit Funk" (schaltetFrei 'anmeldung') melden sich morgens ein bis zwei der
// heute erwarteten Gäste per Funk an. Wer ihnen eine Box frei hält, bekommt beim Einlaufen einen
// Bonus. Die frei gehaltene Box ist bis dahin für andere Boote gesperrt (das ist der Preis).
//   fruehestens  nur Boote, die frühestens bei diesem Anteil des Tages kommen (0,35 = etwa 12:00),
//                damit Zeit zum Entscheiden bleibt
//   zweiAnteil   so oft melden sich zwei Boote statt einem
//   bonusAnteil  Bonus beim Einlaufen in die frei gehaltene Box, Anteil des Liegegelds einer Nacht
//   ruf          so viele Anker mehr in der Bewertung des Gastes
export default { fruehestens: 0.35, zweiAnteil: 0.4, bonusAnteil: 0.5, ruf: 0.25 };
