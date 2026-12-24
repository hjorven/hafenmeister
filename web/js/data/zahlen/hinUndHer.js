// ECONOMY.hinUndHer: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/hin-und-her.md.

// Gretes Geschichte „Hin und Her“ (P148, Issue 610): Briefe der Kartenart „drueben“ an der Pinnwand.
// Die Geschichte kostet und bringt nichts: kein Geld, kein Ruf, keine Boxen.
// gaeste = so viele Gäste legen in Stufe 1 (Brief 1) und Stufe 2 (Brief 2) an, bevor der Brief kommt,
// hinNach = Tage nach Brief 5, bis Brief 6 kommt (ohne Schiffspass „Hin“ aus Helling),
// hinAnkunft = so viele Sekunden Spielzeit rudert Hin morgens die letzten hinWeg Meter von See bis an Platz zwei.
export default {
  gaeste: 10,
  hinNach: 5,
  hinAnkunft: 50,
  hinWeg: 110,
};
