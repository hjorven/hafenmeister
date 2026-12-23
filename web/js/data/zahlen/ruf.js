// ECONOMY.ruf: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

export default {
  start: 3,
  startBewertungen: 5,      // so viele Bewertungen mit start liegen zum Spielbeginn vor
  // Ruf = Schnitt aller Bewertungen der letzten tage Tage (heute mitgezählt), mindestens aber der
  // letzten mindestens Bewertungen (P19 C2: ein schlechter Tag ist gleich zu spüren, ein guter auch).
  // hoechstens: so viele Bewertungen hebt der Spielstand auf.
  tage: 2,
  mindestens: 10,
  hoechstens: 400,
  sondergastBonus: 1,       // Sondergäste (Marine, Behörden, Traditionssegler) geben so viel extra
  // Note aus den Wünschen: keiner erfüllt = keiner, alle erfüllt = alle, dazwischen linear.
  // keiner nicht unter abgewiesen.wertung: wer einen Platz bekam, ist nicht unzufriedener als
  // wer weggeschickt wurde (Befund P10). alle = 4,5: die volle Note gibt es erst mit gutem Platz
  // (Fingersteg, passgenau, von Hand eingewiesen), P19 C4. Gäste ohne Wünsche geben ohneWunsch.
  ohneWunsch: 4.5,
  wunschNote: { keiner: 2.5, alle: 4.5 },
  // Ankünfte = Grundzahl * (0.75 + 0.125 * (Ruf - 1)): 1 Anker 0.75x, 3 Anker 1x, 5 Anker 1.25x
  ankunftBasis: 0.75,
  ankunftJeAnker: 0.125,
  abgewiesen: { chance: 0.25, wertung: 2.5 },  // wer keinen Platz bekommt, drückt den Ruf leicht
  // Ein guter Ruf lockt andere Gäste (P19 C6): ab grosseAb Sternen kommen große Boote häufiger
  // (Faktor je Klasse), ab seltenAb kommen auch die seltenen Modelle (Liebhaberstücke).
  lockt: {
    grosseAb: 4, grosse: { L: 1.3, XL: 1.4 },
    seltenAb: 4.5,
    // Ab seltenAb kommt ein seltenes Modell so viel öfter als ein gewöhnliches derselben Bootsart (P104, V80):
    // Bei fünf Modellen, davon eins selten, 2 von 6 statt 1 von 5. Sonst fehlten sie bis zum Regionsabschluss.
    seltenGewicht: 2,
    selten: ['S4-5', 'S5-3', 'M1-5', 'M2-5', 'M3-5', 'L1-5', 'L2-5', 'L3-4', 'XL1-4', 'XL2-4', 'XL2-5'],
  },
  // Wege (P19 B9): Liegt ein Gast weiter als weit Meter (Luftlinie Box bis Tür) vom nächsten
  // Gebäude, das einen dieser Wünsche erfüllt, zählt der Wunsch für die Note nur zum anteil.
  // Liegegeld und Wunschbonus bleiben voll. Das Sanitärgebäude (WC Stufe 3) hat auch Duschen.
  wege: { weit: 120, anteil: 0.5, wuensche: ['wc', 'dusche'] },
  // Auszeichnung (P19 C5): Liegt der Ruf an tage Abenden in Folge (Saison) mindestens bei ab,
  // bekommt der Hafen die Auszeichnung; liegt er tage Abende in Folge unter ab - halten, geht sie
  // eine Stufe zurück. Wimpel am Hafenmeisterhaus, Name im Gästebuch.
  auszeichnung: {
    tage: 2,
    halten: 0.2,
    stufen: [
      { ab: 3.8, name: 'Gastlicher Hafen' },
      { ab: 4.2, name: 'Empfohlener Hafen' },
      { ab: 4.6, name: 'Ausgezeichneter Hafen' },
    ],
  },
};
