# Musik mit Themen (P101)

Stand: 15.12.2026. Status: gepflegt. Punkte V47 bis V51, V53 und V86 aus [verbesserungen.md](verbesserungen.md).

Die Musik besteht aus **zwölf eigenen Kompositionen** (sechs je Meer), die eine kleine Musik-Maschine in Varianten spielt. Es gibt keine Audiodateien und keine fremden Melodien: Noten und Akkorde stehen als Text in `web/js/audio/themen.js`, die Klänge entstehen im Browser (Web Audio). Herkunft: komponiert für Hafenmeister am 14.12.2026, frei im Repository unter dessen Lizenz.

## Themen

| Lage | Ostsee | Nordsee |
|---|---|---|
| Morgen (6:30 bis 11 Uhr) | Morgenwind, 6/8, G-Dur | Ebbe am Morgen, 6/8, G-Mixolydisch |
| Mittag (11 bis 19 Uhr) | Hafenbetrieb, 4/4, D-Dur | Krabbenkutter, 4/4, D-Dur mit C-Akkord |
| Abend | Abendlicht, Walzer, D-Dur | Deichabend, Walzer, e-Moll |
| Nacht | Ankerlicht, langsame Wiege, G-Dur | Leuchtfeuer, langsame Wiege, a-Moll |
| Sturm | Sturmlage, d-Moll | Windstau, d-Moll |
| Fest (Hafenfest, Kutterkorso) | Hafenfest, Polka | Kutterkorso, Polka |

Jedes Thema hat zwei Teile A und B zu je acht Takten. Vorrang bei der Wahl: Sturm, dann Fest (nicht nachts), dann ruhiger Abend (P46: das Abend-Thema 12 % langsamer und mit Septakkorden), dann die Tageszeit. Die Tageszeit kommt aus der Uhrzeit des Lichts (`licht`), der Phase und der Dunkelheit.

## Wie ein Stück entsteht

1. **Vorspiel:** die letzten zwei Akkorde von A ohne Melodie (nachts einer).
2. **Form** je Stück anders: A B A, A A B, A B B A, A A B A; ab Stufe 1 und nachts kürzer, beim Fest A A B B A.
3. **Varianten:** Wiederholungen werden verziert (Durchgangstöne zwischen Terzen), nachts wird die Melodie schlichter. Mal beginnt die Gitarre allein und die Flöte (Fiddel) übernimmt, ab Stufe 4 übernimmt in einer Wiederholung manchmal das Akkordeon. Das Tempo schwankt um 3 %.
4. **Aufbau:** Der erste Abschnitt spielt ohne Gegenstimme, Schlagwerk und Glockenspiel, danach kommt alles dazu.
5. **Schluss:** ein Takt Tonika, ausklingend.

Ein Stück dauert 25 bis 70 Sekunden. Danach ist **eine bis zweieinhalb Minuten nur Hafen** (V51), nach Abend und Nacht etwas kürzer.

## Instrumente je Stufe (V49) und Meer (V48)

| Ab Stufe | Ostsee | Nordsee |
|---|---|---|
| 0 | Gitarre (spielt dann auch die Melodie) | Gitarre |
| 2 | Bass | Bass |
| 3 | Flöte (Melodie) | Fiddel (Melodie) |
| 4 | Akkordeon (Akkorde, Nachschlag) | Akkordeon als Bordun aus Grundton und Quinte |
| 5 | Streicher-Fläche | Streicher-Fläche |
| 6 | Klarinette als Gegenstimme, Schellen | zweite Fiddel als Gegenstimme, Trommel |
| 7 | Glockenspiel-Echo am Phrasenende | Glockenspiel-Echo |
| 8 | Horn am Abschnittsbeginn und Schluss | Horn |

Beim Fest spielt immer die ganze Kapelle (mindestens Stufe 6). Nachts kein Schlagwerk und kein Horn, abends keine Schellen oder Trommel, bei Sturm kein Glockenspiel. Gitarre und Bass sind gezupfte Saiten (Karplus-Strong, je Tonhöhe einmal berechnet, Stimmung auf unter 1 Cent genau).

## Musik und Lage (V50)

