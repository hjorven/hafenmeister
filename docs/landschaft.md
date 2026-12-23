# Landschaft, Wasser und Licht

Stand: 13.11.2026. Status: gebaut (Ostsee Stufe 1 bis 6; Nordsee nur als Bild, siehe [regionen.md](regionen.md)). Code: `web/js/render/landscape.js` (Einstieg, wird von `main.js` geladen) und `web/js/render/landschaft/`.

## Was man sieht

- **Gelände in 3D** im Flat-Vector-Stil: Festland mit Strand, Wiese, Wald und Straße, Binnensee, Nehrung mit Dünen, Salzwiesen und kleinen Lagunen, offene See. Die Uferlinien stammen aus `skripte/konzeptbilder/hafen_von_oben.py`, die Wassertiefe an jedem Liegeplatz stimmt mit `web/js/data/harbor.js` überein (Test).
- **Ausbaustufen 1 bis 6** verändern die Landschaft: natürliches Seegatt mit Sandhaken und Pricken (Stufe 1 und 2), 35 m breiter Durchstich mit Kaimauern, Molen und ausgebaggertem Becken (Stufe 3), größeres Becken (Stufe 4), Außenhafen mit langen Molen und Kai (Stufe 5), dazu Liegewanne für Marine- und Kreuzfahrtpier und die Nehrungsstraße (Stufe 6). Einzelheiten im Abschnitt „Engpass und feste Punkte“.
- **Molen** als Steinschüttung mit unregelmäßigem Rand, Weg auf der Krone und breitem runden Kopf. Molenfeuer stellt `buildings.js`.
- **Buhnen** am Seestrand der Nehrung etwa alle 50 m.
- **Wasser**: klare Tiefenbänder wie auf der Seekarte (Grenzen bei 1, 2, 3 und 4 m), die Fahrrinne ist als dunkleres Band zu sehen, kurze weiße Wellenstriche wandern mit dem Wind, am Ufer atmet ein Brandungssaum.
- **Wartebereich vor der Einfahrt**: gelbe Wartebojen und ein gestrichelter Ankerkreis. Stufe 1 und 2 im Binnensee als Block seitlich neben den Stegen (Lage je Gelände, siehe docs/schiffsanimationen.md), ab Stufe 3 draußen östlich der Fahrrinne, ab Stufe 5 zusätzlich eine Reede für große Schiffe.
- **Ankerfeld für die Nacht**: Im Ankerkreis liegen feste Ankerplätze (kleine helle Punkte) im Abstand des Schwoikreises, nicht auf den Bojen und nicht in der Fahrrinne. Boote, die abends keinen Platz bekommen, liegen dort über Nacht. Anzahl: Stufe 1: 13, Stufe 2: 19, Stufe 3 und 4: je 19, Stufe 5: 19 für L plus 7 für XL. Die Liste ist nach Nähe zur Einfahrt sortiert, also zuerst vorne belegen. Jeder feste Platz liegt mit seinem ganzen Schwoikreis im Wasser (`warteplatzTiefe` in gelaende.js, mindestens 0,8 m am Rand; `tools/seeds-pruefen.mjs` prüft das je Seed). Ist das Ankerfeld voll, vergibt boat-view.js Ausweichplätze in Ringen um die Mitte, aber nur dort, wo die Fahrwasserkarte freies, tiefes Wasser zeigt.
- **Tageslicht** folgt der Spielzeit: Morgen, Mittag, Abendrot, Dämmerung, Nacht. Schatten werden abends lang. Seit W2-32 mit längerer Nacht, Morgengrauen und heller Mittsommernacht, siehe [licht-wasser-wetter.md](licht-wasser-wetter.md).
- **Zwei Reviere**: Ostsee (Hügelland mit Feldern, Knicks, Wald, Dorf und Steilufer, Schilf) und Nordsee (Deich, hohe Dünen, Watt mit Priel vor der Einfahrt, Pappeln und windschiefe Bäume, graueres Wasser, Gezeiten).

## Engpass und feste Punkte

Die Nehrung trennt Binnensee und offene See. Es gibt genau einen Weg hindurch, den Engpass bei Plan-x 178:

| Stufe | Engpass | nutzbare Breite | Tiefe | Molen |
|---|---|---|---|---|
| 1 und 2 | natürliches Seegatt, leichte S-Kurve, Sandhaken an beiden Enden, Pricken (Reisigbesen) an der Rinne | schmalste Stelle 25 m, davon gut 21 m mindestens 1,2 m tief | 2,2 m in der Mitte | keine |
| 3 und 4 | gerader Durchstich mit Kaimauern, x 150 bis 206, innen abgeschrägte Ecken | 35 m | 4,0 m, Rinne nach See 4,4 m | Köpfe 46 m auseinander |
| 5 und 6 | Durchstich wie oben, davor der Außenhafen | 35 m, Einfahrt Außenhafen etwa 61 m | 4,0 m, Außenhafen 5,0 m | Westmole bis (96, 320), Ostmole bis (196, 306) |

So passen auch zwei L-Yachten aneinander vorbei (Gegenverkehr braucht etwa 18 m), im Seegatt zwei M-Boote. In der Nordsee sind Seegatt und Durchstich um den Tidenhub tiefer, damit sie bei Niedrigwasser befahrbar bleiben.

`web/js/render/landschaft/karte.js` (ohne Three.js) beschreibt die Form für andere Module:

| Funktion | Rückgabe |
|---|---|
| `festePunkte(stufe)` | Planeinheiten: `engpass` `{ art: 'seegatt'\|'durchstich', x0, x1, y0, y1, achse, breite, breiteM, tiefeM }`, `einfahrt` `{ aussen, innen }`, `fahrwasser` (Mittellinie von See bis ins Becken), `fahrwasserBreiteM`, `molenkoepfe`, `bauflaechen` |
| `festePunkteWelt(stufe)` | dasselbe in Weltmetern (`{ x, z }`) |
| `art(px, py, stufe, region)` | `'land'`, `'strand'`, `'flach'` (unter 1 m) oder `'wasser'` |
| `karteRaster(stufe, region, schritt = 2)` | Raster mit `tiefe` (m), `art` (0 Land, 1 Strand, 2 flach, 3 Wasser), `ufer` (Meter zur Uferlinie, positiv an Land), `beiWelt(x, z)` |
| `engpassBreiteM(stufe, region, tiefeMin)` | schmalste befahrbare Breite, für Tests |

