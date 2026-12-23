// ECONOMY.hafensignal: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Hafensignal mit Reede (P91, features/hafensignal.js, docs/hafensignal.md): ab Stufe 5 regelt ein Lichtsignal an
// der Westmole, wer einläuft. Rot, solange Boote auslaufen (näher als ausNahM an der Einfahrt) oder ein Großschiff
// in der Nähe fährt (grossNahM); ankommende Boote warten dann an Boje oder Anker draußen. Grün lässt höchstens
// konvoi Boote zugleich herein (ein XL nur allein). Wartet das älteste Boot rotHoechstensS Spielsekunden (oder hat
// es Vorrang vom Spieler), schaltet das Signal für einPhaseS auf Einlaufen, auch wenn Boote auslaufen; danach
// hat das Auslaufen mindestens ausPhaseS. unterwegsHoechstensS: so lange zählt ein hereingelassenes Boot höchstens.
export default { abStufe: 5, konvoi: 6, ausNahM: 120, ausDraussenM: 60, grossNahM: 220, rotHoechstensS: 30, einPhaseS: 30, ausPhaseS: 20, unterwegsHoechstensS: 240 };
