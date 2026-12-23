// ECONOMY.endlos: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Nach dem Abschluss der Region geht das Spiel weiter: jede Saison neue Saisonziele.
// Logik in web/js/features/aufstieg.js, Beschreibung in docs/aufstieg.md.
// Gemessen mit tools/balance.mjs --verlauf (geschickter Spieler, Stufe 6 voll ausgebaut):
// etwa 30 Gäste und 10.000 € am Tag (P17: 16-Tage-Saison, Kosten x0,45), Ruf nahe 5, 7 bis 9 Besuche großer Schiffe je Saison.
// start = Ziel der ersten Saison, jeSaison = Zuwachs je weitere Saison, max = Obergrenze.
// Beginnt das Endlosspiel mitten in der Saison, gelten die Zählziele anteilig für die
// restlichen Tage; sind es weniger als mindestTage, beginnen die Ziele mit der nächsten Saison.
export default {
  mindestTage: 4,
  ziele: {
    gaeste:       { start: 450,    jeSaison: 30,    max: 600 },
    ruf:          { start: 4.5,    jeSaison: 0.05,  max: 4.8 },
    grossschiffe: { start: 5,      jeSaison: 1,     max: 8 },
    einnahmen:    { start: 300000, jeSaison: 10000, max: 360000 },   // in ungeraden Saisons
    xl:           { start: 15,     jeSaison: 1,     max: 25 },       // in geraden Saisons, Ziel auf 5 gerundet: 20, ab Saison 8 25
  },
  belohnung: { jeZiel: 7000, alleZiele: 14000 },
  // Rang nach gesammelten Sternen (ein Stern je erreichtem Saisonziel)
  raenge: [
    { sterne: 0,  titel: 'Hafenmeister' },
    { sterne: 4,  titel: 'Leitender Hafenmeister' },
    { sterne: 10, titel: 'Hafenkapitän' },
    { sterne: 18, titel: 'Hafendirektor' },
    { sterne: 28, titel: 'Ehrenhafenmeister' },
  ],
};
