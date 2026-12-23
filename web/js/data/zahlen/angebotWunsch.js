// ECONOMY.angebotWunsch: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Wünsche an Angebote (P19 C3): Statt eines Ruf-Aufschlags auf jede Bewertung wünschen sich manche
// Gäste ein Angebot an Land. Erfüllt, sobald der Service gebaut ist (irgendeine Stufe), sonst fehlt
// er wie eine Dusche. anteil: so viele Boote haben je Stufe einen solchen Wunsch zusätzlich.
// Je Wunsch: Service, ab Stufe (gewünscht wird es erst, wenn man es bauen kann), Klassen, nurSegel.
export default {
  anteil: { 1: 0.1, 2: 0.2, 3: 0.35, 4: 0.45, 5: 0.5, 6: 0.5, 7: 0.55, 8: 0.55, 9: 0.55 },
  wuensche: {
    broetchen:   { service: 'baecker',        abStufe: 1, klassen: ['S', 'M', 'L', 'XL'] },
    cafe:        { service: 'hafencafe',      abStufe: 2, klassen: ['S', 'M', 'L', 'XL'] },
    grill:       { service: 'grillplatz',     abStufe: 2, klassen: ['S', 'M', 'L'] },
    fisch:       { service: 'raeucherei',     abStufe: 2, klassen: ['M', 'L', 'XL'] },
    segelclub:   { service: 'segelclub',      abStufe: 3, klassen: ['S', 'M', 'L'], nurSegel: true },
    rad:         { service: 'fahrradverleih', abStufe: 3, klassen: ['M', 'L', 'XL'] },
    ausruester:  { service: 'ausruester',     abStufe: 3, klassen: ['M', 'L', 'XL'] },
    kran:        { service: 'mastenkran',     abStufe: 3, klassen: ['M', 'L'], nurSegel: true },
    eis:         { service: 'eisdiele',       abStufe: 4, klassen: ['S', 'M', 'L'] },
    werft:       { service: 'travellift',     abStufe: 4, klassen: ['L', 'XL'] },
    segelmacher: { service: 'segelmacher',    abStufe: 4, klassen: ['M', 'L', 'XL'], nurSegel: true },
    barkasse:    { service: 'barkasse',       abStufe: 6, klassen: ['M', 'L', 'XL'] },   // P31: Hafenrundfahrt im Seehafen
    bummeln:     { service: 'laeden',         abStufe: 7, klassen: ['M', 'L', 'XL'] },   // P70: Läden an der Promenade
    insel:       { service: 'faehre',         abStufe: 8, klassen: ['M', 'L', 'XL'] },   // P71: mit der Fähre zur Insel
    werftblick:  { service: 'werft',          abStufe: 9, klassen: ['M', 'L', 'XL'] },   // P72: die großen Schiffe im Dock ansehen
  },
};