Im Spiel: `game.landscape.punkte` (feste Punkte der aktuellen Stufe in Metern), `game.landscape.karte()` (Raster, beim ersten Aufruf etwa 0,25 s), `game.landscape.uferAbstand(x, z)`. Nach jedem Neubau (Stufe oder Region) sendet die Landschaft `landschaft:geaendert` mit `{ stufe, region }`.

Haken für andere Threads, damit niemand in `gelaende.js` schreiben muss:

- `landschaft/vielfalt.js` (Abwechslung): `land(px, py, h, typ, d, kontext)` und `nehrung(px, py, h, typ, kontext)`, kontext `{ stufe, region, uferAbstandM, hafenAbstand, offeneSee, seeAbstandM }`.
- `data/anlagen-flaechen.js` (Anlagen): `anlagenFlaechen(stufe)` liefert Flächen, die das Gelände auf `hoehe` planiert (auch als Aufschüttung).

## Geländeformen

Jedes Spiel bekommt einen von 15 Küstentypen und dazu einen eigenen Zufallswert (Seed). Typ und Seed zusammen ergeben die ganze Landschaft rund um den Hafen: Küste, Buchten, Inseln, Nehrungen, Flüsse, Felsen, Watt und wo darin der Hafen liegt. Gleicher Typ, anderer Seed: andere Küste. Code: `web/js/render/landschaft/natur.js` (Typen, Aufbau, ohne Three.js) und `formen.js` (welche Form gilt). Die Typen 1 bis 10 sind frei nach Landschaften an Ost- und Nordsee gebaut, keiner bildet einen echten Ort ab. Die Typen 11 bis 15 sind echte Orte, die Jorven am 14.11.2026 als Luftbild geschickt hat. Küstenlinie und Höhen kommen aus echten Daten: `python3 tools/kuesten/vorbilder.py` lädt je Ort die Esri-Grundkarte (Land/Wasser) und offene Höhenkacheln, dreht sie in Spielkoordinaten (Hafen bei 0,0, See in +y) und schreibt `web/js/data/kuesten-vorbilder.js` (Land/Wasser im 5er-Raster, Höhen im 20er-Raster). Ort, Blickrichtung und Maßstab je Hafen stehen oben im Werkzeug; der Maßstab ist so gewählt, dass Reede und Stege ins echte Wasser passen. Stege, Piers und schmale Molen der Karte werden entfernt, die baut das Spiel. Der Seed ändert bei diesen Typen nur Kleinigkeiten. Sie bekommen kein gerades Seegatt, jedes breite Wasser bis zum Kartenrand gilt als offene See. Vergleich: `/mnt/project-files/gelaende/vorschau/vorbilder/fuenf-echte-kuesten.png`.

| Nr. | Name | Idee |
|---|---|---|
| 1 | Nehrung | Lagune hinter einer gewundenen Nehrung mit Dünen, Seegatten und Salzwiesen |
| 2 | Offene Bucht | weite Bucht zwischen zwei bewaldeten Landzungen mit Steilufer, Felsen vor den Spitzen |
| 3 | Flussmündung | ein Fluss kommt in Schleifen aus dem Land und weitet sich zur Mündung, Schilfinseln, Sandbank davor |
| 4 | Bodden | verzweigtes Boddenwasser mit Wieken, Halbinseln und Inseln, ein schmaler Durchlass zur See |
| 5 | Schären | felsige, zerklüftete Küste mit Dutzenden kleiner Felsinseln |
| 6 | Steilküste | fast gerade Küste mit hohem Steilufer, Findlingen und einem Bachtal |
| 7 | Watt | flache Küste mit weitem Watt, Prielen und Halligen mit Warft |
| 8 | Förde | lange, gewundene Förde mit bewaldeten Hängen, der Hafen an ihrem inneren Ende |
| 9 | Strandhaken | eine Nehrung wächst um die Bucht herum und endet in einem Haken mit Leuchtturm |
| 10 | Inselhafen | der Hafen liegt auf einer Insel, über einen Sund sieht man das Festland |
| 11 | Marstrand | echte Karte: Hafen am Sund zwischen Marstrandsön und Koön (Schweden), 1 Planeinheit = 0,4 m |
| 12 | Punat | echte Karte: fast geschlossene Bucht auf Krk mit der Klosterinsel Košljun, 1,2 m |
| 13 | Shilshole Bay | echte Karte: gerade Küste am Puget Sound, Hafen hinter langem Wellenbrecher (von Hand ergänzt, die Karte kennt ihn nicht), 1,1 m |
| 14 | Bucht von Kotor | echte Karte: Tivat, weite Becken zwischen hohen Bergen, Enge von Verige, 7 m |
| 15 | Porto Cervo | echte Karte: tief eingeschnittene Felsbucht an der Costa Smeralda, 0,5 m |

**So entsteht eine Landschaft.** Jeder Typ beschreibt seine Natur in eigenen Koordinaten (See grob im Norden) aus wenigen Bausteinen: Küstenlinie, Bänder (Nehrung, Haken), Buchten und Inseln (Ellipsen mit rauem Rand), Wasserläufe (Fluss, Priel, Sund) und Platen. Der Seed verschiebt, biegt und verteilt sie. Dann legt `bauen()` den Hafen hinein: Der Typ nennt einen Ankerpunkt und einen Drehwinkel, `bauen()` sucht dort das echte Ufer und dreht und verschiebt die Natur so, dass der Hafen dort sitzt. Die Spielkoordinaten bleiben dabei, wie sie sind: Hafen bei (0, 0), See vorne in +y. Daraus entsteht die Landigkeit L (über 0 Land, darunter Wasser), dazu ein Raster mit Abstand zum Ufer, Abstand zur offenen See und Masken für Düne, Fels, Hallig, Wald, Platen und Wasserläufe (5 Planeinheiten, dazwischen weich interpoliert). Eine Landschaft zu bauen dauert etwa 0,2 bis 0,4 s, einmal je Spiel.

