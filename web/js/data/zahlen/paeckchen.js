// ECONOMY.paeckchen: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Päckchen (P27, F1): Ist für ein wartendes Boot keine passende Box frei, darf der Spieler es
// längsseits an ein liegendes Boot legen, das mindestens gleich groß ist (gleiche oder größere
// Klasse, höchstens laengeMehr Meter kürzer als das Gastboot), nur an Plätzen der platzarten
// (längsseits am Stegkopf, Kai, Yachtsteg) ab abStufe. Das äußere Boot zahlt den Anteil liegegeld,
// bleibt höchstens naechteHoechstens Nächte und gibt wie das innere Boot ruf Anker weniger.
// Wird das äußere in eine Box verholt, entfällt sein Abzug.
export default { abStufe: 2, platzarten: ['stirn', 'kai'], liegegeld: 0.5, ruf: 0.5, naechteHoechstens: 1, laengeMehr: 0.5 };
