# Leistung großer Häfen: Detailstufen und Sammelzeichnen der Boote (P68)

Ein voller Hafen der Stufe 6 hat weit über hundert Boote, jedes aus 20 bis 30 Teilen. Einzeln gezeichnet waren das am Handy rund 1.800 Zeichenaufrufe und 130.000 Dreiecke nur für die Boote, etwa 40 % der Zeichenzeit. Ab Stufe 7 kommen noch mehr Plätze dazu (Plan: [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md), Abschnitt 6.6). Darum zeichnet `web/js/render/boot-lod.js` Boote je nach Größe auf dem Bildschirm unterschiedlich.

## Drei Stufen

Gemessen wird die Länge des Boots in gezeichneten Bildpunkten (CSS-Pixel mal Pixeldichte des Renderers, am iPhone 1,5). Grenzen in `SCHWELLEN` (12 % Spielraum, damit nichts flackert):

| Stufe | Wann | Liegendes Boot | Fahrendes Boot |
|---|---|---|---|
| nah | ab 64 Bildpunkten | volles Modell wie bisher | volles Modell |
| mittel | 20 bis 64 | ein gebackenes Netz mit allen sichtbaren Teilen (Bändchen, Flaggen, Fender, Takelage), ein Aufruf; gleiche Netze teilen sich einen Aufruf | Fahrbild: ein Netz je Art am Modell; XL und XXL ohne Kleinteile |
| fern | unter 20 | Block mit Bordwand, Deck, Aufbau, Mast und Stagen als Linien, Licht für leuchtende Teile; alle fernen Boote zusammen in zwei Aufrufen | Fahrbild ohne Kleinteile |

Kleinteile sind Teile, deren Umkreis kleiner ist als 2,5 % (mittel, nur große Schiffe) oder 6 % (fern) der Länge. Takelage (Linien) und Lichter (unbeleuchtetes Material, z. B. Positionslichter) bleiben immer: Von weitem macht die Takelage den Mast aus, nachts sind die Lichter das, was man sieht. Besuchsschiffe der Services (Kreuzfahrtschiff, Marine, Windjammer) werden genauso behandelt.

Die Festmacher aller gesammelten Boote liegen still und werden als eine gemeinsame Linie gezeichnet.

## Wann ein Boot gesammelt wird

Nur ein ruhig liegendes Boot: fest in seiner Box (nicht an Boje oder Anker, die schwojen), kein Auftrag, Segel unten, Fender und Leinen fertig, kein Nicken beim Festmachen, Seegang seiner Größe aus `SIZES`. Jeder Auftrag (Ablegen, Umlegen, neuer Platz), ein neuer Platz per `moorAt` oder ein Segelbefehl weckt es sofort: `BoatAnim.lodRuhig()` prüft das in jedem Bild, das Boot ist im selben Bild wieder ein echtes Modell.

Ändert sich am Boot etwas Sichtbares (Bändchen kommt, Signalflagge, Wimpel), merkt das die Kennung aus Sichtbarkeit, Material und Geometrie aller Teile. Das Boot wird 0,6 s und noch einmal 2,5 s später neu gebacken, damit auch Aufzieh-Bewegungen fertig im Netz landen. Bei Ebbe und Flut (Nordsee) wird es neu aufgenommen, sobald sich der Pegel um 5 cm geändert hat.

Die Pixel-Fassung (orthografische Kamera, `pixel/`) bekommt immer die echten Modelle, weil sie aus ihnen ihre Schiffsbilder backt.

## Schaukeln im Shader

Gesammelte Boote schaukeln im Vertex-Shader mit genau der Formel aus `BoatAnim.apply` (Zweig ohne Wasserhöhe): Heben, Rollen und Stampfen aus `SIZES`, Phasen `BoatAnim.ph`, Schutz `game.boatAnim.schutz(x, z)`, Seegang `game.boatAnim.sea`, Pegel. Die Winkel `w * t` rechnet JavaScript je Größe modulo 2π, damit auch nach vielen Spieltagen nichts ruckelt (32-Bit-Gleitkomma im Shader). Weil beide Seiten dasselbe rechnen, springt beim Wechsel zwischen den Stufen nichts. Solange ein Boot gesammelt ist, rechnet `boat-anim.js` dafür nichts (`BoatAnim.lodRuht`).

Wer das Schaukeln in `boat-anim.js` ändert, muss `SCHAUKEL_GLSL` in `boot-lod.js` mitziehen. Der Test "Gesammelte Boote schaukeln im Shader wie in boat-anim.js" vergleicht beide auf 2 mm genau und schlägt sonst an.

