# Balancing

Stand: 15.11.2026, nach Paket P17 Teil 2 (neuer Tagesablauf: Tag 270 s plus 30 s Abend, Saison 16 + 2 Tage, Kurzhalt). Gilt für die erste Region (deutsche Ostsee, Stufen 1 bis 6).

## Wo die Zahlen liegen

**Eine Quelle:** Jede Zahl, die das Spiel braucht, kommt aus `web/js/data/economy.js` (`ECONOMY`). Andere Dateien haben keine eigenen Zahlen mehr (Paket P06). Seit Welle 2 (W2-01) setzt `economy.js` `ECONOMY` nur noch zusammen; die Zahlen stehen in Teildateien `web/js/data/zahlen/<abschnitt>.js`, je Abschnitt eine (Dateiname = Schlüssel: `zahlen/flottillen.js` ist `ECONOMY.flottillen`). So können mehrere Pakete gleichzeitig Zahlen ändern, ohne sich in einer Datei zu treffen:

| Datei | Inhalt | Gehört |
|---|---|---|
| `web/js/data/economy.js` | setzt `ECONOMY` aus den Teildateien zusammen (nur Importe und Schlüssel, in der bisherigen Reihenfolge) | Balancing |
| `web/js/data/zahlen/<abschnitt>.js` | alle Spielzahlen, je Abschnitt eine Datei mit `export default`: Zeit, Preise, Wünsche, Ruf, Stufen und Ziele, Stegprojekte, Bauwerke, Hafenbüro, Services, Ereignisse, Warten, Tagestörn, Stammgäste, Dauerlieger, Tagesziele und so weiter | das Paket, das den Abschnitt hält; sonst Balancing |
| `web/js/data/rules.js` | `rulesFromEconomy(E)`: baut aus `ECONOMY` die Regeln für `sim.js`, ohne eigene Zahlen. `RULES = rulesFromEconomy(ECONOMY)` | Balancing |
| `web/js/data/services.js` | nur Namen, Texte und Lage der Services; `SERVICES` fügt sie mit `ECONOMY.services` zusammen | Services |
| `web/js/data/events.js` | nur Texte und Wetterbild der Ereignisse; `EVENTS`, `YEAR`, `SCHEDULE` kommen aus `ECONOMY.ereignisse` und `ECONOMY.zeit` | Ereignisse |
| `docs/zahlen.md` | Übersicht aller Zahlen, erzeugt mit `node tools/zahlen.mjs --schreiben` | erzeugt |
| `tools/zahlen.mjs` | prüft die Zahlen: Felder, die kein Spielcode liest, Ja/Nein statt Zahl, Ausbaustufen, die nicht teurer werden | Balancing |
| `tools/balance.mjs` | spielt die Regeln ohne Grafik viele Male durch und meldet die Spielzeit | Balancing |
| `tests/regeln.mjs` | gemeinsamer Aufbau für alle Regeltests: echter Hafen, `RULES` aus `ECONOMY`, Testboote | Balancing |
| `tests/balance.test.mjs`, `tests/zahlen.test.mjs`, `tests/spieltag.test.mjs` | Daten passen zu `harbor.js`, Spielzeit im Zielkorridor, `docs/zahlen.md` aktuell, ein ganzer Spieltag mit festem Startwert | Balancing |

Wer eine Zahl braucht, die noch fehlt, trägt sie in die passende Teildatei `zahlen/<abschnitt>.js` ein (ein neuer Abschnitt bekommt eine neue Teildatei plus je eine Import- und Schlüsselzeile in `economy.js`) und liest sie über `rulesFromEconomy` (Spielregeln) oder direkt aus `ECONOMY` (Module), statt sie im Code festzulegen. Danach `node tools/zahlen.mjs --schreiben`. Die höchste Stufe im Spiel (`rules.maxStage`) ist die höchste Stufe in `ECONOMY.stufen`, derzeit 6.

**Feldnamen:** In `economy.js` deutsch (`kosten`, `abStufe`, `wirkung`), in `sim.js` englisch (`cost`, `fromStage`). Die Übersetzung steht an genau einer Stelle, in `data/rules.js`. Ausnahme: die Wirkung der Ereignisse (`arrivalFactor` und so weiter) heißt wie die Felder, die `sim.js` liest.

**Zufall:** Alles, was Geld, Gäste oder Ruf ändert, nimmt den Zufall aus `web/js/random.js` (`random(state)` im Spielstand oder `zufallAus(seed)`), nie `Math.random`. Gleicher Startwert, gleiches Spiel. `tests/zahlen.test.mjs` prüft das für die Regelmodule.

## Benutzen

```bash
node tools/balance.mjs --pruefen
node tools/balance.mjs
node tools/balance.mjs --laeufe 200
node tools/balance.mjs --verlauf 3
node tools/balance.mjs --verlauf 3 --gemuetlich
node tools/balance.mjs --json
node tools/balance.mjs --langzeit 4
node tools/zahlen.mjs --pruefen
node tools/zahlen.mjs --schreiben
node --test tests/*.test.mjs
```

`--pruefen` ruft auch `tools/zahlen.mjs` auf und meldet jeden Liegeplatz aus `harbor.js`, der keinem Projekt gehört oder doppelt vergeben ist, und jedes Projekt, das in einer späteren Stufe Plätze verlieren würde. `--verlauf` zeigt Tag für Tag, was ein Spieler kauft und wie Geld und Ruf laufen. Hat `economy.js` mehr Stufen als `harbor.js`, rechnet das Werkzeug trotzdem und meldet die fehlenden Platz-ids als Hinweis.

## Ergebnis (20 Läufe je Spielertyp, mit den echten Spielregeln)

