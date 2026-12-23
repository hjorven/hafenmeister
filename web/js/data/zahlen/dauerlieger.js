// ECONOMY.dauerlieger: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Dauerlieger (features/dauerlieger.js, docs/neue-features.md Abschnitt 3): ein Platz wird für die
// ganze Saison vermietet. Sichere Einnahme, auch bei Sturm, dafür kein Gast, kein Ruf und keine
// Gäste fürs Stufenziel.
export default {
  abStufe: 2,
  anteilGastpreis: 0.5,      // Pacht je Saisontag = Anteil des Gastpreises (ohne Wunschbonus)
  vorauskasse: true,         // true: Saisonpacht im Voraus (Rest der Saison, dann jede Saison neu);
                             // false: jeden Abend anteilGastpreis des Gastpreises
  hoechstAnteil: 0.25,       // höchstens ein Viertel der Plätze (fest vergebene zählen nicht)
  tagestoernChance: 0.4,     // je Tag: morgens raus, am Nachmittag zurück
  tagestoernZurueck: [0.62, 0.85],  // dann zu diesem Anteil des Tages (liegt noch ein kurzer Halt in der Box: sobald sie frei ist)
  kurzVorlauf: 0.08,         // H9: ein kurzer Halt darf in die Box, wenn er so viel Tag vor der Rückkehr fort ist
  toernChance: 0.12,         // je Tag: Törn über mehrere Tage, Platz frei für Gäste
  toernTage: [1, 2],
  frueherZurueck: 0.35,      // Anteil der Törns, von denen das Boot schon am Nachmittag des letzten Tages zurückkommt
  zurueckUm: [0.45, 0.62],   // dann zu diesem Anteil des Tages; liegt dort noch ein Gast, muss er umgelegt werden
  bewerberStart: 2,          // so viele Einheimische fragen gleich an, sobald Dauerplätze möglich sind
  bewerberMax: 3,            // höchstens so viele offene Anfragen
  bewerberChance: 0.35,      // je Nacht in der Saison: neue Anfrage
  bewerberTage: 5,           // so lange wartet ein Bewerber auf eine Box
  passtFreieBox: 0.85,       // Anteil der Bewerber, deren Boot in eine gerade freie Gastbox passt
  seglerAnteil: 0.7,         // Anteil Segler unter den Bewerbern (wenn möglich)
  kuendigungsZuschlag: 0.2,  // sofort kündigen: Pacht der restlichen Tage zurück plus dieser Anteil der Saisonpacht
};
