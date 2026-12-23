// Menschen im Hafen (docs/plan.md, Abschnitt 11a): alle Zahlen an einer Stelle.
// Gehoert dem Thread "Menschen im Hafen herumlaufen lassen". Keine Namen, keine Gesichter.

// Menschen an Bord je Groesse, falls die Schiffsdaten kein crew: [min, max] liefern.
export const CREW_STANDARD = {
  s: [1, 3],
  m: [2, 5],
  l: [2, 8],
  xl: [6, 40],
  xxl: [20, 60],
};

// Darstellung: bis zu so vielen Menschen je Boot laeuft jede Person einzeln. Darueber steht
// eine Figur fuer BUENDEL Menschen (Kreuzfahrtschiff, Marine).
export const EINZELN_BIS = 12;
export const BUENDEL = 5;

// Hoechstzahl Figuren gleichzeitig (eine InstancedMesh), plan.md: etwa 300.
export const MAX_FIGUREN = 300;

// Menschen, die nicht mit Booten kommen (Jorven, 12.11.2026: der Hafen soll belebter sein).
// Je Ausbaustufe (Index = Stufe) im Sommer am Tag. ort = Spaziergaenger aus dem Ort auf Uferweg,
// Promenade und Stegen; strand = Badegaeste auf der Nehrung und am Seeufer.
export const SPAZIERGAENGER = {
  ort:    [0, 10, 14, 18, 24, 28, 28],
  strand: [0, 14, 18, 24, 30, 34, 34],
};
// Faktoren je Jahreszeit (aus game.emit('season', { part })), abends und bei Regen
export const JAHRESZEIT = {
  ort:    { fruehling: 0.85, sommer: 1, herbst: 0.7, winter: 0.3 },
  strand: { fruehling: 0.5, sommer: 1, herbst: 0.4, winter: 0.08 },
};
export const ABENDS = { ort: 0.45, strand: 0.2 };
export const REGEN = 0.4;
// Leute aus dem Ort halten sich bevorzugt bis etwa so weit (Planeinheiten) um die Stege auf.
export const NAEHE = 110;

// Wer wohin am liebsten geht: Faktor auf das Gewicht in ZIELE, fehlt er, gilt 1
// (bei den Badegaesten 0.2: sie bleiben meist am Strand).
export const VORLIEBE = {
  // Angebote an Land: Crews holen morgens Broetchen und sitzen abends am Grill, Badegaeste holen Eis
  // Crews mit Landgang "Bummeln" gehen zu den Läden (P70), Segler in den Segelclub und zum Ausrüster
  crew:   { strand: 0.6, baden: 0.6, baecker: 3, grillplatz: 2.5, eisdiele: 1.5, hafencafe: 1.5, waschhaus: 1.5, bank: 0.6,
    laeden: 2, fischhalle: 1.2, segelclub: 1.5, ausruester: 1.5, segelmacher: 1, hafenbad: 0.6, werft: 0.6 },
  ort:    { waschhaus: 0, strand: 1.2, baden: 0.8, aussicht: 2.5, baecker: 1.5, hafencafe: 2, eisdiele: 2.5, bank: 1.5,
    laeden: 2.5, fischhalle: 2, hafenbad: 1.5, segelclub: 0.5, ausruester: 0.3, segelmacher: 0.2, seenotretter: 1, museumshafen: 2, werft: 1 },
  strand: { strand: 8, baden: 6, strandkoerbe: 4, seebruecke: 3, kiosk: 2, aussicht: 1, eisdiele: 4, waschhaus: 0, bank: 0.5,
    hafenbad: 2, laeden: 0.5, fischhalle: 0.3, segelclub: 0, ausruester: 0, segelmacher: 0, werft: 0 },
};

// Gästewünsche, die Crews an Land zu bestimmten Zielen ziehen (Faktor wie VORLIEBE)
export const WUNSCH_ZIELE = { bummeln: { laeden: 6, fischhalle: 2 } };

// Gehgeschwindigkeit in m/s (Spielzeit), je Person zufaellig im Bereich.
export const TEMPO = [1.0, 1.5];

