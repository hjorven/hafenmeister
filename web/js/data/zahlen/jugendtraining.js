// ECONOMY.jugendtraining: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Mit Segelclub und Slipanlage segeln an festen Tagen Optimisten (ab der Segelschule auch Jollen) als
// Gruppe aus dem Hafen, trainieren draußen und kommen zurück. Das Trainerboot braucht für den Tag eine
// Box, die der Spieler vergibt. Logik features/jugendtraining.js, Beschreibung docs/jugendtraining.md.
export default {
  braucht: { segelclub: 1, slip: 1 },   // gebaute Stufe je Service
  alle: 4,             // jeden 4. Saisontag ...
  ersterTag: 3,        // ... ab dem 3. (Saisontag 3, 7, 11, 15, 19, 23, 27)
  beginn: 0.25,        // Tagesanteil: die Gruppe geht am Slip ins Wasser (das Bild holt sie bis 0,82 zurück)
  dauer: 0.4,          // so lange ist sie draußen, wenn niemand zusieht (Regeln ohne Bild)
  notfall: 0.65,       // mit Bild: so lange nach dem Beginn zählt sie spätestens als zurück (falls das Bild hängt)
  // Trainerboot: Festrumpf-Schlauchboot (data/boats/s.js S3-3)
  trainerboot: { modell: 'S3-3', laenge: 4.8, breite: 2.0, tiefgang: 0.4 },
  ruf: 0.2,            // Anker für jeden Gast, der beim Zurückkommen im Hafen liegt
  // je Ausbau des Segelclubs: Gruppe und was der Verein für die Box zahlt (am Tag des Trainings)
  gruppe: [
    { optis: 5, jollen: 0, beitrag: 15, eltern: 4 },   // Segelclub
    { optis: 6, jollen: 2, beitrag: 25, eltern: 6 },   // Segelschule
    { optis: 8, jollen: 3, beitrag: 40, eltern: 8 },   // Regattaverein
  ],
};
