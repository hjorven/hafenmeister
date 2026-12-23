// ECONOMY.verbund: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Hafenverbund (Welle 6, docs/ausbau-stufe-7-20.md): abschlussStufe = Stufe, in der das Abschlussziel
// der Region (ziel.grossschiffBesuche oben) gilt. Kommen Stufen ab 7 dazu, bleibt der Regionsabschluss
// hier; der Ausbau über diese Stufe hinaus geht erst nach der Regionsfeier (sim.canAdvanceStage, P67).
export default { abschlussStufe: 6 };