**Fest in jedem Typ** (`natur.js`, `BEDARF`), damit Stege, Liegeplätze, Bojen, Anlagen und Spielstände überall passen. Pflicht ist nur, was das Spiel wirklich braucht, alles daneben gehört dem Küstentyp:

- der Uferstreifen der Stege (x -150 bis -20), das Ufer folgt dort `stegUfer(px)`,
- Wasser vor den Stegen und für die Runde der Boote (Kästen und Kreise in `BEDARF.wasser`, Abstand mit `wasserBedarf(px, py)`),
- Land unter Gebäuden, Diensten, Straße und Stegzugängen der Stufen 1 und 2 (Kreise und Linien in `BEDARF.land`),
- die Zufahrt durch das Seegatt bei x 178,
- offenes, mindestens 4,6 m tiefes Wasser vor der Einfahrt (`SEE_NORD`, x -400 bis 440, y 245 bis 600): Reedebojen, Ankerfelder, Piers und Liegeplätze der großen Gäste. Dahinter gestaltet der Küstentyp. Schließt die Natur die Reede ein (zweite Nehrung, Haken, Bodden), führt ein Seeweg hinaus: `natur().seeweg = { punkte, halb: 80 }`, in der Richtung mit dem wenigsten Land bis in die offene See, gleich tief wie die Reede. Ein ganz geschlossener Bodden ohne offene See in der Nähe bleibt für sich (`seeweg` ist dann `null`), Schiffe kommen dort über den Bodden.
- Landweg (29.11.2026): Hängt der Hafenort nicht über Land am Festland (Lagune oder Flussarm hinter dem Ort), führt ein Damm mit Straße zum nächsten Festland: `natur().landweg = { punkte, halb: 16 }`. Über einen Flussarm gibt es keinen Damm (`natur().ohneLandweg`), solche Seeds nimmt ein neues Spiel nicht. Der Inselhafen (Typ 10, `insel: true`) bleibt eine Insel. Test `tests/landweg.test.mjs`, Einzelheiten docs/zusammenspiel.md (Kartenprüfung Küste 1 bis 3).

Die Kaifläche (`KAIFLAECHE`, x -150 bis 202, y -92 bis 6) schüttet der Ausbau erst ab Stufe 3 auf. Alle Pflichtbereiche gehen weich in die Natur über (kein Kasten). Watt hält Abstand zu ihnen.

**Der Küstentyp direkt am Hafen.** Jeder Typ setzt mit `nah(q)` eigene Formen neben den Hafen (Bänder, Buchten, Inseln, Wasserläufe, Platen, Leuchttürme, in Spielkoordinaten) und nennt mit `stil.ufer` sein Ufer: Salzwiese (Nehrung), Sand (Offene Bucht, Strandhaken), Schilf (Flussmündung, Bodden), Fels (Schären), Kliff (Steilküste), Watt, Waldsaum (Förde), Steine (Inselhafen, Punat, Bucht von Kotor), Fels (Marstrand, Porto Cervo), Sand (Shilshole Bay). Zusätze für die Typen 11 bis 15: `probe()` liefert `relief` (echte Höhe in Metern im Spielmaßstab) und `gefaelle`, `gelaende.js` hebt das Land danach an und macht steile Hänge zu Fels; ein Band mit `fels: 2` bleibt auch direkt vor dem Hafen Stein (Wellenbrecher Shilshole Bay). `gelaende.js` (`uferArt`) macht daraus Boden und Höhe bis an die Stege, `bewuchs.js` setzt Schilf und Ufersteine entlang der echten Uferlinie. `game.gelaende.startRect(stufe)` nennt der Kamera den Ausschnitt, in dem man den Typ erkennt.

**Strandkörbe und Seebrücke** (`landschaft/strand.js`, ohne three.js): `strandLagen(stufe, region)` sucht von der Wunschlage aus die nächste passende Stelle und gibt je Teil `[x, y, dreh]` oder `null` zurück. Körbe stehen nur auf ebenem, trockenem Sand (alle Ecken, Höhenunterschied unter 0,8 m), nicht zwischen Gebäuden und nicht auf der Kaifläche. Die Seebrücke beginnt auf Sand, hat auf ganzer Länge und Breite Wasser vor sich, meidet Hafenwasser und ab Stufe 6 die Liegeplätze der großen Gäste; `seebrueckeStrecke(stufe)` liefert Fuß und Kopf. Was an der Stelle des größten Ausbaus stehen kann, steht schon vorher dort und zieht nicht um. Die Nehrung als Strandtyp hat verlässlich Körbe und Seebrücke (59 von 60 gezählten Seeds). An Fels-, Kliff- und Waldküsten und wo sonst kein Sand liegt, fehlen sie, `game.buildings.lage(id)` ist dann `null`.

**Rand der Karte.** In den letzten rund 300 Planeinheiten vor dem Rand des Außenrings (x ±1600, y -1600 bis 1400) läuft Land mit unruhiger Küste ins Meer aus (`punkt()`), Leuchttürme dort behalten ihre Landzunge. Das Wasser bekommt im Außenring eine eigene grobe Tiefentextur (`wasser.js`, `FERN`), jenseits davon ist es tiefes Meer. So gibt es weder gerade abgeschnittenes Land noch gerade Farbkanten im Wasser, auch flach und gedreht gesehen.

