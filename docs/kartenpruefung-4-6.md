# Kartenprüfung Küste 4 bis 6 (29.11.2026)

Thread "Karten 4 bis 6 mit Screenshots prüfen" (einer von fünf Karten-Prüf-Threads, Jorvens Wunsch vom 29.11.:
alle Karten mit Screenshots prüfen, weil zum Beispiel der Durchstich nicht überall gebraucht wird).
Geprüft: Küste 4 Bodden, 5 Schären, 6 Steilküste.

## Umfang

| Was | Wie | Umfang |
|---|---|---|
| Spiel im Browser, Startansicht und weite Draufsicht | `?stufe=N&gelaende=K&seed=S`, PC 1440 x 900 und iPhone 13 | Küste 4 bis 6, Seeds 1 bis 3, Stufen 1 bis 7, je PC und Handy (252 Bilder) |
| Stufe 8 Fährhafen | Branch von P71, gleiche Aufrufe | Küste 4 bis 6, Seed 1 |
| Draufsicht aus den Daten: Tiefe, Stege, Plätze, Wartebojen, Ankerplätze, Seezugänge, Seeweg, Anlagenflächen | `node tools/kuesten/karte-bild.mjs <ordner> 4,5,6 1-4 1-7` (neu) | 84 Fälle |
| Fahrwasser, Bojen, Ankerplätze, Seeweg aus mehreren Richtungen | `node tools/seeds-pruefen.mjs 30 1 4,5,6` | 90 Seeds, 0 durchgefallen |
| Stegbilder x Küste (Gasse, Tiefe, liegende Boote) | `node tools/zusammenspiel/stegbilder-kuesten.mjs --form K --seed S` | Küste 4 bis 6, Seeds 1 bis 8, alle 12 Stegbilder: 0 Funde |
| Großschiffe ein und aus | `node tools/grossschiffe/pruefen.cjs --kuesten 4-6 --seeds 1-8` | 24 Karten: 0 Funde |
| Nordsee | `REVIERE.nordsee.kuesten` ist [7, 3, 1, 10, 9]: Küste 4 bis 6 kommen an der Nordsee im Spiel nicht vor | nicht geprüft |

Bilder: `/mnt/project-files/kartenpruefung/kueste-4/`, `kueste-5/`, `kueste-6/` (Ordner `spiel/` mit PC-Draufsicht und
Handy-Startansicht je Seed und Stufe, `karte/` mit den Datenbildern, Übersichtsbögen `sheet-*.png`).

Legende der Datenbilder (`karte-bild.mjs`): grün Land, hellgelb flach unter 1,2 m, dann Blau nach Tiefe (2,5 / 5 / 9 m);
braun Stege, weiß Liegeplätze, rot XL und XXL, gelb Wartebojen, schwarz Ankerplätze, orange Seezugänge,
magenta Seeweg, grau Anlagenflächen, türkis feste Fahrwasserpunkte.

## Ergibt jeder Ausbau dort Sinn?

| Ausbau | Bodden | Schären | Steilküste |
|---|---|---|---|
| Stufe 1 und 2 (Steg, Dorfhafen) | ja, Hafen am Boddenufer | ja, in einer Felsbucht | ja, in einer Mulde unter dem Kliff |
| Stufe 3 (Molen und Wellenbrecher) | ja; kein Durchstich (`engpassArt` = einfahrt auf allen 24 Seeds), Molen schützen im weiten Bodden | ja; Wellenbrecher liegt nur über Wasser, kleine Felsinseln im Becken werden weggebaggert | ja; Becken in die Steilküste gegraben, Kliff bleibt links und rechts stehen |
| Stufe 4 bis 7 | ja, alle Plätze mindestens so tief wie verlangt | ja | ja, das Bachtal mündet auf manchen Seeds in den Yachthafen Ost (passt) |
| Stufe 8 Fähre | ja (Inselfähre im Bodden passt) | ja | ja |
| Seegatt / Seezugang | jeder Bodden-Seed hat einen schmalen Durchlass zur See; 66 Seezugänge, alle 2,5 m | offen nach Norden zwischen den Schären | offen |

Namen (Stufe 1 und 2 "am See") übernimmt der Thread "Karten 7 bis 9" in `data/kuestennamen.js` mit Namen je Küste
(Wunsch von hier: "am Bodden", "in den Schären", "unterm Kliff").

## Funde

