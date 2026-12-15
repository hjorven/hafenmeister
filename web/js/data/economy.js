// Hafenmeister: alle Spielzahlen (Wirtschaft, Fortschritt, Bauwerke, Services, Ereignisse).
//
// Reines Datenmodul ohne Logik. web/js/sim.js und die Services lesen nur von hier, damit
// das Balancing an einer Stelle passiert. Gehört dem Balancing-Thread, siehe
// docs/balancing.md. Prüfen und durchspielen:
//   node tools/balance.mjs --pruefen
//   node tools/balance.mjs
//
// Einheiten: Geld in Euro, Zeit in Spieltagen (1 Spieltag = 120 s bei 1x), Ruf in Ankern 1..5.
// Platz-ids stammen aus web/js/data/harbor.js (erzeugt, nicht von Hand ändern).

export const ECONOMY = {
  format: 1,

  // ---------------------------------------------------------------- Zeit
  zeit: {
    tagSekunden: 270,       // Tag, Boote laufen ein (etwa 4,5 min, docs/bootsgeschichten.md)
    abendSekunden: 30,      // Abend, Kassieren
    saisonTage: 16,         // danach Winter
    winterTage: 2,          // keine Gäste
    // Saisontage je Jahreszeit [von, bis]
    jahreszeiten: { fruehling: [1, 4], sommer: [5, 12], herbst: [13, 16] },
    // Jahreszeiten spürbar (P20, G5): Ankünfte und Bootsmischung je Jahreszeit, wie Modifikatoren
    // (arrivalFactor mal, sizeFactor/kindFactor je Größe oder Bootsart mal). Im Mittel über die Saison
    // etwa 1, damit der Aufstieg gleich lang bleibt. wind: Zuschlag auf das Alltagswetter (0 bis 1).
    // Frühling ruhig (wenige Boote, kaum Jollen), Sommer Hochsaison (volle Stege, viele kleine Boote),
    // Herbst Wind und die letzten Fahrtensegler (mehr Segelyachten, weniger Jollen und kleine Boote).
    jahreszeitWirkung: {
      fruehling: { arrivalFactor: 0.8, kindFactor: { jolle: 0.6 }, wind: 0.15 },
      sommer:    { arrivalFactor: 1.2, sizeFactor: { S: 1.25 }, wind: 0 },
      herbst:    { arrivalFactor: 0.9, sizeFactor: { S: 0.8 }, kindFactor: { segelyacht: 1.5, jolle: 0.5 }, wind: 0.3 },
    },
    erstesBootNach: 3,      // Sekunden: am ersten Tag eines neuen Spiels kommt gleich ein Boot
    // Tagesrhythmus wie im echten Hafen, als Anteile des Tages (0 = Morgen, 1 = Abend):
    // vormittags legen die Gäste ab, neue kommen den ganzen Tag, die meisten am Nachmittag.
    // Keine Wellen und kein Fließband: zwischen zwei Ankünften liegen zufällig ankunftAbstand bis
    // ankunftAbstandMax Sekunden, kurze häufiger als lange, über das ganze Fenster verteilt. Es kommen
    // nie mehr Boote, als mit ankunftDichte im Mittel ins Fenster passen (81 s / 4 s = 20), auch nicht
    // an Regattatagen.
    ankunftVon: 0.05,      // etwa 7:15, damit nach dem ersten Boot kein Loch entsteht
    ankunftAbstand: 3,      // Sekunden Mindestabstand zwischen zwei Ankünften (kleiner, wenn der Tag sonst nicht reicht)
    ankunftAbstandMax: 12,  // Sekunden, längster gewürfelter Abstand (bei wenigen Booten wird gestreckt; 12 für den 270-s-Tag)
    ankunftDichte: 4,       // Sekunden je Boot im Mittel an den vollsten Tagen
    ankunftBis: 0.95,       // etwa 19:30
    abreiseVon: 0.07,       // etwa 7:30
    abreiseBis: 0.3,        // etwa 11:00
  },

  // Warten vor dem Hafen (Wartebojen). geduld = Sekunden an der Boje, bis ein Boot weiterfährt.
  // plaetze = Warteplätze je Stufe; nicht mehr, als die Landschaft Bojen zeichnet
  // (render/landschaft/gelaende.js warteplaetze: Stufe 1 drei, Stufe 2 sechs, Stufe 3 fünf,
  // Stufe 4 sieben, ab Stufe 5 acht).
  // Ohne Hafenbüro fährt ein Boot nach selbstEinfahrenNach Sekunden in eine passende freie Box,
  // mit Hafenbüro sofort in die mit den meisten erfüllten Wünschen.
  warten: {
    geduld: 30,
    plaetze: { 1: 3, 2: 6, 3: 5, 4: 7, 5: 8, 6: 8, 7: 8 },
    selbstEinfahrenNach: 8,   // Sekunden zum Selbstlenken, dann sucht sich das Boot selbst eine freie Box
    andrangImBildFaktor: 2.5, // bei Andrang mit 3D-Ansicht: so viel länger im Revier, bevor das Boot ohne Boje selbst einfährt
    ueberNacht: true,         // wer abends noch wartet, bleibt über Nacht an der Boje (ohne Bewertung)
    anfahrtMax: 35,           // ohne 3D-Ansicht (Tests, Balancing) gilt ein Boot danach als an der Boje
    anfahrtMaxAnsicht: 150,   // mit Ansicht meldet sie die Boje selbst; das hier ist die Notbremse (Seeweg in Marschfahrt: Stufe 6 p90 rund 100 s). Muss unter tagSekunden liegen, sonst greift sie nie: der Morgen setzt die Anfahrt zurück
    ausBoxMax: 20,            // ein abreisendes Boot gibt seine Box spätestens nach so vielen Sekunden frei
    vorschau: 3,              // so viele kommende Boote zeigt die Vorschau
    bojengeld: 0.2,           // Anteil des Grundpreises, den ein Boot für die Nacht an der Boje zahlt
  },

  // Passgenau zuweisen (Review A6): Box höchstens ein Fünftel größer als die kleinste Box, an die
  // das Boot passt, bringt einen Viertelanker mehr. Gilt nur, wenn es verschieden große Boxen gibt.
  passgenau: { hoechstensGroesser: 0.2, ruf: 0.25 },

  // Liegende Boote umlegen (P33, F4): Das erste Umlegen nimmt eine Crew hin, ab dem zweiten Mal
  // kostet jedes weitere ruf Anker in ihrer Bewertung. Liegegeld bleibt, wie es bezahlt ist.
  umlegen: { freiMal: 1, ruf: 0.5 },

  // Päckchen (P27, F1): Ist für ein wartendes Boot keine passende Box frei, darf der Spieler es
  // längsseits an ein liegendes Boot legen, das mindestens gleich groß ist (gleiche oder größere
  // Klasse, höchstens laengeMehr Meter kürzer als das Gastboot), nur an Plätzen der platzarten
  // (längsseits am Stegkopf, Kai, Yachtsteg) ab abStufe. Das äußere Boot zahlt den Anteil liegegeld,
  // bleibt höchstens naechteHoechstens Nächte und gibt wie das innere Boot ruf Anker weniger.
  // Wird das äußere in eine Box verholt, entfällt sein Abzug.
  paeckchen: { abStufe: 2, platzarten: ['stirn', 'kai'], liegegeld: 0.5, ruf: 0.5, naechteHoechstens: 1, laengeMehr: 0.5 },

  // Wind im Hafen (P34, F5 und F35, docs/wind.md). Die Windstärke des Tages (0 bis 1) kommt aus dem
  // Wetter (zeit.jahreszeitWirkung.wind, Ereignisse), die Richtung aus richtungen: eine Wetterlage hält
  // wetterlageTage Tage, jeder Tag dreht bis streuung Grad davon weg, Sturm kommt aus sturmAus.
  // Windlage eines Platzes: Wellenweg gegen den Wind bis Land, Mole oder Kai (Schwimmstege dämpfen um
  // stegDaempfung). Ab offenAb Metern liegt der Platz offen, bis geschuetztBis geschützt.
  // Ab stark (Starkwind) und ab abStufe: Gast an offenem Platz gibt unruhig Anker weniger, an
  // geschütztem geschuetzt Anker mehr (Sturmtage nicht, dort gilt das Sturm-Ereignis).
  // Große Boote (grosse): mit dem Wind von achtern (Kosinus Bug zu Wind unter rueckenwindAb) legen sie
  // bei Starkwind langsamer an (anlegenTempo) und geben rueckenwind Anker weniger; Bug gegen den Wind
  // (ab gegenWindAb) ist leicht. wahl: Vorliebe der Platzwahl von Büro und "Einfahren lassen".
  wind: {
    stark: 0.55, abStufe: 2, unruhig: 0.5, geschuetzt: 0.5,
    offenAb: 90, geschuetztBis: 35, stegDaempfung: 0.6,
    grosse: ['L', 'XL'], rueckenwind: 0.25, rueckenwindAb: -0.5, gegenWindAb: 0.5, anlegenTempo: 0.6,
    wahl: { geschuetzt: 40, offen: -40, gegenWind: 30 },
    richtungen: { west: 0.24, suedwest: 0.2, nordwest: 0.14, sued: 0.08, nord: 0.08, ost: 0.1, nordost: 0.08, suedost: 0.08 },
    wetterlageTage: 3, streuung: 20, sturmAus: ['west', 'nordwest'],
  },

  // Tagestörn: Gäste mit 2 oder mehr Nächten fahren mit dieser Wahrscheinlichkeit tagsüber
  // hinaus und kommen in dieselbe Box zurück (Box bleibt reserviert, Liegegeld zählt weiter).
  // raus und zurueck sind Anteile des Tages.
  tagestoern: { anteil: 0.35, raus: [0.12, 0.3], zurueck: [0.6, 0.85] },
  // Fangfahrt: Die Fischkutter an ihren festen Plätzen laufen an so vielen Tagen früh am Morgen aus
  // und kommen mittags mit dem Fang zurück (Prüfwelle 29.11.2026; wie im echten Fischereihafen).
  // Kein Geld, keine Gäste: nur Leben im Hafen. Nicht im Winter, nicht bei Sturm.
  fangfahrt: { anteil: 0.8, raus: [0.0, 0.06], zurueck: [0.32, 0.5] },

  // Kurzhalt (docs/bootsgeschichten.md 3.2): Boote, die nur kurz anlegen (WC, Brötchen, Tanken, Eis)
  // und am selben Tag wieder ablegen. anteil je Stufe, bleibt = Liegezeit als Tagesanteil [min, max],
  // preis = Tagesliegegeld als Anteil vom Nachtpreis, spaetestens = Tagesanteil, ab dem keiner mehr
  // einfährt und zu dem alle weg sind, sichtbar = Mindestliegezeit ab dem sichtbaren Festmachen.
  // Ein Kurzhalter zählt beim Ablegen als Gast und bewertet wie ein Übernachter.
  kurzhalt: {
    anteil: { 1: 0.45, 2: 0.4, 3: 0.4, 4: 0.38, 5: 0.35, 6: 0.35 },
    bleibt: [0.12, 0.5],
    preis: 0.4,
    spaetestens: 0.97,
    sichtbar: 0.06,
    klassen: ['S', 'M', 'L'],
  },

  // Bootsgeschichten (docs/bootsgeschichten.md 4): Zahlen je Anlass, Texte und Bedingungen in
  // data/geschichten.js. Ob ein Boot kurz, eine oder mehrere Nächte bleibt, entscheiden weiter
  // kurzhalt und klassen; die Geschichte wählt nur unter den passenden Anlässen.
  //   g        Gewicht beim Würfeln
  //   kommt    bevorzugtes Ankunftsfenster [von, bis] als Tagesanteil (0 = 6:30, 1 = 19:00)
  //   bleibt   nur Kurzhalt: Liegezeit als Tagesanteil [min, max] (statt kurzhalt.bleibt)
  //   naechte  nur besondere Tage: Nächte [min, max], 0 = Kurzhalt (überschreibt die Klasse)
  //   toern    Anteil der Tage mit Tagestörn (statt tagestoern.anteil), raus/zurueck als Tagesanteile
  // wiederholTage: so lange zählt eine Geschichte als "neulich", abschnitte: Grenzen der
  // Tagesabschnitte früh | vormittags | mittags | nachmittags | abends, merkliste: so viele
  // Kombinationen (Geschichte, Herkunft, Crew, Detail) merkt sich das Spiel, keine kommt doppelt.
  // besonders: Anteil der Boote an Ereignis- und Wettertagen, die einen Anlass des Tages haben.
  geschichten: {
    wiederholTage: 3,
    abschnitte: [0.2, 0.44, 0.6, 0.92],
    merkliste: 400,
    besonders: 0.45,
    neulich: 0.35,          // Gewichtsfaktor für Geschichten der letzten wiederholTage Tage
    heuteSchon: 0.15,       // Gewichtsfaktor je Mal, das die Geschichte heute schon vorkam
    anlaesse: {
      wc:             { g: 8, kommt: [0.05, 0.85], bleibt: [0.12, 0.16] },
      broetchen:      { g: 6, kommt: [0.02, 0.3],  bleibt: [0.12, 0.16] },
      eis:            { g: 6, kommt: [0.35, 0.8],  bleibt: [0.15, 0.25] },
      badepause:      { g: 5, kommt: [0.3, 0.75],  bleibt: [0.2, 0.4] },
      ruderrast:      { g: 5, kommt: [0.1, 0.8],   bleibt: [0.12, 0.2] },
      kaffee:         { g: 5, kommt: [0.25, 0.75], bleibt: [0.15, 0.25] },
      mittag:         { g: 6, kommt: [0.3, 0.5],   bleibt: [0.2, 0.3] },
      proviant:       { g: 5, kommt: [0.1, 0.6],   bleibt: [0.15, 0.3] },
      fischbroetchen: { g: 5, kommt: [0.3, 0.7],   bleibt: [0.12, 0.2] },
      wasser:         { g: 3, kommt: [0.1, 0.7],   bleibt: [0.12, 0.15] },
      aussteigen:     { g: 3, kommt: [0.15, 0.6],  bleibt: [0.12, 0.2] },
      zusteigen:      { g: 3, kommt: [0.15, 0.6],  bleibt: [0.2, 0.35] },
      schauer:        { g: 8, kommt: [0.1, 0.8],   bleibt: [0.15, 0.3] },
      stempel:        { g: 3, kommt: [0.2, 0.7],   bleibt: [0.12, 0.18] },
      gassi:          { g: 3, kommt: [0.1, 0.8],   bleibt: [0.12, 0.2] },
      wetterbericht:  { g: 3, kommt: [0.05, 0.4],  bleibt: [0.12, 0.2] },
      tanken:         { g: 6, kommt: [0.1, 0.8],   bleibt: [0.12, 0.15] },
      ersatzteil:     { g: 4, kommt: [0.15, 0.6],  bleibt: [0.15, 0.3] },
      absaugen:       { g: 2, kommt: [0.1, 0.8],   bleibt: [0.12, 0.15] },
      strandgang:     { g: 5, kommt: [0.3, 0.55],  bleibt: [0.35, 0.5] },
      radausflug:     { g: 4, kommt: [0.1, 0.35],  bleibt: [0.4, 0.5] },
      einkauf:        { g: 4, kommt: [0.15, 0.7],  bleibt: [0.15, 0.3] },
      etappe:         { g: 8, kommt: [0.45, 0.95] },
      spaet:          { g: 4, kommt: [0.8, 1] },
      abendessen:     { g: 5, kommt: [0.55, 0.85] },
      grillabend:     { g: 4, kommt: [0.5, 0.85] },
      feierabend:     { g: 4, kommt: [0.75, 1] },
      vereinsfahrt:   { g: 3, kommt: [0.5, 0.8] },
      ueberfuehrung:  { g: 2, kommt: [0.6, 1] },
      duschen:        { g: 5, kommt: [0.45, 0.9] },
      charterstart:   { g: 3, kommt: [0.5, 0.85] },
      abwettern:      { g: 6, kommt: [0.3, 0.8] },
      seetage:        { g: 6, kommt: [0.3, 0.9] },
      urlaub:         { g: 8, kommt: [0.4, 0.9], toern: { anteil: 0.5, raus: [0.12, 0.3], zurueck: [0.6, 0.85] } },
      ortbesuch:      { g: 5, kommt: [0.35, 0.85] },
      crewwechsel:    { g: 3, kommt: [0.3, 0.8] },
      charterwechsel: { g: 3, kommt: [0.4, 0.8] },
      reparatur:      { g: 3, kommt: [0.2, 0.8] },
      mastlegen:      { g: 2, kommt: [0.2, 0.7] },
      segelmacher:    { g: 2, kommt: [0.2, 0.7] },
      werft:          { g: 2, kommt: [0.2, 0.6] },
      wetterfenster:  { g: 3, kommt: [0.4, 0.9] },
      langfahrt:      { g: 3, kommt: [0.4, 0.95] },
      angeln:         { g: 4, kommt: [0.4, 0.9], toern: { anteil: 0.9, raus: [0.01, 0.06], zurueck: [0.35, 0.5] } },
      radbasis:       { g: 3, kommt: [0.4, 0.9] },
      voegel:         { g: 2, kommt: [0.4, 0.9], toern: { anteil: 0.7, raus: [0.02, 0.1], zurueck: [0.3, 0.45] } },
      ausbildung:     { g: 3, kommt: [0.4, 0.8], toern: { anteil: 0.9, raus: [0.1, 0.2], zurueck: [0.6, 0.75] } },
      familientage:   { g: 6, kommt: [0.4, 0.85] },
      tagesfahrt:     { g: 6, kommt: [0.15, 0.4] },
      restaurantbesuch: { g: 4, kommt: [0.4, 0.6], bleibt: [0.3, 0.45] },
      klassiker:      { g: 3, kommt: [0.4, 0.85] },
      schutz:         { g: 10, kommt: [0.05, 0.5], naechte: [1, 2] },
      sturmschaden:   { g: 4, kommt: [0.3, 0.8], naechte: [2, 3] },
      kneipentag:     { g: 6, kommt: [0.2, 0.8], naechte: [1, 2] },
      nebelrein:      { g: 8, kommt: [0.3, 0.9] },
      badegaeste:     { g: 10, kommt: [0.3, 0.7], naechte: [0, 0], bleibt: [0.2, 0.4] },
      // Regatta: am Vorabend kommen, am Regattatag raus (toern), abends zurück, noch eine Nacht
      regattateilnehmer: { g: 12, kommt: [0.45, 0.95], naechte: [2, 3], toern: { anteil: 1, raus: [0.03, 0.16], zurueck: [0.6, 0.82] } },
      regattabegleit: { g: 2, kommt: [0.5, 0.9], naechte: [2, 2], toern: { anteil: 1, raus: [0.03, 0.06], zurueck: [0.75, 0.82] } },
      regattazuschauer: { g: 3, kommt: [0.35, 0.6], naechte: [0, 0], bleibt: [0.15, 0.3] },
      abendsonne:     { g: 6, kommt: [0.6, 0.95], naechte: [1, 1] },
      festbesuch:     { g: 10, kommt: [0.3, 0.8], naechte: [1, 1] },
      mittsommerfeuer: { g: 10, kommt: [0.6, 0.95], naechte: [1, 1] },
      fischmarkt:     { g: 10, kommt: [0.15, 0.6], naechte: [0, 0], bleibt: [0.15, 0.3] },
      holztreffen:    { g: 10, kommt: [0.3, 0.8], naechte: [1, 2] },
      hansegast:      { g: 10, kommt: [0.3, 0.8], naechte: [1, 3] },
      // Nordsee (P89): wie Mittsommerfeuer, Heringstage und Hanse-Woche
      krabbenpulen:   { g: 10, kommt: [0.6, 0.95], naechte: [1, 1] },
      matjes:         { g: 10, kommt: [0.15, 0.6], naechte: [0, 0], bleibt: [0.15, 0.3] },
      korsogast:      { g: 10, kommt: [0.3, 0.8], naechte: [1, 3] },
    },
  },

  // ---------------------------------------------------------------- Gäste
  klassen: {
    //      Grundpreis pro Nacht, Nächte [min, max]. Ob ein Boot Motor- oder Segelboot ist, steht im
    //      Bootskatalog (data/boats). Gäste bleiben eher länger (Urlaubstörn), dafür kommen weniger
    //      am Tag: so bleibt der Hafen voll, ohne dass Boote im Sekundentakt einlaufen.
    //      proMeter (B10): wie in echten Häfen zahlt ein Gast je angefangenem Meter Bootslänge;
    //      der Satz steigt mit der Größe. Im Schnitt der Klasse ergibt das etwa den Grundpreis.
    //      Der Grundpreis gilt für Boote ohne Länge und für Schätzungen (Tagesziele).
    S:   { grundpreis: 11,  proMeter: 2.5, naechte: [1, 3] },
    M:   { grundpreis: 22,  proMeter: 2.7, naechte: [2, 4] },
    L:   { grundpreis: 45,  proMeter: 3.7, naechte: [2, 5] },
    XL:  { grundpreis: 120, proMeter: 4.2, naechte: [1, 3] },
    XXL: { grundpreis: 0,   naechte: [1, 1] },  // kein Liegegeld, Einnahmen je Besuch (services)
  },
  // Größenmischung nach Plätzen (A10): Boote einer Größe kommen seltener, wenn der Hafen für sie
  // wenige Plätze hat (wer vorher funkt, hört "für 12 m sind wir voll"). Faktor je Größe:
  // Plätze, an die die kleinste Bootsart der Größe passt, mal auslastung, geteilt durch den Bedarf
  // (Ankünfte am Tag mal Anteil mal mittlere Nächte); höchstens 1, mindestens `mindestens`.
  platzMix: { auslastung: 1.0, mindestens: 0.3 },
  wunschBonus: 0.25,          // Hafengeld = proMeter * Länge (aufgerundet) * (1 + wunschBonus * erfüllte Wünsche)

  // Kassieren (P12). Liegegeld wird beim Anlegen fällig. vorausNaechte: Gäste zahlen bis zu so viele
  // geplante Nächte auf einmal (eine Münze je Aufenthalt, 1 = jede Nacht einzeln). Was der Spieler nicht selbst einstreicht, holt
  // abends der Hafenmeister auf seinem Rundgang (oder nachts): in die Kasse kommt rundgangAnteil.
  // strichTrinkgeld: ab abMuenzen Münzen in einem Kassierstrich je Münze ab der Grenze jeMuenze
  // Trinkgeld auf die eingestrichene Summe, höchstens hoechstens.
  kassieren: {
    rundgangAnteil: 0.8,
    vorausNaechte: 7,
    strichTrinkgeld: { abMuenzen: 3, jeMuenze: 0.04, hoechstens: 0.2 },
  },
  // Passregel: so viel Wasser muss unter dem Kiel bleiben (Meter)
  passregel: { wasserUnterKiel: 0.3 },

  wuensche: {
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
  },
  // Wie viele Wünsche ein Boot hat: [min, max] je Klasse (gekappt auf verfügbare Wünsche)
  wunschAnzahl: { S: [0, 2], M: [1, 2], L: [1, 3], XL: [2, 3], XXL: [0, 0] },

  // Wünsche an Angebote (P19 C3): Statt eines Ruf-Aufschlags auf jede Bewertung wünschen sich manche
  // Gäste ein Angebot an Land. Erfüllt, sobald der Service gebaut ist (irgendeine Stufe), sonst fehlt
  // er wie eine Dusche. anteil: so viele Boote haben je Stufe einen solchen Wunsch zusätzlich.
  // Je Wunsch: Service, ab Stufe (gewünscht wird es erst, wenn man es bauen kann), Klassen, nurSegel.
  angebotWunsch: {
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
  },

  // Platzarten: Strom und Zufriedenheit. Stege ohne Strom bekommen ihn über bauwerke.strom.
  platzarten: {
    box:     { strom: false },
    finger:  { strom: true, rufBonus: 0.5 },   // halber Anker extra
    stirn:   { strom: false, offen: true },   // Stirnplatz am Stegkopf: liegt zur See hin offen
    kai:     { strom: true, nurKlassen: ['XL'], offen: true },   // offen: Sturm trifft ihn
    fischer: { gast: false },                  // fest vergeben, bringt Pacht
    // Stufe 6, Klasse XXL: fest vergeben, Besuche über services (kreuzfahrtterminal,
    // marineanleger, seenotretter), kein Liegegeld
    pier:         { gast: false },
    marine:       { gast: false },
    seenotretter: { gast: false },
    // Stufe 8 (P71): Fähranleger, fest für die Inselfähre (services.faehre), kein Liegegeld
    faehre:       { gast: false },
  },
  stromAnSteg: { C: true, CS: true, D: true, K: true },  // A und B erst mit bauwerke.strom

  ruf: {
    start: 3,
    startBewertungen: 5,      // so viele Bewertungen mit start liegen zum Spielbeginn vor
    // Ruf = Schnitt aller Bewertungen der letzten tage Tage (heute mitgezählt), mindestens aber der
    // letzten mindestens Bewertungen (P19 C2: ein schlechter Tag ist gleich zu spüren, ein guter auch).
    // hoechstens: so viele Bewertungen hebt der Spielstand auf.
    tage: 2,
    mindestens: 10,
    hoechstens: 400,
    sondergastBonus: 1,       // Sondergäste (Marine, Behörden, Traditionssegler) geben so viel extra
    // Note aus den Wünschen: keiner erfüllt = keiner, alle erfüllt = alle, dazwischen linear.
    // keiner nicht unter abgewiesen.wertung: wer einen Platz bekam, ist nicht unzufriedener als
    // wer weggeschickt wurde (Befund P10). alle = 4,5: die volle Note gibt es erst mit gutem Platz
    // (Fingersteg, passgenau, von Hand eingewiesen), P19 C4. Gäste ohne Wünsche geben ohneWunsch.
    ohneWunsch: 4.5,
    wunschNote: { keiner: 2.5, alle: 4.5 },
    // Ankünfte = Grundzahl * (0.75 + 0.125 * (Ruf - 1)): 1 Anker 0.75x, 3 Anker 1x, 5 Anker 1.25x
    ankunftBasis: 0.75,
    ankunftJeAnker: 0.125,
    abgewiesen: { chance: 0.25, wertung: 2.5 },  // wer keinen Platz bekommt, drückt den Ruf leicht
    // Ein guter Ruf lockt andere Gäste (P19 C6): ab grosseAb Sternen kommen große Boote häufiger
    // (Faktor je Klasse), ab seltenAb kommen auch die seltenen Modelle (Liebhaberstücke).
    lockt: {
      grosseAb: 4, grosse: { L: 1.3, XL: 1.4 },
      seltenAb: 4.5,
      // Ab seltenAb kommt ein seltenes Modell so viel öfter als ein gewöhnliches derselben Bootsart (P104, V80):
      // Bei fünf Modellen, davon eins selten, 2 von 6 statt 1 von 5. Sonst fehlten sie bis zum Regionsabschluss.
      seltenGewicht: 2,
      selten: ['S4-5', 'S5-3', 'M1-5', 'M2-5', 'M3-5', 'L1-5', 'L2-5', 'L3-4', 'XL1-4', 'XL2-4', 'XL2-5'],
    },
    // Wege (P19 B9): Liegt ein Gast weiter als weit Meter (Luftlinie Box bis Tür) vom nächsten
    // Gebäude, das einen dieser Wünsche erfüllt, zählt der Wunsch für die Note nur zum anteil.
    // Liegegeld und Wunschbonus bleiben voll. Das Sanitärgebäude (WC Stufe 3) hat auch Duschen.
    wege: { weit: 120, anteil: 0.5, wuensche: ['wc', 'dusche'] },
    // Auszeichnung (P19 C5): Liegt der Ruf an tage Abenden in Folge (Saison) mindestens bei ab,
    // bekommt der Hafen die Auszeichnung; liegt er tage Abende in Folge unter ab - halten, geht sie
    // eine Stufe zurück. Wimpel am Hafenmeisterhaus, Name im Gästebuch.
    auszeichnung: {
      tage: 2,
      halten: 0.2,
      stufen: [
        { ab: 3.8, name: 'Gastlicher Hafen' },
        { ab: 4.2, name: 'Empfohlener Hafen' },
        { ab: 4.6, name: 'Ausgezeichneter Hafen' },
      ],
    },
  },

  fischer: { pachtProTag: 15 },   // feste Pacht je Abend, nur für Fischer und andere fest vergebene Plätze

  // Dauerlieger (features/dauerlieger.js, docs/neue-features.md Abschnitt 3): ein Platz wird für die
  // ganze Saison vermietet. Sichere Einnahme, auch bei Sturm, dafür kein Gast, kein Ruf und keine
  // Gäste fürs Stufenziel.
  dauerlieger: {
    abStufe: 2,
    anteilGastpreis: 0.5,      // Pacht je Saisontag = Anteil des Gastpreises (ohne Wunschbonus)
    vorauskasse: true,         // true: Saisonpacht im Voraus (Rest der Saison, dann jede Saison neu);
                               // false: jeden Abend anteilGastpreis des Gastpreises
    hoechstAnteil: 0.25,       // höchstens ein Viertel der Plätze (fest vergebene zählen nicht)
    tagestoernChance: 0.4,     // je Tag: morgens raus, am Nachmittag zurück
    tagestoernZurueck: [0.62, 0.85],  // dann zu diesem Anteil des Tages (liegt noch ein kurzer Halt in der Box: sobald sie frei ist)
    kurzVorlauf: 0.08,         // H9: ein kurzer Halt darf in die Box, wenn er so viel Tag vor der Rückkehr fort ist
    toernChance: 0.12,         // je Tag: Törn über mehrere Tage, Platz frei für Gäste
    toernTage: [1, 2],
    frueherZurueck: 0.35,      // Anteil der Törns, von denen das Boot schon am Nachmittag des letzten Tages zurückkommt
    zurueckUm: [0.45, 0.62],   // dann zu diesem Anteil des Tages; liegt dort noch ein Gast, muss er umgelegt werden
    bewerberStart: 2,          // so viele Einheimische fragen gleich an, sobald Dauerplätze möglich sind
    bewerberMax: 3,            // höchstens so viele offene Anfragen
    bewerberChance: 0.35,      // je Nacht in der Saison: neue Anfrage
    bewerberTage: 5,           // so lange wartet ein Bewerber auf eine Box
    passtFreieBox: 0.85,       // Anteil der Bewerber, deren Boot in eine gerade freie Gastbox passt
    seglerAnteil: 0.7,         // Anteil Segler unter den Bewerbern (wenn möglich)
    kuendigungsZuschlag: 0.2,  // sofort kündigen: Pacht der restlichen Tage zurück plus dieser Anteil der Saisonpacht
  },
  // Stammgäste (features/stammgaeste.js): Anteil der neuen Boote, die Wiederkehrer sind; ab so vielen
  // Ankern merkt sich ein Gast den Hafen und kann wiederkommen; Stammgast ist er erst ab dem Besuch
  // stammAbBesuch (Zusammenspiel K2: sonst wird fast jeder Gast sofort Stammgast); Länge der Liste
  // (Stammgäste gehen vor, dann die zuletzt zufriedenen Gäste); ab diesem Besuch als Dauerlieger zu
  // behalten; namenGedaechtnis: so viele zuletzt vergebene Bootsnamen kommen möglichst nicht gleich wieder
  // P25 (docs/stammgaeste.md): rufGewicht = so oft zählt die Bewertung eines echten Stammgasts beim Ruf (C8);
  // platzBonus = Anker extra, wenn er wieder an seinem Lieblingsplatz liegt (plan 9a, H6), platzVorliebe =
  // so viel zählt der Lieblingsplatz bei der Platzwahl (ein erfüllter Platz-Wunsch zählt 1000); wimpelJe =
  // ein Treuewimpel je so vielen Besuchen (H7); wachsen (H8): ab Besuch abBesuch mit Wahrscheinlichkeit
  // chance ein größeres Modell oder ein Wunsch mehr (höchstens maxWuensche)
  stammgaeste: {
    chance: 0.15, abBewertung: 4, stammAbBesuch: 2, maxListe: 40, dauerAbBesuch: 5, namenGedaechtnis: 30,
    rufGewicht: 2, platzBonus: 0.5, platzVorliebe: 500, wimpelJe: 5,
    wachsen: { abBesuch: 3, chance: 0.25, maxWuensche: 4 },
    // Gästepost (F37, features/gaestepost.js): nach einem zufriedenen Besuch schreibt ein Stammgast mit
    // Wahrscheinlichkeit chance eine Karte, die nach unterwegs Tagen ankommt. Anteil empfehlung: Freunde
    // kommen besuchFreunde Tage nach der Karte (ein Boot mehr), sonst kündigt er sich an und kommt
    // besuchNach Tage nach der Karte selbst. Pinnwand hält höchstens pinnwand Karten.
    post: { chance: 0.2, unterwegs: [1, 3], empfehlung: 0.4, besuchNach: [2, 5], besuchFreunde: [1, 2], pinnwand: 12 },
  },
  // Tagesziele (features/tagesziele.js, docs/neue-features.md Abschnitt 6). Morgens drei Karten
  // (leicht, mittel, schwer), der Spieler nimmt eine; es zählen nur eigene Handlungen.
  // geld: Belohnung eines leichten Ziels je Ausbaustufe. schwere: soll = Grundmenge mal Faktor,
  // geld = geld[stufe] mal Faktor. ziele: Grundmenge (basis oder basisAnteil der Boote, die der
  // Spieler heute selbst einweist), Obergrenze maxAnteil dieser Boote, angeboten ab abBooten am Tag.
  // kassieren: Anteil des Liegegelds, das der Spieler heute selbst einstreichen kann (mit allen Nächten).
  // woche (Zielbrett, P92): Stern der Woche auf dem Platz "Heute": sterne erfüllte Tagesziele in tage
  // Saisontagen (Winter zählt nicht), Belohnung geld mal geld[stufe] plus Deko. gutschein.hoechstens mal geld[stufe].
  tagesziele: {
    geld: { 1: 10, 2: 25, 3: 50, 4: 80, 5: 120, 6: 150, 7: 180 },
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
      kassieren:   { anteil: 0.3, maxAnteil: 0.8, verlaufTage: 3, ohneVerlauf: 0.5, untergrenze: 0.25 },   // Geld nach den echten Liegegeld-Einnahmen der letzten Tage
    },
    grossAb: { 3: 'L', 5: 'XL' },                 // "ein großes Schiff einweisen": Klasse ab Stufe
    halberAnker: 0.5,                             // so viel besser bewerten alle Gäste, die gerade liegen
    gutschein: { prozent: 10, hoechstens: 15 },
    woche: { tage: 7, sterne: 5, geld: 12 },     // fünf Tagesziele in sieben Saisontagen: zwei Tage Luft
    abTag: 3,                                     // P95 (V02): in Stufe 1 die ersten Karten erst an Tag 3, vorher nur Hafen und Boote
  },
  // Erfolge (features/erfolge-daten.js, docs/erfolge.md): Schwellen. Listen haben zwei oder drei Stufen
  // (Wimpel, dann Pokal). ausgebuchtAb: so viele Gastboxen muss der Hafen mindestens haben, damit
  // "alle belegt" zählt (am alten Steg mit 4 Boxen wäre es sonst geschenkt). lob: so viele Tage in Folge
  // gibt jeder abreisende Gast mindestens lobAb Anker. fuenfAnkerAb: Abreisen an dem Abend mit 5 Ankern.
  erfolge: {
    passgenau: 25, ausgebuchtAb: 12, tagesziele: 10, wochenziele: 1,
    gaeste: [100, 1000], stammgaeste: [1, 25], fuenfAnkerAb: 2, ruf: 4.5, lob: 7, lobAb: 4,
    tag: [1000, 10000], gesamt: [100000, 1000000], logbuch: [10, 30, 60], traditionssegler: 2, sturm: 1,
  },
  // Besucher an Land (Fahrgastschiff, Kreuzfahrt) geben abends je Stufe von Kiosk/Restaurant so viel aus
  besucher: { ausgabeJeKioskStufe: 2 },


  // ---------------------------------------------------------------- Ausbaustufen
  // ankuenfte: Boote pro Saisontag bei Ruf 3. mix: Anteil je Klasse.
  // ziel: was man in dieser Stufe erreichen muss, um das Bauprojekt der nächsten Stufe zu
  // kaufen (gaeste = abgereiste Gäste in dieser Stufe, ruf = Mindestruf).
  // ausbau: das große Bauprojekt, das zur nächsten Stufe führt, mit den Plätzen, die es selbst
  // bringt. bautage: Nächte Bauzeit, zugleich Zahl der Bauabschnitte (höchstens drei, ui/bauen.js):
  // jeder Abschnitt wird einzeln bezahlt und ist am nächsten Morgen fertig; 0 = sofort fertig. Ersatz für umgebaute Plätze steckt im jeweiligen Stegprojekt (siehe unten).
  stufen: [
    { stufe: 1, name: 'Bootssteg am See', ankuenfte: 8, mix: { S: 1 },
      ziel: { gaeste: 20, ruf: 2.5 },
      ausbau: { id: 'dorfhafen', name: 'Dorfhafen am See', kosten: 140, bautage: 0,
        plaetze: ['F01'] } },
    { stufe: 2, name: 'Dorfhafen am See', ankuenfte: 18, mix: { S: 0.45, M: 0.55 },
      ziel: { gaeste: 90, ruf: 3.0 },
      // nameOffen: Name auf Küsten, an denen der Hafen schon am offenen Wasser liegt (keine Nehrung am
      // Engpass, data/kuestennamen.js). Dort baut das Projekt Molen und Wellenbrecher statt eines Durchstichs.
      // kosten 1.500 (bis 29.11.: 2.200): beim Gästeziel ist die Kasse leer, vorher 5 bis 7 Tage nur Warten (docs/balancing.md, Prüfwelle 29.11.)
      ausbau: { id: 'durchstich', name: 'Durchstich zur Ostsee', nameOffen: 'Molen und Wellenbrecher', kosten: 1500, bautage: 2,
        plaetze: ['B23', 'B24', 'B25', 'B26', 'F02'] } },
    { stufe: 3, name: 'Durchstich zur Ostsee', nameOffen: 'Hafen hinter der Mole', ankuenfte: 25, mix: { S: 0.32, M: 0.40, L: 0.28 },
      ziel: { gaeste: 340, ruf: 3.5 },
      ausbau: { id: 'marina', name: 'Schwimmsteg D', kosten: 9000, bautage: 2,
        plaetze: ['D01', 'D02', 'D03', 'D04', 'D05', 'D06'] } },
    { stufe: 4, name: 'Marina', ankuenfte: 29, mix: { S: 0.24, M: 0.34, L: 0.42 },
      ziel: { gaeste: 530, ruf: 3.8 },
      ausbau: { id: 'aussenhafen', name: 'Außenhafen mit Kai', kosten: 19000, bautage: 3,
        plaetze: ['K01', 'FK01', 'FK02'] } },
    { stufe: 5, name: 'Küstenmarina', ankuenfte: 31, mix: { S: 0.20, M: 0.33, L: 0.41, XL: 0.06 },
      ziel: { gaeste: 740, ruf: 4.2 },
      // Die Pier bringt die Plätze der Großschiffe: Kreuzfahrtpier, Marineanleger, Liegeplatz des
      // Seenotrettungskreuzers. Sie sind fest vergeben, Gastboote legen dort nicht an.
      ausbau: { id: 'grossschiffpier', name: 'Pier für Großschiffe', kosten: 31500, bautage: 4,
        plaetze: ['P01', 'MA01', 'MA02', 'SK01'] } },
    // Stufe 6: Großschiffe (XXL) zahlen kein Liegegeld, sie kommen als Besuche über die Services
    // kreuzfahrtterminal, marineanleger und seenotretter und bringen Geld je Besuch.
    // Keine eigene Zahl für Tagesgäste (Entscheidung Jorven, 11.11.2026).
    { stufe: 6, name: 'Seehafen', ankuenfte: 31, mix: { S: 0.18, M: 0.32, L: 0.42, XL: 0.08 },
      // Abschluss der Region: so viele Besuche großer Schiffe (Kreuzfahrtschiff, Flottenbesuch)
      // in Stufe 6, dieser Ruf und alle Plätze gebaut. Alles davon sieht der Spieler im Hafen.
      ziel: { grossschiffBesuche: 6, ruf: 4.5, allePlaetze: true },
      // P70: Das Projekt der Stufe 7 erscheint erst nach der Regionsfeier (sim.canAdvanceStage). Ziel dafür ist
      // genau der Regionsabschluss oben, darum kein eigenes Gäste- oder Rufziel (gaeste 0).
      ausbau: { id: 'yachthafen-ost', name: 'Yachthafen Ost', kosten: 120000, bautage: 3,
        plaetze: ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E14', 'E15', 'E16', 'E17', 'E18', 'E19'] } },
    // Stufe 7 Hafenstadt (P70, docs/hafenstadt.md): Yachthafen Ost mit Steg E, Hafenpromenade mit Läden,
    // Belegungsplan in der Leitstelle. Mehr große Gäste, weil es jetzt Platz für sie gibt.
    // P71: Ziel 600 Gäste in Stufe 7 und Ruf 4,5, dann der Fähranleger (230.000 €, rund 10 Tage Einnahmen der
    // Stufe 7, docs/ausbau-stufe-7-20.md Geldrahmen). Er bringt den Platz FA01 an der Westseite der Kreuzfahrtpier;
    // die Inselfähre (services.faehre Stufe 1) fährt ab dem Morgen nach dem Bau.
    { stufe: 7, name: 'Hafenstadt', ankuenfte: 36, mix: { S: 0.15, M: 0.29, L: 0.46, XL: 0.10 },
      ziel: { gaeste: 600, ruf: 4.5 },
      ausbau: { id: 'faehranleger', name: 'Fähranleger', kosten: 230000, bautage: 3, plaetze: ['FA01'] } },
    // Stufe 8 Fährhafen (P71, docs/faehrhafen.md): Inselfähre nach Fahrplan, Fahrgäste gehen in den Ort.
    // Gleich viele Boote wie Stufe 7: das Wachstum kommt über die Fähre und ihre Ausbauten (services.faehre).
    // P72: Ziel 700 Gäste in Stufe 8, Ruf 4,5 und 40 Abfahrten der Inselfähre (faehrfahrten, zählt
    // state.stageFerries), dann das Werftgelände mit Schiffslift (260.000 €, rund 10 Tage Einnahmen der Stufe 8).
    // Es bringt keine Liegeplätze: Der Schiffslift ist ein Service (services.werft Stufe 1, geschenkt).
    { stufe: 8, name: 'Fährhafen', ankuenfte: 36, mix: { S: 0.15, M: 0.29, L: 0.46, XL: 0.10 },
      ziel: { gaeste: 700, ruf: 4.5, faehrfahrten: 40 },
      ausbau: { id: 'werft', name: 'Werftgelände mit Schiffslift', kosten: 260000, bautage: 3, plaetze: [] } },
    // Stufe 9 Werfthafen (P72, docs/werfthafen.md): Werft mit Schiffslift östlich des Yachthafens Ost.
    // Traditionssegler und Großyachten kommen zum Überholen, im Winter liegen sie im Winterlager der Werft.
    // Etwas mehr Boote und mehr XL: die Werft spricht sich bei den Eignern großer Schiffe herum.
    // Letzte Stufe des Heimathafens (Stufe 10 ist der Hafenverbund, P73): danach laufen die Saisonziele weiter.
    { stufe: 9, name: 'Werfthafen', ankuenfte: 38, mix: { S: 0.14, M: 0.28, L: 0.46, XL: 0.12 },
      ausbau: null },
  ],
  // Hafenverbund (Welle 6, docs/ausbau-stufe-7-20.md): abschlussStufe = Stufe, in der das Abschlussziel
  // der Region (ziel.grossschiffBesuche oben) gilt. Kommen Stufen ab 7 dazu, bleibt der Regionsabschluss
  // hier; der Ausbau über diese Stufe hinaus geht erst nach der Regionsfeier (sim.canAdvanceStage, P67).
  verbund: { abschlussStufe: 6 },
  // Belegungsplan (P70, features/belegungsplan.js, docs/hafenstadt.md): seit P93 (14.12.2026) schon ab Stufe 4 mit
  // der Hafenleitstelle (vorher ab Stufe 7), damit die Entscheidung mit dem Hafen wächst. Mit der Leitstelle legt
  // der Spieler je Steg fest, wer dort liegt. Leitstelle, Vorschläge und Selbst-Einfahren nehmen einen Steg mit
  // fremdem Plan nur, wenn sonst nichts passt. Gäste an einem Steg, dessen Plan zu ihnen passt, geben anker mehr
  // (liegen unter Gleichgesinnten). An einem Dauerliegersteg liegen keine Gäste (außer als letzte Wahl).
  // vorrang und fremd sind Punkte der Platzwahl (ein erfüllter Platz-Wunsch zählt 1000).
  belegungsplan: { abStufe: 4, office: 4, anker: 0.25, vorrang: 300, fremd: 100000 },
  // Hafensignal mit Reede (P91, features/hafensignal.js, docs/hafensignal.md): ab Stufe 5 regelt ein Lichtsignal an
  // der Westmole, wer einläuft. Rot, solange Boote auslaufen (näher als ausNahM an der Einfahrt) oder ein Großschiff
  // in der Nähe fährt (grossNahM); ankommende Boote warten dann an Boje oder Anker draußen. Grün lässt höchstens
  // konvoi Boote zugleich herein (ein XL nur allein). Wartet das älteste Boot rotHoechstensS Spielsekunden (oder hat
  // es Vorrang vom Spieler), schaltet das Signal für einPhaseS auf Einlaufen, auch wenn Boote auslaufen; danach
  // hat das Auslaufen mindestens ausPhaseS. unterwegsHoechstensS: so lange zählt ein hereingelassenes Boot höchstens.
  hafensignal: { abStufe: 5, konvoi: 6, ausNahM: 120, ausDraussenM: 60, grossNahM: 220, rotHoechstensS: 30, einPhaseS: 30, ausPhaseS: 20, unterwegsHoechstensS: 240 },

  // ---------------------------------------------------------------- Stegausbauten
  // Jeder Liegeplatz gehört genau einem Projekt (Start, Ausbau einer Stufe oder einem Projekt
  // hier). Gekaufte Plätze bleiben erhalten: Baut eine spätere Stufe einen Steg um, gehören die
  // Ersatzplätze zum selben Projekt (zum Beispiel b-steg: B01, B02 in Stufe 2, ab Stufe 3 B19,
  // B20). Ein Projekt hat deshalb in jeder Stufe mindestens so viele Plätze wie beim Kauf.
  // tools/balance.mjs --pruefen prüft das gegen harbor.js.
  // Startwerte eines neuen Spiels (P17): der alte Steg gratis, kein Startgeld. Das erste Bauwerk
  // (Toilettenhäuschen) schenkt der Einstieg beim ersten Öffnen von Bauen (Ü15, docs/bauen.md).
  start: { plaetze: ['A03', 'A04', 'A05', 'A06'], geld: 0 },

  // ---------------------------------------------------------------- Stufe 0 "Ein Poller am Strand" (P98)
  // Nur neue Spiele an der Ostsee (docs/stufe0.md, features/anfang-regeln.js). Am Anfang stehen am Strand ein
  // Poller, ein Ruderboot zum Verleihen und ein Bollerwagen mit Blechdose; Steg A gibt es noch nicht. Der Spieler
  // legt ihn Planke für Planke (planken je Box, die erste Box nach der zehnten Planke) und kauft jede Box der
  // alten Startsituation (start.plaetze) einzeln. Sind alle Boxen gebaut und so viele Gäste wieder abgereist,
  // wie ziel.gaeste sagt, beginnt Stufe 1 so, wie früher jedes Spiel begann.
  //   verleih   Gast am Bollerwagen will rudern: preis je Runde, runde Sekunden auf dem See, geduld Sekunden
  //             wartet er, abstand [min, max] Sekunden bis zum nächsten Gast (nach der Rückgabe)
  //   strand    Kanus, Kajaks, Jollen landen am Poller: geld je Besuch, abstand [min, max] Sekunden zwischen
  //             zwei Booten, bleibt [min, max] Sekunden, nur so viele zugleich, wie Poller stehen
  //   gastboote Gastboote kommen erst mit der ersten Box; nie mehr liegende und wartende als gebaute Boxen
  //   dinge     kleine Käufe mit eigener Wirkung (Rettungsring: Gäste kommen öfter, zweites Ruderboot:
  //             zwei Runden zugleich, zweiter Poller: zwei Kanus zugleich, Laterne: Verleih auch am Abend)
  //   muenzeAuto  so viele Sekunden liegt eine Münze, dann streicht der Spieler sie nebenbei selbst ein
  anfang: {
    planke: 2,
    box: 12,
    planken: [10, 2, 2, 2],
    ziel: { gaeste: 14 },
    verleih: { preis: 4, runde: 20, geduld: 45, abstand: [6, 18], erster: 4 },
    strand: { geld: 2, abstand: [35, 70], bleibt: [30, 60], erster: 25,
      modelle: ['S2-1', 'S2-2', 'S2-3', 'S1-3', 'S4-1'] },
    gastboote: { vorZiehen: 6 },
    dinge: {
      rettungsring: { kosten: 15, abstandFaktor: 0.6 },
      ruderboot2:   { kosten: 40 },
      poller2:      { kosten: 10 },
      laterne:      { kosten: 20 },
    },
    muenzeAuto: 20,
  },
  stegprojekte: [
    { id: 'a-haken',      stufe: 1, name: 'Haken an Steg A',          kosten: 80,
      plaetze: ['A01', 'A02', 'A12', 'A13'] },
    { id: 'a-knick',      stufe: 2, name: 'Steg A verlängern',        kosten: 220,
      plaetze: ['A07', 'A08', 'A09', 'A10', 'A11'] },
    { id: 'b-steg',       stufe: 2, name: 'Steg B',                   kosten: 200,
      plaetze: ['B01', 'B02', 'B03', 'B04', 'B05', 'B06', 'B07', 'B08', 'B19', 'B20'] },
    { id: 'b-lang',       stufe: 2, name: 'Steg B verlängern',        kosten: 630,
      plaetze: ['B09', 'B10', 'B11', 'B12', 'B13', 'B14', 'B15', 'B16', 'B21', 'B22'] },
    { id: 'b-tkopf',      stufe: 2, name: 'T-Kopf an Steg B',         kosten: 270,
      plaetze: ['B17', 'B18', 'B27', 'B28', 'B35', 'B36'] },
    { id: 'a-ausbau',     stufe: 3, name: 'Steg A ausbauen',          kosten: 990,
      plaetze: ['A14', 'A15', 'A16', 'A17', 'A18', 'A19'] },
    { id: 'c-steg',       stufe: 3, name: 'Hauptsteg C',              kosten: 2200,
      plaetze: ['C01', 'C02', 'C03', 'C04', 'C05', 'C06'] },
    { id: 'c-lang',       stufe: 3, name: 'Hauptsteg C verlängern',   kosten: 3200,
      plaetze: ['C07', 'C08', 'C09', 'C10', 'C11', 'C12', 'C15'] },
    { id: 'c-tkopf',      stufe: 3, name: 'T-Kopf an Steg C',         kosten: 1500,
      plaetze: ['C13', 'C14', 'C23', 'C24'] },
    { id: 'c-knick',      stufe: 4, name: 'Hauptsteg C mit Knick',    kosten: 5400,
      plaetze: ['C16', 'C17', 'C18', 'C19', 'C20', 'C21', 'C22'] },
    { id: 'c-stich',      stufe: 4, name: 'Stichsteg an C',           kosten: 2700,
      plaetze: ['CS01', 'CS02', 'CS03', 'CS04'] },
    { id: 'd-lang',       stufe: 4, name: 'Schwimmsteg D verlängern', kosten: 4700,
      plaetze: ['D07', 'D08', 'D09', 'D10'] },
    { id: 'd-stirn',      stufe: 4, name: 'Stirnplatz an D',          kosten: 1800,
      plaetze: ['D11', 'D19'] },
    { id: 'kai-lang',     stufe: 5, name: 'Kai verlängern',           kosten: 15000,
      plaetze: ['K02', 'K03'] },
    { id: 'd-gabel',      stufe: 5, name: 'Gabelung an Steg D',       kosten: 11000,
      plaetze: ['D12', 'D13', 'D14', 'D15', 'D16', 'D17', 'D18'] },
    { id: 'b-neu',        stufe: 5, name: 'Steg B verlängern',        kosten: 4000,
      plaetze: ['B29', 'B30', 'B31', 'B32', 'B33', 'B34'] },
    // P59, D9: Yachtsteg im tiefen Wasser vor der Westmole, zwei Plätze längsseits für große Yachten
    // und Traditionssegler (XL). Mehr XL-Plätze bringen mehr XL-Gäste (A10).
    { id: 'yachtsteg',    stufe: 6, name: 'Yachtsteg',                kosten: 13500,
      plaetze: ['Y01', 'Y02'] },
    // P70, Stufe 7: Steg E im Yachthafen Ost wächst nach Norden, am Kopf zwei Plätze längsseits für XL
    { id: 'e-lang',       stufe: 7, name: 'Steg E verlängern',        kosten: 38000,
      plaetze: ['E07', 'E08', 'E09', 'E10', 'E11', 'E12', 'E13', 'E20', 'E21', 'E22', 'E23', 'E24', 'E25', 'E26'] },
    { id: 'e-kopf',       stufe: 7, name: 'Kopf an Steg E',           kosten: 32000,
      plaetze: ['E27', 'E28'] },
  ],

  // ---------------------------------------------------------------- Versorgung
  // Jedes Bauwerk hat Stufen. versorgt = so viele Boote bekommen pro Abend den Wunsch erfüllt.
  bauwerke: {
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
  },

  // ---------------------------------------------------------------- Stege umbauen (P59)
  // Doppelbox: zwei Heckpfahl-Boxen nebeneinander werden eine breite Box (data/doppelboxen.js,
  // features/umbauen.js, docs/stege-umbauen.md). Nur für Klassen, deren breitere Boote sonst keine Box
  // finden: In die Doppelbox der Klasse L passen Mehrrumpfboote (L2, bis 7,5 m breit, ab Stufe 4).
  // kosten: Umbau zur Doppelbox, rueckbau: zurück zu zwei Boxen. Beide Boxen müssen dabei frei sein.
  doppelbox: { klassen: ['L'], abStufe: 4, kosten: 990, rueckbau: 220, maxBreite: 8 },

  // ---------------------------------------------------------------- Bojenfeld (P36, F10)
  // Muringbojen im See (data/bojenfeld.js, features/bojenfeld.js, docs/bojenfeld.md): billig gebaut,
  // nur für Boote bis maxLaenge/maxBreite (Klassen S und M). Wünsche am Steg (Strom, Wasser) bleiben dort
  // unerfüllt; gedacht für Gäste ohne Wünsche, die sonst keinen Platz fänden.
  // Gäste zahlen den Anteil liegegeld vom Hafengeld; ein Bojenplatz liegt offen (Sturm, Starkwind).
  // abschnitte: Bauabschnitte nacheinander (bojen je Abschnitt, ab Ausbaustufe, kosten).
  // tiefe: Wassertiefe, mit der die Passregel rechnet (Tiefgang + 0,3 m); die Lage wird so gesucht, dass
  // der ganze Schwoikreis (schwoikreisM) in jeder Stufe mindestens tiefe + tiefeReserve tief ist.
  // abstaende: Abstand der Bojen im Raster in Planeinheiten (0,62 m), erst der weite, sonst der enge.
  // stegAbstand, platzAbstand, korridorAbstand: Abstand zu Stegen, Liegeplätzen und dem Weg zum Seegatt
  // (Planeinheiten); nordGrenze: höchstens so weit nach Norden (nie im Außenhafen oder an der Großschiffspier).
  bojenfeld: {
    abStufe: 2,
    abschnitte: [
      { bojen: 6, abStufe: 2, kosten: 240 },
      { bojen: 6, abStufe: 4, kosten: 900 },
    ],
    klasse: 'M', klassen: ['S', 'M'], maxLaenge: 9, maxBreite: 3.4,
    tiefe: 1.6, tiefeReserve: 0.2, schwoikreisM: 10,
    liegegeld: 0.6,
    abstand: 22, abstaende: [22, 19],
    stegAbstand: 30, platzAbstand: 24, korridorAbstand: 14, nordGrenze: 205,
    // Findet sich so kein Feld (enger See, Schären), nacheinander mit diesen Werten statt der obigen
    lockern: [
      { stegAbstand: 24, platzAbstand: 20, korridorAbstand: 8, schwoikreisM: 8 },
      { stegAbstand: 20, platzAbstand: 16, korridorAbstand: 4, schwoikreisM: 7, abstaende: [19, 17], tiefeReserve: 0.1 },
    ],
  },

  // ---------------------------------------------------------------- Leinen annehmen (P48)
  // Logik in web/js/features/leinen.js, Beschreibung in docs/leinen.md. Fährt ein Gast an seinen Platz am Steg
  // oder Kai, steht dort ein Leinen-Symbol. Wer es antippt, nimmt die Leinen an, die Crew gibt
  // trinkgeld (Euro je Klasse). Kein Abzug ohne Hilfe, die Crew macht dann selbst fest.
  // abstandM: ab so vielen Metern vor dem Platz steht das Symbol; gleichzeitig: höchstens so viele
  // Symbole zugleich; warteSek: so lange (echte Sekunden) hält die Crew die erste Leine bereit, bis
  // Tempo warteBisTempo (bei 8x wartet niemand, und es kommen keine neuen Symbole).
  leinen: { trinkgeld: { S: 2, M: 3, L: 6, XL: 12, XXL: 20 }, abstandM: 60, gleichzeitig: 2, warteSek: 1.4, warteBisTempo: 3 },

  // ---------------------------------------------------------------- Stege nachrüsten (P30)
  // Logik in web/js/features/nachruesten.js, Beschreibung in docs/nachruesten.md. Je Steg einmal.
  // kosten = grund + jePlatz[Klasse] für jeden betroffenen Gastplatz, der am Steg gerade liegt (auf 10 €
  // gerundet); Boxen späterer Ausbaustufen bekommen es gleich mit. anker: so viel besser bewerten Gäste
  // an diesem Steg. nurArt: nur Plätze dieser Platzart (Fingerstege nur an Heckpfahl-Boxen).
  nachruesten: {
    // Wie ein Schwimmsteg mit Fingern (platzarten.finger.rufBonus)
    finger: { name: 'Fingerstege', abStufe: 3, grund: 400, jePlatz: { S: 90, M: 140, L: 200 }, anker: 0.5, nurArt: 'box' },
    licht:  { name: 'Steglaternen', abStufe: 2, grund: 150, jePlatz: { S: 20, M: 25, L: 30, XL: 40 }, anker: 0.2 },
    // P31: Wasserhähne erfüllen den Wunsch Frischwasser (wuensche.wasser) für alle Plätze des Stegs
    wasser: { name: 'Wasserhähne', abStufe: 2, grund: 90, jePlatz: { S: 10, M: 15, L: 20, XL: 30 }, anker: 0, wunsch: 'wasser' },
  },

  // ---------------------------------------------------------------- Hafen verschönern (P60, D8)
  // Logik in web/js/features/verschoenern.js, Beschreibung in docs/verschoenern.md. Im Baumenü, Reiter "Deko".
  // Jede Art wird in Abschnitten gebaut (stueck je Abschnitt, ab Ausbaustufe, kosten). Die Stücke suchen
  // sich selbst einen Platz an Land (Bänke am Wasser, Laternen und Bäume an den Wegen, Kübel bei den Häusern).
  // anker: so viel besser bewertet jeder Gast den Hafen je gebautem Abschnitt (alle Arten zusammen).
  // anstrich: Hafenhäuser in einer Farbe streichen, einmal je Saison (kosten je Ausbaustufe 1 bis 9);
  // der erste Anstrich hebt die Bewertung um anker, ein neuer Anstrich ändert nur die Farbe.
  verschoenern: {
    anker: 0.03,
    arten: {
      baenke:   { name: 'Bänke am Wasser', abschnitte: [{ stueck: 2, abStufe: 1, kosten: 40 }, { stueck: 3, abStufe: 3, kosten: 650 }, { stueck: 3, abStufe: 5, kosten: 3400 }, { stueck: 4, abStufe: 7, kosten: 12000 }] },
      kuebel:   { name: 'Blumenkübel', abschnitte: [{ stueck: 3, abStufe: 1, kosten: 30 }, { stueck: 4, abStufe: 3, kosten: 480 }, { stueck: 4, abStufe: 5, kosten: 2700 }] },
      baeume:   { name: 'Bäume', abschnitte: [{ stueck: 3, abStufe: 2, kosten: 180 }, { stueck: 4, abStufe: 4, kosten: 1600 }, { stueck: 4, abStufe: 6, kosten: 4800 }] },
      laternen: { name: 'Laternen am Weg', abschnitte: [{ stueck: 3, abStufe: 2, kosten: 240 }, { stueck: 4, abStufe: 4, kosten: 1900 }, { stueck: 4, abStufe: 6, kosten: 5200 }] },
    },
    // Bäume wachsen nach dem Pflanzen so viele Spieltage, bis sie ausgewachsen sind
    baumWachsTage: 3,
    anstrich: { abStufe: 2, anker: 0.04, kosten: [60, 90, 600, 1500, 3000, 4500, 9000, 13500, 16000] },
  },

  // ---------------------------------------------------------------- Kreativmodus (P45, F24)
  // Logik in web/js/features/kreativ.js, Beschreibung in docs/kreativ.md. Eigener Spielstand ohne Geld und
  // Zeitdruck: Die Kasse steht immer auf kasse (alles kostenlos), Ausbaustufen ohne Gäste- und Rufziel.
  // maxStuecke: so viele Stücke lassen sich frei auf dem Land setzen (Bänke, Bäume, Kübel ...), damit
  // Laufnetz der Menschen und Bild flüssig bleiben.
  kreativ: { kasse: 1000000, maxStuecke: 150 },

  // ---------------------------------------------------------------- Baggern (P29)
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
  baggern: { abStufe: 2, ziel: { S: 1.2, M: 2.0, L: 2.5 }, arten: ['box', 'stirn', 'finger'], grund: 160, jeMeter: { S: 80, M: 110, L: 150 },
    niedrigwasser: { abStufe: 2, bisStufe: 5, richtungen: ['west', 'suedwest', 'nordwest'], ab: 0.55, tiefe: [0.3, 0.6], anker: 0.3 } },

  // ---------------------------------------------------------------- Kassieren
  // ---------------------------------------------------------------- Hafenbüro
  // Komfort, keine Einnahmen. Logik bei den Spielregeln (sim.js).
  // allesKassieren: Knopf "Alles kassieren". sofortKassieren: Liegegeld kommt beim Anlegen von
  // selbst in die Kasse. automatik: wartende Boote bekommen sofort die Box mit den meisten
  // erfüllten Wünschen (ohne Hafenbüro fahren sie nach warten.selbstEinfahrenNach Sekunden in
  // irgendeine passende freie Box).
  hafenbuero: { stufen: [
    { name: 'Hafenmeister mit Funk', abStufe: 2, kosten: 270,  schaltetFrei: ['allesKassieren', 'vorschau', 'anmeldung'] },
    { name: 'Kassenautomat',         abStufe: 2, kosten: 810, schaltetFrei: ['sofortKassieren'], klassen: ['S', 'M'] },
    { name: 'Hafenbüro',             abStufe: 3, kosten: 1700, schaltetFrei: ['vorschlag', 'nebenkosten'] },
    { name: 'Hafenleitstelle',       abStufe: 4, kosten: 4300, schaltetFrei: ['automatik'] },
  ],
  // Große Boote (L, XL, XXL) zahlen persönlich: Holt der Spieler ihre Münze selbst ab (Tippen oder
  // Strich), gibt es anteil des Liegegelds als Trinkgeld. Der Kassenautomat nimmt nur S und M.
  trinkgeld: { klassen: ['L', 'XL', 'XXL'], anteil: 0.15 },
  // Ab dem Hafenbüro (Stufe 3) rechnet das Büro Strom, Wasser und Duschen ab: Auf jedes
  // kassierte Liegegeld kommt anteil obendrauf (von Hand und vom Automaten, nicht beim Rundgang).
  nebenkosten: { anteil: 0.1 },
  // Bewertung: Gäste, die der Spieler selbst einweist (Ziehen, Ring, "Einfahren lassen",
  // Vorschlag annehmen), geben so viele Anker mehr. Selbst eingefahrene und vom Büro
  // zugewiesene nicht.
  vonHandBonus: 0.25,
  // Sonderfälle (plan.md Abschnitt 3): Die Automatik weist sie nicht zu, sie bleiben beim Spieler
  // und tragen über dem Boot eine orange Raute. Nach selbstEinfahrenNach Sekunden an der Boje suchen
  // sie sich doch selbst eine Box (knappste, ohne Wünsche). Ohne Hafenbüro gilt für alle
  // warten.selbstEinfahrenNach.
  sonderfaelle: {
    arten: ['mehrrumpf'],        // Mehrrumpfboote
    klassen: ['XL', 'XXL'],      // große Schiffe
    // weitere Fälle: 'sondergast' (Traditionssegler, Behördenboote, sondergast in den Bootsdaten)
    // und 'einzigerPlatz' (nur noch genau eine passende freie Box)
    // 'flottille': Boote einer Flottille (P32) ohne frei gehaltene Box, die Gruppe soll zusammen liegen
    auch: ['sondergast', 'einzigerPlatz', 'flottille'],
    selbstEinfahrenNach: 25,
  } },

  // ---------------------------------------------------------------- Anmeldung per Funk (P28)
  // Ab "Hafenmeister mit Funk" (schaltetFrei 'anmeldung') melden sich morgens ein bis zwei der
  // heute erwarteten Gäste per Funk an. Wer ihnen eine Box frei hält, bekommt beim Einlaufen einen
  // Bonus. Die frei gehaltene Box ist bis dahin für andere Boote gesperrt (das ist der Preis).
  //   fruehestens  nur Boote, die frühestens bei diesem Anteil des Tages kommen (0,35 = etwa 12:00),
  //                damit Zeit zum Entscheiden bleibt
  //   zweiAnteil   so oft melden sich zwei Boote statt einem
  //   bonusAnteil  Bonus beim Einlaufen in die frei gehaltene Box, Anteil des Liegegelds einer Nacht
  //   ruf          so viele Anker mehr in der Bewertung des Gastes
  funkAnmeldung: { fruehestens: 0.35, zweiAnteil: 0.4, bonusAnteil: 0.5, ruf: 0.25 },

  // ---------------------------------------------------------------- Preisstufe (P35, docs/preisstufe.md)
  // Am Hafenbüro legt der Spieler einmal je Saison die Preisliste fest: günstig, normal oder gehoben.
  // Frei ab Hafenbüro-Stufe abBuero (1 = "Hafenmeister mit Funk"). Im Winter gilt die Wahl für die
  // kommende Saison. Am Tag der Wahl darf er noch umentscheiden, danach erst wieder in der nächsten Saison.
  //   liegegeld  Faktor auf das Liegegeld (wie priceFactor der Ereignisse)
  //   ankuenfte  Faktor auf die Ankünfte des Tages
  //   klassen    Faktor je Bootsklasse (günstig lockt kleine Boote, gehoben große Yachten)
  //   ruf        Anker auf jede Bewertung (faire Preise loben die Gäste, hohe merken sie)
  //   anspruch   Anker weniger mal Anteil der unerfüllten Wünsche (wer viel zahlt, erwartet viel);
  //              negativ: Nachsicht, bei günstigen Preisen sehen Gäste fehlende Wünsche eher nach
  preisstufe: {
    abBuero: 1,
    start: 'normal',
    stufen: {
      guenstig: { liegegeld: 0.9, ankuenfte: 1.2, klassen: { S: 1.15 }, ruf: 0.25, anspruch: -0.5 },
      normal:   { liegegeld: 1, ankuenfte: 1, ruf: 0, anspruch: 0 },
      gehoben:  { liegegeld: 1.3, ankuenfte: 0.85, klassen: { S: 0.8, L: 1.2 }, ruf: -0.25, anspruch: 1 },
    },
  },

  // ---------------------------------------------------------------- Flottillen (P32, docs/flottillen.md)
  // Drei bis fünf Boote einer Art (Feld group in den Bootsdaten) kommen zusammen im Konvoi und wollen am
  // selben Steg liegen. Liegen alle an einem Steg, gibt jede Crew zusammen Anker mehr, wird die Gruppe
  // aufgeteilt (oder ein Boot weggeschickt), getrennt Anker weniger. Die Flottille ersetzt Boote des Tages,
  // es kommen nicht mehr Gäste. Auswahl aus Seed und Tag, verbraucht keinen Spielzufall.
  //   anteil      Anteil der Tage mit einer Flottille je Hafenstufe (ab abStufe)
  //   fruehestens, spaetestens  Ankunft des ersten Boots als Tagesanteil
  //   abstand     Sekunden Spielzeit zwischen zwei Booten im Konvoi
  flottillen: {
    abStufe: 3,
    anteil: { 3: 0.15, 4: 0.2, 5: 0.22, 6: 0.25 },
    fruehestens: 0.35, spaetestens: 0.75,
    abstand: 2.5,
    zusammen: 0.5,
    getrennt: 0.5,
  },

  // ---------------------------------------------------------------- Havaristen (P37, docs/havarie.md)
  // Ein Boot mit Schaden (Motor, Ruder, Leine in der Schraube, Mast) treibt vor der Einfahrt. Der Spieler gibt
  // ihm eine Box, ein Helfer (Fischer, Arbeitsboot oder das Rettungsboot der Seenotretter-Station) schleppt es
  // hinein. Es zahlt Liegegeld und Schlepplohn, bewertet besser und wird gleich Stammgast; mit Werft bleibt es
  // zur Reparatur länger (Dienst der Werft). Auswahl aus Seed und Tag, verbraucht keinen Spielzufall.
  //   anteil      Anteil der Tage mit einem Havaristen je Hafenstufe (ab abStufe)
  //   pause       so viele Tage mindestens von einem Havaristen zum nächsten
  //   fruehestens, spaetestens  wann er auftaucht (Tagesanteil)
  //   frist       so viele Sekunden steht die Meldung sichtbar, dann holt ihn ein fremder Helfer
  //   anker       Anker mehr auf seine Bewertung (in Not aufgenommen)
  //   schlepplohn Betrag je Klasse, den er für den Schlepp zahlt (Tagesabschluss: Sonstiges)
  havarie: {
    abStufe: 2,
    anteil: { 2: 0.1, 3: 0.12, 4: 0.12, 5: 0.12, 6: 0.12 },
    pause: 3,
    fruehestens: 0.12, spaetestens: 0.55,
    frist: 45,
    anker: 1,
    schlepplohn: { S: 30, M: 60, L: 90 },
  },

  // ---------------------------------------------------------------- Spätankömmling (P53, docs/spaetankoemmling.md)
  // An manchen Saisonabenden kommt der letzte Übernachter des Tages erst nach Sonnenuntergang: Er läuft
  // mit Positionslichtern und Taschenlampe ein. Es kommt kein Boot mehr als sonst (das Boot ist eines
  // der Boote des Tages, nur später), Auswahl aus Seed und Tag, verbraucht keinen Spielzufall.
  //   abTag       frühestens an diesem Spieltag (Einstieg und erste Tage bleiben ruhig)
  //   anteil      Anteil der Saisonabende, an denen einer kommen kann; es kommt nur, wenn das letzte Boot
  //               des Tages ein passender Übernachter ist (so etwa jeder dritte Abend)
  //   ankunft     [von, bis] Sekunden nach Beginn des Abends, wann er draußen auftaucht
  //   arten       nur Boote mit Kajüte und Lichtern (kein Ruderboot, Tretboot oder Jolle in der Nacht, kein
  //               großes Schiff; in Stufe 1 gibt es deshalb noch keinen Spätankömmling)
  //   rest        so viele Sekunden vor dem Morgen hält die Nacht an (etwa 23 Uhr), solange er
  //               noch unterwegs ist und eine passende Box frei ist
  //   haltMax     höchstens so viele Sekunden Spielzeit hält die Nacht an
  //   anker       Anker mehr auf seine Bewertung, wenn er noch in der Nacht eine Box bekommt
  spaetankoemmling: {
    abTag: 3,
    anteil: 0.5,
    ankunft: [1, 4],
    arten: ['segelyacht', 'motorboot', 'motoryacht', 'mehrrumpf'],
    rest: 4,
    haltMax: 90,
    anker: 0.25,
  },

  // ---------------------------------------------------------------- Services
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
  services: {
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
      { kosten: 14000, wirkung: { kunden: { anteil: 0.45, preis: 9, wetter: { regen: 0.7, sturm: 0.3 } }, tagesgaeste: 30, ruf: 0.05 } },
      // Ladenzeile mit Markthalle
      { kosten: 32000, ruf: 4.4, wirkung: { kunden: { anteil: 0.7, preis: 11, wetter: { regen: 0.85, sturm: 0.4 } }, tagesgaeste: 60, ruf: 0.1, synergie: [{ id: 'fischhalle', faktor: 1.1 }] } },
    ] },
    // P93, Stufe 7: Hafenbad statt Markthalle (Wahlplatz 'promenadenplatz', data/services.js WAHLPLAETZE). Gleicher
    // Preis wie die Markthalle; verdient an Sonnentagen mehr, bei Regen fast nichts; mehr Ruf und mehr kleine
    // Familienboote statt Tagesgästen in den Läden. Wechsel nur im Winter für die Hälfte (umbauAnteil).
    hafenbad: { abStufe: 7, stufen: [   // Hafenbad
      // Hafenbad
      { kosten: 32000, ruf: 4.4, wirkung: { proTag: 700, wetter: { regen: 0.2, sturm: 0 }, ruf: 0.15, gaeste: { S: 1.1, M: 1.05 }, hafenfest: 1.2 } },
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
  },


  // ---------------------------------------------------------------- Ereignisse
  // Alle Zahlen der Ereignisse (Texte und Wetterbild in data/events.js, Logik in events/scheduler.js).
  //   abStufe     ab dieser Ausbaustufe möglich
  //   alleTage    mittlerer Abstand in Tagen (Zufall streut um +- ablauf.streuung)
  //   dauer       Länge in Tagen
  //   vorrang     wenn mehrere fällig sind, gewinnt der größere Wert
  //   braucht     optional: Service, der gebaut sein muss
  //   saison      Saisontage [von, bis], an denen das Ereignis liegen darf
  //   ankuendigen Tage vorher angekündigt (Standard 1)
  //   wirkung     auf die Spielregeln, Felder wie DEFAULT_MODS in data/events.js
  //   schutz      Service, der die schlechten Folgen mindert: faktor je Ausbaustufe (1 = volle Folgen).
  //               Gibt es den stufenlosen Sturmschutz der Services (services.*.wirkung.sturmschutz),
  //               gilt der: Folgen = 1 - Sturmschutz.
  ereignisse: {
    ablauf: { ruhigeTage: 1, ersterTag: 2, streuung: 0.3 },
    nebel:     { abStufe: 1, alleTage: 9, dauer: 1, vorrang: 1, saison: [1, 16],
                 wirkung: { arrivalFactor: 0.7, extraNights: 1 } },
    sommertag: { abStufe: 1, alleTage: 8, dauer: 1, vorrang: 2, saison: [3, 14],
                 wirkung: { arrivalFactor: 1.25, sizeFactor: { S: 2, M: 1.2 }, visitorFactor: 1.5, serviceIncomeFactor: 1.3 } },
    sturm:     { abStufe: 3, alleTage: 8, dauer: 1, vorrang: 4, saison: [2, 16],
                 wirkung: { seaArrivals: false, extraNights: 1, satisfaction: { outer: -1 } },
                 schutz: { durch: 'seenotretter', faktor: [1, 0.5, 0] } },
    regatta:   { abStufe: 3, braucht: 'segelclub', alleTage: 9, dauer: 1, vorrang: 5, ankuendigen: 2, saison: [2, 16],
                 // kindFactor: Schlüssel sind die Bootsarten (kind) aus data/boat-catalog.js
                 wirkung: { arrivalFactor: 1.6, kindFactor: { jolle: 3, segelyacht: 3, mehrrumpf: 2 },
                   visitorFactor: 1.5, serviceIncomeFactor: 1.3, ratingBonus: 0.25 },
                 // Vorbereiten (events/vorbereiten.js): so viele Plätze je Stufe für Segler freihalten,
                 // jedes Segelboot darauf zahlt einmal Startgeld je Klasse (Klassen ohne Betrag nehmen nicht teil)
                 vorbereiten: { plaetze: { 3: 3, 4: 4, 5: 5, 6: 6 }, startgeld: { S: 8, M: 15, L: 25 } } },
    // Hafenfest (P38, F12): kommt nicht von selbst (selbst), der Spieler setzt es einmal je Saison an
    // (features/hafenfest.js). saison: erlaubte Saisontage. Traditionssegler (XL) kommen erst ab Stufe 5.
    hafenfest: { abStufe: 3, selbst: true, alleTage: 18, dauer: 1, vorrang: 4, saison: [3, 15],
                 wirkung: { arrivalFactor: 1.5, kindFactor: { traditionssegler: 6 }, sizeFactor: { XL: 2 },
                   visitorFactor: 1.6, serviceIncomeFactor: 1.3, ratingBonus: 0.1 },
                 menschen: { ort: 1.5, abends: { ort: 1.6 } },
                 // eigen: vorlauf = frühestens so viele Tage nach heute. kosten je Ausbaustufe 1 bis 6, beim
                 // Ansetzen bezahlt (Tagesabschluss: Ausgaben "Hafenfest"); absagen bis zum Vorabend gibt
                 // erstattung (Anteil) zurück. Teile wirken zusätzlich zur Wirkung oben: Faktoren
                 // multiplizieren sich, ratingBonus und extraNights zählen dazu. menschen: mehr Leute an Land.
                 // standgeld: Markt bringt abends Geld je Ausbaustufe (Einnahmen: Sonstiges, "hafenfest").
                 eigen: {
                   vorlauf: 2, erstattung: 0.5,
                   kosten: [0, 0, 150, 350, 600, 900],
                   teile: {
                     schmuck:   { kosten: [0, 0, 80, 180, 320, 480], wirkung: { ratingBonus: 0.25 } },
                     musik:     { kosten: [0, 0, 120, 260, 450, 650], wirkung: { visitorFactor: 1.5 }, menschen: 1.4 },
                     markt:     { kosten: [0, 0, 100, 220, 380, 560], standgeld: [0, 0, 160, 340, 560, 820],
                                  wirkung: { serviceIncomeFactor: 1.3 } },
                     feuerwerk: { kosten: [0, 0, 180, 380, 650, 950], wirkung: { extraNights: 1 } },
                   },
                 } },
    // ---- Neue Ereignisse (P24, F17) und Bindung an Bauten (G7) ----------------------------------
    // menschen: mehr Spaziergänger (ort) und Badegäste (strand) im Bild (render/people.js), abends: wer bleibt.
    // bauten: gebaute Services machen das Ereignis größer. Je Bau und Ereignistag abends Geld (proTag je
    // Ausbaustufe des Baus), dazu optional mehr Wirkung (wirkung wird zur Wirkung des Ereignisses gemischt).
    // Ohne den Bau nennt die Ankündigung, was er bringen würde (events/vorbereiten.js baubonus).
    // Mittsommer: die hellste Nacht des Jahres, einmal je Saison um den Saisontag 7 (Saisonmitte)
    // amTag: fester Saisontag, die anderen Ereignisse halten davor und danach Abstand
    mittsommer: { abStufe: 2, amTag: 7, alleTage: 18, dauer: 1, vorrang: 6, saison: [7, 7],
                  wirkung: { arrivalFactor: 1.15, visitorFactor: 1.6, serviceIncomeFactor: 1.3, extraNights: 1 },
                  menschen: { ort: 1.5, strand: 2, abends: { ort: 1.6, strand: 3 } },
                  bauten: { grillplatz: { proTag: [60], text: 'Mittsommerfeuer am Grillplatz' },
                            eisdiele: { proTag: [40, 70], text: 'Eis bis in die Nacht' } } },
    // Heringstage: Frühjahrsfang, nur mit Räucherei (sie ist der Grund für das Fest)
    heringstage: { abStufe: 2, braucht: 'raeucherei', amTag: 3, alleTage: 18, dauer: 1, vorrang: 5, saison: [3, 3],
                   wirkung: { visitorFactor: 1.5, serviceIncomeFactor: 1.2, kindFactor: { M4: 2 } },
                   menschen: { ort: 1.6 },
                   bauten: { raeucherei: { proTag: [70, 140], text: 'Räucherei: Heringsbrötchen' },
                             fischhalle: { proTag: [120, 200], text: 'Fischhalle: Heringsmarkt' } } },
    // Holzboot-Treffen: Klassiker aus Holz und Ruderboote, mit Museumshafen auch Traditionssegler
    holzboote: { abStufe: 3, alleTage: 11, dauer: 1, vorrang: 5, saison: [3, 15],
                 wirkung: { arrivalFactor: 1.2, kindFactor: { M2: 5, S1: 2 }, visitorFactor: 1.3, ratingBonus: 0.15 },
                 menschen: { ort: 1.3 },
                 bauten: { museumshafen: { proTag: [150, 250], text: 'Museumshafen: Holzboote ansehen',
                                           wirkung: { kindFactor: { traditionssegler: 3 }, visitorFactor: 1.3 } },
                           slip: { proTag: [30, 50], text: 'Slipanlage: Holzboote zu Wasser' },
                           segelmacher: { proTag: [60, 90], text: 'Segelmacher: alte Segel flicken' } } },
    // Hanse-Woche (G9): selten und groß, zehn Tage vorher angekündigt, einmal im Jahr ab Stufe 5.
    // Plant sich neben den anderen Ereignissen (ab fünf Tagen Ankündigung: eigener Platz im Planer), die halten Abstand.
    // vorbereiten: so viele große Plätze (für L und XL) bis zum Start freihalten; jedes große Schiff
    // darauf zahlt einmal Festgeld je Klasse.
    hansewoche: { abStufe: 5, alleTage: 18, dauer: 2, vorrang: 9, ankuendigen: 5, saison: [11, 15],
                  wirkung: { arrivalFactor: 1.5, kindFactor: { traditionssegler: 6, M2: 2 }, sizeFactor: { XL: 2, L: 1.3 },
                    visitorFactor: 2.2, serviceIncomeFactor: 1.6, ratingBonus: 0.3 },
                  menschen: { ort: 2, strand: 1.4, abends: { ort: 1.6 } },
                  bauten: { museumshafen: { proTag: [300, 500], text: 'Museumshafen: Hanse-Markt am Kai' },
                            hafencafe: { proTag: [80, 120], text: 'Hafencafé: Festgäste' } },
                  vorbereiten: { plaetze: { 5: 3, 6: 4 }, festgeld: { L: 40, XL: 90 } } },
    // ---- Nordsee (P89): eigene Feste statt Mittsommer, Heringstage und Hanse-Woche ------------------------
    // Gleiche Zahlen wie das Gegenstück an der Ostsee (Balancing gleich), nur die Bauten passen zur Nordsee.
    // Welches Revier ein Ereignis hat, steht in data/events.js (revier).
    // Krabbenfest: am festen Saisontag 7 wie Mittsommer; abends Laternen am Kai (events/laternen.js)
    krabbenfest: { abStufe: 2, amTag: 7, alleTage: 18, dauer: 1, vorrang: 6, saison: [7, 7],
                   wirkung: { arrivalFactor: 1.15, visitorFactor: 1.6, serviceIncomeFactor: 1.3, extraNights: 1 },
                   menschen: { ort: 1.6, strand: 1.5, abends: { ort: 1.8, strand: 1.5 } },
                   bauten: { fischhalle: { proTag: [60, 100], text: 'Fischhalle: Krabbenpulen um die Wette' },
                             hafencafe: { proTag: [40, 70], text: 'Hafencafé: Krabbenbrötchen' } } },
    // Matjestage: der erste Matjes der Saison, nur mit Räucherei (wie die Heringstage)
    matjestage: { abStufe: 2, braucht: 'raeucherei', amTag: 3, alleTage: 18, dauer: 1, vorrang: 5, saison: [3, 3],
                  wirkung: { visitorFactor: 1.5, serviceIncomeFactor: 1.2, kindFactor: { M4: 2 } },
                  menschen: { ort: 1.6 },
                  bauten: { raeucherei: { proTag: [70, 140], text: 'Räucherei: Matjesbrötchen' },
                            fischhalle: { proTag: [120, 200], text: 'Fischhalle: Matjesmarkt' } } },
    // Kutterkorso: groß, einmal im Jahr ab Stufe 5 wie die Hanse-Woche. Die Kutter laufen geschmückt aus
    // (render/kutterkorso.js), große Gastschiffe kommen; Plätze freihalten wie zur Hanse-Woche.
    kutterkorso: { abStufe: 5, alleTage: 18, dauer: 2, vorrang: 9, ankuendigen: 5, saison: [11, 15],
                   wirkung: { arrivalFactor: 1.5, kindFactor: { traditionssegler: 6, M2: 2 }, sizeFactor: { XL: 2, L: 1.3 },
                     visitorFactor: 2.2, serviceIncomeFactor: 1.6, ratingBonus: 0.3 },
                   menschen: { ort: 2, strand: 1.4, abends: { ort: 1.6 } },
                   bauten: { fischhalle: { proTag: [300, 500], text: 'Fischhalle: Krabbenmarkt am Kai' },
                             hafencafe: { proTag: [80, 120], text: 'Hafencafé: Festgäste' } },
                   vorbereiten: { plaetze: { 5: 3, 6: 4 }, festgeld: { L: 40, XL: 90 } } },
    // Nachspiel (G3): nach dem letzten Ereignistag wirkt etwas nach (tage, wirkung). Wer vorbereitet war
    // (Sturmklar, Plätze freigehalten), bekommt zusätzlich wirkungVorbereitet. Steht im Wetterbericht.
    nachspiel: {
      sturm:      { tage: 1, wirkung: { arrivalFactor: 1.4 },
                    wirkungVorbereitet: { ratingBonus: 0.15 } },
      regatta:    { tage: 1, wirkung: { kindFactor: { jolle: 1.5, segelyacht: 1.5 } },
                    wirkungVorbereitet: { ratingBonus: 0.1 } },
      hafenfest:  { tage: 2, wirkung: { arrivalFactor: 1.15, visitorFactor: 1.3 } },
      hansewoche: { tage: 2, wirkung: { arrivalFactor: 1.2, visitorFactor: 1.4, kindFactor: { traditionssegler: 2 } },
                    wirkungVorbereitet: { ratingBonus: 0.1 } },
      kutterkorso: { tage: 2, wirkung: { arrivalFactor: 1.2, visitorFactor: 1.4, kindFactor: { traditionssegler: 2 } },
                     wirkungVorbereitet: { ratingBonus: 0.1 } },
    },
    // Wintertage: Boote im Winterlager, kaum Gäste
    winter:    { wirkung: { winter: true, arrivalFactor: 0.15, visitorFactor: 0.3, serviceIncomeFactor: 0.5 } },
  },

  // ---------------------------------------------------------------- Winterarbeiten (P20)
  // Am ersten Wintertag liegen drei Aufträge zur Wahl, jeder wirkt die ganze nächste Saison
  // (werbung nur im Frühling). kosten je Ausbaustufe 1 bis 6. Logik in web/js/features/winter.js,
  // Beschreibung in docs/winter.md.
  winterarbeiten: {
    // Einen Steg überholen: Gäste an diesem Steg bewerten um bonus Anker besser
    steg:     { kosten: [25, 100, 290, 720, 1400, 2300], bonus: 0.3 },
    // Frühjahrswerbung in Segelvereinen: im Frühling (Saisontag 1 bis bisTag) kommen mehr Boote
    werbung:  { kosten: [20, 80, 220, 580, 1200, 1900], faktor: 1.25, bisTag: 4 },
    // Sanitär winterfest machen: Gäste mit Wunsch Toilette oder Dusche bewerten um bonus Anker besser
    sanitaer: { kosten: [20, 70, 200, 500, 990, 1600], bonus: 0.2, wuensche: ['wc', 'dusche'] },
    // Fahrrinne ausbaggern: große Boote kommen öfter (Faktor je Klasse), ab Stufe 3. Nicht verwechseln mit
    // dem Ausbaggern einzelner Stege (baggern, P29), das Plätze tiefer macht
    baggern:  { abStufe: 3, kosten: [0, 0, 400, 990, 1900, 3100], faktor: 1.25, klassen: ['L', 'XL'] },
  },

  // ---------------------------------------------------------------- Seltene Besucher (P40, F16)
  // Selten läuft ein besonderes Schiff ein und will einen Ehrenplatz (längsseits am Stegkopf oder am
  // Kai), dazu schwimmen manchmal Schwäne oder ein Schweinswal durchs Bild. Alles ist Fotomotiv für das
  // Logbuch. Logik in web/js/features/besucher-regeln.js, Beschreibung in docs/besucher.md.
  // Zufall aus Seed und Tag (kein Spielzufall): Zeitraffer und Rechnung bleiben gleich.
  seltenerBesuch: {
    // Anteil der Saisontage mit einem besonderen Schiff je Stufe (nie am ersten Tag, nie im Winter)
    anteil: { 1: 0, 2: 0.1, 3: 0.12, 4: 0.12, 5: 0.12, 6: 0.12 },
    pause: 3,               // mindestens so viele Tage zwischen zwei Schiffen
    neuGewicht: 4,          // ein Schiff, das noch nie im Hafen war, kommt so viel öfter
    ankunft: [0.3, 0.7],    // Ankunft im Tag (Anteil der Tageslänge), lieber nachmittags
    // Schiffe: ab Stufe, Nächte, Wünsche (ehrenplatz = Stirnplatz am Stegkopf oder Kai; die anderen nur,
    // wenn die Stufe sie kennt), Gewicht beim Auswählen, Leute an Bord, die zum Schauen kommen (Tagesgäste)
    schiffe: {
      weltumsegler:     { abStufe: 2, naechte: 3, wuensche: ['ehrenplatz', 'wasser', 'dusche', 'waesche'], gewicht: 1, tagesgaeste: 0 },
      museumsschiff:    { abStufe: 3, naechte: 2, wuensche: ['ehrenplatz', 'wasser'], gewicht: 1, tagesgaeste: 12 },
      forschungsschiff: { abStufe: 4, naechte: 2, wuensche: ['ehrenplatz', 'strom', 'wlan'], gewicht: 1, tagesgaeste: 0 },
      koenigsyacht:     { abStufe: 5, naechte: 1, wuensche: ['ehrenplatz', 'strom', 'wasser', 'essen'], gewicht: 0.7, tagesgaeste: 0 },
    },
    // Schaulustige: Liegt das Schiff am Ehrenplatz, kommen Leute aus dem Ort schauen und kaufen ein.
    // geld je Abend und Stufe 1 bis 6 (Quelle sonstiges), leute = Figuren am Platz (nur Bild).
    zuschauer: { geld: [0, 30, 60, 110, 180, 260], leute: 10, faktor: { koenigsyacht: 2, museumsschiff: 1.5 } },   // faktor: so viel mehr Schaulustige
    // Tiere als Fotomotiv: ab Stufe, Anteil der Tage, erlaubte Saisontage, Uhrzeit (Anteil des Tages), Dauer in Spielsekunden
    tiere: {
      schwaene:    { abStufe: 1, anteil: 0.15, saison: [2, 13], zeit: [0.1, 0.55], dauer: 160 },
      schweinswal: { abStufe: 3, anteil: 0.12, saison: [1, 16], zeit: [0.1, 0.6], dauer: 100 },
      // Seehunde (Nordsee, P89, statt der Schwäne): liegen länger auf der Sandbank, darum längere Dauer
      seehunde:    { abStufe: 1, anteil: 0.15, saison: [2, 15], zeit: [0.1, 0.5], dauer: 240 },
    },
    // Foto für das Logbuch: das Motiv muss im Bild sein (Mitte des Bildes, Rand frei) und groß genug
    foto: { rand: 0.08, mindestGroesse: 0.06 },
  },

  // ---------------------------------------------------------------- Jugendtraining (P39, F13)
  // Mit Segelclub und Slipanlage segeln an festen Tagen Optimisten (ab der Segelschule auch Jollen) als
  // Gruppe aus dem Hafen, trainieren draußen und kommen zurück. Das Trainerboot braucht für den Tag eine
  // Box, die der Spieler vergibt. Logik features/jugendtraining.js, Beschreibung docs/jugendtraining.md.
  jugendtraining: {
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
  },

  // ---------------------------------------------------------------- Fotoaufträge und Postkarten (P43)
  // Logik in web/js/features/fotoauftraege-regeln.js, Beschreibung in docs/fotoauftraege.md.
  // Ein Postkartenverlag bestellt ab und zu ein Foto; im Fotomodus (P) wird es zur Postkarte, der Verlag
  // zahlt einmal ein Honorar. Der Zeitraffer-Bot fotografiert nie, das Balancing bleibt gleich.
  fotoauftraege: {
    abTag: 2,                 // erster Auftrag frühestens am Morgen dieses Spieltags (Tag 1 gehört dem Einstieg)
    dauerTage: 3,             // so viele Spieltage gilt ein Auftrag, der erste mitgezählt
    pauseTage: 1,             // danach so viele Tage ohne neuen Auftrag
    // Honorar je Ausbaustufe, etwa ein gutes mittleres Tagesziel
    honorar: { 1: 25, 2: 45, 3: 80, 4: 120, 5: 170, 6: 240 },
    sonderFaktor: 1.5,        // Sonderauftrag für einen besonderen Tag (Besuch, Großschiff, Ereignis)
    nachdruckFaktor: 0.5,     // Motiv schon als Postkarte da: Nachdruck mit neuem Bild
    // Bild: Motiv mindestens so weit vom Rand (Anteil der halben Bildbreite), Mindestgröße (Anteil der kürzeren Seite)
    // regenMax: ab dieser Regenstärke (0 bis 1, Ereignis 'weather') gibt es kein Sonnenuntergangs- oder Morgenbild
    foto: { rand: 0.1, mindestGroesse: 0.07, regenMax: 0.3 },
    abend: [18.5, 21.5],      // Uhrzeit für den Sonnenuntergang
    morgen: [6.5, 8.5],       // Uhrzeit für die Morgenstimmung
    mindestBoote: 3,          // so viele Boote mindestens im Bild (Stimmungsbilder)
    vollerSteg: { mindestPlaetze: 4 },
    ganzerHafen: { anteil: 0.85, mindestBoote: 4 },
    anlegen: { abstand: 50 }, // Meter bis zum Platz
  },

  // ---------------------------------------------------------------- Naturecke am Schilf (P52, F39)
  // Neben dem Hafen wächst ein Schilfgürtel (Lage: render/landschaft/naturecke-lage.js). Ab abStufe entscheidet
  // der Spieler einmal und endgültig (Baumenü, Reiter Hafen): schützen oder bebauen. Logik in
  // features/naturecke-regeln.js, Beschreibung docs/naturecke.md.
  // schuetzen: Bohlenweg mit Beobachtungshütte. Jeder Gast, der einen Abend im Hafen lag, bewertet um anker besser.
  // bebauen: Ufer aufschütten, Park- und Trailerplatz. Jeden Abend in der Saison grund[Stufe] plus jeGast für
  // jedes Gastboot, das an diesem Abend im Hafen liegt (Autos und Trailer der Crews).
  naturecke: {
    abStufe: 2,
    schuetzen: { kosten: 300, anker: 0.1 },
    bebauen: { kosten: 900, grund: [0, 0, 20, 50, 90, 140, 200], jeGast: 2 },
  },

  // ---------------------------------------------------------------- Endlosspiel (P16)
  // Nach dem Abschluss der Region geht das Spiel weiter: jede Saison neue Saisonziele.
  // Logik in web/js/features/aufstieg.js, Beschreibung in docs/aufstieg.md.
  // Gemessen mit tools/balance.mjs --verlauf (geschickter Spieler, Stufe 6 voll ausgebaut):
  // etwa 30 Gäste und 10.000 € am Tag (P17: 16-Tage-Saison, Kosten x0,45), Ruf nahe 5, 7 bis 9 Besuche großer Schiffe je Saison.
  // start = Ziel der ersten Saison, jeSaison = Zuwachs je weitere Saison, max = Obergrenze.
  // Beginnt das Endlosspiel mitten in der Saison, gelten die Zählziele anteilig für die
  // restlichen Tage; sind es weniger als mindestTage, beginnen die Ziele mit der nächsten Saison.
  // ---------------------------------------------------------------- Nordsee (P57)
  // Zweites Revier mit Ebbe und Flut. Regeln ohne Grafik: web/js/features/gezeiten-regeln.js, im Browser
  // web/js/features/gezeiten.js; Beschreibung docs/nordsee.md. Alle Zahlen des Reviers stehen nur hier
  // (andere Pakete ändern diesen Block nicht, P57 ändert nichts außerhalb davon).
  // Alles wirkt nur in einem Nordsee-Hafen (state.region 'nordsee'); die Ostsee bleibt unverändert.
  nordsee: {
    // Revierfaktoren (wie Modifikatoren): Hafengeld und Zahl der Ankünfte mal, Bootsarten (type.kind) mal.
    // An der Nordsee liegen mehr Kutter und Mehrrumpfboote (fallen gut trocken), weniger Kielyachten.
    // Die kleinen Sielhäfen sind etwas günstiger als Ostsee-Marinas. Angleich 29.11. (Zeitraffer 0ae327e8: Nordsee
    // 5 bis 9 Tage schneller, weniger Abweisungen): Hafengeld 1,1 auf 0,9, Ankünfte 0,9 auf 1,0, Startgeld kleiner.
    // Wer auf die Flut wartet, verliert keine Geduld; darum weist die Nordsee trotzdem etwas weniger ab.
    hafengeld: 0.9,
    ankuenfte: 1.0,
    arten: { fischer: 2.0, mehrrumpf: 1.6, motorboot: 1.2, segelyacht: 0.8 },
    // Ebbe und Flut: Wasserstand in Metern über Seekartennull (mittleres Niedrigwasser). Die Tiefen der
    // Hafendaten gelten bei Niedrigwasser. Die Uhrzeit im Spiel folgt dem Tageslauf (6:30 bis 19:00 Tag),
    // nachts läuft die Tide in der kurzen Nacht weiter: Hochwasser kommt jeden Tag rund 50 Minuten später.
    // springNippTage: einmal Spring- und Nipptide in so vielen Tagen; springFaktor: so viel mehr (Spring)
    // oder weniger (Nipp) Hub als im Mittel.
    gezeiten: { hub: 2.8, periodeStunden: 12.42, hochwasserTag1: 9.5, springNippTage: 14.8, springFaktor: 0.2 },
    // Trockenfallplätze (K4): an der Nordsee liegt das Bojenfeld auf einer Plate im Watt. suche: so viel Wasser
    // (Meter unter dem mittleren Wasser) braucht der Ort mindestens, an dem das Feld liegt; platte: dort liegt
    // der Grund der Plate (Meter unter dem mittleren Wasser), bei Niedrigwasser liegen die Boote trocken.
    // Nur Boote ohne tiefen Kiel (arten) dürfen dort liegen; sie kommen nur hin und weg, wenn über der Plate
    // genug Wasser steht (Tiefgang plus Wasser unter dem Kiel). kreisM: Schwoikreis im Watt.
    // bonus: so viel mehr Anker in der Bewertung je Bootsart (Kutter fallen gern trocken, wie zu Hause).
    // Schleuse (Ausbau zu Stufe 3, im Durchstich oder an offener Küste als Seeschleuse): Das Tor öffnet im Takt. Alle takt Sekunden
    // Spielzeit steht es offen Sekunden lang offen; wer ein- oder ausläuft, wartet auf die nächste Schleusung.
    // namen: Namen der Stufe 3 und ihres Ausbaus an der Nordsee (Küste mit Durchstich / offene Küste).
    // stufenNamen: Namen der ersten Stufen an der Nordsee. "am See" stimmte dort nicht: Der Hafen liegt von
    // Anfang an an einem Priel im Watt (Prüfwelle 29.11.); der Ausbau aus Stufe 1 heißt wie Stufe 2.
    stufenNamen: { 1: 'Bootssteg am Priel', 2: 'Dorfhafen am Priel' },
    schleuse: { abStufe: 3, takt: 16, offen: 7,
      namen: { ausbau: 'Durchstich mit Schleuse', ausbauOffen: 'Seeschleuse zwischen den Molen', stufe: 'Hafen mit Schleuse', stufeOffen: 'Hafen mit Seeschleuse' } },
    // Freischalten und Start (Teil 5): Die Nordsee wird frei, sobald ein Ostsee-Hafen Stufe abStufe erreicht.
    // Startgeld eines neuen Nordsee-Hafens aus dem Ruf des besten Ostsee-Hafens: je Anker geldJeAnker Euro,
    // auf volle Hundert gerundet, mindestens geldMin, höchstens geldMax (save/reviere.js).
    start: { abStufe: 5, geldJeAnker: 200, geldMin: 600, geldMax: 1000 },
    trockenfallen: { suche: 0.2, platte: 0.55, kreisM: 7, arten: ['ruderboot', 'paddelboot', 'beiboot', 'jolle', 'motorboot', 'fischer'], bonus: { fischer: 0.3, motorboot: 0.1 } },
    // Zufahrt (Priel durchs Watt, ab Stufe 3 Fahrrinne und Schleuse): Wassertiefe bei Niedrigwasser je Stufe.
    // Ein- und Auslaufen geht nur, wenn zufahrt + Wasserstand >= Tiefgang + passregel.wasserUnterKiel.
    // Wer nicht hindurch kann, wartet an der Boje (ohne Geduldverlust) oder bleibt in der Box, bis die Flut kommt.
    zufahrt: { 1: 0, 2: 0.2, 3: 1.2, 4: 1.6, 5: 2.4, 6: 2.8 },
    // So viele der Boote, deren Ankunft bei Niedrigwasser läge, legen sie ins Tidenfenster (Skipper planen
    // mit dem Tidenkalender); die übrigen kommen zu früh und warten an der Boje auf die Flut.
    planen: 0.75,
  },

  endlos: {
    mindestTage: 4,
    ziele: {
      gaeste:       { start: 450,    jeSaison: 30,    max: 600 },
      ruf:          { start: 4.5,    jeSaison: 0.05,  max: 4.8 },
      grossschiffe: { start: 5,      jeSaison: 1,     max: 8 },
      einnahmen:    { start: 300000, jeSaison: 10000, max: 360000 },   // in ungeraden Saisons
      xl:           { start: 15,     jeSaison: 1,     max: 25 },       // in geraden Saisons, Ziel auf 5 gerundet: 20, ab Saison 8 25
    },
    belohnung: { jeZiel: 7000, alleZiele: 14000 },
    // Rang nach gesammelten Sternen (ein Stern je erreichtem Saisonziel)
    raenge: [
      { sterne: 0,  titel: 'Hafenmeister' },
      { sterne: 4,  titel: 'Leitender Hafenmeister' },
      { sterne: 10, titel: 'Hafenkapitän' },
      { sterne: 18, titel: 'Hafendirektor' },
      { sterne: 28, titel: 'Ehrenhafenmeister' },
    ],
  },
};

export default ECONOMY;