**Der Hafen wächst ins Gelände.** Ab Stufe 3 gräbt der Ausbau Becken, Rinne, Außenhafen und Liegewanne aus, auch dort, wo vorher Land war (mit befestigter Kante statt langem Hang). Wo die Natur den Hafen nicht schützt, baut er ab Stufe 3 Wellenbrecher (`wellenbrecher(stufe)`, in `molen(stufe)` enthalten): von den Molenwurzeln bei y 212 nach Westen und Osten, über Inseln und Landzungen hinweg unterbrochen. Ab Stufe 5 trägt ein Kai zwischen Becken und Außenhafen (x -4 bis 150, y 196 bis 229) Seenotretter und Museumshafen, ab Stufe 6 reicht der westliche Wellenbrecher bis zu den Pieranlagen. Buhnen gibt es nur an offenen Sandstränden.

**Welche Form gilt:** `?gelaende=N&seed=S` in der Adresse (nur ansehen), sonst die im Spielstand (`modules.gelaende = { nr, seed }`), in Tests und ohne Browser Typ 1 mit Seed 1, in einem neuen Spiel Typ und Seed zufällig. Ältere Spielstände ohne Seed bekommen Seed 1. Im Spiel: `game.gelaende.aktuell()` (`{ nr, name, idee, seed, dreh, leuchttuerme, quelle }`), `game.gelaende.formen`. Einen Typ entfernen: seinen Eintrag aus `TYPEN` in `natur.js` löschen; Spielstände mit dieser Nummer bekommen Typ 1.

## Zonen und Seezugänge (für die Wegsuche der Boote)

`web/js/render/landschaft/zonen.js` (reines JS) sagt für jede Stelle, was sie ist. Im Spiel unter `game.gelaende`:

- `game.gelaende.zonen(stufe)` liefert ein Raster `{ x0, y0, nx, ny, schritt, schrittM, zone, tiefe, bei(x, z), name(x, z), flaecheM2 }` über Hafen, Revier und Reede (Zelle 1,24 m). `game.gelaende.zone(x, z)` schlägt einen Weltpunkt darin nach (ein Feldzugriff). Außerhalb des Rasters gibt es nur Land oder See.
- Zonen (`game.gelaende.ZONE`, Namen in `ZONE_NAME`), in dieser Rangfolge: `LAND`, `FLACH` (unter 1 m), `STEG` (Planken plus 1,5 m Sicherheitsabstand), `LIEGEPLATZ` (Box), `BOJEN` (Schwoikreis plus 2 m), `ANKER` (Ankerfeld), `DURCHFAHRT` (Engpass), `BECKEN` (Hafenwasser hinter der Durchfahrt, höchstens 260 m weit), `BINNEN` (anderes geschütztes Wasser), `SEE` (offene See).
- Stege und Boxen kommen aus `HAFEN` zum Aufrufzeitpunkt (also mit dem aktuellen Stegbild), Bojen und Ankerfelder aus `game.landscape.warteplaetze`. Das Raster wird neu gebaut, sobald sich Stufe, Revier, Küste, Stegbild oder Warteplätze ändern.
- `game.gelaende.seezugaenge(stufe, { tiefeM })` liefert Punkte auf See **außerhalb des Außenrings**, den keine Zoomstufe zeigt, rund um die Karte: `{ id, richtung, grad, x, z, laengeM, tiefeM, umweg, aufKarte, weg }`. `weg` führt nur über Wasser (mindestens `tiefeM` tief, Standard 2,5 m) bis vor die Einfahrt (`festePunkte(stufe).einfahrt.aussen`), sortiert nach Länge. `umweg` heißt: der Weg führt außen um das Land herum. Gäbe es in der gewünschten Tiefe keinen Weg (etwa `tiefeM: 6`), wird die Tiefe gesenkt und in `tiefeM` gemeldet; `aufKarte: true` hieße, dass eine Küste gar keinen Seeweg hat (kommt dank der Fahrrinne nicht mehr vor).
- **Fahrrinne:** `fahrrinne()` in `gelaende.js` sucht je Küste den kürzesten Weg über Wasser von der Reede bis hinter den Außenring (möglichst in der Mitte des Wassers), `punkt()` baggert ihn 90 Planeinheiten breit auf 4,6 m aus. In tiefem Wasser ändert das nichts; flache Bodden und das Watt bekommen so ein Seegatt, durch das auch große Schiffe kommen. Deshalb hat jede Küste Seezugänge mit mindestens 2,5 m (`tools/seeds-pruefen.mjs` prüft das je Seed). Im Spiel: `game.gelaende.fahrrinne()` in Weltmetern.
- Beide Rechnungen kosten beim ersten Aufruf 0,2 bis 0,6 s und werden gemerkt; am besten beim Laden einmal aufrufen.
- Prüfung: `tests/zonen.test.mjs` (alle Küstentypen). Bild: `/mnt/project-files/gelaende/vorschau/zonen/zonen-und-seewege.png`.

**Rechenzeit:** `bauen()` vermisst die Karte zweimal (Ufer und offene See). Dafür genügt das Vorzeichen der Landigkeit; fern vom Hafen entscheidet `pflichtZeichen` es ohne die Pflichtbereiche auszurechnen. Das Ergebnis ist bitgenau dasselbe (350 Seeds verglichen), die Küstenberechnung braucht rund 37 Prozent weniger Zeit.

**Prüfung:** `tests/gelaendeform.test.mjs` prüft alle Typen in beiden Revieren und ein paar Seeds je Typ (Engpass, Fahrwasser, Bojen, Ankerplätze, Liegeplatztiefen, Leuchttürme an Land, Wellenbrecher, Menschenwege an Land). Für viele Seeds:

```bash
node tools/seeds-pruefen.mjs 200
```

Das prüft 200 Seeds je Typ in Ostsee und Nordsee und nennt jeden, der durchfällt.

**Rechtecke für die Kamera** (Weltmeter, `{ minX, maxX, minZ, maxZ }`):