- **Boote:** unter 6 liegende Boote spielt die Gitarre licht, bis 25 normal, darüber dicht (nachts eine Stufe weniger, Stufe 0 und 1 nie dicht).
- **Großschiff im Hafen:** Liegt ein XXL-Schiff (Kreuzfahrtschiff, ab Stufe 6), klingt unter der Musik ein tiefer Grundton mit Oberton (auch aus Handy-Lautsprechern zu ahnen). Nachts nicht.
- **Wechsel:** Beginnt der Abend, ein Sturm, ein Fest oder ein neuer Morgen, endet ein laufendes Stück am Ende des Abschnitts und das passende kommt nach etwa 12 Sekunden. In einer Pause kommt es nach 5 bis 10 Sekunden. Mittag nach Morgen und Nacht nach Abend sind kein Wechsel (der Abend dauert im Spiel nur 30 Sekunden, das Abendstück soll zu Ende spielen). Der ruhige Abend schaltet ohne Pause am nächsten Abschnitt in die warme Fassung.
- **Vorspulen (3x, 8x, W2-30):** Der Abend dauert bei 8x nur rund 4 Sekunden, ein Stück aber 25 bis 70. Darum beendet beim Vorspulen nur ein Sturm oder ein Fest ein laufendes Stück; die Tageszeit nicht. Das nächste Stück nimmt unter den Tageszeiten, die seit dem letzten Stück vorbeikamen, die am längsten nicht gespielte (`tageszeitReihum`). So kommen Abend- und Nachtthema reihum dran, auch wenn gerade schon wieder Morgen ist. Bei 1x bleibt alles wie oben. Das Tempo liest `audio.js` im Ton-Takt aus `game.speed` (`MusikMaschine.setTempo`).
- **Musik wieder an** (Regler oder Ton an): das nächste Stück kommt nach 2 Sekunden statt nach der Pause.

## Hafen schauen (V53)

Solange "Hafen schauen" läuft (`schauen:an` bis `schauen:aus`), hält der Ton im Hintergrund nicht an, und der Sperrbildschirm zeigt das laufende Stück ("Hafen schauen, Ostsee") mit Abspielen, Pause und "Nächstes" (spielt sofort ein Stück). Auf dem iPhone setzt das Spiel dafür `navigator.audioSession.type` auf `playback` (sonst `ambient`, damit eigene Musik weiterläuft). Ob Safari Web Audio bei gesperrtem Bildschirm weiterspielt, hängt von der iOS-Version ab: **am iPhone prüfen** (Jorven).

## Schnittstelle

```js
game.audio.musik            // { spielt, name, thema: 'ostsee/morgen', instrumente: ['Gitarre', ...], pauseNoch }
game.audio.musikJetzt()     // gleich ein Stück zur Lage spielen (Knopf "Stück jetzt" im Ton-Feld)
game.audio.setUhrzeit(14)   // kommt sonst aus 'licht'
game.audio.setGrossschiff(true)   // kommt sonst aus der Zählung der liegenden Boote
game.audio.setSchauen(true)       // kommt sonst aus 'schauen:an' / 'schauen:aus'
```

Das Ton-Feld (Knopf "Ton") zeigt, was gerade spielt oder wie lange noch Pause ist.

**Knoten abbauen (W2-30):** Alle Knoten eines Takts (Saiten, Hüllkurven, Filter, Zungen) werden getrennt, sobald die letzte Klangquelle des Takts endet (`abbauen`). Messweg und Ergebnis im PR zu W2-30.

## Neues Thema schreiben

1. In `themen.js` unter `MUSIK` oder `MUSIK_NORDSEE` eintragen: `takt`, `e`, `art`, `A` und `B` mit je acht Takten.
2. `node --test tests/musik.test.mjs` prüft: jeder Takt geht auf, mindestens 90 % der betonten Noten gehören zum Akkord, Tonumfang G3 bis G6, Dauer, Besetzung.
3. Hörprobe in der Tonprobe `web/js/audio/test.html` (Lage wählen, "Stück jetzt").

## Was weggefallen ist (V86)

Die alte Musik-Maschine (frei erfundene Melodie aus einer Pentatonik im 6/8-Takt, Tabellen `MUSIK`/`MUSIK_NORDSEE` in `audio.js`) ist entfernt. Die Namen `MUSIK` und `MUSIK_NORDSEE` (in `data/regions.js` als Musik des Reviers eingetragen) gehören jetzt zu den Themen in `themen.js`.

## Hörproben

Vorher und nachher: `/mnt/project-files/musik-p101/` (Projektordner), erzeugt mit OfflineAudioContext in Chromium.
