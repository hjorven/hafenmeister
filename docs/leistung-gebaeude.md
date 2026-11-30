# Leistung großer Häfen: feste Teile gesammelt zeichnen (P68 Teil 2)

Teil 1 ([leistung-boote.md](leistung-boote.md)) hat die liegenden Boote leichter gemacht. Danach kostete der Rest der Szene am Handy noch rund 1.150 Zeichenaufrufe. Davon kamen rund 650 von Gebäuden, Services, Platzschildern und Stegen: einige hundert feste Teile in über hundert Farben. `buendeln.js` fasste schon die Teile eines einzelnen Gebäudes je Material zusammen, aber jedes Gebäude und jede Farbe blieb ein eigener Aufruf.

`web/js/render/sammler.js` zeichnet jetzt alle festen Teile an Land gemeinsam.

## Wie es zeichnet

| Was | Wie gezeichnet |
|---|---|
| Teil mit einfachem Material (Lambert oder Basic, ohne Bild, undurchsichtig) | in einem Netz je Art und Kachel. Art heißt: Material-Typ, flach oder glatt, Seiten, Leuchtfarbe, Schatten werfen und empfangen. Die Grundfarbe steht in den Ecken des Netzes, darum reicht ein Aufruf für alle Farben. |
| Teil, dessen Material einmal die Farbe gewechselt hat (Fensterglas in der Nacht, Molenfeuer, Anstrich, Region) | in einem Netz nur für dieses Material, mit dem echten Material. Jede weitere Farbänderung wirkt sofort, ohne Neubau. |
| Teil, das sich bewegt, aus- oder eingeblendet wird, ein anderes Material oder eine andere Form bekommt | im selben Bild wieder einzeln. Erst nach 0,75 s Ruhe wird es wieder gesammelt. Was sich immer wieder regt, wartet jedes Mal doppelt so lange; nach dem fünften Mal bleibt es einzeln (Kräne, Schranken, Flaggen, Radar). |
| Durchsichtiges, Linien, Instanzen, Teile mit eigenem Shader | einzeln wie bisher |

Kacheln sind 80 m groß. So lässt Three.js Kacheln außerhalb des Bildes weg. Größere Kacheln sparen in der Startansicht ein paar Aufrufe, kosten aber in der Nahansicht mehr Dreiecke (120 m: +12 %, 80 m: +7 % in der Nahansicht am PC).

Die Prüfung läuft in `scene.onBeforeRender`: nachdem alle Module ihr Bild fertig haben und die Lagen gerechnet sind, aber bevor gezeichnet wird. Darum ist nichts ein Bild zu spät, auch nicht beim Aufstieg (neues Modell wächst aus dem Boden, das alte verschwindet sofort). Geprüft wird nur für die Spielkamera; andere Bilder (Logbuch, Vorschau) nehmen den Stand, wie er ist.

### Welche Gruppen