| Nr | Fund | Was passiert ist |
|---|---|---|
| K46-1 | Bodden und Schären: Die Pflicht-See vor der Einfahrt (`SEE_NORD`, mindestens 4,6 m) lag im flachen Wasser als scharf begrenztes dunkles Rechteck, wie ein Schwimmbecken (Bodden Seed 4 am deutlichsten, Seed 3 und Schären schwächer) | behoben in `render/landschaft/gelaende.js` `punkt()`: Die Reede läuft nach Westen, Osten und Norden unregelmäßig 30 bis 150 Einheiten weit aus, weich zum Ufer hin; an der Südkante höchstens 60 Einheiten und nicht am Engpass (Seegatt, Durchstich, Nehrung unverändert). Innen wird nichts flacher. Bild unten |
| K46-2 | Kreuzfahrtschiff streift beim Wenden nach dem Ablegen auf Küste 4 Seed 28 Land nördlich der Liegewanne (bekannter Rest aus P84) | Gezählt mit `pruefen.cjs --kuesten 4 --seeds 1-30`: 3 von 30 Bodden-Seeds (18 beim Einlaufen weit draußen im Seegatt, 27 und 28 beim Wenden nach dem Ablegen, 15 bis 24 von 336 Rumpfpunkten). Ursache: Land oder Flachwasser kurz hinter dem Nordrand der Pflicht-See, an einer Stelle, die eine einfache Tiefenregel nicht von harmlosen Seeds trennt. Nicht geändert, weil `pflicht()` und `seedTauglich` gerade der Thread "Karten 1 bis 3" umbaut; offen als Rest P84 |
| K46-3 | Vorbeifahrer-Großschiffe im Bodden ziehen ein sehr langes Kielwasser, das auch über Inseln gezeichnet wird | nicht geändert (gilt für alle Küsten, nur Bild) |
| K46-4 | Fährweg der Inselfähre (P71) als gerade Linie gemessen über Land | kein Fund: Nur der Hafenteil ist fest, der Weg hinaus kommt aus `game.fahrwasser.seeWeg`; P71 hat mit `pruefen.cjs --stufe 8` nachgemessen, 0 Funde für die Fähre |
| K46-6 | Nach dem Merge mit P71 (Stufe 8): Auf Küste 4 Seed 1 berührt die Inselfähre beim Einlaufen mit 1 von 52 Rumpfpunkten den Rand der leeren Liegewanne des Kreuzfahrtschiffs (`pruefen.cjs --stufe 8`, Küste 1 bis 15, Seeds 1 und 3: sonst 0 Funde). Kein Land, keine Pier; ohne diesen PR 0 Funde, der Fährweg unterscheidet sich um wenige Einheiten | behoben in `gelaende.js`: Vor den Großschiffpiers (x -420 bis 80, Nordrand der Pflicht-See) bleibt die Kante wie vor diesem PR (`vorPiers`), dort rechnen Fähre und Kreuzfahrtschiff ihre Wege. Am Engpass (Seegatt-Mündung mit Pricken) greift die Reede ebenfalls nicht (`amEngpass`, Test `gelaendeform.test.mjs`). `grossschiffe.spec.mjs` wieder grün |
| K46-5 | Hafennamen-Vorschlag ("Nehrungshafen", "Dünenhafen") passt nicht zu jeder Küste | bewusst so gelassen: Der Name wird beim neuen Spiel vorgeschlagen, bevor die Küste gewürfelt ist; ein Name darf auch einfach ein Name sein |

![Bodden Seed 4 und Seed 3, Stufe 1, vorher (links) und nachher (rechts)](zusammenspiel/kartenpruefung-reede-bodden.jpg)

Gegenproben nach K46-1: Tests ohne Browser 916 von 916 grün, `seeds-pruefen.mjs 12 1` über alle 15 Küsten (180 Seeds,
0 durchgefallen), Stegbilder x Küste 1 bis 15 Seeds 1 bis 3 ohne Fund, Großschiffe Küste 4 bis 6 Seeds 1 bis 8 ohne Fund, Küste 1 bis 3 und 7 bis 15 Seeds 1 und 3 ohne Fund.

## Kollisionen mit anderen Threads

- `render/landschaft/gelaende.js` `punkt()`: hier nur der Block "Mindesttiefe vor der Einfahrt" (Reede). "Karten 10 bis 12"
  ändert `strasseNehrung` und den Stufe-6-Block, "Karten 1 bis 3" eine Zeile nach dem Straßenblock und `natur.js`.
- Neues Werkzeug `tools/kuesten/karte-bild.mjs` liest nur, ändert nichts.