| Funktion | Inhalt |
|---|---|
| `game.gelaende.weltRect()` | die ganze erzeugte Landschaft (`WELT`, Plan x -1300 bis 1300, y -800 bis 1300) |
| `game.gelaende.feinRect()` | fein gerechnetes Gelände (`BEREICH`) |
| `game.gelaende.aussenRect()` | Außenring bis zum Kartenrand (Plan x -1600 bis 1600, y -1600 bis 1400) |
| `game.gelaende.spielRect()` | Hafen, Einfahrt, Leuchttürme und nahe Inseln |
| `game.gelaende.blickRect({ maxBreiteM })` | kurzer Überblick beim Start, höchstens 420 m breit |

Molen: `punkt()` meldet sie so breit, wie sie gezeichnet sind (Linie bis 0,6 Breite, runder Kopf bis 0,95 Breite um den letzten Punkt).

### Rand der Karte und Watt

- `KERN` (x -420..430, y -200..470) ist fein gerechnet und dicht bepflanzt; `karteRaster` deckt genau diesen Bereich ab.
- `BEREICH` (x -900..900, y -560..900, in `natur.js`) ist der Rand mit halber Auflösung, damit bei größter Kamerabreite keine harte Kante zum groben Außenring zu sehen ist. Die Tiefentextur rechnet dort nur jedes zweite Texel.
- Watt (Nordsee vor offenen Küsten und Typ 7 überall): große, weiche Sandplaten knapp über Wasser, dazwischen Priele über 0,9 m tief. Ab Stufe 5 vor dem Außenhafen und ab Stufe 6 in der Liegewanne weggebaggert.

## Abwechslung an Land (Landbild)

Code: `landschaft/vielfalt.js` (reine Rechenfunktionen, Haken `land()` und `nehrung()` in `punkt()`) und `landschaft/bewuchs.js` (Bäume, Knicks, Dorf, Höfe als feste Netze). Die Grundform (Ufer, Fahrwasser, Bauflächen) bleibt unverändert, nur das Land dahinter wechselt.

- **Felder** in langen Schlägen mit Raps, Korn, Acker, Weide und Wiese, getrennt durch **Knicks** (Wallhecken mit einzelnen Eichen) und Feldwege. Felder liegen achsparallel, damit das Geländeraster keine Treppen zeigt. Außerhalb des fein gerechneten Bereichs nur weiche Flecken in ruhigen Grüntönen.
- **Wald** in Flecken (Buchen, Birken, Kiefern; nahe der See mehr Kiefern), auf der Nehrung stellenweise Kiefernwald und **Heide**.
- **Außen kontrastarm:** Außerhalb des fein gerechneten Kerns (`KERN` in `gelaende.js`) ist der Boden nur Gras und Wiese, zwei Grüntöne mit wenigen Prozent Unterschied. Wald zeigen dort nur die Bäume (`waldBei`), nicht die Bodenfarbe. Im Rand mit halber Auflösung (`BEREICH`) laufen die Felder ohne Wege weiter und dünnen nach außen Feld für Feld aus. So sieht man ganz herausgezoomt keine Rasterquadrate.
- **Allee** an der Landstraße direkt hinter dem Hafen (südliche Seite; die nördliche ist Baufläche). Sie ist der untere Rand der Startansicht.
- **Dorf** mit Dorfstraße zur Landstraße, Häusern (Reetdach, Backstein, weiß mit rotem Dach), Backsteinkirche mit Turm und einer **Windmühle**, deren Flügel sich drehen. Das Dorf liegt immer gleich hinter der Landstraße (Nordrand y -100), nur die Ost-West-Lage wechselt; Kirche und Mühle stehen vorn zur Straße hin, damit man sie vom Hafen aus sieht. Dazu zwei bis vier **Einzelhöfe** mit Scheune.
- **Sölle**: kleine Teiche mit Schilfrand in den Feldern, nur im Hinterland.
- **Steilufer** an der offenen See (nicht im Hafen, mindestens 40 m von Hafen und Einfahrt), mit Buchenwald auf der Kante und Findlingen am Fuß. Hat die Grundform an einer Stelle selbst Steilufer (`kontext.formSteilufer`), entfällt es.
- **Hügel** (Endmoräne) im freien Land, nie auf Hafen- und Bauflächen.
- **Jahreszeiten**: Raps blüht im Frühling gelb, Korn ist im Sommer golden, im Herbst färben sich Laub, Knicks und Felder, im Winter ist alles graubraun. Es werden nur Farben im Puffer getauscht, kein Neubau (`game.landscape.setzeJahreszeit(j)`, folgt dem Ereignis `season`).

**Landbild je Spiel:** Die Nummer kommt aus dem Seed des Spielstands (`bildAusSeed`). Sie bestimmt die Küstenart links und rechts (Steilufer, Wald, Heide, Felder), die Lage des Dorfes, Feldgrößen und Fruchtfolge, Waldanteil, Hügel, Sölle und Höfe. Zum Ansehen `?landbild=N` (nur Ansicht, wird nicht gespeichert). Automatische Tests bekommen das Grundbild 0. Die Grundform wählt unabhängig davon `?gelaende=N`.

**Frei bleiben** (eben, ohne Bäume, Häuser, Hügel): Hafenfläche, `karte.bauflaechen(stufe)`, Flächen aus `data/anlagen-flaechen.js` und ein Kreis mit `radius + 4 m` um jeden Service-Bauplatz aus `data/services.js`.

| Adresse | Was man sieht |
|---|---|
| `?landbild=0` | Grundbild: Steilufer im Westen, Dorf links hinter dem Hafen |
| `?landbild=7` | anderes Dorf, andere Felder und Küsten |
| `?stufe=3&landbild=12` | Stufe 3 mit Landbild 12 |

In der Konsole: `hafenmeister.landscape.setzeBild(25)`, `hafenmeister.landscape.bild`, `hafenmeister.emit('season', { part: 'herbst' })`.

## Ausprobieren

```bash
python3 -m http.server 8000 --directory web
```

Dann im Browser öffnen:

