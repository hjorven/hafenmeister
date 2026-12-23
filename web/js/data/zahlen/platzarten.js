// ECONOMY.platzarten: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Platzarten: Strom und Zufriedenheit. Stege ohne Strom bekommen ihn über bauwerke.strom.
export default {
  box:     { strom: false },
  finger:  { strom: true, rufBonus: 0.5 },   // halber Anker extra
  stirn:   { strom: false, offen: true },   // Stirnplatz am Stegkopf: liegt zur See hin offen
  kai:     { strom: true, nurKlassen: ['XL'], offen: true },   // offen: Sturm trifft ihn
  fischer: { gast: false },                  // fest vergeben, bringt Pacht
  // Stufe 6, Klasse XXL: fest vergeben, Besuche über services (kreuzfahrtterminal,
  // marineanleger, seenotretter), kein Liegegeld
  pier:         { gast: false },
  marine:       { gast: false },
  seenotretter: { gast: false },
  // Stufe 8 (P71): Fähranleger, fest für die Inselfähre (services.faehre), kein Liegegeld
  faehre:       { gast: false },
};
