// ECONOMY.belegungsplan: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Belegungsplan (P70, features/belegungsplan.js, docs/hafenstadt.md): seit P93 (14.12.2026) schon ab Stufe 4 mit
// der Hafenleitstelle (vorher ab Stufe 7), damit die Entscheidung mit dem Hafen wächst. Mit der Leitstelle legt
// der Spieler je Steg fest, wer dort liegt. Leitstelle, Vorschläge und Selbst-Einfahren nehmen einen Steg mit
// fremdem Plan nur, wenn sonst nichts passt. Gäste an einem Steg, dessen Plan zu ihnen passt, geben anker mehr
// (liegen unter Gleichgesinnten). An einem Dauerliegersteg liegen keine Gäste (außer als letzte Wahl).
// vorrang und fremd sind Punkte der Platzwahl (ein erfüllter Platz-Wunsch zählt 1000).
// "Dauer" hält höchstens so viele Plätze frei, wie Dauerplätze erlaubt sind (dauerlieger.hoechstAnteil), der Rest des
// Stegs bleibt Gastplatz (W2-18). xlKlein: Abzug für S- und M-Boote auf XL-Plätzen (Kopf Steg E, Kai), damit sie
// dort nur als letzte Wahl landen (W2-18, Welle 1 s7 C4); gilt auch ohne Belegungsplan.
export default { abStufe: 4, office: 4, anker: 0.25, vorrang: 300, fremd: 100000, xlKlein: 100000 };