| Adresse | Was man sieht |
|---|---|
| `http://localhost:8000/` | Start in Stufe 1, Licht läuft mit der Spielzeit (ein Tag = 120 s) |
| `http://localhost:8000/?stufe=5&uhrzeit=13` | Küstenmarina mittags, mit „Übersicht“ und Rauszoomen ganz sehen |
| `http://localhost:8000/?stufe=3&uhrzeit=19.5` | Abendrot über dem Durchstich |
| `http://localhost:8000/?stufe=4&uhrzeit=22.5` | Nacht |
| `http://localhost:8000/?region=nordsee&stufe=5` | Nordsee mit Deich und Watt |
| `http://localhost:8000/?qualitaet=niedrig` | Handy-Qualität erzwingen (`hoch`, `mittel`, `niedrig`) |

Sobald die Spielregeln eine Stufe senden, gilt deren Stufe statt der aus der Adresse. In der Browser-Konsole geht es auch direkt:

```js
hafenmeister.landscape.setzeStufe(5)
hafenmeister.landscape.setzeRegion('nordsee')
hafenmeister.landscape.setzePegel(-1.6)
hafenmeister.emit('uhrzeit', 20)
hafenmeister.emit('wetter', { bewoelkung: 0.9, wind: 1 })
```

## Schnittstelle für andere Module

`game.landscape` (gleich `game.landschaft`):

| Feld | Bedeutung |
|---|---|
| `hoeheBei(x, z)` | Bodenhöhe in Metern, unter Wasser negativ (bezogen auf mittleren Wasserstand) |
| `tiefeBei(x, z)` | Wassertiefe in Metern beim aktuellen Pegel, 0 an Land |
| `istWasser(x, z)` | liegt der Punkt beim aktuellen Pegel im Wasser |
| `warteplaetze` | `{ bojen: [{ id, x, z, groesse }], ankerbereiche: [{ id, x, z, radiusM, groesse }], ankerplaetze: [{ id, bereich, x, z, groesse, schwoikreisM }] }` |
| `wege` | begehbare Wege an Land: `[{ id, typ, breite, punkte: [{ x, y, z }] }]`, Typen `strasse`, `weg`, `promenade`, `mole` |
| `licht.zustand` | `nacht` 0..1, `tint`, `schattenRichtung`, `schattenLaenge`, `sonnenHoehe` |
| `setzeStufe(n)`, `setzeRegion(id)`, `setzePegel(m)`, `setzeUhrzeit(h)`, `setzeWetter({ bewoelkung, wind })` | direkt steuern |

Ereignisse, auf die die Landschaft hört: `stufe`, `region`, `pegel`, `wetter`, `uhrzeit` (feste Uhrzeit, `null` gibt sie wieder frei). Sie sendet `licht` mit dem Lichtzustand, z. B. für Fensterlicht.

Antippbar: Wartebojen mit `userData.pick = { type: 'waitbuoy', id }`, Ankerbereiche mit `{ type: 'anchorage', id }`.

Für Molenfeuer und andere Lichtpunkte gibt es `erzeugeLeuchtfeuer({ farbe, kennung, periode })` aus `landschaft/tageslicht.js`. Der Punkt blinkt nach Kennung (`Fl`, `Oc`, `Iso`) und leuchtet nachts kräftiger; im eigenen Tick `sprite.userData.aktualisiere(zeit, nacht)` aufrufen.

Höhen für Bauten: Promenade 1,2 m, Kai Außenhafen 1,3 m, Molenkrone 1,4 m. In der Nordsee liegen Bauwerke 1,8 m höher, weil der Pegel bis etwa ±1,7 m schwankt.

## Landstraße, Brücken und Durchlässe (W2-05, 23.12.2026)

Welle 1 (Küsten 1-5 A1, B1, C1-C3) fand die Dorfstraße bei y -88 auf 356 von 600 Fällen als geraden Damm im
Wasser, ab Stufe 7 schnitt die Kaifläche Flussmündung oder Bucht ab, auf Küste 3 und 10 lagen Wellenbrecher und
Straßendamm parallel mit totem Wasser dazwischen.

- `natur().strasse = { x0, x1, land, bruecken }` (natur.js `strassenLauf`): Im Ortskern (x -284 bis 170) ist
  die Straße Pflicht-Land, Lagunen werden aufgefüllt, Flüsse überbrückt. Außerhalb folgt sie dem Land und endet
  am Wasser; setzt das Land nach höchstens `BRUECKE_MAX` (110) wieder ein, führt eine Brücke hinüber. Die alte
  volle Straße bleibt nur für `seeweg`, `landweg` und `seedTauglich`, damit kein Seed seine Tauglichkeit ändert.
- `natur().landigOhneBauten(px, py)`: Land vor allen Dämmen und Aufschüttungen, für die Durchlassplanung.
- `durchlaesse(stufe)` (durchlaesse.js, über gelaende.js erreichbar): vergleicht auf einem 8er-Raster, welches Wasser vor dem Bau von der offenen
  See erreichbar war und jetzt nicht mehr. Jede abgeschnittene Fläche ab 1.300 m² bekommt einen geraden Durchlass
  (halbe Breite 6, mindestens 0,35 m tief) quer durch den Damm, nie längs unter der Landstraße, möglichst nicht
  durch die Läden (Stufe 7), den Schiffslift (Stufe 9) oder Anlagenflächen. Bis zu vier Runden, ab Stufe 0.
  Passt kein offener Durchlass (länger als 72 oder nicht nur durch Aufgeschüttetes), verbindet ein Rohr unter dem
  Gelände (`rohrDurchlaesse(stufe)`, Mauerköpfe an beiden Enden). Raster x -640 bis 640, y -480 bis 480, Mitten
  bei 4 mod 8 wie im Prüfwerkzeug. Ergebnis 23.12.2026: 600 Fälle (Küste 1-5, Seeds 1-40, Stufe 1/5/7) vorher
  385 mit Fund, jetzt 0. Rechenzeit: `punkt` nur für Wasser der Natur und Land nahe Ufer, Molen, Dämmen und
  Landstraße; außerhalb der Bauzone (x -440 bis 530, y -140 bis 360) einmal je Küste für alle Stufen gemerkt
  (gleiches Ergebnis in 270 Vergleichen auf 15 Küsten, CI-Node-Tests 10 statt über 15 Minuten).
