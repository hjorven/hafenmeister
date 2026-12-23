// ECONOMY.start: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Jeder Liegeplatz gehört genau einem Projekt (Start, Ausbau einer Stufe oder einem Projekt
// hier). Gekaufte Plätze bleiben erhalten: Baut eine spätere Stufe einen Steg um, gehören die
// Ersatzplätze zum selben Projekt (zum Beispiel b-steg: B01, B02 in Stufe 2, ab Stufe 3 B19,
// B20). Ein Projekt hat deshalb in jeder Stufe mindestens so viele Plätze wie beim Kauf.
// tools/balance.mjs --pruefen prüft das gegen harbor.js.
// Startwerte eines neuen Spiels (P17): der alte Steg gratis, kein Startgeld. Das erste Bauwerk
// (Toilettenhäuschen) schenkt der Einstieg beim ersten Öffnen von Bauen (Ü15, docs/bauen.md).
export default { plaetze: ['A03', 'A04', 'A05', 'A06'], geld: 0 };