`WURZELN` in `sammler.js`: `gebaeude`, `services`, `services-wirkung`, `stege`, `platzschilder`, `naturecke`, `nachruesten`, `ziel-deko`, `fest-deko`, `verschoenern` (mit Deko-Bäumen und Kreativ-Deko), `baggern`, `lichterketten`, `jugendtraining`, `schleuse`, `hafenflagge-mast`, `hafenflagge-einfahrt`, `wetterflagge`, `hafenglocke`. Boote (eigene Detailstufen), Menschen und Möwen (bewegen sich), Besuchsschiffe und die Landschaft (Bäume, Dorf und Gelände sind dort schon in Kacheln gebacken, siehe [landschaft.md](landschaft.md#leistung)) gehören nicht dazu.

## Regeln für andere Module

- **Neue Gruppe direkt in der Szene:** `game.sammler?.anmelden(gruppe)` oder den Namen in `WURZELN` eintragen. Alles darunter wird von selbst gesammelt, sobald es ruhig ist.
- **Nie sammeln:** `userData.nichtSammeln = true` an einem Teil oder einer Gruppe.
- **Verstecken** geht über Ebenen: Ein gesammeltes Teil liegt auf Ebene 30 (`VERSTECKT`), die keine Kamera zeigt. `.visible`, Lage, Material und Form schalten Module weiter wie gewohnt.
- **Klonen:** Ein Klon (`clone()`) übernimmt die Ebene. Wer ein stehendes Gebäude für eine Vorschau klont, setzt `o.layers.set(0)` an jedem Teil (so in `ui/bauen.js` für den Bau-Geist).
- **Eigene Strahlen** (Raycaster) brauchen `ray.layers.enable(30)`, sonst treffen sie gesammelte Teile nicht (so in `core/game.js` für `game.pick` und in `ui/hafengesten.js` für die Dachhöhe der Möwen). Die Sammelnetze selbst sind für Strahlen unsichtbar.
- **Pixel-Fassung** (`pixel/`): kein Sammeln, sie baut ihre Materialien selbst um.

Abschalten zum Vergleichen: `?sammeln=aus` in der Adresse oder `game.sammler.an = false`. Zahlen: `game.sammler.stand()` liefert `{ teile, gesammelt, netze, aufrufe, dreiecke, wechselnd, ms }`; `game.sammler.stimmig()` liefert eine Liste von Fehlern (leer, wenn jedes gesammelte Teil versteckt, zu sehen und unverändert ist).

## Messung

Startansicht Stufe 6, `?stufe=6&services=alle`, alle Plätze mit Booten gefüllt (wie Teil 1), Spiel angehalten, gleiche Szene einmal mit und einmal ohne Sammeln. Software-Grafik (SwiftShader), Zeiten nur im Verhältnis zu lesen. "CPU" ist die Zeit von `renderer.render` ohne Warten auf die Grafik: das, was ein echtes Handy für viele Zeichenaufrufe zahlt.

| Gerät | | Dreiecke gesamt | Aufrufe gesamt | CPU je Bild |
|---|---|---|---|---|
| iPhone 13 (Dichte 3, Renderer 1,5) | vorher | 203.000 bis 217.000 | 1.354 bis 1.544 | 7,7 bis 8,9 ms |
| | nachher | gleich (+200) | 664 bis 847 | 5,2 bis 7,4 ms |
| Pixel 7 (Dichte 1) | vorher | 171.000 bis 174.000 | 1.397 bis 1.421 | 6,7 bis 9,7 ms |
| | nachher | gleich (+500) | 706 bis 734 | 4,8 bis 6,3 ms |
| PC 1440 x 900 (Dichte 1) | vorher | 249.000 bis 258.000 | 1.512 bis 1.596 | 7,8 bis 10,5 ms |
| | nachher | gleich | 797 bis 885 | 5,0 bis 8,0 ms |

Die Spannen kommen aus mehreren Läufen (Zahl der fahrenden Boote, Last auf dem Messrechner); in jedem einzelnen Lauf halbieren sich die Aufrufe, die CPU-Zeit sinkt um 20 bis 35 %. Ohne Boote (Rest der Szene) am Handy: 1.170 auf 483 Aufrufe, in der Nahansicht am PC 451 auf 98.

Die eigene Rechenzeit des Sammlers liegt bei 0,13 ms je Bild, wenn nichts passiert, und im laufenden Spiel im Mittel bei rund 0,3 ms (mit dem Neubau von Netzen, wenn sich etwas ändert). Das Bild bleibt gleich: In der Startansicht unterscheiden sich am Handy 0,16 % der Bildpunkte (Kanten gleicher Tiefe), in der Nahansicht an PC und Handy, am Tag, in der Nacht und an der Nordsee höchstens 0,2 %.

### Dreiecke und das Budget von etwa 80.000

Sammeln ändert die Zahl der Dreiecke nicht. Weglassen kleiner Teile in der Ferne (wie bei den Booten) lohnt bei Gebäuden nicht: Gezählt nach der Größe der Einzelteile (Messung mit einer Probefassung von `buendeln.js`) stecken in der Startansicht nur rund 4.000 der 47.000 Dreiecke von Gebäuden, Services und Stegen in Teilen unter 0,45 m (am Handy unter 1,5 Bildpunkten). Der Rest sind Wände, Dächer, Piers und Stegplanken, die man auch von weitem sieht.

Die etwa 80.000 Dreiecke aus dem Plan sind mit Gelände (rund 31.000), Booten (rund 80.000 bei vollem Hafen) und Menschen (rund 10.000) nicht zu erreichen, ohne dass es schlechter aussieht. Für ein iPhone sind 200.000 Dreiecke aber wenig; teuer waren die Zeichenaufrufe. Maßgeblich bleibt die Bildzeit: höchstens 10 % mehr als Stufe 6. Stufe 6 ist jetzt am iPhone um rund 30 % schneller in der CPU-Zeit je Bild, das ist der Spielraum für Stufe 7.

Wiederholen (Skript im Projektordner `leistung-p68/`, braucht `cd tests && npm ci` und den Testserver `node tests/server.mjs 4173` nach `bash tools/build-pages.sh`):

```bash
cd /mnt/project-files/leistung-p68 && FUELLEN=1 node sammel-vergleich.cjs iphone '?stufe=6&services=alle&testtempo=150' 15 bild 3
```

## Offen für später

- Möwen (16 Stück, je 4 Aufrufe) und Besuchsschiffe in Fahrt sind die größten Posten, die noch einzeln gezeichnet werden.
- Durchsichtige Teile (Bauflächen, Wasserflächen der Bojen) und Linien werden nicht gesammelt.

## Tests

```bash
cd tests && npx playwright test specs/sammler.spec.mjs --trace off
```

- Stufe 6 (Handy und PC): Aufrufe unter der Hälfte, Dreiecke höchstens 3 % mehr, höchstens 0,3 % der Bildpunkte anders, `stimmig()` ohne Fehler.
- Gesammelte Gebäude lassen sich antippen.
- Aufstieg (Modellwechsel), Anstrich (anderes Material) und Farbwechsel eines Materials wirken im selben Bild; danach wird wieder gesammelt, ein wechselndes Material bekommt ein eigenes Netz.
- `?sammeln=aus` sammelt nichts.
