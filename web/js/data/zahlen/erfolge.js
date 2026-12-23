// ECONOMY.erfolge: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Erfolge (features/erfolge-daten.js, docs/erfolge.md): Schwellen. Listen haben zwei oder drei Stufen
// (Wimpel, dann Pokal). ausgebuchtAb: so viele Gastboxen muss der Hafen mindestens haben, damit
// "alle belegt" zählt (am alten Steg mit 4 Boxen wäre es sonst geschenkt). lob: so viele Tage in Folge
// gibt jeder abreisende Gast mindestens lobAb Anker. fuenfAnkerAb: Abreisen an dem Abend mit 5 Ankern.
export default {
  passgenau: 25, ausgebuchtAb: 12, tagesziele: 10, wochenziele: 1,
  gaeste: [100, 1000], stammgaeste: [1, 25], fuenfAnkerAb: 2, ruf: 4.5, lob: 7, lobAb: 4,
  tag: [1000, 10000], gesamt: [100000, 1000000], logbuch: [10, 30, 60], traditionssegler: 2, sturm: 1,
};