## Fahrbild für fahrende Boote

Was nicht ruhig liegt (einlaufen, ablegen, an Boje oder Anker, im Päckchen), zeichnet in mittlerer und ferner Stufe ein Fahrbild: Alle sichtbaren Teile werden wie beim Sammeln zu einem Netz je Art gebacken (meist zwei Aufrufe: Flächen und Takelage, dazu Lichter) und als Kind ans Modell gehängt (`userData.lodFahrbild`). Lage, Kurs, Krängung und Schaukeln kommen so ohne Shader mit, Antippen geht über den Treffkasten. In der Ferne fehlen die Kleinteile wie bisher. Die Heckwelle und andere durchsichtige Teile bleiben einzeln.

Neu gebacken wird sofort, wenn sich Sichtbares ändert (Segel setzen oder bergen, Bändchen, Lichter, Farben), und höchstens alle 1,5 s, wenn sich ein Unterteil spürbar bewegt hat (Großbaum beim Wenden; leichtes Flattern zählt nicht). Geprüft wird etwa fünfmal je Sekunde und bei jeder Kamerabewegung.

Messung Stufe 7 mit Seed 3 (Stand PR 477, iPhone 13, Startansicht nach 30 s, Software-Grafik): Aufrufe der Boote 770 auf 167, Aufrufe gesamt 1.097 auf 498, CPU je Bild 7,4 bis 7,7 auf 4,7 bis 5,5 ms. Stufe 6 gleich gemessen: gesamt 764 auf 402 Aufrufe, CPU 7,7 bis 7,9 auf 3,3 bis 4,1 ms.

Wer neue Teile ans Bootsmodell hängt, die nicht mitgebacken werden sollen: durchsichtiges Material oder ein Material, das `artVon` nicht kennt, bleiben von selbst einzeln.

## Antippen und andere Module

- Versteckt wird über Ebenen (`layers`, Ebene 31), nie über `.visible`. Andere Module schalten Teile weiter sichtbar oder unsichtbar, ohne sich mit den Detailstufen zu stören.
- Antippen: Im gesammelten Boot ist ein unsichtbarer Treffkasten (`lod-treffer`, Material unsichtbar) aktiv, `game.pick` trifft das Boot also wie vorher.
- Die Lage des Modells (`model.position`) bleibt dort, wo das Boot liegt. Münzen, Menschen, Flaggen und Kamerafahrten können sie wie bisher lesen.

## Messung

Startansicht Stufe 6, `?stufe=6&services=alle`, Hafen bis auf den letzten Platz gefüllt, gleiche Szene einmal mit und einmal ohne Detailstufen (`game.bootLod.an`). Software-Grafik (SwiftShader), darum sind die Zeiten nur im Verhältnis zu lesen. "CPU" ist die Zeit von `renderer.render` ohne Warten auf die Grafik: das, was ein echtes Handy für viele Zeichenaufrufe zahlt.

| Gerät | | Dreiecke gesamt | davon Boote | Aufrufe gesamt | davon Boote | CPU je Bild | Zeichnen (Software) |
|---|---|---|---|---|---|---|---|
| iPhone 13 (Dichte 3, Renderer 1,5) | vorher | 255.000 | 131.000 | 2.725 | 1.797 | 10,8 bis 13,4 ms | 351 bis 363 ms |
| | nachher | 204.000 | 81.000 | 1.570 | 600 | 5,9 bis 7,7 ms | 205 bis 237 ms |
| Pixel 7 (Dichte 2) | vorher | 256.000 | 127.000 | 2.640 | 1.711 | 11,8 bis 32 ms | 317 bis 364 ms |
| | nachher | 209.000 | 80.000 | 1.455 | 538 | 7,2 bis 9,9 ms | 270 bis 278 ms |
| PC 1440 x 900 (Dichte 1) | vorher | 273.000 | 126.000 | 2.784 bis 2.839 | 1.741 | 12,7 bis 22,6 ms | 540 bis 586 ms |
| | nachher | 249.000 | 103.000 | 1.749 bis 1.803 | 704 | 9,1 bis 18,8 ms | 487 bis 551 ms |

Am PC sind in der Startansicht viele Boote groß genug für die volle Stufe, darum sinken dort vor allem die Aufrufe (auf 40 %), weniger die Dreiecke. Am Handy mit Dichte 1 (Testgerät der Spieltests) sind fast alle Boote der Startansicht fern: Boote 112.000 auf 22.000 Dreiecke und 1.500 auf 170 Aufrufe.

