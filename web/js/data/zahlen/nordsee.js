// ECONOMY.nordsee: Teil der Spielzahlen, zusammengesetzt in web/js/data/economy.js.
// Einheiten und Regeln: Kopf von economy.js und docs/balancing.md.

// Zweites Revier mit Ebbe und Flut. Regeln ohne Grafik: web/js/features/gezeiten-regeln.js, im Browser
// web/js/features/gezeiten.js; Beschreibung docs/nordsee.md. Alle Zahlen des Reviers stehen nur hier
// (andere Pakete ändern diesen Block nicht, P57 ändert nichts außerhalb davon).
// Alles wirkt nur in einem Nordsee-Hafen (state.region 'nordsee'); die Ostsee bleibt unverändert.
export default {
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
};
