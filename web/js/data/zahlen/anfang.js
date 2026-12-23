// ECONOMY.anfang: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Nur neue Spiele an der Ostsee (docs/stufe0.md, features/anfang-regeln.js). Am Anfang stehen am Strand ein
// Poller, ein Ruderboot zum Verleihen und ein Bollerwagen mit Blechdose; Steg A gibt es noch nicht. Der Spieler
// legt ihn Planke für Planke (planken je Box, die erste Box nach der zehnten Planke) und kauft jede Box der
// alten Startsituation (start.plaetze) einzeln. Sind alle Boxen gebaut und so viele Gäste wieder abgereist,
// wie ziel.gaeste sagt, beginnt Stufe 1 so, wie früher jedes Spiel begann.
//   verleih   Gast am Bollerwagen will rudern: preis je Runde, runde Sekunden auf dem See, geduld Sekunden
//             wartet er, abstand [min, max] Sekunden bis zum nächsten Gast (nach der Rückgabe)
//   strand    Kanus, Kajaks, Jollen landen am Poller: geld je Besuch, abstand [min, max] Sekunden zwischen
//             zwei Booten, bleibt [min, max] Sekunden, nur so viele zugleich, wie Poller stehen
//   gastboote Gastboote kommen erst mit der ersten Box; nie mehr liegende und wartende als gebaute Boxen
//   dinge     kleine Käufe mit eigener Wirkung (Rettungsring: Gäste kommen öfter, zweites Ruderboot:
//             zwei Runden zugleich, zweiter Poller: zwei Kanus zugleich, Laterne: Verleih auch am Abend)
//   muenzeAuto  so viele Sekunden liegt eine Münze, dann streicht der Spieler sie nebenbei selbst ein
export default {
  planke: 2,
  box: 12,
  planken: [10, 2, 2, 2],
  ziel: { gaeste: 14 },
  verleih: { preis: 4, runde: 20, geduld: 45, abstand: [6, 18], erster: 4 },
  strand: { geld: 2, abstand: [35, 70], bleibt: [30, 60], erster: 25,
    modelle: ['S2-1', 'S2-2', 'S2-3', 'S1-3', 'S4-1'] },
  gastboote: { vorZiehen: 6 },
  dinge: {
    rettungsring: { kosten: 15, abstandFaktor: 0.6 },
    ruderboot2:   { kosten: 40 },
    poller2:      { kosten: 10 },
    laterne:      { kosten: 20 },
  },
  muenzeAuto: 20,
};
