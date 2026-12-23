// ECONOMY.hafenprojekte: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Hafenprojekte (W2-25, Welle-1-Idee I4 "Langzeit", I1 "Wirtschaft"): Nach dem Regionsabschluss hat Geld eine
// Aufgabe. Große Vorhaben für Ort und Hafen, jedes in Abschnitten; ein Bautrupp baut einen Abschnitt zur Zeit,
// fertig nach bautage Nächten. Jeder Abschnitt ist im Hafen zu sehen und hebt die Bewertung jedes Gastes um
// anker (Hook 'schoen', wie Verschönern). Keine laufenden Kosten (Geldrahmen 29.11.2026).
// kosten: je Abschnitt in Tageswerten der aktuellen Stufe (ECONOMY.endlos.tageswert), gerundet auf 1.000 €.
// So passen die Preise auch zu Stufe 10 und mehr, wenn dort nur ein neuer Tageswert dazukommt.
// Logik in web/js/features/hafenprojekte-regeln.js, Beschreibung in docs/hafenprojekte.md.
export default {
  bautage: 1,
  projekte: {
    pavillon:      { kosten: [1.5, 2, 2, 2.5], anker: 0.02 },   // Musikpavillon im Hafenpark
    museum:        { kosten: [2, 2, 3, 3],     anker: 0.02 },   // Hafenmuseum in der Fischerkate
    leuchtturm:    { kosten: [2, 3, 3, 4],     anker: 0.02 },   // Hafenleuchtturm
    museumsschiff: { kosten: [3, 3, 4, 4],     anker: 0.02 },   // Museumsschiff an Land
  },
};
