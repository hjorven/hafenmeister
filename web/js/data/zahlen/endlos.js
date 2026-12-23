// ECONOMY.endlos: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Endlosspiel (P16, neu mit W2-25): beginnt, wenn nach dem Regionsabschluss kein Ausbau mehr wartet (Stufe 9).
// Logik in web/js/features/saisonziele-regeln.js, Beschreibung in docs/aufstieg.md.
// Jede Saison drei Ziele: Gäste, Ruf und eine Saisonkarte (drei zur Wahl). Das Soll kommt aus dem eigenen
// Ergebnis der Vorsaison (auf eine ganze Saison gerechnet) mal (1 + plus), dazu dazu, nie unter dem
// Hafenwert. Hafenwert: jePlatzTag mal Gastplätze (XL: XL-Plätze) mal Saisontage, Einnahmen tage mal
// tageswert der Stufe, sonst mindest. Gemessen mit node tools/balance.mjs --langzeit 10: jedes Ziel soll in
// 40 bis 80 % der Saisons erreicht werden, keines immer.
// Beginnt das Endlosspiel mitten in der Saison, gelten die Zählziele anteilig für die restlichen Tage; sind
// es weniger als mindestTage, beginnen die Ziele mit der nächsten Saison.
export default {
  mindestTage: 4,
  // Richtwert Einnahmen je Spieltag und Ausbaustufe (geschickter Spieler, balance.mjs --langzeit, 23.12.2026).
  // Belohnungen der Saisonziele und Preise der Hafenprojekte rechnen damit; eine neue Stufe braucht hier eine Zahl.
  tageswert: { 1: 50, 2: 320, 3: 1400, 4: 4000, 5: 9000, 6: 15000, 7: 21000, 8: 25500, 9: 32000 },
  ziele: {
    gaeste: { jePlatzTag: 0.24, plus: 0 },
    ruf:    { start: 4.5, plus: 0, max: 5 },           // Ruf am Saisonende, Soll = Ruf der Vorsaison
  },
  // Saisonkarten (Titel und Text in features/saisonziele-regeln.js KARTEN)
  karten: {
    xl:            { jePlatzTag: 0.18, plus: 0 },   // Gäste der Größe XL
    einnahmen:     { tage: 13, plus: 0 },          // Einnahmen der Saison
    grossschiffe:  { mindest: 8, plus: 0, dazu: 1 },  // Kreuzfahrt- und Flottenbesuche: mindestens 8, eins mehr als die Vorsaison
    ohneAbweisung: { mindest: 4, plus: 0, dazu: 0 },  // Tage ohne abgewiesenen Gast: mindestens so viele wie in der Vorsaison
  },
  wahlBisTag: 3,                                     // bis zu diesem Saisontag wählt der Spieler die Karte, dann das Hafenbüro
  // Belohnung in Tageswerten der Stufe: je erreichtes Ziel, dazu für alle drei
  belohnung: { jeZiel: 0.5, alleZiele: 1 },
  // Rang nach gesammelten Sternen (ein Stern je erreichtem Saisonziel)
  raenge: [
    { sterne: 0,  titel: 'Hafenmeister' },
    { sterne: 4,  titel: 'Leitender Hafenmeister' },
    { sterne: 10, titel: 'Hafenkapitän' },
    { sterne: 18, titel: 'Hafendirektor' },
    { sterne: 28, titel: 'Ehrenhafenmeister' },
  ],
};
