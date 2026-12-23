// ECONOMY.hafenbuero: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Komfort, keine Einnahmen. Logik bei den Spielregeln (sim.js).
// allesKassieren: Knopf "Alles kassieren". sofortKassieren: Liegegeld kommt beim Anlegen von
// selbst in die Kasse. automatik: wartende Boote bekommen sofort die Box mit den meisten
// erfüllten Wünschen (ohne Hafenbüro fahren sie nach warten.selbstEinfahrenNach Sekunden in
// irgendeine passende freie Box).
export default {
  stufen: [
    { name: 'Hafenmeister mit Funk', abStufe: 2, kosten: 270,  schaltetFrei: ['allesKassieren', 'vorschau', 'anmeldung'] },
    { name: 'Kassenautomat',         abStufe: 2, kosten: 810, schaltetFrei: ['sofortKassieren'], klassen: ['S', 'M'] },
    { name: 'Hafenbüro',             abStufe: 3, kosten: 1700, schaltetFrei: ['vorschlag', 'nebenkosten'] },
    // abendKassieren (W2-18, Welle 1 buero B3): Die Leitstelle kassiert abends das liegengebliebene Liegegeld der
    // abendKlassen voll (mit Nebenkosten, ohne Trinkgeld), bevor der Hafenmeister seine Runde dreht. Sonst verliert,
    // wer der vollen Automatik vertraut, beim Rundgang ein Fünftel. Tagsüber bleibt die Münze für das Trinkgeld liegen.
    { name: 'Hafenleitstelle',       abStufe: 4, kosten: 4300, schaltetFrei: ['automatik', 'abendKassieren'], abendKlassen: ['L'] },
  ],
  // Große Boote (L, XL, XXL) zahlen persönlich: Holt der Spieler ihre Münze selbst ab (Tippen oder
  // Strich), gibt es anteil des Liegegelds als Trinkgeld. Der Kassenautomat nimmt nur S und M, die Leitstelle
  // abends auch L (ohne Trinkgeld). XL und XXL zahlen immer persönlich.
  trinkgeld: { klassen: ['L', 'XL', 'XXL'], anteil: 0.15 },
  // Ab dem Hafenbüro (Stufe 3) rechnet das Büro Strom, Wasser und Duschen ab: Auf jedes
  // kassierte Liegegeld kommt anteil obendrauf (von Hand und vom Automaten, nicht beim Rundgang).
  nebenkosten: { anteil: 0.1 },
  // Bewertung: Gäste, die der Spieler selbst einweist (Ziehen, Ring, "Einfahren lassen",
  // Vorschlag annehmen), geben so viele Anker mehr. Selbst eingefahrene und vom Büro
  // zugewiesene nicht.
  vonHandBonus: 0.25,
  // Sonderfälle (plan.md Abschnitt 3): Die Automatik weist sie nicht zu, sie bleiben beim Spieler
  // und tragen über dem Boot eine orange Raute. Nach selbstEinfahrenNach Sekunden an der Boje suchen
  // sie sich doch selbst eine Box (knappste, ohne Wünsche). Ohne Hafenbüro gilt für alle
  // warten.selbstEinfahrenNach.
  sonderfaelle: {
    arten: ['mehrrumpf'],        // Mehrrumpfboote
    klassen: ['XL', 'XXL'],      // große Schiffe
    // weitere Fälle: 'sondergast' (Traditionssegler, Behördenboote, sondergast in den Bootsdaten)
    // und 'einzigerPlatz' (nur noch genau eine passende freie Box)
    // 'flottille': Boote einer Flottille (P32) ohne frei gehaltene Box, die Gruppe soll zusammen liegen
    auch: ['sondergast', 'einzigerPlatz', 'flottille'],
    selbstEinfahrenNach: 25,
  },
};