`tools/balance.mjs` spielt mit `web/js/sim.js` (über `rulesFromEconomy(ECONOMY)` aus `data/rules.js`), dem Bootskatalog, den Bootsgeschichten, den Services (`web/js/services/rules.js`) und den Ereignissen (`web/js/events/scheduler.js`). Es rechnet die Zeit der 3D-Ansicht ein (Anfahrt zur Boje, Ablegen aus der Box, siehe [Rechnung und Spiel](#rechnung-und-spiel)). Ein Spieltag dauert bei 1x 5 Minuten (270 s Tag, 30 s Abend). „Mit Vorspulen“ nimmt an, dass die Hälfte der Zeit mit 4x läuft.

**Geschickter Spieler** (weist alle 5 Sekunden zu, nimmt immer den besten Platz, kauft jeden Tag)

| Stufe | Name | Spieltage | 10 % bis 90 % | davon Sparen | Leerlauf (Tage ohne Kauf) | Echtzeit 1x | mit Vorspulen |
|---|---|---|---|---|---|---|---|
| 1 | Bootssteg am See | 5 | 5 bis 6 | 1 | 2 | 25 min | 16 min |
| 2 | Dorfhafen am See | 11 | 9 bis 13 | 3 | 3 | 55 min | 34 min |
| 3 | Durchstich zur Ostsee | 21 | 19 bis 23 | 4 | 5 | 1 h 45 min | 1 h 06 min |
| 4 | Marina | 22 | 21 bis 23 | 2 | 4 | 1 h 50 min | 1 h 09 min |
| 5 | Küstenmarina | 25 | 24 bis 26 | 0 | 8 | 2 h 05 min | 1 h 18 min |
| 6 | Seehafen bis zum Abschluss | 14 | 12 bis 16 | | 7 | 1 h 10 min | 44 min |
| | **Gesamt** | **99** | 97 bis 103 | | | **8 h 15 min** | **5 h 06 min** |

**Gemütlicher Spieler** (schaut nur alle 20 Sekunden auf die Einfahrt, nimmt jedes vierte Mal irgendeinen passenden Platz, kauft jeden zweiten Tag und lässt ein Drittel der Gelegenheiten aus): 5 / 14 / 20 / 22 / 28 / 20 Tage, zusammen 113 Tage, rund 9 h 25 min bei 1x.

**Wie der Bot im Zeitraffer** (`--spieler zeitraffer`: weist nie zu, kauft jeden Tag das Billigste zuerst): 5 / 12 / 20 / 22 / 25 / 16 Tage, zusammen 103.

**Leerlauf:** Mit den langen Tagen gibt es fast jeden Tag etwas zu kaufen (2 bis 8 Tage ohne Kauf je Stufe, vorher 7 bis 34). Die längste Pause ohne Kauf liegt bei 7 Tagen (vorher 17).

**Verlauf von P17:** Vor P17 (90-s-Tag, Saison 30 + 3): geschickt 233, gemütlich 252 Spieltage, rund 7,5 bis 8,5 h. Teil 1 (PR 318, Ü16): 222 und 233 Tage. Mit dem neuen Tagesablauf ohne Anpassung (PR 319): 233 und 251 Tage, also 19 bis 21 h. Teil 2: 99 und 113 Tage, 8 bis 9,5 h, die Echtzeit wie vorher.

**Untätiger Spieler** zum Vergleich (weist nie zu, kassiert nie, kauft nichts, 20 Läufe): Nichtstun ruiniert nichts, bringt aber nur einen Bruchteil (`node tools/balance.mjs` meldet die Einnahmen bis Tag 30).


**Einnahmen pro Tag** (Mittel, geschickter Spieler, mit Services und Ereignissen, gemessen 29.11. mit `--langzeit`): Stufe 1 rund 60 €, Stufe 2 rund 350 €, Stufe 3 rund 1.400 €, Stufe 4 rund 3.800 €, Stufe 5 rund 9.000 €, Stufe 6 rund 16.000 €, Stufe 7 rund 23.000 €. Gemütlich: 50 / 270 / 1.200 / 2.900 / 6.500 / 12.000 / 20.500 €. Das Liegegeld kommt beim Anlegen, der Bot streicht es sofort ein.

## Die wichtigsten Zahlen

**Größenmischung nach Plätzen (A10):** Boote einer Größe kommen seltener, wenn der Hafen für sie wenige Plätze hat, so wie ein Skipper vorher funkt und hört, dass für 12 m alles voll ist. Faktor je Größe = gebaute Plätze, an die die kleinste Bootsart der Größe passt, geteilt durch den Bedarf (Ankünfte am Tag mal Anteil mal mittlere Nächte, mal Zuschläge wie Ruf-Lockung und Winterarbeiten); höchstens 1, mindestens 0,3 (`ECONOMY.platzMix`). Ist eine Stufe ausgebaut, liegt er überall bei 1. Gemessen (12 Läufe, geschickt): weitergefahrene L-Boote in Stufe 3 von 1,4 auf 0,6 je Tag, in Stufe 4 von 0,7 auf 0,5; XL in Stufe 5 von 0,45 auf 0,08, in Stufe 6 von 0,5 auf 0,06. Spielzeit (40 Läufe): geschickt 227 statt 225 Tage, gemütlich 245 statt 239.

**Liegegeld nach Länge (B10):** Wie in echten Häfen zahlt ein Gast je angefangenem Meter Bootslänge: S 2,50 €, M 2,70 €, L 3,70 €, XL 4,20 € je Meter und Nacht. Ein 4-m-Ruderboot zahlt 10 €, eine 12-m-Yacht 44 €, ein 30-m-Großsegler 126 €. Im Schnitt der Klasse ergibt das die Grundpreise S 11 €, M 22 €, L 45 €, XL 120 € (sie gelten noch für Boote ohne Länge und für Schätzungen). Dazu kommt der Faktor der Bootsart (`feeFactor`, P19, zum Beispiel Katamaran 1,5). Jeder erfüllte Wunsch +25 %. Auch Dauerlieger-Pacht und Bojengeld richten sich nach der Länge. Gemessen auf P19 (40 Läufe): geschickt 225 statt 233 Spieltage, gemütlich 239 statt 254 (Stufe 2: 36 statt 50 Tage), Einnahmen bis Tag 30 3.322 € statt 2.609 € (kleine Boote zahlen im Schnitt etwas mehr). Mehrrumpfboote brauchen einen Stirnplatz, Behördenboote zahlen die Hälfte und geben einen Anker extra.

**XXL (Stufe 6):** Kreuzfahrtschiffe, Marineschiffe und der Seenotrettungskreuzer zahlen kein Liegegeld. Sie liegen an festen Plätzen (P01 Kreuzfahrtpier, MA01 und MA02 Marineanleger, SK01 Seenotkreuzer), auf die keine Gastboote gelegt werden. Geld bringen sie je Besuch über die Services:

| Service | Stufe | Kosten | Voraussetzung | Besuch |
|---|---|---|---|---|
| Kreuzfahrtterminal | Kreuzfahrtpier | 27.000 € | Fahrgastanleger | Kreuzfahrtschiff etwa alle 7 Tage |
| | Terminal mit Busplatz | 54.000 € | | etwa alle 4 Tage |
| Marineanleger | Anleger | 22.500 € | Seenotretter | Flottenbesuch etwa alle 10 Tage |
| | Stützpunkt | 45.000 € | | häufiger |
| Seenotretter | Seenotkreuzer | ab Stufe 6 | | stationiert, schützt bei Sturm |

**Ausbaustufen**

| Stufe | Boote pro Tag bei Ruf 3 | Ziel für die nächste Stufe | Großes Bauprojekt | Kosten |
|---|---|---|---|---|
| 1 Bootssteg am See | 8 (nur S) | 20 Gäste, Ruf 2,5 | Dorfhafen am See | 140 € |
| 2 Dorfhafen am See | 18 | 90 Gäste, Ruf 3,0 | Durchstich zur Ostsee | 1.500 € (bis 29.11.: 2.200 €) |
| 3 Durchstich zur Ostsee | 25 | 340 Gäste, Ruf 3,5 | Schwimmsteg D | 9.000 € |
| 4 Marina | 29 | 530 Gäste, Ruf 3,8 | Außenhafen mit Kai | 19.000 € |
| 5 Küstenmarina | 31 | 680 Gäste, Ruf 4,2 (bis 23.12.: 740) | Pier für Großschiffe (P01, MA01, MA02, SK01) | 45.000 € (bis 23.12.: 31.500 €) |
| 6 Seehafen | 31 (Yachtsteg als letzte Gastplätze) | Abschluss: 6 Besuche großer Schiffe, Ruf 4,5, alle Plätze gebaut | | |

Das Abschlussziel benutzt nur Dinge, die der Spieler im Hafen sieht: Geld, Ruf und die großen Schiffe, die einlaufen. Eine eigene Zahl für Tagesgäste gibt es nicht (Entscheidung Jorven, 11.11.2026). Gezählt werden Besuche von Kreuzfahrtschiffen und Flottenbesuche in Stufe 6.

**Einfahren und Warten** (`ECONOMY.warten`): Ein ankommendes Boot gibt dem Spieler `selbstEinfahrenNach` = 8 Sekunden zum Lenken. Lenkt er es nicht, fährt es selbst in eine passende freie Box; bei vollen Bojen fährt es gleich ohne Boje hinein (Spielregeln, PR 113). Wer selbst zuweist, kann eine Box mit erfüllten Wünschen wählen und bekommt dafür die bessere Bewertung. Passt keine freie Box, wartet das Boot bis zu 30 Sekunden (`geduld`), etwa drei bis vier Stunden auf der Spieluhr. Wer abends noch an der Boje liegt, bleibt über Nacht dort und fährt morgens weiter, ohne schlechte Bewertung (`ueberNacht`). Warteplätze je Stufe: 3, 6, 5, 7, 8, 8, so viele, wie die Landschaft Bojen zeichnet. Dreht ein Boot ab, weil alle Bojen belegt sind, gibt es keine schlechte Bewertung.

**Tagesrhythmus** (`ECONOMY.zeit`, Anteile des 90-Sekunden-Tags): Gäste legen zwischen 0,07 und 0,3 ab (etwa 7:30 bis 11:00), neue kommen zwischen 0,2 und 0,95 (etwa 9:30 bis 19:30, seit PR zu T9 mit mindestens 3 Sekunden Abstand, `ankunftAbstand`), die meisten um 0,62 (Nachmittag, etwa 15:30). Die breite Verteilung und 32 Ankünfte in Stufe 5 und 6 halten die Warteschlange ruhig: Ohne dass jemand zuweist, drehen in Stufe 5 und 6 nur 1 bis 2 Boote am Tag ab, weil der Hafen voll ist (gemessen mit allen Plätzen und Ruf 5).

**Hafenbüro** (`ECONOMY.hafenbuero`), vor allem Komfort; Einnahmen bringen nur Trinkgeld (Stufe 2) und Nebenkosten (Stufe 3):

| Stufe | Name | Ab Ausbaustufe | Kosten | Schaltet frei |
|---|---|---|---|---|
| 1 | Hafenmeister mit Funk | 2 | 270 € | Knopf „Kassieren“ (alle Münzen auf einmal), Vorschau der nächsten Boote (`vorschau`; die Anzeige und ihr Text im Bauen-Menü kommen mit P11); vorher streicht man jede Münze selbst |
| 2 | Kassenautomat | 2 | 810 € | Liegegeld von S und M kommt beim Anlegen von selbst in die Kasse (`klassen`); L, XL, XXL zahlen persönlich und geben beim Abholen 15 % Trinkgeld (`trinkgeld`) |
| 3 | Hafenbüro | 3 | 1.700 € | Vorschlag: Das Büro zeigt für jedes Boot die beste Box (goldene Raute, nach Wünschen, Komfort und knappem Platz), „Vorschlag annehmen“ fährt hin. Ohne Büro nimmt „Einfahren lassen“ die Box, die sich das Boot selbst suchen würde (nur nach Wünschen und Weg, seit PR 176). Nebenkosten: Das Büro rechnet Strom, Wasser und Duschen ab, auf jedes kassierte Liegegeld kommen 10 % (`nebenkosten.anteil`), nicht beim Rundgang und nicht für liegengebliebene Münzen |
| 4 | Hafenleitstelle | 4 | 4.300 € | volle Automatik: wartende Standardboote bekommen sofort die Box mit den meisten erfüllten Wünschen, je Größe S, M, L abschaltbar (Bauen, Reiter Leitstelle; ausgeschaltete Größen fahren wie Sonderfälle erst nach 25 s selbst ein); Sonderfälle bleiben beim Spieler. Abends kassiert sie liegengebliebenes L-Liegegeld voll vor dem Rundgang (`abendKassieren`, `abendKlassen`, W2-18) |

Von Hand eingewiesene Gäste (Ziehen, Ring, „Einfahren lassen“, „Vorschlag annehmen“) bewerten um `vonHandBonus` = 0,25 Anker besser; selbst eingefahrene und von der Leitstelle zugewiesene nicht.

**Sonderfälle** (`ECONOMY.hafenbuero.sonderfaelle`, Roadmap P02): Mehrrumpfboote, Schiffe der Klassen XL und XXL, Sondergäste und Boote, für die nur noch genau eine Box frei ist, weist die Automatik nicht zu. Mehrrumpf, Größe und Sondergast hängen am Boot; „nur eine Box“ wird bei jeder Prüfung neu bewertet (ist die Box belegt, gibt es nichts zu entscheiden; werden mehr frei, weist die Leitstelle zu). Entscheidung 13.11. (Koordinator, nach Prüfung von PR 193): „nur eine Box“ gilt nur, wenn kein anderes wartendes Boot in dieselbe Box passt. Warten mehrere darauf, gibt die Leitstelle sie dem, der am längsten wartet; die anderen bleiben ohne Raute an der Boje. Eine freie Box bleibt so nie leer, während passende Boote warten. Sie tragen eine orange Raute und fahren erst nach 25 s an der Boje selbst ein (statt 8 s), dann in die Box, die sie sich selbst suchen. Der Bot weist sie mit Leitstelle selbst zu. Ergebnis nach PR 176 mit Nebenkosten (`node tools/balance.mjs`): geschickt 246, gemütlich 261 Spieltage (ohne Nebenkosten 251 und 266) bis zum Abschluss, im Korridor 200 bis 360.

**Tagestörn** (`ECONOMY.tagestoern`): Gäste mit zwei oder mehr Nächten fahren mit 35 % Wahrscheinlichkeit tagsüber hinaus (zwischen 12 % und 30 % des Tages) und kommen zwischen 60 % und 85 % des Tages in dieselbe Box zurück. Die Box bleibt reserviert.

**Fangfahrt** (`ECONOMY.fangfahrt`, Prüfwelle 29.11.2026): Fischkutter an ihren festen Plätzen laufen an 80 % der Tage früh aus (0 % bis 6 % des Tages) und kommen mittags zurück (32 % bis 50 %). Nicht im Winter und nicht bei Sturm. Geld, Gäste und Spielzufall ändern sich nicht (Auswahl über `hash01`, `tests/fangfahrt.test.mjs`), das Balancing bleibt gleich.

**Gekaufte Plätze bleiben erhalten.** Baut eine spätere Stufe einen Steg um, gehören die Ersatzplätze zum selben Stegprojekt. Beispiel: „Steg B“ bringt in Stufe 2 die Boxen B01 bis B08; in Stufe 3 fallen B01 und B02 weg, dafür gehören B19 und B20 dazu. Jedes Projekt hat in jeder späteren Stufe mindestens so viele Plätze wie beim Kauf, und wer es erst später kauft, bekommt gleich die neue Form. In Stufe 6 bleiben alle 94 Plätze aus Stufe 5 unverändert. `--pruefen` und `tests/economy-sim.test.mjs` stellen das sicher.

**Stegprojekte:** 16 Stück von 180 € (Haken an Steg A) bis 33.000 € (Kai verlängern). Jeder der 113 Plätze aus `harbor.js` gehört genau einem Projekt oder Ausbau.

**Versorgung:** Toilette, Dusche, Gastronomie je 4 Stufen, Tankstelle 2 Stufen, Stromsäulen an Steg B. Kapazitäten sind so gewählt, dass die größte Stufe einen vollen Hafen (91 Gastplätze) versorgt.

**Services:** 21 Services mit 1 bis 3 Stufen, alle Zahlen in `ECONOMY.services[id].stufen[n]`, Namen in `data/services.js`. Kein Service hat laufende Kosten. Sturmschutz: Seenotretter-Station halbiert die Folgen eines Sturms, der Seenotkreuzer nimmt 80 % weg (Deckel 0,8). Das Windjammertreffen kostet 34.000 €, mehr als die Stufe davor.

**Angebote an Land** (echter-hafen.md C11, PR 111). Jedes hat sich nach rund 25 bis 45 Spieltagen bezahlt gemacht, also innerhalb seiner Stufe. Grillplatz und Brötchenservice sind fast nur Ruf und dafür billig.

| Angebot | Ab Stufe | Kosten | Wirkung |
|---|---|---|---|
| Brötchenservice, später Hafenbäcker | 1, Ausbau ab 3 | 80 €, 3.200 € | Kunden am Morgen, etwas Ruf |
| Hafencafé, später Café mit Terrasse | 2, Ausbau ab 3 | 800 €, 4.800 € | Tageseinnahme (bei Regen weniger), Kunden, Ruf |
| Grillplatz | 2 | 400 € | Ruf |
| Fahrradverleih | 3 | 2.000 € | Tageseinnahme bei gutem Wetter, Kunden |
| Eisdiele | 4 | 5.000 € | Tageseinnahme bei gutem Wetter, Kunden, etwas Ruf |

Mit den Angeboten wird die Region drei Spieltage schneller fertig, die Spielzeit bleibt im Korridor. Alle Zahlen im Überblick: `docs/zahlen.md`.

## Startwerte und frühe Stufen (P17)

| Was | Wert | Wo |
|---|---|---|
| Startgeld | 0 € | `start.geld` |
| Startplätze | A03 bis A06 (alter Steg, 4 Boxen für S) | `start.plaetze` |
| Erstes Bauwerk | Toilettenhäuschen 35 €, beim ersten Öffnen von Bauen geschenkt (Ü15, PR 237) | `bauwerke.wc`, [bauen.md](bauen.md) |
| Startruf | 3 Anker aus 5 Startbewertungen | `ruf.start`, `ruf.startBewertungen` |
| Erstes Boot | nach 3 Sekunden | `zeit.erstesBootNach` |
| Ausbau zur Stufe 2 | Dorfhafen am See 140 € (Teil 1: 300 €, davor 400 €) | `stufen[0].ausbau.kosten` |
| Ziel Stufe 2 | 90 Gäste, Ruf 3,0 (vorher 120) | `stufen[1].ziel` |
| Steg B (die ersten M-Boxen) | 200 € (Teil 1: 450 €, davor 700 €) | `stegprojekte` `b-steg` |

Entscheidungen (P17, 14.11.2026, Thread „Aufstieg ausbalancieren“): Kein Startgeld, weil das geschenkte Toilettenhäuschen den Start schon weich macht (Ü15). Stufe 2 war lang, weil die Hälfte der Boote (Größe M) anfangs keinen Platz findet und abdreht, bis Steg B gebaut ist; darum wird Steg B billiger und das Gästeziel kleiner. Spätere Stufen bleiben, wie sie sind: Sie liegen im Rahmen, ihr Abstand zum echten Spiel kommt aus dem Ablegen (unten).

### Teil 2: neuer Tagesablauf (15.11.2026)

Ein Tag dauert seit PR 319 rund 5 statt 2 Minuten, es kommen 2,5-mal so viele Boote (viele davon Kurzhalter ohne Nacht). Ziel war dieselbe Echtzeit bis zum Abschluss wie vorher (8 bis 9 h), also rund 100 Spieltage. Entscheidungen:

| Was | Wert | Warum |
|---|---|---|
| Alle Baukosten (Ausbau, Stege, Bauwerke, Hafenbüro, Services, Winterarbeiten, Doppelbox, Rückbau) | x0,45, gerundet | Ein Liegeplatz bringt pro Nacht so viel wie vorher; eine Nacht dauert aber 2,5-mal so lange. Kosten senken ist der eine Hebel, der alles gleich verschiebt; höhere Liegegelder wären unecht (je Meter wie in echten Häfen). |
| Saison / Winter | 16 / 2 Tage, Frühling 1 bis 4, Sommer 5 bis 12, Herbst 13 bis 16 | eine Saison dauert etwa 1,5 h statt 1 h |
| Ereignisse | Abstände und Saisontage auf 16 Tage umgerechnet; Regatta und Holzboot-Treffen 1 Tag, Heringstage 1 Tag (Saisontag 3), Mittsommer Saisontag 7, Hanse-Woche 2 Tage mit 5 Tagen Ankündigung, ein ruhiger Tag dazwischen | Mit 2 Tagen Dauer und 2 Ruhetagen passte die Regatta nicht mehr zwischen die festen Feste (kam kaum noch vor). Jetzt knapp 8 Ereignisse je Saison, Regatta etwa zweimal |
| Besuche großer Schiffe (`besuch.alleTage`) | x16/30 | gleich viele Besuche je Saison |
| Ruf | über 2 statt 3 Tage, Auszeichnung nach 2 Abenden | ein Tag ist länger, der Ruf reagiert weiter spürbar |
| Versorgung (`versorgt`) | x2 | mehr Gäste am Tag |
| Stern der Woche (P92, vorher Wochenziele) | 5 Tagesziele in 7 Saisontagen, Belohnung wie vorher | höchstens ein Tagesziel am Tag: nie in zwei Tagen, zwei Tage Luft |
| Dauerlieger | Bewerber warten 5 Tage, Törns 1 bis 2 Tage | Saison kürzer |
| Endlosspiel | Gästeziel 450 (+30, höchstens 650), Belohnung 2.300 / 4.500 €, mindestens 4 Resttage | 16-Tage-Saison, Kosten x0,45 |
| Gästeziele der Stufen | unverändert 20 / 90 / 360 / 560 / 840 (seit 20.11.: 20 / 90 / 340 / 530 / 740, siehe Bauabschnitte unten) | Die Stufen dauern jetzt etwa so lange wie geplant; mehr Gäste am Tag gleichen die kürzere Stufe aus |

## Prüfwelle 29.11.2026: Stufe 1 bis 3 (Ostsee)

Nachgemessen auf `main` 1362183 mit `tools/balance.mjs` (30 Läufe je Spielertyp) und einem eigenen Beobachter je Stufe (Ankünfte, Abfahrten nach Grund und Größe, Tag des Gästeziels, Tag des Aufstiegs).

| Stufe | Ankünfte je Tag | weggefahren je Tag (geschickt) | Einnahmen je Tag | Gästeziel erreicht nach | Aufstieg nach |
|---|---|---|---|---|---|
| 1 | 6,6 (nur S) | 1,9 (Geduld 1,6, Bojen voll 0,3) | rund 50 € | 5 Tagen | 5 bis 6 Tagen |
| 2 | 16,7 (S 11, M 4,6) | 5,4 (vor allem S: alle S-Boxen voll) | rund 350 € | 7 bis 9 Tagen | 11 bis 16 Tagen (vorher) |
| 3 | 27,2 (S 12, M 10, L 3) | 8,7 (Bojen voll 5,4) | rund 1.400 € | 14 bis 16 Tagen | 19 bis 22 Tagen |

**Fund:** Stufe 2 war auf 15 Tage gewachsen (Tabelle oben: 11). Das Gästeziel war nach 7 bis 9 Tagen erreicht, danach wartete man 5 bis 7 Tage (25 bis 35 Minuten bei 1x) nur auf das Geld für den Durchstich (2.200 € in zwei Abschnitten zu 1.100 €), oft über den ersten Winter hinweg. Seit Tagestörn, Wasserhähnen (P31), Preisstufe und Bojenfeld gibt es in Stufe 2 mehr Dinge zu kaufen, die Kasse ist beim Gästeziel leer.

**Änderung:** Durchstich zur Ostsee (und Molen und Wellenbrecher an offenen Küsten) 2.200 € auf 1.500 € (Abschnitte 800 € und 700 €). Ruf, Gästeziele, Stegpreise und Ankünfte bleiben.

| Rechnung (30 Läufe, Median) | Stufe 1 / 2 / 3 vorher | nachher | Gesamt vorher | nachher |
|---|---|---|---|---|
| geschickt | 6 / 15 / 21 | 6 / 12 / 20 | 103 | 102 |
| gemütlich | 5 / 18 / 24 | 5 / 16 / 24 | 125 | 123 |
| `--spieler zeitraffer` | 5 / 15 / 21 | 5 / 13 / 21 | 107 | 106 |

Zwischen Gästeziel und Aufstieg liegen jetzt 3 bis 5 Tage: zwei Bauabschnitte brauchen mindestens drei Morgen, dazu der Winter, wenn er dazwischen fällt. Spätere Stufen verschieben sich kaum (der gesparte Tag in Stufe 2 geht in Stufe 3 bis 6 zum Teil wieder verloren, weil der Winter anders fällt).

**Im Spiel (Zeitraffer im Browser, `tools/zeitraffer/lauf.cjs`, mit 1.500 €):** PC Küste 1 Seed 11: Stufe 2 / 3 / 4 an Tag 6 / 21 / 43, Ziel Stufe 6 an Tag 110. Handy Küste 3 Seed 5: Tag 6 / 16 / 40, Ziel an Tag 104. 0 Fehler. Am PC kam das Gästeziel erst an Tag 16 und der erste Winter (Tag 17 bis 18) lag zwischen den Abschnitten; dort war das Geld nicht mehr die Hürde (Kasse 1.177 € am Tag des Gästeziels).

**Geprüft und gelassen:**
- Stufe 1 (5 bis 6 Tage, rund 25 Minuten) passt: ein Kauf fast jeden Tag (Brötchenservice, Toilette, Bootsverleih), der Ausbau für 140 € kommt mit dem Gästeziel.
- Ruf ist in Stufe 1 bis 3 nie die Hürde (geschickt 4,0 bis 5,0, Ziele 2,5 / 3,0 / 3,5). Für den gemütlichen Einstieg gewollt; erst ab Stufe 5 zählt der Ruf (Bereich Balancing 4 bis 7).
- Schwimmsteg D 9.000 €: zum Vergleich mit 7.600 € gerechnet, spart im Mittel nur einen halben Tag, weil das Warten am Ende von Stufe 3 vor allem der Winter ist. Bleibt.
- Weggefahrene Boote: Rund ein Drittel der Ankünfte findet in Stufe 1 bis 3 keinen Platz, auch beim geschickten Spieler. In Stufe 1 und 2 sind es fast nur S-Boote (die S-Boxen sind abends voll), in Stufe 3 drehen sie meist ab, weil alle fünf Wartebojen belegt sind (ohne Bewertung). Das ist der Zug zum nächsten Steg und bleibt so; die Zahl der Wartebojen hängt an der Landschaft (Bereich Boote und Verkehr).

## Preisstufe (P35, 22.11.2026)

Seit P35 wählen die Spielertypen zeitraffer und geschickt die Preisstufe nach der Faustregel (`klugeWahl`, [preisstufe.md](preisstufe.md)), gemütlich lässt sie auf normal. Median 30 Läufe: zeitraffer 108 (vorher 110), geschickt 104 (105), gemütlich 128 (128). `node tools/balance.mjs --preis normal` rechnet wie vor P35.

## Rechnung und Spiel

Seit P17 wird die Rechnung regelmäßig mit dem echten Spiel im Browser verglichen. Der Bot im Zeitraffer (`tools/zeitraffer/lauf.cjs`) misst dabei je Stufe, wie lange Boote zur Boje fahren, an der Boje warten und beim Ablegen ihre Box halten (Feld `messung` in `ergebnis-<gerät>.json`, Spielsekunden am Tag). `tools/balance.mjs` übernimmt das in `ANSICHT`:

| Messung | Stufe 1 | Stufe 2 | Stufe 3 | Stufe 4 | Stufe 5 | Stufe 6 |
|---|---|---|---|---|---|---|
| 14.11. (5 Läufe, alter Tag): Box beim Ablegen gehalten (s) | 40 bis 47 | 56 bis 74 | 101 bis 126 | 101 bis 154 | 104 bis 154 | 106 bis 154 |
| 15.11. nach PR 327 (3 Läufe, Küste 1, 3, 5): Box beim Ablegen gehalten (s) | 30 bis 36 | 36 bis 39 | 33 bis 43 | 8 bis 48 | 12 bis 30 | 23 bis 45 |
| 15.11.: Anfahrt bis zur Boje (s) | 30 bis 31 | 35 bis 43 | 34 bis 40 | 50 bis 84 | 166 bis 251 | 151 bis 609 |
| 20.11. nach P66 (PR 351, Marschfahrt auf See): Anfahrt bis zur Boje (s) | 23 bis 31 | 23 bis 31 | 23 bis 31 | 54 | 87 | 92 |

Der Fehler beim Ablegen (Box blieb bis zu 300 s belegt) ist mit PR 327 behoben. `ANSICHT` in `tools/balance.mjs` rechnet mit Ablegen 35 s und seit 20.11. mit der Anfahrt je Stufe: 25 / 28 / 31 / 54 / 87 / 92 s (vorher pauschal 35 s).

**Schlussmessung (15.11., P17 Teil 2):** Zeitraffer im Browser mit den neuen Zahlen, Bot wie `--spieler zeitraffer`:

| | Aufstieg Stufe 2 / 3 / 4 / 5 / 6 an Tag | Ende der Region |
|---|---|---|
| Spiel, Küste 1 (Seed 11) | 6 / 20 / 41 / 63 / 89 | 100 |
| Spiel, Küste 3 (Seed 5) | 6 / 20 / 41 / 62 / 87 | 99 |
| Spiel, Küste 5 (Seed 7) | 7 / 22 / 42 / 65 / 92 | 102 |
| Rechnung `--spieler zeitraffer` (20 Läufe, Median) | 6 / 18 / 38 / 60 / 85 | 103 |

Abweichung beim Ende: Rechnung 103, Spiel im Mittel 100,3 Tage, also 2,7 %, innerhalb des Ziels von 5 %. Die Aufstiege in der Mitte liegen in der Rechnung 2 bis 4 Tage früher.

**Auffällig (an den Boote-Thread):** Ab Stufe 4 brauchen Boote bis zur Warteboje im Mittel 50 bis 600 s, in Stufe 6 oft bis zur Notbremse `anfahrtMaxAnsicht` (600 s). Auf den Aufstieg wirkt sich das kaum aus (die Box wird beim Selbst-Einfahren schon vorher vergeben), im Bild sind es aber lange Anfahrten.

**Bauabschnitte und Jahreszeiten (20.11.):** Im Spiel läuft der Ausbau über das Bauen-Menü in Bauabschnitten (P18, `ausbau.bautage`, höchstens drei, jeder einzeln bezahlt und am nächsten Morgen fertig). Die Rechnung kannte das nicht; ein Spieler über das Bauen-Menü war rund 10 Spieltage langsamer (Zusammenspiel-Prüfung, K4). `tools/balance.mjs` baut jetzt genauso (morgens kaufen, nächster Abschnitt am nächsten Morgen, dazwischen nur kleine Käufe). Mit den Jahreszeiten (P20) ergab das 108 Spieltage. Ausgeglichen mit kleineren Gästezielen ab Stufe 3 (360/560/840 auf 340/530/740):

| Rechnung (60 Läufe, Median) | vorher (P23) | mit Jahreszeiten | mit Bauabschnitten | nachgestellt |
|---|---|---|---|---|
| `--spieler zeitraffer` | 103 | 105 | 108 | 104 |
| geschickt | 100 | 101 | 107 | 101 |
| gemütlich | 111 | 113 | 121 | 119 |

Danach Anfahrt je Stufe nach P66 (25 bis 92 s statt pauschal 35 s), gemessen auf `main` mit PR 351: zeitraffer 105 (Stufen 5 / 15 / 21 / 24 / 27 / 14, 10 % bis 90 %: 103 bis 110), geschickt 101, gemütlich 119. Die längere Anfahrt in großen Häfen kostet kaum Tage, weil die Box beim Selbst-Einfahren schon vergeben ist. Ziel rund 100 Spieltage, Abweichung für zeitraffer und geschickt höchstens 5 %. Der gemütliche Spieler braucht wie vorher länger.

**Vergleich mit dem Spiel nach PR 361 und 363 (21.11.):** Der Zeitraffer-Bot baut seit PR 363 wie die Rechnung über das Bauen-Menü in Bauabschnitten. Ein ganzer Lauf auf `main` d4ae902 (PC, Küste 2, Seed 11):

| | Aufstieg Stufe 2 / 3 / 4 / 5 / 6 an Tag | Ende der Region |
|---|---|---|
| Spiel, Küste 2 (Seed 11), mit Bauabschnitten | 7 / 18 / 43 / 67 / 95 | 104 |
| Spiel, Küste 2 (Seed 11), vorher (64cbe84, Ausbau in einem Stück) | 6 / 16 / 40 / 62 / 89 | 100 |
| Rechnung `--spieler zeitraffer` (60 Läufe, Median) | 6 / 21 / 42 / 66 / 93 | 105 |

Das Ende liegt 1 Tag (1 %) vor der Rechnung. Stufe 2 ist im Spiel 4 Tage kürzer (11 statt 15), Stufe 3 4 Tage länger (25 statt 21), Stufe 6 5 Tage kürzer (9 statt 14); die übrigen Stufen stimmen auf 1 Tag. Die Bauabschnitte kosten im Spiel 4 Tage gegenüber dem Ausbau in einem Stück. Im Spiel sind die Winterpausen alle 18 Tage (Tag 17 bis 18, 35 bis 36, 53 bis 54, 71 bis 72, 89 bis 90) mitgezählt; die Rechnung zählt kein Kalenderende mit Winter und liegt trotzdem gleichauf.

```bash
node tools/balance.mjs --spieler zeitraffer
node tools/balance.mjs --ohne-ansicht
node tools/zeitraffer/lauf.cjs --geraet pc --minuten 115 --bild 9999 --gelaende 1 --seed 11 --out /tmp/zeitraffer
```

## Regeln im Spiel, die sonst nirgends stehen

Stand `main` nach PR 160 (P06), nachgeprüft im Code. Die Pakete in der rechten Spalte ändern die Regel noch; dann wird auch diese Tabelle angepasst ([Roadmap](roadmap.md), Abschnitt 9).

| Regel | Wert heute | Wo im Code | Paket |
|---|---|---|---|
| Start | 0 € (`start.geld`), der alte Steg mit A03 bis A06, fünf Startbewertungen mit 3 Ankern, Ruf ist der Schnitt der letzten drei Tage, mindestens der letzten 10 Bewertungen (P19, [ruf.md](ruf.md)) | `economy.js` (`start`, `ruf.start`), `data/rules.js` (`startMoney`, `startSamples`), `state.js` | P17 (erledigt) |
| Dauerlieger | zahlen pauschal 15 € pro Abend (`fischer.pachtProTag`), Dauerplätze kosten nichts und haben keine Obergrenze | `sim.js` (`startEvening`, `rulesFromEconomy`), `features/dauerlieger.js` | P01 |
| Abweisen von Hand | kostet nichts und bringt keine Bewertung | `sim.js` (`dismiss`) | P10 |
| Note aus Wünschen | keiner erfüllt 2,5 (wie ein Abgewiesener), alle erfüllt 4,5, ohne Wünsche 4,5; die volle Note nur mit gutem Platz (P19 C4) | `economy.js` (`ruf.wunschNote`, `ruf.ohneWunsch`), `sim.js` (`ratingParts`) | P14, P19 |
| Wegfahren ohne Platz | mit 25 % Wahrscheinlichkeit eine Bewertung von 2,5 (`ruf.abgewiesen`); dreht ein Boot ab, weil alle Wartebojen belegt sind, gibt es keine Bewertung | `sim.js` (`turnAway`) | P10 |
| Hafenmeister-Rundgang | startet bei 68 % des Tages (`RUNDGANG_AB`), etwa 8 Sekunden vor dem Abend | `data/people.js` | P12 |
| Mindestruf für Service-Stufen | Segelclub Stufe 3 (Regattaverein) 3,8; Travellift Stufe 3 (Werfthalle) 3,8; Fahrgastanleger Stufe 2 4,0; Museumshafen 4,0 und 4,2; Kreuzfahrtterminal 4,0 und 4,5; Marineanleger 4,0 und 4,6 | `economy.js` (`services[id].stufen[n].ruf`) | P06 (erledigt) |
| Deckel der Services | Sturmschutz höchstens 0,8 (`STURMSCHUTZ_MAX`); der Ruf-Bonus der Services zählt seit P19 nicht mehr für die Note, Gäste wünschen sich Angebote (`angebotWunsch`) | `data/services.js`, `economy.js` | P06, P19 |
| Marineanleger Stufe 2 (Stützpunkt) | Flottenbesuch alle 6 statt alle 10 Tage (je 2 Tage), dazu Tag der offenen Tür | `economy.js` (`services.marineanleger`) | P04 (erledigt) |
| Stufennamen der Services | Travellift heißt in Stufe 1 "Bootsschuppen mit Werkstatt", Stufe 2 "Travellift", Stufe 3 "Werfthalle mit Slipwagen"; die Namen in [services.md](services.md) folgen `data/services.js` | `data/services.js` | P04, P06 (erledigt) |

## Was die Simulation abdeckt

- Ankünfte, Bootsarten mit Maßen und Passregel, Wünsche, Warteschlange, Abweisen, Ruf, Kassieren, Stufenziele und Stegprojekte kommen aus `sim.js`.
- Services bringen Tageseinnahmen, Kunden, Besuche großer Schiffe und Winter-Einnahmen über `services/rules.js`, ihre Wirkung auf Ankünfte und erfüllte Wünsche geht über einen Modifikator in `sim.js` ein (`offers`, P19).
- Ereignisse kommen aus `events/scheduler.js` mit demselben Startwert wie das Spiel. Sturm kostet Ankünfte, Regatta und Hafenfest bringen mehr, das Wetter geht in die Services ein.
- Der Bot kassiert immer alles sofort, auch ohne Hafenbüro.
- Mit Hafenbüro-Automatik weist der Bot nur noch die Sonderfälle selbst zu (`sim.officeSpecialCase`).
- Stammgäste und Gästepost (P25, `features/stammgaeste.js`, `features/gaestepost.js`) hängen wie im Spiel ein: Ruf doppelt, Lieblingsplatz, Freunde als zusätzliche Ankunft. Messung 21.11. (`--spieler zeitraffer`, 60 Läufe): vorher und nachher Median 105 Spieltage, also keine Verschiebung.
- Neue Gästewünsche (P31, [gaestewuensche.md](gaestewuensche.md)): Frischwasser, WLAN, Waschmaschine, Absaugstation und Hafenrundfahrt. Der Bot kauft Wasserhähne an Stegen (`features/nachruesten.js` hängt wie im Spiel ein, Fingerstege und Laternen kauft er weiter nicht). Messung 22.11. (40 Läufe): zeitraffer 105 auf 110, geschickt 101 auf 104, gemütlich 119 auf 123. Das sind rund drei gespielte Tage; der Zeitraffer endet damit knapp nach dem Winter nach Tag 108 statt knapp davor. Ohne die neuen Bauwerke läge er wieder bei 105.
- Das Abschlussziel von Stufe 6 prüft im Spiel `sim.regionGoal()` (Meldung `sim:regionDone`), im Werkzeug `tools/balance.mjs` mit denselben Zahlen.

## Langzeitspiel: Stufe 7 und Saisonziele (29.11.2026)

Prüfwelle "Balancing Stufe 4 bis 7". `node tools/balance.mjs --langzeit 4` spielt nach dem Regionsabschluss vier Saisons weiter: kauft den Yachthafen Ost (Stufe 7, P70) und alles, was danach im Baumenü steht, und wertet die Saisonziele des Endlosspiels wie im Spiel (`features/aufstieg.js`, Hook `night`). Die Rechnung bis zum Abschluss ändert sich dadurch nicht (Stufe 7 zählt nicht hinein, siehe [hafenstadt.md](hafenstadt.md)).

**Befund vorher** (12 Läufe je Spielertyp, Stand `main` 1362183):

| | geschickt | gemütlich |
|---|---|---|
| Geld beim Regionsabschluss | 105.000 € | 103.000 € |
| Stufe 7 steht nach | 3 Tagen (die drei Bauabschnitte) | 7 Tagen |
| Letzter Kauf nach dem Abschluss | 3 Tage | 20 Tage |
| Saisontage ohne Kauf (4 Saisons) | 60 von 64 | 58 von 64 |
| Geld nach 4 Saisons | 1,5 Mio. € | 1,3 Mio. € |
| Saisonziel Gäste / Ruf / große Schiffe / Einnahmen / XL erreicht | 83 / 100 / 100 / 100 / **0** % | 100 / 100 / 100 / 100 / **0** % |

- Der ganze Ausbau der Stufe 7 (Yachthafen Ost 54.000 €, Steg E verlängern 15.400 €, Kopf an Steg E 14.500 €, Läden 9.800 € und 21.500 €) kostete zusammen weniger als das Geld, das man beim Abschluss schon hat. Am Tag, an dem Stufe 7 steht, ist alles gekauft.
- Das Saisonziel **XL-Gäste** (40, dann 45, 55, bis 80) war nie erreichbar: in einer Saison reisen 15 bis 28 XL-Gäste ab, mehr XL-Plätze gibt der Hafen nicht her.
- Das Saisonziel **Einnahmen** (150.000 € und mehr) lag bei der Hälfte dessen, was ein Hafen in Stufe 6 und 7 in einer Saison einnimmt (320.000 bis 400.000 €). Die Belohnung von 2.300 € je Ziel ist ein Zehntel eines Tages.

**Geändert** (`economy.js`):

| Was | vorher | jetzt | Warum |
|---|---|---|---|
| Yachthafen Ost (Ausbau zu Stufe 7) | 54.000 € | 120.000 € (3 Abschnitte zu 40.000 €) | etwa 7 Tage Einnahmen der Stufe 6, wie die Ausbauten davor (Stufe 3 bis 5: 3,5 bis 6 Tage) |
| Steg E verlängern | 15.400 € | 38.000 € | Stufe 7 hat wieder ein paar Tage, in denen man spart und wählt |
| Kopf an Steg E | 14.500 € | 32.000 € | |
| Läden an der Promenade | 9.800 € / 21.500 € | 14.000 € / 32.000 € | rechnen sich nach rund 30 Tagen (Läden bringen rund 1.500 € am Tag), wie die anderen Angebote |
| Saisonziel Gäste | 450, +30, höchstens 650 | 450, +30, höchstens 600 | mehr als 600 schafft auch ein guter Spieler kaum |
| Saisonziel Ruf | 4,4, +0,05 | 4,5, +0,05 | 4,4 hält jeder Hafen ab Stufe 6 |
| Saisonziel große Schiffe | 5, +1, höchstens 9 | 5, +1, höchstens 8 | 9 ist das, was Terminal und Stützpunkt in einer Saison höchstens bringen; ein Sturm hätte das Ziel unerreichbar gemacht |
| Saisonziel Einnahmen | 150.000 €, +10.000, höchstens 230.000 | 300.000 €, +10.000, höchstens 360.000 | trennt jetzt gute von gemütlicher Saison |
| Saisonziel XL-Gäste | 40, +5, höchstens 80 | 15, +1, höchstens 25 (auf 5 gerundet: 20, ab Saison 8 25) | war unerreichbar |
| Belohnung je Ziel / alle Ziele | 2.300 € / 4.500 € | 7.000 € / 14.000 € | rund ein Drittel bis zwei Drittel eines Tages |

**Ergebnis nachher** (`--langzeit 5`, 12 Läufe): Stufe 7 steht beim geschickten Spieler weiter nach 3 Tagen (er hat das Geld für einen Abschnitt am Tag), der letzte Kauf kommt nach 9 statt 3 Tagen; gemütlich nach 7 und 19 Tagen. Saisonziele ab Saison 2 erreicht, geschickt / gemütlich: Gäste 68 / 98 %, Ruf 81 / 100 %, große Schiffe 100 / 100 %, Einnahmen 91 / 21 %, XL 67 / 75 %. Nordsee (`--revier nordsee`, 8 Läufe): Einnahmen je Tag etwas höher (Stufe 7 rund 24.000 €), Saisonziele in derselben Spanne.

**Was bleibt (nicht mit Zahlen zu lösen):** Nach dem Ausbau der Stufe 7 gibt es weiter nichts mehr zu kaufen (58 von 64 Saisontagen ohne Kauf), das Geld wächst auf über eine Million. Das ändert sich erst mit Stufe 8 (P71). Für P71 und folgende: Ein Hafen in Stufe 7 nimmt rund 20.000 bis 24.000 € am Tag ein. Die Richtwerte in [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md) (Stufe 8 Fähranleger 81.000 €) wären nach 4 Tagen bezahlt; für "jede Stufe 10 bis 20 Spieltage" muss entweder das Gästeziel die Stufe tragen (wie in Stufe 4 und 5, Sparen 0 Tage) oder die Kosten liegen beim Zwei- bis Dreifachen.

## Geldrahmen ab Stufe 7 (29.11.2026)

Auftrag aus dem Arbeitsplan (Abschnitt 3, Nr. 2): Kosten der Stufen 7 bis 20 an das Einkommen nach dem Regionsabschluss anpassen, Ziel 10 bis 20 Spieltage je Stufe und höchstens drei Viertel Leerlauf.

- **Entscheidung: keine laufenden Kosten** (Koordinator, 29.11., wie plan.md "bewusst weggelassen" und die Leitlinie im Ausbauplan). Kein Unterhalt, kein Personal.
- **Kostenspalte Stufe 8 bis 20** in [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md) neu: großes Projekt rund 10 Tage Einnahmen der Stufe davor, Ausbauten in der Stufe zusammen 4 bis 5 Tage (Stufe 8 Fähranleger 230.000 € statt 81.000 €, Stufe 19 Kanalschleuse 1,1 Mio. € statt 720.000 €).
- **Messung Stufe 7 mit dem geplanten Ziel der Stufe 8** (600 Gäste in Stufe 7, 8 Läufe): Stufe 7 dauert 17 bis 20 Spieltage (gemütlich 15 bis 18), also im Rahmen. Am Ende liegen 260.000 bis 380.000 € in der Kasse (gemütlich 160.000 bis 300.000 €): Ein Fähranleger für 230.000 € ist für gute Spieler sofort bezahlt, gemütliche sparen ein paar Tage.
- **Leerlauf Stufe 7:** Der Bot kauft nur an 3 bis 5 dieser 17 bis 20 Tage, das sind rund vier Fünftel Leerlauf und damit über der Grenze. Spieler haben mehr zu tun (Fingerstege, Laternen, Deko, Anstrich, Dauerplätze, Belegungsplan), die der Bot nicht kauft. Darum muss jedes neue Stufenpaket mehrere Ausbauten in der Stufe mitbringen.
- **Einmalige Senken ab Stufe 7** (`economy.js`, `verschoenern`): vierter Abschnitt Bänke am Wasser 12.000 € (4 Bänke, Bänke dann 12 Stück wie die anderen Arten, mehr erlaubt die Grenze von 12 Stück je Art nicht), Anstrich in Stufe 7 9.000 €. Im Browser geprüft: alle 12 Bänke finden in Stufe 7 einen Platz.
- `--langzeit` kauft nach dem Abschluss auch Verschönern und Anstrich. Ergebnis (12 Läufe, 4 Saisons): letzter Kauf geschickt 61 statt 9 Tage nach dem Abschluss (der Anstrich jede Saison), 56 statt 58 von 64 Saisontagen ohne Kauf. Der Ruf steigt mit der Deko (geschickt 4,91 statt 4,69), das Saisonziel Ruf bleibt erreichbar.

## Langzeitspiel: Stufe 8 Fährhafen (29.11.2026)

Messung `node tools/balance.mjs --langzeit 4` (12 Läufe je Spielertyp, nach dem Abschluss 4 Saisons), mit P71: Fähranleger 230.000 € (Ziel 600 Gäste in Stufe 7, Ruf 4,5), Fährlinie geschenkt, Ausbauten 30.000 + 40.000 + 45.000 €. Der Bot bekommt die Fährlinie wie im Spiel mit dem Ausbau (`SVC.geschenke`).

| | geschickt | gemütlich |
|---|---|---|
| Stufe 7 nach dem Abschluss | 3 Tage | 6 Tage |
| Stufe 8 nach dem Abschluss | 25 Tage | 30 Tage |
| Einnahmen je Tag Stufe 7 / 8 | 21.852 / 26.128 € | 19.303 / 24.490 € |
| letzter Kauf nach dem Abschluss | 62 Tage | 62 Tage |
| Saisontage ohne Kauf | 52 von 64 | 46 von 64 |

Zwischen Stufe 7 und 8 liegen rund 22 bis 24 Spieltage (Plan: 10 bis 20 je Stufe; das Gästeziel 600 bremst, nicht das Geld). Die Ausbauten der Fährlinie kosten zusammen rund 4,5 Tageseinnahmen der Stufe 8. Die Saisonziele bleiben wie mit P70 erreichbar. Danach ist wieder zu viel Geld da (rund 1 Mio. € am Ende); das löst P72 (Stufe 9) mit seinem Ausbau und der Werft.

## Langzeitspiel: Stufe 9 Werfthafen (30.11.2026)

Messung `node tools/balance.mjs --langzeit 6 --laeufe 6` (6 Läufe je Spielertyp, nach dem Abschluss 6 Saisons), mit P72: Werftgelände 260.000 € (Ziel 700 Gäste in Stufe 8, Ruf 4,5, 40 Abfahrten der Inselfähre), Werft geschenkt, Ausbauten 35.000 + 45.000 + 55.000 €. Der Bot zählt die Abfahrten wie das Spiel (`sim.addStageFerries`).

| | geschickt | gemütlich |
|---|---|---|
| Stufe 7 / 8 / 9 nach dem Abschluss | 3 / 25 / 50 Tage | 7 / 30 / 56 Tage |
| Einnahmen je Tag Stufe 8 / 9 | 25.818 / 32.621 € | 24.717 / 31.067 € |
| letzter Kauf nach dem Abschluss | 98 Tage | 100 Tage |
| Saisontage ohne Kauf | 80 von 96 | 74 von 96 |

Zwischen Stufe 8 und 9 liegen 25 bis 26 Spieltage (Plan: 10 bis 20 je Stufe). Gästeziel und Fährabfahrten bremsen etwa gleich stark; das Geld (260.000 € = rund 10 Tageseinnahmen) ist da, bevor das Ziel steht. Die Werftausbauten kosten zusammen rund 4 Tageseinnahmen der Stufe 9. Danach ist wieder viel Geld da (1,8 bis 2,1 Mio. € nach 6 Saisons); Stufe 10 (P73) bringt den nächsten großen Posten.

## Endlosspiel mit Sinn (W2-25, 23.12.2026)

Gemessen mit `node tools/balance.mjs --langzeit 10 --laeufe 10` (geschickt) und `--laeufe 6` (beide Spielertypen), vorher auf main a298ad7.

| | vorher (geschickt) | nachher geschickt | nachher gemütlich |
|---|---|---|---|
| Abschluss der Region | Tag 102 | Tag 102 | Tag 128 |
| Saisontage ohne Kauf nach dem Abschluss | 144 von 160 | 126 von 160 | 123 von 160 |
| Geld nach 10 Saisons | 4,27 Mio. € | 2,97 bis 3,20 Mio. € | 2,60 Mio. € |
| Gäste-Ziel erreicht | 44 % | 58 bis 63 % | 60 % |
| Ruf-Ziel erreicht | 98 % | 58 bis 65 % | 54 % |
| Großschiffe erreicht | 100 % | 100 % (nur 2 bis 4 Saisons mit dieser Karte) | 50 % |
| XL erreicht | 53 % | 44 bis 60 % | 50 % |
| Einnahmen erreicht | 100 % | 58 bis 61 % | 55 % |
| Ohne Abweisung (neu) | - | 55 bis 67 % | 67 % |
| Alle Ziele einer Saison | - | 14 bis 22 % | 17 % |

Was sich geändert hat (Regeln in `features/saisonziele-regeln.js`, Zahlen in `data/zahlen/endlos.js`):

- Saisonziele beginnen erst, wenn kein Ausbau mehr wartet (in der Ostsee ab Stufe 9). Vorher liefen sie ab dem Regionsabschluss in Stufe 6 bis 8 unsichtbar.
- Zwei feste Ziele (Gäste, Ruf) und eine Saisonkarte aus drei zur Wahl (XL, Einnahmen, Großschiffe, ohne Abweisung). Das Soll wächst mit dem Ergebnis der Vorsaison (Gäste: Gastplätze x Saisontage x 0,24; Ruf: Ruf der Vorsaison, mindestens 4,5, höchstens 5).
- Belohnung in Tageswerten der Stufe (`endlos.tageswert`): je Ziel ein halber Tageswert, für alle drei ein ganzer dazu.
- Hafenprojekte (`data/zahlen/hafenprojekte.js`, [hafenprojekte.md](hafenprojekte.md)) kosten 1,5 bis 4 Tageswerte je Abschnitt, zusammen rund 45 Tageswerte, und geben je Abschnitt 0,02 Anker. Der Bot baut sie nur, wenn die nächste Stufe trotzdem bezahlbar bleibt.
- Tagesziel-Geld und Zuschauergeld wachsen bis Stufe 9, Winterarbeiten haben Preise bis Stufe 9.
- Ladenzeile Stufe 1 kostet 14.000 € und nimmt 20 € je Gast, Ausbau Stufe 2 und Markthalle/Hafenbad 20.000 €: beide zahlen sich in einer Stufe ab.
- Stufe 5: Gästeziel 680 statt 740, Pier 45.000 statt 31.500 €. Abschluss bleibt bei Tag 102 (geschickt) und 123 (gemütlich), Stufe 5 wird 2 Tage kürzer, Stufe 6 2 Tage länger.

Offen: Der Leerlauf nach Stufe 9 ist kleiner, aber nicht weg (rund 125 von 160 Tagen ohne Kauf). Die Hafenprojekte sind nach rund 16 Abschnitten fertig; danach bleiben Saisonziele und Tagesziele. Mehr Geldsenken plant P73 (Stufe 10, [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md)).

## Was noch auffällt

- **Sparphasen am Ende jeder Stufe:** Die längste Zeit ohne Kauf liegt bei 12 bis 23 Spieltagen, jeweils während man auf das große Bauprojekt spart. Ereignisse füllen diese Zeit, trotzdem empfehle ich für die Oberfläche einen Sparbalken am Bauprojekt, der sich sichtbar füllt. Dann fühlt sich Sparen wie Fortschritt an.
- **Ruf (seit P19):** Ein geschickter Spieler liegt je nach Stufe bei 4,1 bis 4,8 Sternen, ein gemütlicher bei 4,1 bis 4,7 (vorher 4,9 bis 5). Die Ziele 4,2 (Stufe 5) und 4,5 (Abschluss) verlangen jetzt gute Plätze und Angebote. Einzelheiten in [ruf.md](ruf.md).
- **Stufe 6 ist die längste Stufe** (rund 69 Tage), weil man auf die teuren Großschiff-Services spart. Dafür passiert dort am meisten: Kreuzfahrtschiffe und Flottenbesuche laufen ein.
- **Nach dem Abschluss** bleiben einige Services übrig (große Winterhalle, Museumshafen und andere). Sie sind Inhalt für den Endlosmodus.
