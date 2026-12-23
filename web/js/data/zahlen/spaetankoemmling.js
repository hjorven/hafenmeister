// ECONOMY.spaetankoemmling: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// An manchen Saisonabenden kommt der letzte Übernachter des Tages erst nach Sonnenuntergang: Er läuft
// mit Positionslichtern und Taschenlampe ein. Es kommt kein Boot mehr als sonst (das Boot ist eines
// der Boote des Tages, nur später), Auswahl aus Seed und Tag, verbraucht keinen Spielzufall.
//   abTag       frühestens an diesem Spieltag (Einstieg und erste Tage bleiben ruhig)
//   anteil      Anteil der Saisonabende, an denen einer kommen kann; es kommt nur, wenn das letzte Boot
//               des Tages ein passender Übernachter ist (so etwa jeder dritte Abend)
//   ankunft     [von, bis] Sekunden nach Beginn des Abends, wann er draußen auftaucht
//   arten       nur Boote mit Kajüte und Lichtern (kein Ruderboot, Tretboot oder Jolle in der Nacht, kein
//               großes Schiff; in Stufe 1 gibt es deshalb noch keinen Spätankömmling)
//   rest        so viele Sekunden vor dem Morgen hält die Nacht an (etwa 23 Uhr), solange er
//               noch unterwegs ist und eine passende Box frei ist
//   haltMax     höchstens so viele Sekunden Spielzeit hält die Nacht an
//   anker       Anker mehr auf seine Bewertung, wenn er noch in der Nacht eine Box bekommt
export default {
  abTag: 3,
  anteil: 0.5,
  ankunft: [1, 4],
  arten: ['segelyacht', 'motorboot', 'motoryacht', 'mehrrumpf'],
  rest: 4,
  haltMax: 90,
  anker: 0.25,
};
