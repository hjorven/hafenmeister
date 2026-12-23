// ECONOMY.baggern: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Logik in web/js/features/baggern.js, Regel in sim.js (syncDredge), Beschreibung in docs/baggern.md.
// Je Steg einmal: seine Gastplätze (Platzarten arten) werden mindestens ziel[Klasse] Meter tief. Ein
// Boot passt, wenn das Wasser 0,3 m tiefer ist als sein Tiefgang (passregel), also nach dem Baggern an
// M-Plätzen bis 1,7 m Tiefgang. kosten = grund + jeMeter[Klasse] für jeden Meter, den ein Gastplatz
// tiefer wird (auf 10 € gerundet). Plätze, die später an diesem Steg dazukommen, sind gleich mit tief.
// Angeboten wird nur, wo danach eine Bootsart der Stufe passt, die es vorher nicht tat.
// niedrigwasser: Starker Wind (ab ab, Sturm zählt als 1) aus diesen Richtungen senkt den Pegel um tiefe[0]
// bis tiefe[1] Meter (je stärker, desto mehr). Dann passt ein Boot nur, wo auch heute 0,3 m unter dem Kiel
// bleiben; wer schon liegt und den Grund berührt, bewertet um anker schlechter. Von abStufe bis bisStufe, nicht im Winter (im Seehafen
// hält die Hafenverwaltung die Tiefe, dort hilft Baggern auch nicht mehr).
export default { abStufe: 2, ziel: { S: 1.2, M: 2.0, L: 2.5 }, arten: ['box', 'stirn', 'finger'], grund: 160, jeMeter: { S: 80, M: 110, L: 150 },
  niedrigwasser: { abStufe: 2, bisStufe: 5, richtungen: ['west', 'suedwest', 'nordwest'], ab: 0.55, tiefe: [0.3, 0.6], anker: 0.3 } };
