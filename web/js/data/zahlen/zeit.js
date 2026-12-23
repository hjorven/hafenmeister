// ECONOMY.zeit: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

export default {
  tagSekunden: 270,       // Tag, Boote laufen ein (etwa 4,5 min, docs/bootsgeschichten.md)
  abendSekunden: 30,      // Abend, Kassieren
  saisonTage: 16,         // danach Winter
  winterTage: 2,          // keine Gäste
  // Saisontage je Jahreszeit [von, bis]
  jahreszeiten: { fruehling: [1, 4], sommer: [5, 12], herbst: [13, 16] },
  // Jahreszeiten spürbar (P20, G5): Ankünfte und Bootsmischung je Jahreszeit, wie Modifikatoren
  // (arrivalFactor mal, sizeFactor/kindFactor je Größe oder Bootsart mal). Im Mittel über die Saison
  // etwa 1,09 (W2-31: gleicht aus, dass Gäste keine Winternächte mehr zahlen; docs/winter.md), damit der
  // Aufstieg gleich lang bleibt. wind: Zuschlag auf das Alltagswetter (0 bis 1).
  // Frühling ruhig (wenige Boote, kaum Jollen), Sommer Hochsaison (volle Stege, viele kleine Boote),
  // Herbst Wind und die letzten Fahrtensegler (mehr Segelyachten, weniger Jollen und kleine Boote).
  jahreszeitWirkung: {
    fruehling: { arrivalFactor: 0.98, kindFactor: { jolle: 0.6 }, wind: 0.15 },
    sommer:    { arrivalFactor: 1.2, sizeFactor: { S: 1.25 }, wind: 0.07 },
    herbst:    { arrivalFactor: 0.99, sizeFactor: { S: 0.8 }, kindFactor: { segelyacht: 1.5, jolle: 0.5 }, wind: 0.24 },
  },
  erstesBootNach: 3,      // Sekunden: am ersten Tag eines neuen Spiels kommt gleich ein Boot
  // Tagesrhythmus wie im echten Hafen, als Anteile des Tages (0 = Morgen, 1 = Abend):
  // vormittags legen die Gäste ab, neue kommen den ganzen Tag, die meisten am Nachmittag.
  // Keine Wellen und kein Fließband: zwischen zwei Ankünften liegen zufällig ankunftAbstand bis
  // ankunftAbstandMax Sekunden, kurze häufiger als lange, über das ganze Fenster verteilt. Es kommen
  // nie mehr Boote, als mit ankunftDichte im Mittel ins Fenster passen (81 s / 4 s = 20), auch nicht
  // an Regattatagen.
  ankunftVon: 0.05,      // etwa 7:15, damit nach dem ersten Boot kein Loch entsteht
  ankunftAbstand: 3,      // Sekunden Mindestabstand zwischen zwei Ankünften (kleiner, wenn der Tag sonst nicht reicht)
  ankunftAbstandMax: 12,  // Sekunden, längster gewürfelter Abstand (bei wenigen Booten wird gestreckt; 12 für den 270-s-Tag)
  ankunftDichte: 4,       // Sekunden je Boot im Mittel an den vollsten Tagen
  ankunftBis: 0.95,       // etwa 19:30
  abreiseVon: 0.07,       // etwa 7:30
  abreiseBis: 0.3,        // etwa 11:00
};
