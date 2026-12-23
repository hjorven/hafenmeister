// ECONOMY.stufen: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// ankuenfte: Boote pro Saisontag bei Ruf 3. mix: Anteil je Klasse.
// ziel: was man in dieser Stufe erreichen muss, um das Bauprojekt der nächsten Stufe zu
// kaufen (gaeste = abgereiste Gäste in dieser Stufe, ruf = Mindestruf).
// ausbau: das große Bauprojekt, das zur nächsten Stufe führt, mit den Plätzen, die es selbst
// bringt. bautage: Nächte Bauzeit, zugleich Zahl der Bauabschnitte (höchstens drei, ui/bauen.js):
// jeder Abschnitt wird einzeln bezahlt und ist am nächsten Morgen fertig; 0 = sofort fertig. Ersatz für umgebaute Plätze steckt im jeweiligen Stegprojekt (siehe unten).
export default [
  { stufe: 1, name: 'Bootssteg am See', ankuenfte: 8, mix: { S: 1 },
    ziel: { gaeste: 20, ruf: 2.5 },
    ausbau: { id: 'dorfhafen', name: 'Dorfhafen am See', kosten: 140, bautage: 0,
      plaetze: ['F01'] } },
  { stufe: 2, name: 'Dorfhafen am See', ankuenfte: 18, mix: { S: 0.45, M: 0.55 },
    ziel: { gaeste: 90, ruf: 3.0 },
    // nameOffen: Name auf Küsten, an denen der Hafen schon am offenen Wasser liegt (keine Nehrung am
    // Engpass, data/kuestennamen.js). Dort baut das Projekt Molen und Wellenbrecher statt eines Durchstichs.
    // kosten 1.500 (bis 29.11.: 2.200): beim Gästeziel ist die Kasse leer, vorher 5 bis 7 Tage nur Warten (docs/balancing.md, Prüfwelle 29.11.)
    ausbau: { id: 'durchstich', name: 'Durchstich zur Ostsee', nameOffen: 'Molen und Wellenbrecher', kosten: 1500, bautage: 2,
      plaetze: ['B23', 'B24', 'B25', 'B26', 'F02'] } },
  { stufe: 3, name: 'Durchstich zur Ostsee', nameOffen: 'Hafen hinter der Mole', ankuenfte: 25, mix: { S: 0.32, M: 0.40, L: 0.28 },
    ziel: { gaeste: 340, ruf: 3.5 },
    ausbau: { id: 'marina', name: 'Schwimmsteg D', kosten: 9000, bautage: 2,
      plaetze: ['D01', 'D02', 'D03', 'D04', 'D05', 'D06'] } },
  { stufe: 4, name: 'Marina', ankuenfte: 29, mix: { S: 0.24, M: 0.34, L: 0.42 },
    ziel: { gaeste: 530, ruf: 3.8 },
    ausbau: { id: 'aussenhafen', name: 'Außenhafen mit Kai', kosten: 19000, bautage: 3,
      plaetze: ['K01', 'FK01', 'FK02'] } },
  { stufe: 5, name: 'Küstenmarina', ankuenfte: 31, mix: { S: 0.20, M: 0.33, L: 0.41, XL: 0.06 },
    ziel: { gaeste: 740, ruf: 4.2 },
    // Die Pier bringt die Plätze der Großschiffe: Kreuzfahrtpier, Marineanleger, Liegeplatz des
    // Seenotrettungskreuzers. Sie sind fest vergeben, Gastboote legen dort nicht an.
    ausbau: { id: 'grossschiffpier', name: 'Pier für Großschiffe', kosten: 31500, bautage: 4,
      plaetze: ['P01', 'MA01', 'MA02', 'SK01'] } },
  // Stufe 6: Großschiffe (XXL) zahlen kein Liegegeld, sie kommen als Besuche über die Services
  // kreuzfahrtterminal, marineanleger und seenotretter und bringen Geld je Besuch.
  // Keine eigene Zahl für Tagesgäste (Entscheidung Jorven, 11.11.2026).
  { stufe: 6, name: 'Seehafen', ankuenfte: 31, mix: { S: 0.18, M: 0.32, L: 0.42, XL: 0.08 },
    // Abschluss der Region: so viele Besuche großer Schiffe (Kreuzfahrtschiff, Flottenbesuch)
    // in Stufe 6, dieser Ruf und alle Plätze gebaut. Alles davon sieht der Spieler im Hafen.
    ziel: { grossschiffBesuche: 6, ruf: 4.5, allePlaetze: true },
    // P70: Das Projekt der Stufe 7 erscheint erst nach der Regionsfeier (sim.canAdvanceStage). Ziel dafür ist
    // genau der Regionsabschluss oben, darum kein eigenes Gäste- oder Rufziel (gaeste 0).
    ausbau: { id: 'yachthafen-ost', name: 'Yachthafen Ost', kosten: 120000, bautage: 3,
      plaetze: ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E14', 'E15', 'E16', 'E17', 'E18', 'E19'] } },
  // Stufe 7 Hafenstadt (P70, docs/hafenstadt.md): Yachthafen Ost mit Steg E, Hafenpromenade mit Läden,
  // Belegungsplan in der Leitstelle. Mehr große Gäste, weil es jetzt Platz für sie gibt.
  // P71: Ziel 600 Gäste in Stufe 7 und Ruf 4,5, dann der Fähranleger (230.000 €, rund 10 Tage Einnahmen der
  // Stufe 7, docs/ausbau-stufe-7-20.md Geldrahmen). Er bringt den Platz FA01 an der Westseite der Kreuzfahrtpier;
  // die Inselfähre (services.faehre Stufe 1) fährt ab dem Morgen nach dem Bau.
  { stufe: 7, name: 'Hafenstadt', ankuenfte: 36, mix: { S: 0.15, M: 0.29, L: 0.46, XL: 0.10 },
    ziel: { gaeste: 600, ruf: 4.5 },
    ausbau: { id: 'faehranleger', name: 'Fähranleger', kosten: 230000, bautage: 3, plaetze: ['FA01'] } },
  // Stufe 8 Fährhafen (P71, docs/faehrhafen.md): Inselfähre nach Fahrplan, Fahrgäste gehen in den Ort.
  // Gleich viele Boote wie Stufe 7: das Wachstum kommt über die Fähre und ihre Ausbauten (services.faehre).
  // P72: Ziel 700 Gäste in Stufe 8, Ruf 4,5 und 40 Abfahrten der Inselfähre (faehrfahrten, zählt
  // state.stageFerries), dann das Werftgelände mit Schiffslift (260.000 €, rund 10 Tage Einnahmen der Stufe 8).
  // Es bringt keine Liegeplätze: Der Schiffslift ist ein Service (services.werft Stufe 1, geschenkt).
  { stufe: 8, name: 'Fährhafen', ankuenfte: 36, mix: { S: 0.15, M: 0.29, L: 0.46, XL: 0.10 },
    ziel: { gaeste: 700, ruf: 4.5, faehrfahrten: 40 },
    ausbau: { id: 'werft', name: 'Werftgelände mit Schiffslift', kosten: 260000, bautage: 3, plaetze: [] } },
  // Stufe 9 Werfthafen (P72, docs/werfthafen.md): Werft mit Schiffslift östlich des Yachthafens Ost.
  // Traditionssegler und Großyachten kommen zum Überholen, im Winter liegen sie im Winterlager der Werft.
  // Etwas mehr Boote und mehr XL: die Werft spricht sich bei den Eignern großer Schiffe herum.
  // Letzte Stufe des Heimathafens (Stufe 10 ist der Hafenverbund, P73): danach laufen die Saisonziele weiter.
  { stufe: 9, name: 'Werfthafen', ankuenfte: 38, mix: { S: 0.14, M: 0.28, L: 0.46, XL: 0.12 },
    ausbau: null },
];