Ziel aus dem Plan: Bildzeit in der Startansicht ab Stufe 7 höchstens 10 % über Stufe 6, etwa 80.000 Dreiecke. Die Boote allein liegen jetzt in der vollen Startansicht bei rund 80.000 Dreiecken. Der Rest der Szene (Gelände, Bäume, Gebäude, Anlagen der Stufe 6) hat am Handy schon rund 125.000; das ist nicht Teil von P68 und für Stufe 7 der nächste Hebel (Anlagen und Gebäude in der Ferne, siehe unten).

Wiederholen (Skripte liegen im Projektordner `leistung-p68/`, brauchen `cd tests && npm ci`):

```bash
cd /mnt/project-files/leistung-p68 && FUELLEN=1 node vergleich.cjs http://localhost:4173/hafenmeister/ iphone '?stufe=6&services=alle&testtempo=150' 15 bild 3
```

## Grafik-Stufen (P103)

Seit P103 gibt es Akku sparen, Ausgewogen und Schön, siehe [grafik-stufen.md](grafik-stufen.md). Die 15-Minuten-Messung am echten iPhone (V19) wird dort eingetragen.

## Speicher und Ruckeln (W2-06, 23.12.2026)

Welle 1 (Bericht `leistung`, A1, B1 bis B3, C3) fand in langen Sitzungen ein Speicherleck, das in der Nordsee am stärksten war. Nachgemessen mit einem Zähler, der jede hochgeladene Geometrie mit ihrer Entstehungsstelle verfolgt, gab es vier Quellen:

1. **Weggefahrene Boote** (größter Teil): `BoatAnim.remove()` nimmt das Modell aus der Szene, gibt aber dessen Netze (Rumpf, Aufbau, Bändchen, Kielwasser) nicht frei. Neu: `render/boote-freigeben.js` merkt sich die Boote und gibt die Netze eines Boots frei, das bei zwei Prüfungen (je 1 s) fort ist. Netze, die noch in der Szene oder an einem anderen Boot hängen, bleiben. Materialien und Texturen bleiben (meist geteilt). Zähler: `game.booteFreigeben.stand()`.
2. **Leere Sammelnetze**: jede neue Prüfsumme legte ein Sammelnetz an, das nie verschwand (nach 10 Spieltagen über 500, davon 3 belegt). Neu: ein Sammelnetz ohne Boot wird nach `LEER_WEG` = 4 s aus der Szene genommen und freigegeben, auch bei ausgeschalteten Detailstufen.
3. **Ebbe und Flut**: jede Pegeländerung um 5 cm gab alle gesammelten Boote frei und backte sie neu (Nordsee 8x: Ruckeln, und jede neue Prüfsumme ein neues Sammelnetz). Neu: der Shader hebt die Boote wie bisher mit `uPegel`; das versteckte Modell wird nur in der Höhe nachgeführt (Treffkasten), die Leinen rechnet `boat-anim.js` mit `applyLines()` neu, die gemeinsame Festmacher-Linie wird neu zusammengesetzt. Kein Boot wird dafür neu gebacken.
4. **Austernfischer** (Nordsee): der Schwarm wurde bei jeder Tide mit eigenen Netzen je Vogel neu gebaut. Neu: alle Vögel teilen sich sechs Netze (`render/austernfischer.js`).

Dazu:

- **Zeitbudget fürs Backen** (`BACK_MS` = 25 ms je Durchgang, etwa fünf Durchgänge je Sekunde). Dringend sind neue Sammlungen und Fahrbilder, deren Stufe oder Sichtbares sich geändert hat; eine nur veraltete Lage (Großbaum, Segel) wird zuletzt nachgebacken. Reicht das Budget nicht, bleibt ein Boot ohne Fahrbild ein echtes Modell und ein vorhandenes Fahrbild bis zum nächsten Durchgang stehen. Jeder Durchgang beginnt bei einem anderen Boot, damit keines zu kurz kommt. Ein voller Hafen wird nach dem Laden in wenigen Sekunden gesammelt statt in einem einzigen langen Bild. Gezählt wird nur die Zeit des Backens selbst (auf langsamen Rechnern kostet schon das Durchgehen aller Boote mehr als 25 ms). Ein Boot, das nur zum Neubacken nach einem Zustandswechsel kurz frei war, wird sofort wieder gesammelt, ohne aufs Budget zu warten.
- **Fahrbild ohne Prüfsumme**: das Fahrbild braucht keinen Schlüssel; die Prüfsumme kostete bei 8x rund ein Drittel der Backzeit.
- **Retina und 4K** (B3): die Schwellen rechnen mit der Pixeldichte, aber höchstens `DICHTE_MAX` = 1,5. PC (Dichte 1) und Handy (1,5) bleiben wie in P68; ein Retina-Mac oder 4K-Bildschirm mit Dichte 2 zeichnet nicht mehr fast alle Boote voll.
- **Warnung `toNonIndexed`** beim Start kam aus `render/landschaft/nahbild.js` (Ikosaeder hat keinen Index); jetzt nur bei vorhandenem Index umgewandelt.

