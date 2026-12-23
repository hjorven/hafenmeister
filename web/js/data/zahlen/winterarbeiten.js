// ECONOMY.winterarbeiten: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Am ersten Wintertag liegen drei Aufträge zur Wahl, jeder wirkt die ganze nächste Saison
// (werbung nur im Frühling). kosten je Ausbaustufe 1 bis 9 (W2-25: Stufe 7 bis 9 wachsen mit, rund ein Siebtel
// der Tageseinnahmen wie in Stufe 6; höhere Stufen nehmen den letzten Wert). Logik in web/js/features/winter.js,
// Beschreibung in docs/winter.md.
export default {
  // Einen Steg überholen: Gäste an diesem Steg bewerten um bonus Anker besser
  steg:     { kosten: [25, 100, 290, 720, 1400, 2300, 3200, 3900, 4800], bonus: 0.3 },
  // Frühjahrswerbung in Segelvereinen: im Frühling (Saisontag 1 bis bisTag) kommen mehr Boote
  werbung:  { kosten: [20, 80, 220, 580, 1200, 1900, 2600, 3200, 3900], faktor: 1.25, bisTag: 4 },
  // Sanitär winterfest machen: Gäste mit Wunsch Toilette oder Dusche bewerten um bonus Anker besser
  sanitaer: { kosten: [20, 70, 200, 500, 990, 1600, 2200, 2700, 3300], bonus: 0.2, wuensche: ['wc', 'dusche'] },
  // Fahrrinne ausbaggern: große Boote kommen öfter (Faktor je Klasse), ab Stufe 3. Nicht verwechseln mit
  // dem Ausbaggern einzelner Stege (baggern, P29), das Plätze tiefer macht
  baggern:  { abStufe: 3, kosten: [0, 0, 400, 990, 1900, 3100, 4300, 5300, 6500], faktor: 1.25, klassen: ['L', 'XL'] },
};
