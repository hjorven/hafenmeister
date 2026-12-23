// ECONOMY.tagestoern: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Tagestörn: Gäste mit 2 oder mehr Nächten fahren mit dieser Wahrscheinlichkeit tagsüber
// hinaus und kommen in dieselbe Box zurück (Box bleibt reserviert, Liegegeld zählt weiter).
// raus und zurueck sind Anteile des Tages.
export default { anteil: 0.35, raus: [0.12, 0.3], zurueck: [0.6, 0.85] };
