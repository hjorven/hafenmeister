// ECONOMY.leinen: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Logik in web/js/features/leinen.js, Beschreibung in docs/leinen.md. Fährt ein Gast an seinen Platz am Steg
// oder Kai, steht dort ein Leinen-Symbol. Wer es antippt, nimmt die Leinen an, die Crew gibt
// trinkgeld (Euro je Klasse). Kein Abzug ohne Hilfe, die Crew macht dann selbst fest.
// abstandM: ab so vielen Metern vor dem Platz steht das Symbol; gleichzeitig: höchstens so viele
// Symbole zugleich; warteSek: so lange (echte Sekunden) hält die Crew die erste Leine bereit, bis
// Tempo warteBisTempo (bei 8x wartet niemand, und es kommen keine neuen Symbole).
export default { trinkgeld: { S: 2, M: 3, L: 6, XL: 12, XXL: 20 }, abstandM: 60, gleichzeitig: 2, warteSek: 1.4, warteBisTempo: 3 };
