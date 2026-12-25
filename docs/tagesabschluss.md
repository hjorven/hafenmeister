# Tagesabschluss

Stand: 23.12.2026 (W2-38: Abrechnung zählt hoch; W2-22: Lage quer und auf dem Tablet), zuerst Paket P15 (Ü22, Svc F4). Status: erledigt (PR 159).

## Was der Spieler sieht

- Am Ende jedes Tages erscheint von selbst ein kleiner Zettel mit der Tagessumme ("Tag 3: + 420 €"), 5 Sekunden lang (mit Abendzeile 8). Antippen öffnet die Karte "Tag n geschafft". So ist es seit dem Schichttest (15.11.): die Karte kam vorher jeden Abend und verdeckte zu viel.
- Wer die Karte jeden Abend sehen will, setzt in der Karte das Häkchen "Abends zeigen" (gespeichert im Browser). Dann kommt am PC und Tablet statt des Zettels gleich die Karte; am Handy bleibt es beim Zettel (siehe Abschnitt Handy).
- Einnahmen je Quelle: Liegegeld (aufgeteilt in selbst eingestrichen, beim Rundgang, über Nacht, Trinkgeld für den Kassierstrich), Pacht, Gastronomie, Services (die drei stärksten Anlagen mit Namen), Tagesziele (erfüllt von gesamt), Saisonziele (Belohnung am Saisonende im Endlosspiel, docs/aufstieg.md), Sonstiges.
- Ausgaben des Tages (Bauen, Ausbau) und der Saldo der Kasse.
- Boote: angelegt, abgereist mit Schnitt der Bewertung, weitergefahren mit Grund (Wartebojen voll, zu lange gewartet, abends ohne Platz, weggeschickt). Ruf vorher und nachher.
- Die letzten sieben Tage als Säulen, der beste Tag in Gold. "Rekord", wenn der Tag den besten bisher schlägt. Antippen der Säulen öffnet die [Statistik](statistik.md) der letzten 30 Tage mit diesem Tag (P41).
- Ein Hinweis, was morgen mehr bringt (liegen gebliebenes Liegegeld, fehlende Plätze, zu langes Warten, schlechte Bewertungen, Tagesziele).
- Abendzeile (P94, `ui/abendzeile.js`): Post an der Pinnwand, neue Stammgäste, Anfragen für Dauerplätze, Kündigungen und Abschiede von Dauerliegern sammeln sich über den Tag und stehen abends als zweite Zeile auf dem Zettel („2 Briefe, neuer Stammgast“) und auf der Karte als Kasten „Im Hafenbüro“, je Art eine kurze Zeile. Antippen des Kastens öffnet die Pinnwand, wenn Post oder Stammgäste dabei sind. Die Einträge hängen als `bericht.abend` am Tagesbericht und werden mit dem Verlauf gespeichert, Blättern zeigt sie auch für frühere Tage. Mit Abendzeile steht der Zettel 8 statt 5 Sekunden.
- Kam die Karte von selbst ("Abends zeigen"), schließt sie nach 14 Sekunden echter Zeit, solange man sie nicht anfasst. Per Antippen geöffnet bleibt sie, bis man "Weiter" oder das Kreuz drückt. Während des Einstiegs kommt immer nur der Zettel.
- Menü, "Tagesabschluss": öffnet den letzten Abschluss, mit den Pfeilen blättert man durch die letzten 30 Tage und bis zum laufenden Tag ("bis jetzt").
- Münzen über Gebäuden: Rechnen die Services zu Beginn des Abends ab, steigt über jeder Anlage eine Münze mit dem Betrag auf.
- Abrechnung als Belohnung (W2-38, Welle-1-Ideen `cozy` I2 und N9): Auf dem Zettel zählt die Tagessumme in gut einer Sekunde hoch, mit vier leisen Münzklicks. Beim ersten Öffnen der Karte eines abgeschlossenen Tages kommen die Zeilen links (Einnahmen, Ausgaben, Kasse heute) nacheinander, jede mit einem Münzklick, der eine Stufe höher klingt; die Summe im Kopf läuft mit. Am Ende klingt die Kasse, beim Rekord die Fanfare, und "Rekord" fällt als Stempel. Spielt Musik, liegen die Klicks auf ihren Achteln (bei schnellen Stücken auf jedem zweiten) und klingen in ihrer Tonart; ohne Musik im Abstand 0,2 s. Antippen der Karte überspringt. Blättern zu älteren Tagen, zweites Öffnen und der laufende Tag zählen nicht. "Weniger Bewegung" zeigt alles sofort. Die Standzeit (Zettel 5 oder 8 s, Karte 14 s mit "Abends zeigen") läuft erst nach dem Hochzählen. Steht eine wichtigere Meldung vor dem Zettel, wartet auch sein Hochzählen. Keine neue Meldung (P94).

## Technik