Messung (Container mit Software-Grafik, also nur Zählwerte belastbar; iPhone 13, Hafen voll, Skripte in `/mnt/project-files/welle2/W2-06/skripte/`):

| Messung | vorher (main 1bbcc9d) | nachher |
|---|---|---|
| Nordsee Stufe 9, 8x, 30 min (17 Spieltage): Geometrien | 3.044 → 13.582, je Boot 17 → 33 | 2.841 → 4.835, je Boot 16 → 14 |
| dabei JS-Speicher | 134 → 504 MB | 116 → 174 MB |
| dabei Sammelnetze (davon leer) | 3.012 (3.002) | 10 (0) |
| Ostsee Stufe 9, `testtempo=100`, 10 Spieltage: leere Sammelnetze | 243 | 0 bis 2 (nach 4 s fort) |
| PC 1920 x 1080 Dichte 2 „Schön“, Stufe 9 voll: Aufrufe / Boote nah | 2.300 / 71 | 1.148 / 20 |
| PC Dichte 1 und iPhone (Dichte 1,5) Stufe 9 voll: Aufrufe | 600 / 489 | 616 / 475 |
| Warnung `toNonIndexed` je Start | 1 | 0 |

Bildzeiten sind im Container nicht aussagekräftig (jedes Bild über 100 ms durch Software-Grafik). Die JS-Spitzen bei 8x, die übrig bleiben, kommen aus Wegsuche (`world/fahrwasser.js`, `astern`), dem ersten Aufruf der Seezugänge (`landschaft/zonen.js`, einmal rund 0,5 s, danach zwischengespeichert) und `elementFromPoint` der Stegschilder (Welle 1 `leistung` C2); das gehört zu anderen Paketen (siehe PR, Abschnitt Offen).

Selbst messen: `?pruefen=an` zeigt die Prüfleiste ([pruefleiste.md](pruefleiste.md)) mit Geometrien, Sammelnetzen und leeren Netzen.

## Offen für später

- Gebäude, Anlagen, Stege und Schilder werden seit P68 Teil 2 gesammelt gezeichnet: [leistung-gebaeude.md](leistung-gebaeude.md). Bäume und Dorf sind in der Landschaft schon in Kacheln gebacken.
- Mehrere fahrende Boote mit gleichem Fahrbild teilen sich noch keinen Aufruf.
- Gleiche Modelle teilen sich nur dann einen Aufruf, wenn auch Farbe und Zustand gleich sind. Im echten Spiel ist das selten, darum braucht die mittlere Stufe etwa einen Aufruf je Boot (statt 20 bis 30).

## Tests

```bash
cd tests && npx playwright test specs/boot-lod.spec.mjs --trace off
```

- Voller Hafen Stufe 6 (Handy und PC): Aufrufe der Boote unter der Hälfte, Dreiecke am Handy unter der Hälfte, am PC nicht mehr als vorher.
- Schaukeln: Shader-Formel (in JavaScript nachgerechnet) gegen `boat-anim.js` zu drei Zeitpunkten bis Spielzeit 98.765 s.
- Antippen ferner gesammelter Boote, Neubacken nach einer Änderung, Ablegen weckt sofort (alle Teile wieder sichtbar, Festmacher wieder eigene Linie), orthografische Kamera bekommt echte Modelle.

```bash
cd tests && npx playwright test specs/boot-lod-speicher.spec.mjs --trace off
node --test tests/boote-freigeben.test.mjs
```

- Pegel +0,8 m: kein Boot wird neu gebacken, Treffkasten und Leine am Boot steigen mit (W2-06).
- Detailstufen aus: leere Sammelnetze sind nach wenigen Sekunden aus der Szene.
- Dichte 1,5, 2 und 3 ergeben dieselbe Verteilung nah/mittel/fern.
- Prüfleiste nur mit `?pruefen=an`, ohne Warnung `toNonIndexed`.
- Weggefahrene Boote: eigene Netze frei, geteilte und noch genutzte bleiben, kurz umgehängte Modelle bleiben ganz.
