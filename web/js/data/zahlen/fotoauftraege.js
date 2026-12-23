// ECONOMY.fotoauftraege: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Logik in web/js/features/fotoauftraege-regeln.js, Beschreibung in docs/fotoauftraege.md.
// Ein Postkartenverlag bestellt ab und zu ein Foto; im Fotomodus (P) wird es zur Postkarte, der Verlag
// zahlt einmal ein Honorar. Der Zeitraffer-Bot fotografiert nie, das Balancing bleibt gleich.
export default {
  abTag: 2,                 // erster Auftrag frühestens am Morgen dieses Spieltags (Tag 1 gehört dem Einstieg)
  dauerTage: 3,             // so viele Spieltage gilt ein Auftrag, der erste mitgezählt
  pauseTage: 1,             // danach so viele Tage ohne neuen Auftrag
  // Honorar je Ausbaustufe, etwa ein gutes mittleres Tagesziel (0 = Strand, W2-26: eine Planke kostet dort 2 €)
  honorar: { 0: 5, 1: 25, 2: 45, 3: 80, 4: 120, 5: 170, 6: 240 },
  sonderFaktor: 1.5,        // Sonderauftrag für einen besonderen Tag (Besuch, Großschiff, Ereignis)
  nachdruckFaktor: 0.5,     // Motiv schon als Postkarte da: Nachdruck mit neuem Bild
  // Bild: Motiv mindestens so weit vom Rand (Anteil der halben Bildbreite), Mindestgröße (Anteil der kürzeren Seite)
  // regenMax: ab dieser Regenstärke (0 bis 1, Ereignis 'weather') gibt es kein Sonnenuntergangs- oder Morgenbild
  foto: { rand: 0.1, mindestGroesse: 0.07, regenMax: 0.3 },
  abend: [18.5, 21.5],      // Uhrzeit für den Sonnenuntergang
  morgen: [6.5, 8.5],       // Uhrzeit für die Morgenstimmung
  mindestBoote: 3,          // so viele Boote mindestens im Bild (Stimmungsbilder)
  vollerSteg: { mindestPlaetze: 4 },
  // neigungMax (W2-26): Panorama, höchstens so viel Grad geneigt (Startansicht 50): "Zum Foto" allein reicht nicht
  ganzerHafen: { anteil: 0.85, mindestBoote: 4, neigungMax: 40 },
  anlegen: { abstand: 50 }, // Meter bis zum Platz
};
