// ECONOMY.hafensignal: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Hafensignal mit Reede (P91, W2-08, features/hafensignal.js, docs/hafensignal.md): ab Stufe 5 regelt ein Lichtsignal
// an der Westmole, wer einläuft. Rot, solange Boote auslaufen (näher als ausNahM an der Einfahrt, in ausDraussenM um
// sie, oder bis ausInnenM vor einer inneren Engstelle mit der Einfahrt noch vor sich) oder ein großes Schiff (ab
// grossAbM Länge) in der Nähe fährt (grossNahM); ankommende Boote warten dann an Boje oder Anker draußen.
// Grün: höchstens konvoi Boote zugleich nahe der Einfahrt (konvoiNahM), höchstens freiHoechstens auf dem Weg von der
// Reede; wer freigegeben ist und weit draußen stehtHoechstensS stillsteht (oder nach unterwegsHoechstensS noch nicht
// durch ist), zählt nicht mehr mit. Ein XL läuft allein ein; kleine Boote überholen es, bis es grossVorlaufS wartet.
// Wartet das älteste Boot rotHoechstensS Spielsekunden (oder hat es Vorrang vom Spieler), schaltet das Signal für
// einPhaseS auf Einlaufen, auch wenn Boote auslaufen; danach hat das Auslaufen mindestens ausPhaseS.
// Während einlaufende Boote von der Reede kommen, wartet ein Boot in der Box mit dem Ablegen; wartet eines so
// ausWarteS Sekunden, ist danach wieder das Auslaufen dran.
// Von Boje und Anker legen die Boote im gemeinsamen Ablegetakt ab (ein eigener, schnellerer Takt für die Reede
// staute in der Messung mehr, W2-08).
export default {
  abStufe: 5, konvoi: 6, konvoiNahM: 70, freiHoechstens: 10, ausNahM: 120, ausDraussenM: 60, ausInnenM: 260,
  grossAbM: 40, grossNahM: 220, rotHoechstensS: 30, einPhaseS: 30, ausPhaseS: 20, unterwegsHoechstensS: 240,
  stehtHoechstensS: 40, grossVorlaufS: 20, ausWarteS: 20,
};
