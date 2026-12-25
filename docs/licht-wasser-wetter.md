# Licht, Wasser und Wetter im Bild (W2-32)

Stand: 23.12.2026. Paket W2-32 der Welle 2 (Welle-1-Funde `welt` B1, B2, C1, C2; `ereignisse` B2, B3, B4, I6, N1 bis N6; `tagnacht` F1, F4, F5). Nur Bild und Text, keine Spielregel ändert sich.

## Tag und Nacht

Der Spieltag hat 270 s Tag und 30 s Abend. Die Uhr liegt seit W2-32 so darauf (`render/landschaft/zeit.js uhrzeitAusUhr`):

| Spieluhr | Uhrzeit | Bild |
|---|---|---|
| Tag 0 bis 10 s | 5:30 bis 6:30 | Sonnenaufgang |
| Tag 10 s bis 270 s | 6:30 bis 19:00 | Tag |
| Abend 0 bis 42 % (12,6 s) | 19:00 bis 21:30 | Abendrot, Dämmerung |
| Abend 42 bis 88 % (13,8 s) | 21:30 bis 4:30 | Nacht |
| Abend 88 bis 100 % (3,6 s) | 4:30 bis 5:30 | Morgengrauen |

Vorher: 19 bis 22 Uhr in 85 % des Abends, die ganze Nacht bis 6:30 in 4,5 s, Morgengrauen 0,5 s, und der Morgen sprang hell. Jetzt ist bei 1x gut 13 s Nacht, das Morgengrauen läuft über den Tageswechsel (rund 12 s bis zur vollen Sonne), Ende des Abends und Anfang des Tages haben dieselbe Uhrzeit.

- Der Spätankömmling hält die Nacht `ECONOMY.spaetankoemmling.rest` = 4 s vor dem Morgen an (Abend 87 %, etwa 4:15 Uhr): das liegt noch in der Nacht.
- **Gezeiten unverändert:** `features/gezeiten-regeln.js` rechnet mit `uhrzeitGezeiten()`, der alten Abbildung. Wasserstand, Zufahrt und Ablegen der Nordsee bleiben genau wie vorher.
- Mit `uhrzeitAusUhr` rechnen auch Fotoaufträge (Abendrot 18:30 bis 21:30, Morgen 6:30 bis 8:30) und die Ankunftszeiten der Funk-Vorschau: beide passen jetzt zum Himmel.
- Musik (`audio/musik.js`): Nachtthema ab `nacht >= 0,6`, das kommt jetzt öfter dran. Bei 3x und 8x wählt `tageszeitReihum` (W2-30) weiter reihum.
- Prüfung: `tests/tag-nacht.test.mjs`, `tests/landschaft.test.mjs`.

## Helle Nacht (Mittsommer, Krabbenfest)

`licht.setzeHelleNacht(0..1)` in `render/landschaft/tageslicht.js`: Die Nacht bleibt eine rosa-violette Dämmerung, höchstens `HELLE_NACHT` = 0,45 dunkel, Sonne knapp unter dem Nordhorizont. `events/feuer.js` schaltet sie den ganzen Ereignistag samt Nacht ein (`HELLE_NAECHTE`). Lichter, die erst ab `nacht` 0,5 oder 0,6 angehen (Laternen, Nachtmusik), bleiben in dieser Nacht aus: gewollt, es ist hell.

## Mittsommerfeuer

Brennt jetzt an jedem Mittsommerabend: mit Grillplatz daneben (wie bisher), sonst am Strand neben dem Hafen (Land 0,4 bis 4,5 m über dem Wasser, 4 bis 14 m vom Ufer, eben, nichts darauf; Suche in Ringen um die Startansicht, einmal je Stufe). Ein großer warmer Schein macht es in der Startansicht sichtbar, sieben Leute stehen drumherum. Die Wirkung des Grillplatzes in den Spielregeln bleibt. `game.mittsommerfeuer.ort` zum Prüfen.

## Wasser (`render/landschaft/wasser.js`, `regionen.js`)

