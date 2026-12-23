// ECONOMY.tagesziele: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Tagesziele (features/tagesziele.js, docs/neue-features.md Abschnitt 6). Morgens drei Karten
// (leicht, mittel, schwer), der Spieler nimmt eine; es zählen nur eigene Handlungen.
// geld: Belohnung eines leichten Ziels je Ausbaustufe (0 = Strand, W2-26: 4/8/14 € statt der Beträge von Stufe 1). schwere: soll = Grundmenge mal Faktor,
// geld = geld[stufe] mal Faktor. ziele: Grundmenge (basis oder basisAnteil der Boote, die der
// Spieler heute selbst einweist), Obergrenze maxAnteil dieser Boote, angeboten ab abBooten am Tag.
// kassieren: Anteil des Liegegelds, das der Spieler heute selbst einstreichen kann (mit allen Nächten).
// woche (Zielbrett, P92): Stern der Woche auf dem Platz "Heute": sterne erfüllte Tagesziele in tage
// Saisontagen (Winter zählt nicht), Belohnung geld mal geld[stufe] plus Deko. gutschein.hoechstens mal geld[stufe].
export default {
  geld: { 0: 4, 1: 10, 2: 25, 3: 50, 4: 80, 5: 150, 6: 220, 7: 300, 8: 380, 9: 480 },   // W2-25: ab Stufe 5 mitgewachsen
  schwere: {
    leicht: { soll: 1, geld: 1 },
    mittel: { soll: 1.6, geld: 2 },
    schwer: { soll: 2.4, geld: 3.5 },
  },
  ziele: {
    einweisen:   { basisAnteil: 0.35, min: 2, maxAnteil: 0.85, abBooten: 1.5 },
    passgenau:   { basis: 1.3, maxAnteil: 0.5, abBooten: 2, spielraum: 1.2 },   // Box höchstens 20 % länger
    wunsch:      { basis: 1.4, maxAnteil: 0.5, abBooten: 1.5 },
    seglerStrom: { basis: 1.6, maxAnteil: 0.4, abBooten: 3 },
    rundum:      { abBooten: 2, mindestWuensche: 2 },
    letzter:     { bisPlaetze: 12 },
    leinen:      { basis: 2, min: 1, maxAnteil: 0.5, abBooten: 2 },   // W2-26: Leinen annehmen, zählt auch mit voller Büro-Automatik
    umlegen:     { abBooten: 3 },                                     // W2-26: ein Boot passgenau umlegen, nur wenn das Büro einweist
    kassieren:   { anteil: 0.3, maxAnteil: 0.8, verlaufTage: 3, ohneVerlauf: 0.5, untergrenze: 0.25 },   // Geld nach den echten Liegegeld-Einnahmen der letzten Tage
  },
  grossAb: { 3: 'L', 5: 'XL' },                 // "ein großes Schiff einweisen": Klasse ab Stufe
  halberAnker: 0.5,                             // so viel besser bewerten alle Gäste, die gerade liegen
  gutschein: { prozent: 10, hoechstens: 15 },
  woche: { tage: 7, sterne: 5, geld: 12 },     // fünf Tagesziele in sieben Saisontagen: zwei Tage Luft
  abTag: 3,                                     // P95 (V02): in Stufe 1 die ersten Karten erst an Tag 3, vorher nur Hafen und Boote
};
