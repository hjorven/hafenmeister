// ECONOMY.doppelbox: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Doppelbox: zwei Heckpfahl-Boxen nebeneinander werden eine breite Box (data/doppelboxen.js,
// features/umbauen.js, docs/stege-umbauen.md). Nur für Klassen, deren breitere Boote sonst keine Box
// finden: In die Doppelbox der Klasse L passen Mehrrumpfboote (L2, bis 7,5 m breit, ab Stufe 4).
// kosten: Umbau zur Doppelbox, rueckbau: zurück zu zwei Boxen. Beide Boxen müssen dabei frei sein.
export default { klassen: ['L'], abStufe: 4, kosten: 990, rueckbau: 220, maxBreite: 8 };