- `bruecken(stufe, region)` liefert Straßenbrücken und Durchlassbrücken (`{ id, a, b, breite, art }`),
  `brueckenHoehe(b, …)` ihre Deckhöhe. Gebaut werden sie in `bruecken.js` (Deck, Geländer, Pfeiler alle 12 m),
  Wege darüber stehen in `wegeNetz` als `bruecke-<id>`.
- Wellenbrecher West läuft ab Stufe 5 ohne eigenen Landschenkel bis auf die Dammkrone (`DAMM_KRONE`), der
  Straßendamm ist der einzige Damm. Ab Stufe 6 ist auch die Straßenecke (x -384 bis -352) zum Wall hin verfüllt:
  Fußweg auf den Wall an der Marine vorbei, deren Gelände die Ecke sperrt (Menschen-Test Küste 7). Kaifläche ab Stufe 3 bis y 4 aufgeschüttet (Steg A/B wurzeln an Land).
- Küste 13: Felsdamm von der Ostmole zum Ufer (natur.js `shilsholeWall`).
- Prüfen: `node tools/kuesten/daemme-pruefen.mjs 1-5 1-40 1,5,7` (Straße im Wasser, abgeschnittenes Wasser,
  Brücke ohne Land) und `node tools/stegbilder/erzeugen.mjs --pruefen --kuesten 1-15 --seeds 1-3`.

## Nahbild und Bodenstruktur (P102, 15.12.2026)

Jorven 15.12.: Der Boden war "nur grün angemalt". Jetzt gibt es Detailstufen (LOD): weit heraus wenig, nah Gras, Blumen und Steine.

**Bodenstruktur im Shader** (`landschaft/bodendetail.js`, alle Grafik-Stufen): Jede Geländeecke trägt die Bodenart als Gewicht (`bodenArt`: Wiese, Sand/Watt, Feld, Pflaster). Der Shader rechnet aus der Weltlage:

| Struktur | Größe | sichtbar |
|---|---|---|
| satte und trockene Flecken | 20 bis 60 m | immer |
| Büschel, Kleeflecken | 3 m | bis etwa 1,2 m je Bildpunkt |
| Furchen auf Raps, Korn, Acker (quer zur Feldrichtung) | 1,4 m | nah |
| Rippel in Sand und Watt | 0,9 m | nah |
| Körnung (Halme, Sand, Kies) | 0,5 m | nah |
| Pflastersteine mit Fugen | 0,6 m | nah |

Jede Struktur blendet sich über `fwidth` der Weltlage aus, sobald ein Bildpunkt größer als etwa ein Drittel von ihr ist. Es gibt also keinen Schalter und kein Flimmern. Feinere Lagen rechnet der Shader nur dort, wo sie sichtbar sind.

**Nahbild** (`landschaft/nahbild.js`, `game.nahbild`): Grasbüschel (5 Dreiecke), Blumen (8) und Steine (20) als je ein `InstancedMesh`, höchstens drei Zeichenaufrufe.

- Je Zelle von 6 m fest ausgewürfelt (gleich bei jedem Besuch), Gras in Horsten, Blumen in Flecken. Höhe, Bodenart und Farbe kommen aus dem gezeichneten Kernnetz (`netzAbfrage`), nicht aus `punkt()`: nichts schwebt, nichts versinkt.
- Gras auf Wiese, Weide, Dorf, Deich, Salzwiese, Waldboden, Schilfrand, Heide, wenig auf Düne; Blumen je Jahreszeit (Salzwiese und Heide lila, Winter keine); Steine auf Sand, Fels, Kliff, Watt, Wegrand, vereinzelt in der Wiese. Nie auf Wasser, Weg, Pflaster, Feldern.
- Unter Gebäuden, Diensten, Anlagen, Deko und Stegen wächst nichts: `landscape.js` sammelt alle 2 s die Grundrisse der Gruppen in `BODEN_GRUPPEN` (nur wenn sich dort etwas geändert hat) und gibt sie mit `nahbild.setzeBelegt()` weiter.
- Unter dem aktuellen Wasserstand (Nordsee-Flut) verschwinden die Dinge im Shader. Wind wiegt Halme und Blumen.

Detailstufen nach Ausschnittbreite und Grafik-Stufe (`NAHBILD_STUFEN`):

| Grafik | volle Dichte bis | ganz weg ab | Gras höchstens | Blumen | Steine |
|---|---|---|---|---|---|
| Akku sparen | 30 m | 60 m | 4.000 | 500 | 300 |
| Ausgewogen | 42 m | 115 m | 10.000 | 1.200 | 600 |
| Schön | 55 m | 170 m | 18.000 | 2.400 | 1.000 |

Mit einfachem Gelände (`niedrig`, Handy bei Ausgewogen) gilt gut die Hälfte der Mengen. Zwischen "voll" und "weg" bleibt nur ein Teil (Rang je Ding unter `behalten`, fällt mit dem Quadrat der Breite), die übrigen Büschel werden größer und flauer. Reicht die Menge nicht, dünnt das Nahbild gleichmäßig weiter aus, statt nur die nahen Zellen zu füllen. Alles wächst weich aus dem Boden oder sinkt hinein, auch am Rand des Umkreises.

Gemessen (Software-Grafik, relativ, Stufe 1, iPhone 13 hochkant, Bodenshader plus Nahbild): Startansicht 55.000 auf 78.000 Dreiecke, nah 50.000 auf 74.000; Zeichenzeit nah 22 auf 40 ms, davon rund 6 ms Bodenshader. iPad und PC zeigen in der Startansicht (150 m) kein Nahbild, nur die Bodenstruktur. Abschalten zum Vergleich: `?nahbild=aus`. Automatische Tests (`navigator.webdriver`) zeichnen Nahbild und Bodenstruktur nur mit `?nahbild=an` (`bodenStrukturAn()` in bodendetail.js), sonst lief die Software-Grafik der CI so langsam, dass Spielabläufe zwischen zwei Bildern davonliefen (spielschleife.spec auf Tablet) und die PC-Tests etwa doppelt so lange brauchten. Der Offline-Vorrat ohne Liste merkt sich jetzt mehr als 250 geladene Dateien (save/pwa.js). Bilder: `/mnt/project-files/nahbild-p102/`.

