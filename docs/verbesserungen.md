# Hafenmeister: 90 Punkte für ein richtig gutes Spiel

Stand: 14.12.2026, abgeglichen mit `main` bei `329a85b` (PR 537). Grundlage: Online-Recherche vom 14.12.2026 (Bericht als Claude Doc: https://claude.ai/artifact/LTrBLyXM8DVywJdjEoFtBk , Quellen in Abschnitt 6), eigene Bilder vom laufenden Spiel (PC 1440x900 und iPhone 13, Stufe 1 und 5) und der Code unter `web/js/`.

Auftrag (Jorven, 14.12.2026): "Finde mal so 50 bis 100 Punkte, spezifische Punkte. Ansonsten alle nach Effektivität umsetzen, einbauen. Kannst gern auch das gesamte Spiel neu aufbauen, [...] dass du direkt als Hafenmeister wirklich ganz klein anfängst und dann halt irgendwann größer wirst. [...] alte Sachen gerne löschen, überarbeiten, verändern." Die Punkte aus dem Bericht bleiben alle drin.

**Gelesen als:** Die freigegebene [Spielidee](spielidee.md) bleibt die Richtung. Dieses Dokument ergänzt sie um 90 konkrete Punkte, sortiert nach Wirkung je Aufwand, schneidet sie in Pakete (Welle 8, P95 bis P107) und sagt, was dafür wegfallen darf. Welle 8 hat Vorrang vor neuen Stufen (P73 und folgende), weil sie das Spiel besser macht, das schon da ist. Die laufenden Pakete der Welle 7 (P91, P93, P94) werden fertig.

---

## 1. Der Kern in drei Sätzen

1. **Ganz klein anfangen:** Am ersten Tag gibt es nur einen Poller am Strand, ein Ruderboot zum Verleihen und eine Blechdose als Kasse. Den ersten Steg baut der Spieler Planke für Planke selbst.
2. **Die eigene Hand wird stärker:** Jede Stufe bringt ein neues Werkzeug, das die eigene Handlung spürbar schneller und größer macht (Hand, Bootshaken, Schubkarre, Fahrrad, Schlauchboot, Funk, Lotsenboot), bis der Hafenmeister am Ende plant statt zieht. Das ist der Sog der viralen Spiele (Moon Sweepers: Zahnbürste bis Putzroboter; Nadel im Heuhaufen: Hand bis Förderband), übertragen auf echtes Hafenleben.
3. **Jede Handlung fühlt sich gut an und ist zu sehen und zu hören:** Anlegen federt, spritzt und klingt; Geld fliegt sichtbar in die Kasse; der Hafen klingt nach echtem Hafen.

Kein Umbau der Technik: Das Spiel ist schon 3D (Three.js). Der Rückstand liegt im Anfang, im Nahbild, im Gefühl und im Ton.

---

## 2. Die 90 Punkte, nach Wirkung je Aufwand

Wirkung: **hoch** (spürt jeder Spieler in den ersten Minuten), **mittel** (spürt man nach einer Weile), **klein**. Aufwand: **klein** (unter einem Tag Thread-Arbeit), **mittel** (ein Paket), **groß** (mehrere Teile).

### Rang 1: hohe Wirkung, kleiner bis mittlerer Aufwand (zuerst)

| Nr | Punkt | Bereich | Wirkung | Aufwand | Paket |
|---|---|---|---|---|---|
| V01 | Am Handy hochkant die Schilder oben links (Geld und Ruf, Jahreszeit, Tagesziel, Ausbau) zu einer Zeile zusammenlegen; Jahreszeit als kleines Symbol neben dem Geld | UI | hoch | klein | P95 |
| V02 | "Tagesziel wählen" erst ab Tag 3 zeigen, nicht schon in der ersten Minute | UX | hoch | klein | P95 |
| V03 | Ausbau-Zähler ("2/3") erst zeigen, wenn der erste Schritt dazu möglich ist | UX | mittel | klein | P95 |
| V04 | Verdeckung am Handy vorher und nachher messen (`node tools/verdeckung/messen.cjs`), Ziel: höchstens 15 % der Fläche hochkant | UI | hoch | klein | P95 |
| V05 | Beim Festmachen federt das Boot kurz nach, die Fender drücken sich ein, Wasser schwappt am Steg | Spielgefühl | hoch | klein | P96 |
| V06 | Kurze Ruhe von 0,1 s im Moment des Festmachens, dann Münze und Klang | Spielgefühl | hoch | klein | P96 |
| V07 | Gischt am Bug beim Abbremsen, Spritzer beim Leinenwurf | Spielgefühl | mittel | klein | P96 |
| V08 | Kielwasser länger und deutlicher, damit man von oben sieht, wer wohin fuhr | Grafik | mittel | klein | P96 |
| V09 | Leine fliegt sichtbar im Bogen vom Boot zum Steg und strafft sich | Spielgefühl | hoch | mittel | P96 |
| V10 | Passt ein Boot auf wenige Zentimeter in die letzte Box: eigener Klang und kleines Schild "Passt!" | Spielgefühl | hoch | klein | P96 |
| V11 | Einstellung "Nah beim Anlegen" (Aus, nur große Schiffe, alle): Kamera fährt kurz heran und zurück | Kamera | mittel | mittel | P96 |
| V12 | Münzen fliegen sichtbar vom Boot zur Kasse am Hafenbüro statt nur zur Zahl oben | Spielgefühl | hoch | klein | P97 |
| V13 | Die Kasse ist ein Ding im Hafen (Blechdose, später Geldkassette, Tresor) und wird sichtbar voller | Spielgefühl | hoch | mittel | P97 |
| V14 | Beim Bauen fliegen die Münzen aus der Kasse zur Baustelle | Spielgefühl | mittel | klein | P97 |
| V15 | Zahl der Gäste heute als kleine Figuren am Hafenbüro (eine Figur je fünf Gäste), keine Zahl (Jorven: keine Zahl für Tagesgäste) | Spielgefühl | mittel | klein | P97 |
| V16 | Grafik-Wahl in den Einstellungen: "Akku sparen", "Ausgewogen", "Schön", automatisch vorgewählt | Technik | hoch | klein | P103 |
| V17 | "Akku sparen" begrenzt auf 30 Bilder je Sekunde und senkt die Auflösung; "Hafen schauen" immer mit 30 | Technik | mittel | klein | P103 |
| V18 | Drosselung erkennen: steigt die Bildzeit in der ersten Minute um mehr als 20 %, selbst auf 30 Bilder gehen | Technik | mittel | klein | P103 |
| V19 | Einmal 15 Minuten am echten iPhone spielen und die Bildrate am Ende messen, Ergebnis in [leistung-boote.md](leistung-boote.md) | Technik | mittel | klein | P103 |
| V20 | Am iPhone gibt es keine Vibration im Browser: jede Rückmeldung, die heute nur vibriert, bekommt einen Klang oder ein Bild | Spielgefühl | mittel | klein | P96 |

### Rang 2: hohe Wirkung, großer Aufwand (der neue Anfang und der Werkzeug-Bogen)

| Nr | Punkt | Bereich | Wirkung | Aufwand | Paket |
|---|---|---|---|---|---|
| V21 | Neue Stufe 0 "Ein Poller am Strand": am Anfang nur ein Poller, ein Ruderboot zum Verleihen, eine Blechdose als Kasse, sonst unberührter Strand | Spielidee | hoch | groß | P98 |
| V22 | Erste Gäste in Stufe 0 sind Kanus, Kajaks und Jollen, die am Strand anlanden oder am Poller festmachen | Spielidee | hoch | mittel | P98 |
| V23 | Erstes Geld aus dem Ruderboot-Verleih: Gast tippen, Ruderboot fährt eine Runde, kommt zurück, Münze | Spielidee | hoch | mittel | P98 |
| V24 | Den ersten Steg baut der Spieler Planke für Planke: jedes Tippen legt eine Planke mit Klang, nach zehn Planken die erste Box | Spielgefühl | hoch | mittel | P98 |
| V25 | Jede Box einzeln kaufen statt ganzer Stege; der Steg wächst sichtbar Box für Box | Spielidee | hoch | mittel | P98 |
| V26 | Das Hafenbüro beginnt als Bollerwagen mit Schild, wird Bude, dann Häuschen, dann Hafenmeisterhaus | Spielidee | mittel | mittel | P98 |
| V27 | Die heutige Stufe 1 "Bootssteg am See" wird das Ziel von Stufe 0 statt der Anfang (Steg mit sechs Boxen, Tretboote, Kiosk) | Spielidee | hoch | mittel | P98 |
| V28 | Stufe 0 dauert rund 20 bis 30 Minuten und hat fast jeden Spieltag etwas Kleines zu kaufen (Planke, Box, Poller, Laterne, Rettungsring) | Balancing | hoch | mittel | P98 |
| V29 | Startgeld 0 €; der erste Euro kommt aus dem ersten Verleih in der ersten Minute | Balancing | mittel | klein | P98 |
| V30 | Alte Spielstände starten nicht neu: wer schon Stufe 1 oder höher hat, behält alles (Migration ohne Änderung) | Technik | hoch | klein | P98 |
| V31 | Werkzeug 1 "Hände": ein Boot zur Zeit ziehen, Leine annehmen (gibt es, P48) | Spielidee | hoch | klein | P99 |
| V32 | Werkzeug 2 "Bootshaken" (Stufe 1): Boote von weiter weg greifen, Leine fliegt schneller fest | Spielidee | hoch | mittel | P99 |
| V33 | Werkzeug 3 "Schubkarre" (Stufe 1): Planken und Kisten schneller, Bauen dauert sichtbar kürzer | Spielidee | mittel | mittel | P99 |
| V34 | Werkzeug 4 "Fahrrad" (Stufe 2): Kassier-Rundgang über einen ganzen Steg mit einem Strich | Spielidee | hoch | mittel | P99 |
| V35 | Werkzeug 5 "Schlauchboot" (Stufe 3): Kontrollfahrt über das Becken, wartende Boote an der Boje abholen und mehrere hintereinander zu ihren Boxen lotsen | Spielidee | hoch | groß | P99 |
| V36 | Werkzeug 6 "Funkgerät mit Kanal" (Stufe 4): eine ganze Gruppe (Flottille, Regatta) mit einem Zug einweisen | Spielidee | hoch | mittel | P99 |
| V37 | Werkzeug 7 "Lotsenboot" (Stufe 6): große Schiffe selbst hereinholen statt nur zusehen | Spielidee | hoch | groß | P99 |
| V38 | Ab Stufe 7 wird die Hand zur Planung (Belegungsplan, Großschiff-Kalender), wie in der Spielidee | Spielidee | mittel | klein | P99 |
| V39 | Jedes Werkzeug hat zwei kleine Verbesserungen (zum Beispiel Bootshaken aus Holz, dann aus Alu), die man zwischen den großen Ausbauten kauft | Spielidee | hoch | mittel | P99 |
| V40 | Werkzeuge sind sichtbar: Werkzeugbrett am Hafenbüro, das sich füllt; das aktive Werkzeug als Symbol am Finger | UI | mittel | mittel | P99 |
| V41 | Jedes Werkzeug zeigt beim Kauf einmal vorher und nachher (gleiche Aufgabe, halbe Zeit) | UX | hoch | klein | P99 |

### Rang 3: Ton und Musik (hohe Wirkung, eigene Threads, kollidiert mit fast nichts)

| Nr | Punkt | Bereich | Wirkung | Aufwand | Paket |
|---|---|---|---|---|---|
| V42 | Hafen-Atmosphäre aus echten Aufnahmen: Wellen am Steg, knarrende Festmacher, klappernde Fallen, Möwen, ferner Diesel; freie Aufnahmen (CC0) oder selbst aufgenommen, zusammen höchstens 1 MB | Ton | hoch | mittel | P100 |
| V43 | Synthese bleibt für Oberflächenklänge (Klick, Münze), die Atmosphäre wechselt auf Aufnahmen | Ton | mittel | klein | P100 |
| V44 | Ostsee und Nordsee klingen verschieden: Nordsee mit Watt-Gluckern, Austernfischern, mehr Wind | Ton | mittel | klein | P100 |
| V45 | Nah und fern: Klänge nahe der Kamera lauter und klarer, ferne dumpfer (Tiefpass nach Abstand) | Ton | mittel | klein | P100 |
| V46 | Regen auf Persenning, Sturm in den Wanten, Nebelhorn bei Nebel als eigene Aufnahmen | Ton | mittel | klein | P100 |
| V47 | Komponierte Themen je Tageszeit (Morgen, Mittag, Abend, Nacht), wie die Stundenmusik von Animal Crossing; die Musik-Maschine spielt Varianten davon statt freier Melodie | Musik | hoch | mittel | P101 |
| V48 | Eigene Klangfarbe je Meer: Ostsee mit Akkordeon, Gitarre, Flöte; Nordsee rauer mit Fiddle und Shanty-Anklang (P89 hat eine Musikfarbe, ausbauen) | Musik | mittel | mittel | P101 |
| V49 | Hörbares Wachstum: jede Stufe bringt der Musik ein Instrument dazu (Stufe 0 nur Gitarre, Stufe 6 kleines Ensemble) | Musik | hoch | mittel | P101 |
| V50 | Musik an die Lage koppeln: viele Boote, dichtere Begleitung; Großschiff im Hafen, tiefer Grundton; Sturm, Moll (teils vorhanden, ausbauen) | Musik | mittel | klein | P101 |
| V51 | Pausen in der Musik: nach jedem Stück eine bis drei Minuten nur Hafen, damit sie nicht nervt | Musik | mittel | klein | P101 |
| V52 | Häufige Klänge (Klick, Münze) leiser und mit leichter Tonhöhen-Streuung, seltene (Aufstieg, Erfolg) deutlicher; zwei Stunden am Stück anhören | Ton | mittel | klein | P100 |
| V53 | Musik läuft bei "Hafen schauen" mit Sperrbildschirm-Steuerung weiter (Media Session), vorher am iPhone testen | Musik | klein | klein | P101 |

### Rang 4: Nahbild und Details (hohe Wirkung, großer Aufwand, braucht P103)

| Nr | Punkt | Bereich | Wirkung | Aufwand | Paket |
|---|---|---|---|---|---|
| V54 | Wasser: angedeutete Spiegelung von Booten und Stegen, Glitzern in der Sonne, abends Lichter im Wasser | Grafik | hoch | mittel | P102 |
| V55 | Schaum an Rumpf und Pfählen, kleine Wellen am Ufer | Grafik | mittel | mittel | P102 |
| V56 | Steg aus sichtbaren Planken, mit Fendern, Leinen, Stromsäulen, Schläuchen, Kisten, Fahrrädern | Grafik | hoch | mittel | P102 |
| V57 | Häuser nah am Wasser mit Fenstern, Dachüberstand, Schornstein, Vorgarten; abends Licht in den Fenstern | Grafik | mittel | mittel | P102 |
| V58 | Weiche Schatten unter Booten und Häusern, damit nichts schwebt | Grafik | mittel | mittel | P102 |
| V59 | Boote in der nahen Detailstufe mit Reling, Persenning und Leuten an Deck (P68 hat drei Stufen) | Grafik | mittel | mittel | P102 |
| V60 | Stufe 0 und 1 füllen: Dünengras, Strandkörbe, Badegäste, Sandburgen, Treibholz, Fischerkate | Grafik | hoch | mittel | P102 |
| V61 | Startkamera näher am Steg, nicht von weit oben; bei jedem Aufstieg ein Stück weiter heraus | Kamera | hoch | klein | P102 |
| V62 | Wiese, Sand und Watt mit feiner Struktur statt einfarbiger Fläche (erledigt 15.12., dazu Gras, Blumen, Steine beim Hineinzoomen) | Grafik | mittel | mittel | P102 |

### Rang 5: Momente erkennen, teilen, echtes Hafenleben

| Nr | Punkt | Bereich | Wirkung | Aufwand | Paket |
|---|---|---|---|---|---|
| V63 | Momente erkennen und feiern: "Stirnplatz frei gehalten, die Yacht kommt", "Regatta liegt im Päckchen", "Hafen bis auf die letzte Box voll" | Spielgefühl | hoch | mittel | P104 |
| V64 | Serie über mehrere Boote: drei saubere Einweisungen hintereinander geben einen eigenen Akkord (P46 hat eine Grundlage) | Spielgefühl | mittel | klein | P104 |
| V65 | Knopf "Clip" im Fotomodus: die letzten 15 Sekunden als Video speichern oder teilen (`MediaRecorder` mit `canvas.captureStream`, am iPhone prüfen) | Verbreitung | mittel | mittel | P104 |
| V66 | Tages-Zeitraffer als Clip: ein Spieltag in 20 Sekunden, morgens leer, abends Lichterketten | Verbreitung | mittel | mittel | P104 |
| V67 | Vorher-Nachher-Bild beim Aufstieg (Poller am Strand gegen heute) | Spielgefühl | hoch | klein | P104 |
| V68 | Zechpreller: ein Gast fährt im Morgengrauen ohne zu zahlen; kommt Tage später wieder und zahlt doppelt mit Entschuldigung (cozy aufgelöst) | Hafenleben | mittel | klein | P105 |
| V69 | Kranen im Frühjahr und Herbst mit festen Zeitfenstern am Travellift (passt zur Werft in Stufe 9) | Hafenleben | mittel | mittel | P105 |
| V70 | Duschmünzen: Gäste holen sie im Hafenbüro, der Duschcontainer zeigt, ob er belegt ist | Hafenleben | klein | klein | P105 |
| V71 | Kontrollfahrt am Morgen: mit dem Schlauchboot (V35) einmal ums Becken, dabei treibende Fender, lose Leinen und Müll finden | Hafenleben | mittel | mittel | P105 |
| V72 | Stegräumung vor einer Regatta: Gäste bitten umzulegen, einige murren (Ruf kurz), danach Regatta-Geld | Hafenleben | mittel | mittel | P105 |
| V73 | Schaulustige am Kran und an der Großschiffpier, die man nicht zu nah lassen darf (nur Bild, keine Strafe) | Hafenleben | klein | klein | P105 |
| V74 | Auf und Ab: eine Woche Flaute mit leeren Boxen, danach Hochsaison-Ansturm, damit Werte nicht nur stetig steigen | Balancing | mittel | mittel | P105 |

### Rang 6: Reichweite und Langzeit

| Nr | Punkt | Bereich | Wirkung | Aufwand | Paket |
|---|---|---|---|---|---|
| V75 | Englisch als zweite Sprache (alle Texte in eine Textdatei je Sprache) | Reichweite | mittel | groß | P106 |
| V76 | Sprache nach Browser vorwählen, umschaltbar in den Einstellungen | Reichweite | klein | klein | P106 |
| V77 | Einmal freundlich zeigen, wie man den Hafen auf den Home-Bildschirm legt (nach dem ersten Spieltag, nicht beim Start) | UX | mittel | klein | P95 |
| V78 | Hafen besuchen: über "Hafen als Code" (P42) den Hafen eines Freundes ansehen und ihm ein Boot vorbeischicken | Spielidee | mittel | mittel | P107 |
| V79 | Abweichen belohnen: wer nur Segler oder nie den Automaten nimmt, bekommt eigene Dinge im Hafen (über Herausforderungen, P42) | Langzeit | mittel | mittel | P107 |
| V80 | Seltene Boote häufiger ab Ruf 4,5 (offen aus Arbeitsplan 2a) | Langzeit | klein | klein | P104 |

### Rang 7: Aufräumen (macht Platz, wenig Aufwand)

| Nr | Punkt | Bereich | Wirkung | Aufwand | Paket |
|---|---|---|---|---|---|
| V81 | Die heutige Startsituation mit fertigem Steg und sechs Boxen fällt als Start weg (wird Ziel von Stufe 0, V27) | Aufräumen | hoch | klein | P98 |
| V82 | Jahreszeit-Schild als eigenes Schild fällt weg (V01) | Aufräumen | mittel | klein | P95 |
| V83 | Tageskarten-Wahl in den ersten Tagen fällt weg (V02) | Aufräumen | mittel | klein | P95 |
| V84 | Hinweiskreise, die nur das Bauen-Menü erklären, ersetzt der Plankenbau (V24), weil man ihn ohne Text versteht | Aufräumen | mittel | klein | P98 |
| V85 | Vibration nur noch als Zusatz, nie als einzige Rückmeldung (V20) | Aufräumen | klein | klein | P96 |
| V86 | Musik-Maschine mit freier Melodie fällt weg, sobald die Themen (V47) da sind | Aufräumen | klein | klein | P101 |
| V87 | Synthetische Wellen, Wind und Möwen fallen weg, sobald die Aufnahmen (V42) da sind | Aufräumen | klein | klein | P100 |

### Rang 8: Prüfen, dass es wirkt

| Nr | Punkt | Bereich | Wirkung | Aufwand | Paket |
|---|---|---|---|---|---|
| V88 | Jedes Paket der Welle 8 liefert Vorher-Nachher-Bilder (Handy und PC) und, wo es um Gefühl geht, ein kurzes Video | Prüfen | hoch | klein | alle |
| V89 | Nach P98 und P99 einmal die ersten 30 Minuten im Zeitraffer und von Hand am iPhone spielen; Ziel: in jeder Minute etwas tun, in jeden fünf Minuten etwas Neues bekommen | Prüfen | hoch | klein | P99 |
| V90 | `node tools/balance.mjs` um Stufe 0 und die Werkzeuge erweitern, damit die Spieltage je Stufe weiter stimmen | Prüfen | mittel | mittel | P98 |

---

## 3. Die Pakete (Welle 8)

| Paket | Titel | Punkte | Startet nach | Kann kollidieren mit |
|---|---|---|---|---|
| P95 | Handy-Bild freiräumen | V01 bis V04, V77, V82, V83 | P92 (Zielbrett) | Zielbrett, `ui/hud.js`, `ui/oberflaeche.js`, Einstieg |
| P96 | Anlegen, das sich gut anfühlt | V05 bis V11, V20, V85 | - | `render/bootsansicht/`, `boat-anim.js` (P91 arbeitet an der Wegsuche, nicht am Festmachen), P48 Leinen |
| P97 | Kasse zum Anfassen | V12 bis V15 | - | `ui/hud.js`, Kassieren (P12), P95 |
| P98 | Ganz klein anfangen (Stufe 0) | V21 bis V30, V81, V84, V90 | P93 (hält `economy.js`) | `economy.js`, `harbor.js`, Einstieg, Stegbilder, Speichern (`SAVE_VERSION`), Balancing, Zeitraffer |
| P99 | Werkzeug-Bogen des Hafenmeisters | V31 bis V41, V89 | P98 | Kassieren, Hafenbüro, Leitstelle, Flottillen, Großschiffe, P91 |
| P100 | Echter Hafenton | V42 bis V46, V52, V87 | - | nur `web/js/audio/`; Dateigröße für Offline (`tools/offline-liste.mjs`) |
| P101 | Musik mit Themen | V47 bis V51, V53, V86 | - (nach P100 einfacher) | `web/js/audio/`, P89 Musikfarbe |
| P102 | Nahbild und Details | V54 bis V62 | P103 | Leistung am Handy, P68 Detailstufen, Kamera |
| P103 | Grafik-Stufen und Akku | V16 bis V19 | - | `render/landscape.js` (`qualitaet`), Einstellungen |
| P104 | Momente feiern und teilen | V63 bis V67, V80 | P96 | Meldungsbudget P94, Fotomodus, P46 |
| P105 | Echtes Hafenleben | V68 bis V74 | P99 (V71 braucht das Schlauchboot) | Ereignisse, Werft (P72), Meldungsbudget |
| P106 | Englisch | V75, V76 | nach P98 und P99 (dann ändern sich weniger Texte) | alle Texte |
| P107 | Hafen besuchen und Abweichen belohnen | V78, V79 | P58 vorbereitet, P42 | Hafen als Code, Herausforderungen |

**Startliste nach Wirkung:**

1. **Sofort parallel:** P96 Anlegen, P100 Hafenton, P103 Grafik-Stufen, P97 Kasse. Sie berühren kaum Gemeinsames.
2. **Nach P92:** P95 Handy-Bild.
3. **Nach P93:** P98 Ganz klein anfangen (größtes Paket, hält `economy.js`).
4. **Danach:** P99 Werkzeug-Bogen nach P98; P101 Musik nach P100; P102 Nahbild nach P103; P104 nach P96.
5. **Zuletzt:** P105, P106, P107.

Neue Stufen (P73 Stufe 10 und folgende) warten, bis P98 und P99 gemergt sind. Begründung: Neue Stufen bringen Inhalt für Spieler, die schon Stunden spielen; Welle 8 entscheidet, ob jemand die ersten 30 Minuten bleibt.

---

## 4. Regeln für Welle 8

- **Fertig heißt spielbar** ([abnahme.md](abnahme.md)): jedes Paket einzeln am Handy und PC im laufenden Spiel geprüft, mit Vorher-Nachher-Bildern (V88).
- **Löschen ist erlaubt** (Jorven, 14.12.2026), aber nur, wenn das Neue da ist und im Spiel wirkt. Was wegfällt, steht in Rang 7 und im PR.
- **Alte Spielstände** laufen weiter (V30); Stufe 0 gilt nur für neue Spiele.
- **Werkzeuge stärken das Einweisen, ersetzen es nie.** Ein Werkzeug, das nur eine Zahl "+10 %" ist, kommt nicht ins Spiel.
- **Meldungsbudget (P94) gilt auch hier:** Momente (P104) und Hafenleben (P105) bringen keine neuen Meldungsarten, ohne dass eine alte zusammengelegt wird.
- **Leistung:** Nahdetails (P102) nur in der nahen Detailstufe; Handy-Budget aus [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md) Abschnitt 6.6.

---

## 5. Was sich an der Spielidee ändert

| Spielidee Version 5 | Neu mit Welle 8 |
|---|---|
| Stufe 1 "Bootssteg am See" ist der Anfang | Stufe 0 "Ein Poller am Strand" ist der Anfang; Stufe 1 ist ihr Ziel |
| Die Entscheidung wandert mit dem Hafen nach oben | bleibt; dazu wird die **eigene Hand** mit jeder Stufe stärker (Werkzeug-Bogen), bis sie ab Stufe 7 zur Planung wird |
| Drei Säulen Einweisen, Ausbauen, Hafenleben | bleiben; Welle 8 macht alle drei sicht- und hörbar (Kasse, Planken, Ton) |

---

## 6. Quellen der Recherche

- Moon Sweepers: [dlcompare](https://www.dlcompare.com/gaming-news/moon-sweepers-cleaning-has-never-been-so-popular), [moonsweepers.com](https://moonsweepers.com/)
- Nadel im Heuhaufen: [TheGamer](https://www.thegamer.com/the-is-now-a-game-about-finding-a-needle-in-a-haystack-with-five-million-pieces-of-hay/), [Steam](https://store.steampowered.com/app/5159870/Needle_In_A_Haystack_Simulator/), [IncrementalDB](https://www.incrementaldb.com/game/find-the-needle)
- Management-Spiele: [Bobrov, Game Developer](https://www.gamedeveloper.com/design/what-should-we-do-with-mediocre-gameplay-depth-in-management-games-)
- Cozy: [Game Developer](https://www.gamedeveloper.com/design/the-quest-for-cosy-a-deep-dive-into-cosy-gaming), [Epic Games](https://store.epicgames.com/news/best-cozy-games-why-cozy-feature-interview)
- Vorbilder: [Dorfromantik](https://www.gamedeveloper.com/disciplines/sparking-joy-through-tile-placement-in-idyllic-village-builder-i-dorfromantik-i-), [Townscaper](https://pcgamer.com/townscapers-developer-on-how-its-radically-casual-design-is-inspiring-a-new-wave-of-low-stress-builders-to-adapt-the-blueprint), [Tiny Glade](https://80.lv/articles/exclusive-tiny-glade-developers-discuss-bevy-proceduralism-publishers-cozy-games), [Animal Crossing](https://gamedeveloper.com/design/the-quiet-genius-of-i-animal-crossing-new-leaf-i-), [Mini Motorways](https://gamedeveloper.com/audio/-i-mini-motorways-i-and-the-delicate-art-of-marrying-complexity-and-minimalism)
- Spieler-Bewertungen: [Islanders](https://vaporlens.app/app/1046030/islanders), [Dorfromantik](https://vaporlens.app/app/1455840/dorfromantik)
- Spielgefühl: [GameAnalytics](https://www.gameanalytics.com/blog/squeezing-more-juice-out-of-your-game-design)
- Ton: [Audiokinetic](https://www.audiokinetic.com/en/approaching-ui-audio-ui-design-perspective-2), [Game Developer](https://www.gamedeveloper.com/audio/deep-dive-generative-music-in-video-games), [MDN](https://developer.mozilla.org/en-US/docs/Games/Techniques/Audio_for_Web_Games)
- UX: [Apple](https://developer.apple.com/app-store/onboarding-for-games/), [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/basic/)
- Handy: [firt.dev](https://firt.dev/notes/pwa-ios/), [Akku und Wärme](https://abratabia.com/mobile-browser-performance/battery-and-thermal.php)
- Echtes Hafenleben: [yacht.de, Kieler Woche](https://www.yacht.de/reisen-chartern/deutschland/aufregender-arbeitstag-hafenmeister-hautnah-waehrend-der-kieler-woche/)
