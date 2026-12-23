// ECONOMY.bauwerke: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Jedes Bauwerk hat Stufen. versorgt = so viele Boote bekommen pro Abend den Wunsch erfüllt.
export default {
  wc: { name: 'Toilette', stufen: [
    { name: 'Toilettenhäuschen',     abStufe: 1, kosten: 35,    versorgt: 12 },
    { name: 'WC-Haus',               abStufe: 2, kosten: 200,   versorgt: 40 },
    { name: 'Sanitärgebäude',        abStufe: 3, kosten: 1500,  versorgt: 90 },
    { name: 'Großes Sanitärgebäude', abStufe: 4, kosten: 4700,  versorgt: 200 },
  ] },
  dusche: { name: 'Dusche', stufen: [
    { name: 'Kaltwasserdusche',          abStufe: 2, kosten: 110,  versorgt: 20 },
    { name: 'Duschhaus mit Warmwasser',  abStufe: 2, kosten: 400,  versorgt: 44 },
    { name: 'Großes Duschhaus',          abStufe: 3, kosten: 2200, versorgt: 90 },
    { name: 'Duschhaus mit Sauna',       abStufe: 4, kosten: 6300, versorgt: 200 },
  ] },
  essen: { name: 'Gastronomie', stufen: [
    { name: 'Kiosk',                 abStufe: 2, kosten: 220,   versorgt: 24 },
    { name: 'Imbiss',                abStufe: 3, kosten: 1600,  versorgt: 70 },
    { name: 'Hafenrestaurant',       abStufe: 4, kosten: 5400,  versorgt: 140 },
    { name: 'Restaurant mit Terrasse', abStufe: 5, kosten: 11000, versorgt: 200 },
  ] },
  diesel: { name: 'Tankstelle', stufen: [
    { name: 'Zapfsäule',      abStufe: 4, kosten: 2700, versorgt: 30 },
    { name: 'Bootstankstelle', abStufe: 5, kosten: 6100, versorgt: 80 },
  ] },
  // Neue Wünsche (P31): WLAN, Waschmaschine, Absaugstation für Bordtoiletten
  // versorgt nach dem Bedarf in der Rechnung (tools/balance.mjs, höchstens rund 18 WLAN-, 17 Absaug- und
  // 10 Wäsche-Gäste am Tag): die erste Stufe reicht für den Anfang, die zweite für den vollen Hafen.
  wlan: { name: 'WLAN', stufen: [
    { name: 'WLAN am Hafenbüro',           abStufe: 3, kosten: 400,  versorgt: 12 },
    { name: 'WLAN-Antennen an den Stegen', abStufe: 4, kosten: 1200, versorgt: 40 },
  ] },
  waesche: { name: 'Wäscherei', stufen: [
    { name: 'Waschmaschine und Trockner',  abStufe: 4, kosten: 600,  versorgt: 6 },
    { name: 'Waschsalon',                  abStufe: 5, kosten: 1400, versorgt: 20 },
  ] },
  absaugen: { name: 'Absaugstation', stufen: [
    { name: 'Absaugstation',               abStufe: 5, kosten: 900,  versorgt: 12 },
    { name: 'Zweite Absaugstation',        abStufe: 6, kosten: 1800, versorgt: 30 },
  ] },
  // Strom an den Holzstegen A und B (C, D, Kai haben ihn von Anfang an)
  strom: { name: 'Stromsäulen', stufen: [
    { name: 'Stromsäulen an Steg B', abStufe: 3, kosten: 1100, stege: ['B'] },
  ] },
};