- **Flachwasser:** Band 0 (unter 1 m) kräftiger und kühler (Ostsee See `#a6dad2`, Binnen `#acdcd0`; Nordsee `#b2d0c6` / `#b4d6c8`), die anderen Bänder etwas nachgezogen.
- **Kein Schaum auf Flachs:** Der Brandungssaum lag auf jedem Wasser unter etwa 0,3 m, auf Watt und flachen Buchten also über ganzen Flächen (sah aus wie Schnee). Jetzt nur, wo der Grund ansteigt (Gefälle aus `fwidth`), und nur wenige Meter vom Ufer.
- **Kein Sprung je Stunde:** `uZeit` läuft in `ZEIT_PERIODE` = 600 s um, alle Takte im Shader sind ganze Umläufe darin (`takt()`). Die Wellenstriche wandern über `uWeg` (aufsummiert, läuft nach `WEG_PERIODE` = 3.840 m um, das Muster wiederholt sich genau dort). Nebenbei springen die Striche nicht mehr, wenn sich der Wind ändert.
- **Sturm:** ab Wind 0,7 draußen breitere Schaumkronen, mehr Striche, dunkleres graues Wasser, breiterer Saum. Im Becken (Binnenwasser) bleibt es ruhig.
- **Regenringe:** `setzeRegen(0..1)` (setzt `events/effects.js`), nur nah sichtbar (bis etwa 0,15 m je Bildpunkt).

## Ankerfeld nachts

Kreis, Fläche und Punkte des Ankerfelds bekommen die Lichtfarbe und werden nachts um bis zu 45 % blasser (`render/landschaft/index.js`, `warte.licht`). Vorher leuchteten sie als weiße Scheiben auf dem dunklen Meer.

## Wettereffekte (`events/effects.js`)

- **Regen:** Striche werden beim Hineinzoomen kürzer und blasser (`regenNaehe(viewWidth)`, ab 260 m Bildbreite voll), nah regnet es Ringe aufs Wasser.
- **Nebel:** Nebelbänke in der Welt (drei flache Lagen 1,2 / 3,6 / 7,5 m über dem Wasser). Klar im Kreis um die Mitte zwischen Startansicht und Hafeneinfahrt, dicht ab rund 0,5 Radien weiter, Schwaden ziehen mit dem Wind. Boote tauchen beim Einlaufen aus dem Nebel auf. Der Bildschirm-Schleier bleibt so schwach wie in PR 91 (Jorven: Nebel abgeschwächt).
- **Feuerwerk:** Raketen steigen in der Welt im Hafenbecken vor der Einfahrt auf (Steigspur), zerplatzen in 55 bis 85 m Höhe zu Kugeln in zwei Farben mit hellem Schein und Schweif, verglühen flackernd und spiegeln sich im Wasser. Größe nach Kameraabstand (4,5 bis 18 Bildpunkte je Funke). Erst ab `nacht` 0,35, mit dem Morgen ist Schluss (`feuerwerkAn`, auch Funken in der Luft verschwinden). Höchstens 384 Funken, dazu Schweif und Spiegelung.
- **Blitz:** heller Fleck auf dem Wasser an einer Stelle im Bild, das Aufhellen des ganzen Bilds ist schwächer.
- `game.wetterEffekte.stand` meldet zusätzlich `raketen`, `nebelbaenke`, `feuerwerk`.

## Feste der Ostsee

Hanse-Woche (Wimpel, Markt, Musik), Heringstage (Markt), Holzboot-Treffen (Wimpel) und an der Nordsee die Matjestage (Markt) schmücken den Ort mit der Deko des Hafenfests (`features/hafenfest.js REVIERFEST`, `render/fest-deko.js`).

## Spätankömmling

- Meldung sagt "läuft in der Dämmerung ein", solange `nacht` unter 0,6 ist, sonst "im Dunkeln" (`spaetankoemmling-text.js`).
- Solange die Nacht auf ihn wartet, steht über der Zeitsteuerung ein Schild "Nacht wartet auf ..." mit wiegendem Mond; antippen fährt zum Boot (`#hm-spaet-wartet`, `game.spaet.wartet()`).

## Offen

- Nasskante an Land (dunkler Streifen im Gelände-Shader) und nasse Stege bei Regen: Gelände- und Steg-Shader gehören anderen Paketen.
- Leuchtfeuer am Molenkopf als Lichtkegel im Nebel, Sturm an Booten (Fallen schlagen, Boote rucken): Bootsansicht gehört anderen Paketen.