// Wie lange jemand an einem Ziel bleibt, in Sekunden Spielzeit: [min, max].
// drinnen = Figur verschwindet im Gebaeude, sonst steht oder sitzt sie dort.
export const ZIELE = {
  toilette:     { gewicht: 3, dauer: [6, 14],  drinnen: true },
  dusche:       { gewicht: 3, dauer: [14, 28], drinnen: true },
  sanitaer:     { gewicht: 4, dauer: [12, 26], drinnen: true },
  kiosk:        { gewicht: 5, dauer: [8, 18],  drinnen: false },
  restaurant:   { gewicht: 5, dauer: [30, 70], drinnen: true },
  waschhaus:    { gewicht: 2, dauer: [20, 40], drinnen: true },   // P31: Crews bringen Wäsche
  hafenmeister: { gewicht: 2, dauer: [6, 14],  drinnen: true },
  hafenbuero:   { gewicht: 2, dauer: [8, 16],  drinnen: true },
  speicher:     { gewicht: 3, dauer: [16, 34], drinnen: true },
  strandkoerbe: { gewicht: 4, dauer: [25, 60], drinnen: false },
  seebruecke:   { gewicht: 4, dauer: [10, 24], drinnen: false },
  aussicht:     { gewicht: 3, dauer: [8, 20],  drinnen: false, viele: true },   // Stegkopf, Molenkopf
  strand:       { gewicht: 2, dauer: [30, 90], drinnen: false, sitzen: true, viele: true },   // im Sand sitzen
  baden:        { gewicht: 1, dauer: [20, 60], drinnen: false, nurBadewetter: true, viele: true },
  // Angebote an Land aus den Services (js/data/services.js). zeit = [von, bis] als Anteil des Spieltags
  // (0 Morgen, 0,75 Abendbeginn, 1 Nacht): nur wer in diesem Fenster ankommt, geht hin (people.js
  // schaetzt die Ankunft aus Weg und Tempo, ein Spieltag dauert nur zwei Minuten).
  baecker:        { gewicht: 6, dauer: [6, 14],  drinnen: false, zeit: [0, 0.45] },
  hafencafe:      { gewicht: 5, dauer: [25, 60], drinnen: false, zeit: [0.25, 0.8], sitzen: true },
  eisdiele:       { gewicht: 5, dauer: [8, 20],  drinnen: false, zeit: [0.3, 0.78] },
  fahrradverleih: { gewicht: 3, dauer: [6, 12],  drinnen: false, zeit: [0.12, 0.55] },
  grillplatz:     { gewicht: 6, dauer: [30, 80], drinnen: false, zeit: [0.6, 1.01], sitzen: true },
  raeucherei:     { gewicht: 4, dauer: [8, 18],  drinnen: false, zeit: [0.3, 0.7] },
  // Welle 2 (W2-07, Welle 1 menschen B1): weitere Dienste an Land sind echte Ziele. Läden und Fischhalle zum
  // Bummeln und Einkaufen, Segelclub und Ausrüster für Crews, Seenotretter, Museumshafen und Werft zum Schauen.
  laeden:         { gewicht: 5, dauer: [14, 34], drinnen: true,  zeit: [0.15, 0.8] },
  fischhalle:     { gewicht: 4, dauer: [8, 20],  drinnen: true,  zeit: [0.1, 0.7] },
  hafenbad:       { gewicht: 3, dauer: [30, 70], drinnen: true,  zeit: [0.2, 0.75], nurBadewetter: true },
  segelclub:      { gewicht: 3, dauer: [16, 40], drinnen: false, zeit: [0.1, 0.9], sitzen: true },
  ausruester:     { gewicht: 2, dauer: [10, 24], drinnen: true,  zeit: [0.1, 0.7] },
  segelmacher:    { gewicht: 1, dauer: [8, 18],  drinnen: true,  zeit: [0.1, 0.7] },
  seenotretter:   { gewicht: 2, dauer: [10, 26], drinnen: false, zeit: [0.1, 0.8], viele: true },
  museumshafen:   { gewicht: 3, dauer: [14, 34], drinnen: false, zeit: [0.15, 0.8], viele: true },
  werft:          { gewicht: 1, dauer: [10, 24], drinnen: false, zeit: [0.15, 0.75], viele: true },
  // Bänke am Wasser (P60, features/verschoenern.js): sitzen auf der Sitzfläche (sitzHoehe m) mit Blick aufs Wasser
  bank:           { gewicht: 0.8, dauer: [25, 70], drinnen: false, zeit: [0.08, 0.95], sitzen: true, sitzHoehe: 0.5 },   // je Bank
};

// Services, die als Ziel zaehlen (Art = id des Service)
export const SERVICE_ZIELE = ['baecker', 'hafencafe', 'eisdiele', 'fahrradverleih', 'grillplatz', 'raeucherei',
  'laeden', 'fischhalle', 'hafenbad', 'segelclub', 'ausruester', 'segelmacher', 'seenotretter', 'museumshafen', 'werft'];
// Höchstens so viele stehen zugleich an einem Ziel draußen (Stegkopf, Aussicht); wer dazukommt, sucht sich ein
// anderes Ziel derselben Art oder geht weiter (Welle 1 menschen B2)
export const ZIEL_PLAETZE = { aussicht: 6, seebruecke: 10, strand: 8, standard: 8 };
// Wer an einem Ziel draußen ankommt, stellt sich in diesem Umkreis (Meter) frei hin, mit so viel Abstand
export const VERTEILEN = { min: 0.6, max: 2.2, abstand: 0.75 };

// Wer von seinem Boot kommt: Anteil, der nach einem Ziel erst wieder an Bord geht.
export const ZURUECK_AN_BORD = 0.35;
// Pause an Bord, bevor es wieder an Land geht (Sekunden Spielzeit)
export const AN_BORD_PAUSE = [20, 60];
// Abends bleiben so viele noch an Land (im Restaurant), der Rest geht an Bord.
export const ABENDS_AN_LAND = 0.2;
// Hafenmeister-Rundgang: startet mit dem Abend (Phase 'abend', nicht frueher), holt nur Muenzen,
// die der Spieler liegen liess, geht zuegig (m/s) und bricht morgens ab.
export const RUNDGANG_TEMPO = 2.4;
// Schneller geht er nie (leichter Laufschritt); kurzer Halt je Boot (Sekunden Spielzeit)
export const RUNDGANG_TEMPO_MAX = 8;
export const RUNDGANG_HALT = 1.2;
// Hoechstens so lange wartet ein ablegendes Boot auf seine Leute (Sekunden Spielzeit).
export const WARTEN_MAX = 20;

// Farben: Oberteile, Hosen, Haut. Nordisch bunt, Flat-Stil.
export const FARBEN = {
  oberteil: ['#e0604c', '#2e3f5c', '#f2c14e', '#4f7cac', '#f4f1ea', '#4e9a6b', '#e98a3c', '#9cc3d5', '#b04a3c', '#d9d7d0'],
  hose: ['#2e3f5c', '#4a5059', '#c8b58e', '#3b4a63', '#2b2a2a'],
  haut: ['#f1d2b6', '#e6bc98', '#c99a6b', '#8a5a3c', '#f5dcc8'],
};
