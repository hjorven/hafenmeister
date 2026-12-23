// ECONOMY.warten: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Warten vor dem Hafen (Wartebojen). geduld = Sekunden an der Boje, bis ein Boot weiterfährt.
// plaetze = Warteplätze je Stufe; nicht mehr, als die Landschaft Bojen zeichnet
// (render/landschaft/gelaende.js warteplaetze: Stufe 1 drei, Stufe 2 sechs, Stufe 3 und
// Stufe 4 sieben, ab Stufe 5 acht; nie weniger als in der Stufe davor).
// Ohne Hafenbüro fährt ein Boot nach selbstEinfahrenNach Sekunden in eine passende freie Box,
// mit Hafenbüro sofort in die mit den meisten erfüllten Wünschen.
export default {
  geduld: 30,
  plaetze: { 1: 3, 2: 6, 3: 7, 4: 7, 5: 8, 6: 8, 7: 8 },
  selbstEinfahrenNach: 8,   // Sekunden zum Selbstlenken, dann sucht sich das Boot selbst eine freie Box
  andrangImBildFaktor: 2.5, // bei Andrang mit 3D-Ansicht: so viel länger im Revier, bevor das Boot ohne Boje selbst einfährt
  ueberNacht: true,         // wer abends noch wartet, bleibt über Nacht an der Boje (ohne Bewertung)
  anfahrtMax: 35,           // ohne 3D-Ansicht (Tests, Balancing) gilt ein Boot danach als an der Boje
  anfahrtMaxAnsicht: 150,   // mit Ansicht meldet sie die Boje selbst; das hier ist die Notbremse (Seeweg in Marschfahrt: Stufe 6 p90 rund 100 s). Muss unter tagSekunden liegen, sonst greift sie nie: der Morgen setzt die Anfahrt zurück
  ausBoxMax: 20,            // ein abreisendes Boot gibt seine Box spätestens nach so vielen Sekunden frei
  vorschau: 3,              // so viele kommende Boote zeigt die Vorschau
  bojengeld: 0.2,           // Anteil des Grundpreises, den ein Boot für die Nacht an der Boje zahlt
};