## Leistung

| Qualität | Wann | Gelände-Raster | Schatten | Dreiecke (Stufe 3) |
|---|---|---|---|---|
| hoch | PC mit mehr als 4 Kernen | 2,0 m | echte Schattenkarte | etwa 167.000 |
| mittel | Tablet, kleinere PCs | 2,6 m | flache Schatten unter Bäumen | etwa 99.000 |
| niedrig | Handy | 3,2 m | flache Schatten unter Bäumen | etwa 54.000 |

So bleibt es schnell (Stand 12.11.2026):

- **Gelände** (`landschaft/netz.js`): Ebene Flächen gleicher Art werden zu großen Dreiecken zusammengefasst. Am Hafen weicht das Netz höchstens 3 cm vom Raster ab, nach außen wächst die Toleranz bis 1,2 m. Kein Riss zwischen groben und feinen Stücken, das prüft `tests/gelaendenetz.test.mjs`.
- **Bäume, Stämme, Gras, Schilf, Felsen, Molensteine und Buhnen** werden beim Bau einmal zu je einem festen Netz gebacken, statt Tausende Instanzen zu zeichnen. Ecken werden geteilt (Index), Böden von Kegeln, die man nie sieht, fehlen.
- **Bäume, Knicks, Heide, Gras, Schilf und Dorf** sind zusätzlich in Kacheln von 180 m geteilt (`backeKacheln` in `bewuchs.js`). Three.js lässt so alles außerhalb des Bildes weg; in der Startansicht zeichnet das Handy nur die Bäume, die man sieht. Bäume im groben Außenring haben keinen Stamm und keinen flachen Schatten. Startansicht Stufe 3 (Stand 13.11.2026): Handy etwa 64.000 statt 68.000 Dreiecke, PC 85.000 statt 111.000, Zeichenzeit gleich wie vor dem Landbild.
- **Baumschatten** sind ein festes Netz; Sonnenrichtung und Länge rechnet der Vertex-Shader, ein neuer Sonnenstand kostet also nichts.
- **Molen** sind zwei Netze (Schüttung und Weg) statt einzelner Teile je Abschnitt.
- **Wasser** ist eine einzige Fläche mit kurzem Shader ohne Spiegelung, Zufall ohne `sin()`, Tiefenbänder nur einmal gerechnet.

Gemessen mit Software-Grafik (relativ zu lesen), Stufe 6 mittags, nur Zeichnen: PC Weitansicht 256 auf 148 ms, Nahansicht 169 auf 82 ms; Handy Weitansicht 128 auf 67 ms, Nahansicht 78 auf 44 ms. Ein Stufenwechsel baut die Landschaft in etwa 0,2 s neu (PC).

Seit W2-36 (23.12.2026) baut ein Wechsel von Stufe, Region oder Grafik das Gelände über mehrere Bilder verteilt; das Spiel steht dabei höchstens ein kurzes Stück (gemessen 30 bis 110 ms statt 0,9 bis 2,6 s), beim Aufstieg unter Seenebel. Ablauf und Schnittstellen (`land.fertig()`, `land.neubau`, `land.beiTausch`): [schneller-start.md](schneller-start.md).

## Tests

```bash
node --test tests/landschaft.test.mjs
```

```bash
node --test tests/gelaendenetz.test.mjs
```

```bash
node --test tests/gelaende-vielfalt.test.mjs
```

```bash
node --test tests/nahbild.test.mjs
```

Prüft unter anderem: Wassertiefe an allen Liegeplätzen passt zu den Hafendaten, Wartebojen liegen in jedem Revier auch bei Niedrigwasser tief genug, Wege liegen an Land, die Uhrzeit läuft über den Spieltag ohne Sprung zurück, das vereinfachte Geländenetz hat keine Risse und deckt die ganze Fläche.

### Rechnung und Bild stimmen überein (Entscheidung 15.11.2026, Gelände-Thread)

Die Geländeformel `punkt()` wird an jeder Stelle genau gerechnet, das gezeichnete Netz hat nur alle 2 bis 3 m einen Punkt. Alles, was schmaler ist als eine Netzzelle, sieht der Spieler nicht, die Boote aber schon. Entschieden ist: Solche Stellen werden in der Formel beseitigt, nicht das Netz verfeinert (das kostet auf dem Handy Leistung) und nicht im Messwerkzeug ausgenommen. Dafür gelten in `gelaende.js` fünf kleine Regeln:

- Einzelne Landpunkte (Landigkeit unter 1, vier Nachbarn im Abstand 2,5 nass) zählen als Wasser.
- Ab Stufe 3 wird ein Rest Naturland von unter 20 Einheiten Breite zwischen Hafenbecken und natürlichem Wasser mit abgetragen.
- Ab Stufe 3 wird flaches Naturwasser im Keil östlich neben der Kaifläche (bis 8 Einheiten, hinter der Beckenkante) verfüllt.
- In Stufe 6 ist die Nehrungsstraße auf der Seeseite eine Einheit breiter gerechnet als gezeichnet und schließt so an die Anlagenflächen ab y 196 an. Zum Hafen hin bleibt die gezeichnete Breite, dort liegen Gassen.
- In Stufe 6 wird eine flache Wasserpfütze zwischen Straße und Naturland dahinter (bis 9 Einheiten, Landigkeit über -5) zu Strand.

Gemessen wird mit dem Werkzeug aus P87:

```bash
node tools/zeitraffer/wasserbild.cjs --kuesten 1-15 --stufen 3-6
```

Erwartete letzte Zeile: "Bild und istWasser stimmen überall bis auf den Rasterrand überein."
