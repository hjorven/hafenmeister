// ECONOMY.ereignisse: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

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
export default {
  ablauf: { ruhigeTage: 1, ersterTag: 2, streuung: 0.3 },
  nebel:     { abStufe: 1, alleTage: 9, dauer: 1, vorrang: 1, saison: [1, 16],
               wirkung: { arrivalFactor: 0.7, extraNights: 1 } },
  sommertag: { abStufe: 1, alleTage: 8, dauer: 1, vorrang: 2, saison: [3, 14],
               wirkung: { arrivalFactor: 1.25, sizeFactor: { S: 2, M: 1.2 }, visitorFactor: 1.5, serviceIncomeFactor: 1.3 } },
  // Sturm (W2-31): seaArrivals false sperrt die Großschiffe und Besucher von See (fromSea), Flottillen und
  // Spätankömmlinge; von den übrigen Gästen läuft nur arrivalFactor ein (wenige, die Schutz suchen).
  // Wer schon an der Boje oder auf der Reede wartet, darf weiter herein. windstau: an der Nordsee steht das
  // Wasser am Sturmtag so viele Meter höher (Regeln und Bild, features/gezeiten-regeln.js).
  sturm:     { abStufe: 3, alleTage: 8, dauer: 1, vorrang: 4, saison: [2, 16],
               wirkung: { seaArrivals: false, arrivalFactor: 0.15, extraNights: 1, satisfaction: { outer: -1 } },
               schutz: { durch: 'seenotretter', faktor: [1, 0.5, 0] },
               windstau: 0.8 },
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
               // eigen: vorlauf = frühestens so viele Tage nach heute. kosten je Ausbaustufe 1 bis 9 (ab Stufe 7 im
               // Verhältnis zu ECONOMY.endlos.tageswert wie in Stufe 6, W2-31), beim
               // Ansetzen bezahlt (Tagesabschluss: Ausgaben "Hafenfest"); absagen bis zum Vorabend gibt
               // erstattung (Anteil) zurück. Teile wirken zusätzlich zur Wirkung oben: Faktoren
               // multiplizieren sich, ratingBonus und extraNights zählen dazu. menschen: mehr Leute an Land.
               // standgeld: Markt bringt abends Geld je Ausbaustufe (Einnahmen: Sonstiges, "hafenfest").
               eigen: {
                 vorlauf: 2, erstattung: 0.5,
                 kosten: [0, 0, 150, 350, 600, 900, 1300, 1500, 1900],
                 teile: {
                   schmuck:   { kosten: [0, 0, 80, 180, 320, 480, 670, 820, 1020], wirkung: { ratingBonus: 0.25 } },
                   musik:     { kosten: [0, 0, 120, 260, 450, 650, 910, 1100, 1390], wirkung: { visitorFactor: 1.5 }, menschen: 1.4 },
                   markt:     { kosten: [0, 0, 100, 220, 380, 560, 780, 950, 1190], standgeld: [0, 0, 160, 340, 560, 820, 1150, 1390, 1750],
                                wirkung: { serviceIncomeFactor: 1.3 } },
                   feuerwerk: { kosten: [0, 0, 180, 380, 650, 950, 1330, 1620, 2030], wirkung: { extraNights: 1 } },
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
  // Hanse-Woche (G9): selten und groß, fünf Tage vorher angekündigt (ankuendigen), einmal im Jahr ab Stufe 5.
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
  // Nach dem Sturm läuft doppelt so viel ein, wer draußen gewartet hat (W2-31, holt den gesperrten Tag nach).
  nachspiel: {
    sturm:      { tage: 1, wirkung: { arrivalFactor: 2 },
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
};
