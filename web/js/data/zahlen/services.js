// ECONOMY.services: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Format abgestimmt mit dem Services-Thread (web/js/data/services.js hat Startwerte, was
// hier steht, überschreibt sie). services[id] = { abStufe, stufen: [ { name, kosten,
// abStufe?, wirkung } ] }. Felder in wirkung (alle optional):
//   proTag                 € pro Saisontag
//   winter: { proTag }     € pro Wintertag
//   gaeste: { S, M, ... }  Faktor auf die Ankünfte dieser Klasse
//   kunden: { anteil, preis }  Anteil der Gastboote, die abends zusätzlich preis € zahlen
//   hafengeld: { segel }   Faktor auf das Hafengeld von Segelbooten
//   besuch: { alleTage, ersterNach, dauer, einnahme, gaeste, ruf }  wiederkehrender Besuch
//                          (gaeste = Tagesgäste, ruf = Anzahl 5-Anker-Bewertungen)
//   sturmschutz, regatta, hafenfest   schaltet frei bzw. wirkt bei Ereignissen
// Kein Service hat laufende Kosten (plan.md, Leitlinien: keine laufenden Kosten), unterhalt
// ist deshalb immer 0.
// Services und Sonderanlagen: alle Zahlen hier, Namen, Texte und Lage in data/services.js.
// Je Service: abStufe (ab welcher Hafenstufe baubar) und die Ausbaustufen in Reihenfolge, je Stufe
// kosten, optional abStufe, ruf (Mindestruf), braucht ([{ id, stufe }]) und wirkung (Felder siehe
// data/services.js). sturmschutz ist ein Anteil 0 bis 1.
export default {
  bootsverleih: { abStufe: 1, stufen: [   // Bootsverleih
    // Ruderboote am Strand
    { kosten: 70, wirkung: { proTag: 8, wetter: { regen: 0.3, sturm: 0 } } },
    // Tretboote und Kanus
    { kosten: 400, abStufe: 2, wirkung: { proTag: 25, wetter: { regen: 0.3, sturm: 0 }, ruf: 0.03 } },
    // SUP- und Jollenverleih
    { kosten: 1200, abStufe: 3, wirkung: { proTag: 95, wetter: { regen: 0.25, sturm: 0 }, ruf: 0.06, gaeste: { S: 1.05 } } },
  ] },
  slip: { abStufe: 2, stufen: [   // Slipanlage
    // Slipanlage
    // P23: Trailerboote kommen über Land, gehen am Slip ins Wasser, kein Liegeplatz (Slipgebühr je Boot)
    { kosten: 320, wirkung: { trailer: { anzahl: 4, preis: 8, wetter: { regen: 0.4, sturm: 0 } } } },
    // Slip mit Trailerparkplatz
    { kosten: 720, abStufe: 3, wirkung: { trailer: { anzahl: 7, preis: 12, wetter: { regen: 0.4, sturm: 0 } } } },
  ] },
  raeucherei: { abStufe: 2, stufen: [   // Räucherei
    // Räucherkate
    // P23: verdient an den Crews im Hafen, abends kommen Leute aus dem Ort dazu
    { kosten: 540, wirkung: { kunden: { anteil: 0.25, preis: 5 }, abendgaeste: { anzahl: 4, preis: 4, wetter: { regen: 0.5, sturm: 0 } }, ruf: 0.05 } },
    // Räucherei mit Fischladen
    { kosten: 3600, abStufe: 4, wirkung: { kunden: { anteil: 0.3, preis: 6 }, abendgaeste: { anzahl: 10, preis: 5, wetter: { regen: 0.5, sturm: 0 } }, tagesgaeste: 12, ruf: 0.08 } },
  ] },
  fischhalle: { abStufe: 5, stufen: [   // Fischhalle
    // Fischhalle
    { kosten: 6100, braucht: [{ id: 'raeucherei', stufe: 1 }], wirkung: { proTag: 60, kunden: { anteil: 0.3, preis: 5 }, tagesgaeste: 20, ruf: 0.08, besucherFuerVersorgung: 40 } },
    // Fischhalle mit Fischmarkt
    { kosten: 7200, wirkung: { proTag: 260, kunden: { anteil: 0.4, preis: 6 }, tagesgaeste: 25, ruf: 0.12, besucherFuerVersorgung: 90 } },
  ] },
  baecker: { abStufe: 1, stufen: [   // Bäcker
    // Brötchenservice
    { kosten: 35, wirkung: { kunden: { anteil: 0.3, preis: 3 }, ruf: 0.03 } },
    // Hafenbäcker
    { kosten: 1400, abStufe: 3, wirkung: { kunden: { anteil: 0.6, preis: 4 }, tagesgaeste: 6, ruf: 0.06 } },
  ] },
  hafencafe: { abStufe: 2, stufen: [   // Hafencafé
    // Hafencafé
    // P23 F5: nur noch nach Auslastung (Crews im Hafen), bei Regen sitzen die Leute drinnen
    { kosten: 360, wirkung: { kunden: { anteil: 0.5, preis: 5, wetter: { regen: 0.7, sturm: 0.4 } }, tagesgaeste: 12, ruf: 0.03 } },
    // Café mit Terrasse
    { kosten: 2200, abStufe: 3, wirkung: { kunden: { anteil: 0.75, preis: 5, wetter: { regen: 0.6, sturm: 0.3 } }, tagesgaeste: 15, ruf: 0.06 } },
  ] },
  grillplatz: { abStufe: 2, stufen: [   // Grillplatz
    // Grillplatz
    { kosten: 180, wirkung: { ruf: 0.05 } },
  ] },
  fahrradverleih: { abStufe: 3, stufen: [   // Fahrradverleih
    // Fahrradverleih
    // P23: Crews leihen Räder; manche hängen für eine Radtour eine Nacht an (dienst)
    { kosten: 900, wirkung: { kunden: { anteil: 0.12, preis: 8, wetter: { regen: 0.3, sturm: 0 } }, dienst: { anteil: 0.18, nur: { klasse: ['S', 'M', 'L'], naechteMax: 2 }, naechte: 1, preis: 30, wetter: { regen: 0.3, sturm: 0 } }, tagesgaeste: 8 } },
  ] },
  eisdiele: { abStufe: 4, stufen: [   // Eisdiele
    // Eisdiele
    // P23: steht auf dem Platz des Cafés (Entweder-oder), stark bei Sonne, kleine Familienboote kommen gern
    { kosten: 2200, wirkung: { kunden: { anteil: 1.1, preis: 3.5, wetter: { regen: 0.2, sturm: 0 } }, tagesgaeste: 20, gaeste: { S: 1.1 }, ruf: 0.03 } },
  ] },
  segelclub: { abStufe: 3, stufen: [   // Segelclub
    // Segelclub
    // jugend: Boote der Jugendgruppe (P39, gleich optis + jollen in ECONOMY.jugendtraining.gruppe), braucht die Slipanlage
    { kosten: 2200, wirkung: { proTag: 20, ruf: 0.08, gaeste: { S: 1.2 }, freischalten: ['regatta'], jugend: 5 } },
    // Segelschule
    { kosten: 6500, abStufe: 4, wirkung: { proTag: 120, wetter: { regen: 0.6, sturm: 0 }, ruf: 0.12, gaeste: { S: 1.3, M: 1.05 }, freischalten: ['regatta'], jugend: 8 } },
    // Regattaverein
    { kosten: 6800, abStufe: 4, ruf: 3.8, wirkung: { proTag: 150, wetter: { regen: 0.6, sturm: 0 }, ruf: 0.16, gaeste: { S: 1.15, M: 1.1, L: 1.05 }, freischalten: ['regatta'], regatta: 1.3, jugend: 11 } },
  ] },
  mastenkran: { abStufe: 3, stufen: [   // Mastenkran
    // Mastenkran
    // P23: Segler lassen den Mast legen und bleiben dafür eine Nacht länger (dienst)
    { kosten: 1800, wirkung: { dienst: { anteil: 0.3, nur: { antrieb: 'segel', klasse: ['M', 'L'] }, naechte: 1, preis: 45 }, gaeste: { M: 1.2 },
      // P20 H5: an den Krantagen (erster und letzter Saisontag) stellt bzw. legt jeder segelnde Dauerlieger den Mast
      dauerlieger: { krantage: true, preis: 45, nur: { antrieb: 'segel' } } } },
  ] },
  ausruester: { abStufe: 3, stufen: [   // Bootsausrüster
    // Bootsausrüster
    { kosten: 2000, wirkung: { kunden: { anteil: 0.25, preis: 8 } } },
    // Yachtausrüster mit Motorenwerkstatt
    { kosten: 4000, abStufe: 4, wirkung: { kunden: { anteil: 0.25, preis: 24 }, synergie: [{ id: 'travellift', faktor: 1.15 }], ruf: 0.04 } },
  ] },
  travellift: { abStufe: 4, stufen: [   // Travellift und Werft
    // Bootsschuppen mit Werkstatt
    // P23: Boote mit Schaden kommen zur Reparatur und bleiben, bis sie fertig sind (dienst)
    { kosten: 5600, braucht: [{ id: 'mastenkran', stufe: 1 }], wirkung: { dienst: { anteil: 0.12, nur: { klasse: ['M', 'L', 'XL'] }, naechte: 1, preis: 220 }, winter: { proTag: 400 }, proTag: 40,
      // P20 H5: Dauerlieger lassen ihr Boot hier aus dem Wasser holen (letzter Saisontag) und einsetzen (erster)
      dauerlieger: { krantage: true, preis: 60 } } },
    // Travellift
    { kosten: 6300, wirkung: { dienst: { anteil: 0.15, nur: { klasse: ['M', 'L', 'XL'] }, naechte: 1, preis: 300 }, gaeste: { L: 1.1 }, winter: { proTag: 600 }, dauerlieger: { krantage: true, preis: 60 } } },
    // Werfthalle mit Slipwagen
    // Werfthalle oder Winterlagerhalle (Entweder-oder, data/services.js WAHLPLAETZE)
    { kosten: 11500, ruf: 3.8, wirkung: { dienst: { anteil: 0.2, nur: { klasse: ['M', 'L', 'XL'] }, naechte: 2, preis: 450 }, gaeste: { L: 1.12 }, ruf: 0.08, winter: { proTag: 1100 }, dauerlieger: { krantage: true, preis: 70 } } },
  ] },
  winterlager: { abStufe: 4, stufen: [   // Winterlager
    // Freilager mit Böcken
    { kosten: 4500, braucht: [{ id: 'travellift', stufe: 2 }], wirkung: { winter: { proTag: 900 },
      // P20 H5: je Dauerlieger im eigenen Winterlager und Wintertag
      dauerlieger: { winter: 50 } } },
    // Winterlagerhalle
    { kosten: 12000, abStufe: 5, wirkung: { winter: { proTag: 2200 }, ruf: 0.06, gaeste: { L: 1.05 }, dauerlieger: { winter: 80 } } },
  ] },
  segelmacher: { abStufe: 4, stufen: [   // Segelmacher
    // Segelmacherei
    { kosten: 3400, braucht: [{ id: 'segelclub', stufe: 1 }], wirkung: { kunden: { anteil: 0.07, preis: 90, nur: { antrieb: 'segel' } }, hafengeld: { segel: 1.15 }, synergie: [{ id: 'mastenkran', faktor: 1.2 }],
      // P20 H5: segelnde Dauerlieger bringen regelmäßig Segel (Anteil je Tag und Dauerlieger im Hafen)
      dauerlieger: { anteil: 0.1, preis: 90, nur: { antrieb: 'segel' } } } },
    // Segelloft
    { kosten: 5000, abStufe: 5, wirkung: { kunden: { anteil: 0.1, preis: 120, nur: { antrieb: 'segel' } }, hafengeld: { segel: 1.2 }, synergie: [{ id: 'mastenkran', faktor: 1.2 }, { id: 'segelclub', faktor: 1.1 }], ruf: 0.05,
      dauerlieger: { anteil: 0.12, preis: 120, nur: { antrieb: 'segel' } } } },
  ] },
  seenotretter: { abStufe: 4, stufen: [   // Seenotretter-Station
    // Seenotrettungsboot
    { kosten: 3600, wirkung: { sturmschutz: 0.5, ruf: 0.15 } },
    // Seenotrettungskreuzer
    { kosten: 9000, abStufe: 6, wirkung: { sturmschutz: 0.8, ruf: 0.25, freischalten: ['seenotkreuzer'], besuch: { art: 'tag-der-seenotretter', alleTage: 15, ersterNach: 3, dauer: 1, einnahme: 900, gaeste: 600, ruf: 0.02 } } },
  ] },
  fahrgastanleger: { abStufe: 5, stufen: [   // Fahrgastanleger
    // Fahrgastanleger
    { kosten: 9400, wirkung: { freischalten: ['fahrgastschiff'], wetter: { regen: 0.6, sturm: 0 }, besuch: { art: 'ausflugsfahrt', alleTage: 1, ersterNach: 1, dauer: 1, einnahme: 160, gaeste: 60 }, proTag: 150 } },
    // Ausflugsflotte
    { kosten: 11500, ruf: 4, wirkung: { freischalten: ['fahrgastschiff'], wetter: { regen: 0.6, sturm: 0 }, ruf: 0.05, besuch: { art: 'ausflugsfahrt', alleTage: 1, ersterNach: 1, dauer: 1, einnahme: 360, gaeste: 140 } } },
  ] },
  museumshafen: { abStufe: 5, stufen: [   // Museumshafen
    // Museumshafen
    { kosten: 9900, ruf: 4, wirkung: { proTag: 80, freischalten: ['traditionssegler'], ruf: 0.12, gaeste: { XL: 1.5 } } },
    // Museumshafen mit Speicher
    { kosten: 13500, ruf: 4.2, wirkung: { proTag: 160, freischalten: ['traditionssegler'], ruf: 0.18, gaeste: { XL: 1.5 }, hafenfest: 1.5 } },
    // Windjammertreffen (Stufe 6). Stufen addieren sich nicht: proTag 160 aus Stufe 2 plus 120 für das Treffen
    { kosten: 15500, abStufe: 6, wirkung: { proTag: 280, freischalten: ['traditionssegler'], ruf: 0.18, gaeste: { XL: 1.6 }, hafenfest: 1.5, besuch: { art: 'windjammer', alleTage: 6, ersterNach: 2, dauer: 2, einnahme: 5000, gaeste: 1800, ruf: 0.03 } } },
  ] },
  barkasse: { abStufe: 6, stufen: [   // Barkasse
    // Barkasse
    { kosten: 4000, braucht: [{ id: 'fahrgastanleger', stufe: 1 }], wirkung: { proTag: 220, wetter: { regen: 0.5, sturm: 0 }, ruf: 0.03 } },
  ] },
  // P70, Stufe 7: Läden an der Hafenpromenade Ost. Verdienen an den Crews im Hafen (kunden) und an den
  // Tagesgästen großer Schiffe; Gäste mit dem Wunsch "Bummeln" wollen sie haben.
  laeden: { abStufe: 7, stufen: [   // Läden an der Promenade
    // Ladenzeile
    { kosten: 14000, wirkung: { kunden: { anteil: 0.45, preis: 20, wetter: { regen: 0.7, sturm: 0.3 } }, tagesgaeste: 30, ruf: 0.05 } },   // W2-25: bezahlt sich in rund 18 Tagen
    // Ladenzeile mit Markthalle
    { kosten: 20000, ruf: 4.4, wirkung: { kunden: { anteil: 0.75, preis: 28, wetter: { regen: 0.85, sturm: 0.4 } }, tagesgaeste: 60, ruf: 0.1, synergie: [{ id: 'fischhalle', faktor: 1.1 }] } },   // W2-25: rund 20 Tage
  ] },
  // P93, Stufe 7: Hafenbad statt Markthalle (Wahlplatz 'promenadenplatz', data/services.js WAHLPLAETZE). Gleicher
  // Preis wie die Markthalle; verdient an Sonnentagen mehr, bei Regen fast nichts; mehr Ruf und mehr kleine
  // Familienboote statt Tagesgästen in den Läden. Wechsel nur im Winter für die Hälfte (umbauAnteil).
  hafenbad: { abStufe: 7, stufen: [   // Hafenbad
    // Hafenbad
    { kosten: 20000, ruf: 4.4, wirkung: { proTag: 1100, wetter: { regen: 0.2, sturm: 0 }, ruf: 0.15, gaeste: { S: 1.1, M: 1.05 }, hafenfest: 1.2 } },   // W2-25: wie die Markthalle
  ] },
  // P71, Stufe 8: Fährhafen. Stufe 1 (Inselfähre) kommt kostenlos mit dem Ausbau Fähranleger (geschenkt), die
  // weiteren sind die Ausbauten der Stufe 8 (zusammen rund 4,5 Tage Einnahmen). besuch.fahrten: Abfahrten am
  // Tag; einnahme und gaeste gelten je Abfahrt (Fahrgeldanteil, Liegegeld der Reederei, Fahrgäste in den Ort).
  // Bei Sturm fällt die Fähre aus (kein Geld, keine Fahrgäste), bei Regen fahren weniger mit.
  faehre: { abStufe: 8, geschenkt: true, stufen: [   // Fährhafen
    // Inselfähre
    { kosten: 0, wirkung: { wetter: { regen: 0.8, sturm: 0 }, besuch: { art: 'faehre', alleTage: 1, ersterNach: 0, dauer: 1, fahrten: 2, einnahme: 650, gaeste: 150 } } },
    // Fährterminal mit Wartehalle
    { kosten: 30000, wirkung: { wetter: { regen: 0.85, sturm: 0 }, ruf: 0.05, besuch: { art: 'faehre', alleTage: 1, ersterNach: 0, dauer: 1, fahrten: 2, einnahme: 850, gaeste: 190 } } },
    // Sommerfahrplan
    { kosten: 40000, ruf: 4.6, wirkung: { wetter: { regen: 0.85, sturm: 0 }, ruf: 0.05, besuch: { art: 'faehre', alleTage: 1, ersterNach: 0, dauer: 1, fahrten: 3, einnahme: 850, gaeste: 190 } } },
    // Autodeck mit Vorstau
    { kosten: 45000, wirkung: { wetter: { regen: 0.85, sturm: 0 }, ruf: 0.1, besuch: { art: 'faehre', alleTage: 1, ersterNach: 0, dauer: 1, fahrten: 3, einnahme: 1200, gaeste: 220 } } },
  ] },
  // P93, Stufe 8: Ausflugsfahrten statt Autodeck (Wahlplatz 'faehrplatz'). Die Inselfähre fährt nachmittags eine
  // vierte Tour (besuch.art 'faehre', zählt als Abfahrt für das Ziel der Stufe 8). Mehr Tagesgäste in den Ort als
  // das Autodeck, aber wetterabhängig (Regen 0,6). Braucht den Sommerfahrplan (drei Abfahrten).
  ausflugsfahrten: { abStufe: 8, stufen: [   // Ausflugsfahrten
    // Ausflugsfahrten
    { kosten: 45000, braucht: [{ id: 'faehre', stufe: 3 }], wirkung: { wetter: { regen: 0.6, sturm: 0 }, ruf: 0.12, besuch: { art: 'faehre', alleTage: 1, ersterNach: 0, dauer: 1, fahrten: 1, einnahme: 1300, gaeste: 320 } } },
  ] },
  // P72, Stufe 9: Werft mit Schiffslift. Stufe 1 (Schiffslift) kommt kostenlos mit dem Ausbau Werftgelände
  // (geschenkt), die weiteren sind die Ausbauten der Stufe 9 (zusammen rund 4,5 Tage Einnahmen). besuch: ein
  // Traditionssegler oder eine Großyacht läuft ein, der Lift hebt sie aus dem Wasser, nach dauer Tagen läuft sie
  // frisch überholt wieder aus; einnahme je Überholung. winter.proTag: große Schiffe im Winterlager der Werft.
  // Bei Sturm kommt niemand (rules.js: Besuch einen Tag später).
  werft: { abStufe: 9, geschenkt: true, stufen: [   // Werft
    // Schiffslift
    { kosten: 0, wirkung: { ruf: 0.05, gaeste: { XL: 1.1 }, winter: { proTag: 6000 }, besuch: { art: 'ueberholung', alleTage: 4, ersterNach: 1, dauer: 3, einnahme: 6000 } } },
    // Großes Winterlager
    { kosten: 35000, wirkung: { ruf: 0.08, gaeste: { XL: 1.15 }, winter: { proTag: 16000 }, besuch: { art: 'ueberholung', alleTage: 4, ersterNach: 1, dauer: 3, einnahme: 6500 } } },
    // Lackier- und Takelhalle
    { kosten: 45000, ruf: 4.6, wirkung: { ruf: 0.12, gaeste: { XL: 1.15 }, winter: { proTag: 16000 }, besuch: { art: 'ueberholung', alleTage: 3, ersterNach: 1, dauer: 2, einnahme: 8500, ruf: 0.02 } } },
    // Refit für Großyachten
    { kosten: 55000, ruf: 4.7, wirkung: { ruf: 0.16, gaeste: { XL: 1.25 }, winter: { proTag: 20000 }, besuch: { art: 'ueberholung', alleTage: 3, ersterNach: 1, dauer: 2, einnahme: 12000, ruf: 0.03 } } },
  ] },
  // P93, Stufe 9: Traditionswerft statt Refit für Großyachten (Wahlplatz 'liftplatz'). Der Lift hebt dann nur
  // Traditionssegler (Überholungen wie Werft Stufe 3), dafür Ruf, Zuschauer (Tagesgeschäft) und schönere Hafenfeste.
  traditionswerft: { abStufe: 9, stufen: [   // Traditionswerft
    // Traditionswerft
    { kosten: 55000, ruf: 4.7, braucht: [{ id: 'werft', stufe: 3 }], wirkung: { proTag: 1100, ruf: 0.2, gaeste: { XL: 1.1 }, hafenfest: 1.3 } },
  ] },
  kreuzfahrtterminal: { abStufe: 6, stufen: [   // Kreuzfahrtterminal
    // Kreuzfahrtpier
    { kosten: 27000, ruf: 4, braucht: [{ id: 'fahrgastanleger', stufe: 1 }], wirkung: { freischalten: ['kreuzfahrtschiff'], besuch: { art: 'kreuzfahrt', alleTage: 4, ersterNach: 2, dauer: 1, einnahme: 6500, gaeste: 1500 } } },
    // Kreuzfahrtterminal
    { kosten: 54000, ruf: 4.5, wirkung: { freischalten: ['kreuzfahrtschiff'], ruf: 0.1, besuch: { art: 'kreuzfahrt', alleTage: 2, ersterNach: 1, dauer: 1, einnahme: 9500, gaeste: 2600 } } },
  ] },
  marineanleger: { abStufe: 6, stufen: [   // Marineanleger
    // Marineanleger
    { kosten: 22500, ruf: 4, braucht: [{ id: 'seenotretter', stufe: 1 }], wirkung: { freischalten: ['marine'], sturmschutz: 0.1, besuch: { art: 'flottenbesuch', alleTage: 5, ersterNach: 2, dauer: 2, einnahme: 3600, gaeste: 500, ruf: 0.02 } } },
    // Marinestützpunkt
    { kosten: 45000, ruf: 4.6, wirkung: { proTag: 450, freischalten: ['marine'], sturmschutz: 0.2, ruf: 0.08, besuch: { art: 'flottenbesuch', alleTage: 3, ersterNach: 2, dauer: 2, einnahme: 4200, gaeste: 2200, ruf: 0.03 } } },
  ] },
};