- Spielregeln (seit W2-02 unter `web/js/regeln/`): `addIncome(state, betrag, quelle, detail)` in `regeln/hafengeld.js` und `spend(state, betrag, zweck)` in `regeln/ausbau.js` buchen in `state.stats.heute`. Quellen: `QUELLEN` in `regeln/tagesabschluss.js`. Nachts baut `tagesbericht(state, ctx)` den Bericht, er kommt mit dem Ereignis `dayEnd` (`e.bericht`) und landet in `state.stats.verlauf` (höchstens `VERLAUF_TAGE` = 30). Bester Tag: `state.stats.besterTag { tag, summe }`.
- `web/js/bridge.js`: `game.sim.addIncome(betrag, quelle, detail)`, `game.sim.spend(betrag, zweck)`, `game.sim.tagesbericht()`, `game.sim.verlauf()`. Services werden je Anlage gebucht (`services:abrechnung`).
- Andere Module geben beim Gutschreiben ihre Quelle an, zum Beispiel `game.sim.addIncome(50, 'pacht')`. Ohne Angabe landet der Betrag unter "Sonstiges".
- `web/js/ui/tagesabschluss.js`, `web/css/tagesabschluss.css`: Karte, Zettel, Münzen. Schnittstelle `game.tagesabschluss = { zeige(tag), schliesse(), offen(), beschaeftigt(), abendzeile() }`; `abendzeile()` liefert die Einträge des laufenden Tages. `web/js/ui/abendzeile.js`: sammeln und Texte der Abendzeile.
- Hochzählen (W2-38): `musikRaster(audio)` liest den Takt der Musik nur (`audio._mus.naechster`, Achtel `e`), `audio.js` und `musik.js` bleiben unverändert. Zahlen in `ZAEHL` (Abstand, Dauer, Lautstärke). `game.tagesabschluss.zaehlt()` sagt, ob gerade gezählt wird (`'zettel'`, `'karte'` oder `null`).
- Test: `tests/tagesabschluss.test.mjs`, `tests/abrechnung.test.mjs`, `tests/specs/abrechnung.spec.mjs`.

## Entscheidungen (Thread, Jorven schlief, 13.11.2026)

- Die Karte kommt am Ende der Nacht, wenn alles abgerechnet ist (auch der Rundgang und die Nachtkasse), nicht schon zu Beginn des Abends. Sonst wären die Zahlen unvollständig.
- Das Spiel läuft weiter, die Karte hält es nicht an. Bei 2 Minuten je Spieltag wäre ein Halt jeden Tag lästig. Wer sie nicht will, schaltet sie ab.
- "Rekord" erst ab Tag 2, wenn es einen Tag davor zu schlagen gab.
- Dauerlieger (P01): Saisonpacht im Voraus bucht `'pacht'` mit detail `'saison'`, die Rückzahlung beim Kündigen als Ausgabe `'pacht'`.
- Kassieren (P12): Nachtkasse bucht `'liegegeld'`/`'nacht'`, Rundgang `'rundgang'`, Trinkgeld `'strichtrinkgeld'`. Der Anteil beim Rundgang kommt aus `rules.uncollectedShare`, darum steht "halb" nicht mehr im Text.

## Handy (Nachbesserung nach dem Feature-Test, 13.11.2026)

- Am Handy (Breite unter 600 px oder Höhe unter 500 px) kommt von selbst nur der Zettel mit der Tagessumme. Die Karte öffnet sich erst auf Tippen und schließt nicht von selbst. So verdeckt sie nie Zeit, Kassieren oder Bauen, während das Spiel läuft.
- Der Zettel sitzt unter Statusleiste und Ereignis-Banner.
- Die Karte misst beim Öffnen den freien Platz: hochkant zwischen Statusleiste und Zeit/Kassieren/Bauen und unter der linken Spalte (Wetter, Tagesziele, Ausbau).
- Quer (W2-22) liegt sie rechts neben der Zeitsteuerung und links vor Bauen, über Kassieren. Statuszeile und Schilder links darf sie überdecken, denn sie zeigen nur etwas an; früher galt die Statuszeile als linke Grenze, dann blieben auf dem iPhone quer nur 230 px und "Weiter" fiel aus der Karte. Bei den Knöpfen oben rechts (Vollbild, Menü) nimmt sie entweder die volle Höhe links davor oder die volle Breite darunter, je nachdem, was mehr Fläche gibt.
- Der Fuß ("Abends zeigen" und "Weiter") klebt quer unten an der Karte und bricht um, wenn er nicht in eine Zeile passt: "Weiter" steht dann allein in der zweiten Zeile, nie außerhalb. Unter 300 px Breite (iPhone SE quer) hat die Karte eine Spalte statt zwei, Titel und Summe stehen über den Pfeilen (Klasse `schmal`).
- Reicht die Höhe nicht, wird die Karte kompakter (Klasse `eng`, dann `sehr-eng` ohne Säulen und Unterzeilen, zuletzt `ohne-tipp`), statt innen zu rollen.
- Blätterpfeile kommen aus `ui/pixel-symbole.js` (`pfeil`).

## Reihenfolge am Morgen (mit den Tageszielen, P13)

- `game.tagesabschluss.beschaeftigt()` ist true, solange Karte oder Zettel zu sehen sind. Sind beide weg, kommt `'tagesabschluss:fertig'`.
- Die Kartenwahl der Tagesziele wartet darauf: erst der Abschluss, dann die Wahl. `game.tagesabschluss.schliesse()` schließt Karte und Zettel, etwa wenn der Spieler vorher auf die Tafel tippt.
