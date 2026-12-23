// ECONOMY.wuensche: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

export default {
  //      ab Stufe, welche Klassen ihn haben können, Bauwerk, das ihn erfüllt
  // durch 'platz': der Liegeplatz erfüllt ihn (eigenschaft: power = Strom, water = Wasserhahn am Steg).
  // abNaechte: nur Gäste, die mindestens so viele Nächte bleiben, haben diesen Wunsch.
  // Welche Bootsart welchen Wunsch haben kann, steht zusätzlich in data/boats (wishes).
  wc:     { abStufe: 1, klassen: ['S', 'M', 'L', 'XL'], durch: 'wc' },
  dusche: { abStufe: 2, klassen: ['S', 'M', 'L', 'XL'], durch: 'dusche' },
  essen:  { abStufe: 2, klassen: ['S', 'M', 'L', 'XL'], durch: 'essen' },
  // Neue Wünsche (P31, docs/gaestewuensche.md): je Ausbaustufe mindestens einer
  wasser: { abStufe: 2, klassen: ['M', 'L', 'XL'], durch: 'platz', eigenschaft: 'water' },   // Wasserhahn am Steg (nachruesten.wasser)
  strom:  { abStufe: 3, klassen: ['M', 'L', 'XL'], durch: 'platz', eigenschaft: 'power' },   // Platz mit Strom
  wlan:   { abStufe: 3, klassen: ['M', 'L', 'XL'], durch: 'wlan' },
  diesel: { abStufe: 4, klassen: ['S', 'M', 'L', 'XL'], durch: 'diesel', nurMotor: true },
  waesche: { abStufe: 4, klassen: ['M', 'L', 'XL'], durch: 'waesche', abNaechte: 3 },
  absaugen: { abStufe: 5, klassen: ['M', 'L', 'XL'], durch: 'absaugen' },
};
