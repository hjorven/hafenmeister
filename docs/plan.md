# Hafenmeister: Spielplan

Stand: 14.12.2026, Version 5: die von Jorven freigegebene [Spielidee](spielidee.md) ist eingearbeitet (Leitlinien, Kernschleife, Ziele, Abschnitte 13 bis 15). Version 4 vom 15.11.2026 war abgeglichen mit `main` bei `c0d1d93` (PR 332). Status: Abschnitt 13 sagt, was gebaut ist, was als Nächstes kommt und was nach 1.0 kommt; in den Abschnitten 3 bis 12 ist alles, was noch nicht im Spiel ist, mit **(geplant, Pnn)** markiert (Pnn = Paket der [Roadmap](roadmap.md)). Dieses Dokument ist der einzige gültige Plan. Es fasst den alten Spielplan ([archiv/plan-v1.md](archiv/plan-v1.md)), [hafen-und-schiffe.md](hafen-und-schiffe.md) und die Bestandsaufnahme zusammen und nimmt Jorvens Vision vom 11.11.2026 auf. Wo etwas widerspricht, gilt dieses Dokument.

`hafen-und-schiffe.md` bleibt als **Katalog** bestehen: Stufenbilder, Liegeplatzarten, Einlaufen und die 80 Schiffsmodelle mit ihren Formen. Dieses Dokument verweist dorthin, statt es zu wiederholen.

**Weitere Dokumente**

| Dokument | Inhalt |
|---|---|
| [roadmap.md](roadmap.md) | Arbeitsliste: was fehlt, was falsch ist, was weg soll, welches Paket es erledigt (laufend gepflegt, interaktiv unter https://hafenmeister.jorven.de/roadmap/) |
| [arbeitsplan.md](arbeitsplan.md) | Was gerade läuft, bekannte Fehler, welche Pakete als Nächstes starten |
| [spielidee.md](spielidee.md) | Geschärfte Spielidee vom 14.12.2026 mit Begründungen: Kernschleife, Zielbrett, Verkehr als Spielregel, Stufe 10 bis 20 neu geordnet (von Jorven freigegeben 14.12.2026, in diesen Plan, [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md) und [roadmap.md](roadmap.md) übernommen) |
| [verbesserungen.md](verbesserungen.md) | 90 Punkte aus der Recherche vom 14.12.2026 nach Wirkung je Aufwand: ganz klein anfangen (Stufe 0), Werkzeug-Bogen, Spielgefühl, Ton, Nahbild (Welle 8, P95 bis P107, von Jorven angenommen 14.12.2026) |
| [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md) | Planung: Stufe 7 bis 20, vom Seehafen zum Hafenverbund (Stufe 7 und 8 sind im Spiel, ab Stufe 9 geplant) |
| [aenderungen.md](aenderungen.md) | Was ist neu im Spiel, für Spieler |
| [ui/oberflaeche.md](ui/oberflaeche.md) | Oberfläche und Bedienung auf allen Geräten |
| [tests.md](tests.md) | Tests, Testmodus und alle Adresszusätze |
| [hafen-und-schiffe.md](hafen-und-schiffe.md) | Katalog: Stufen, Liegeplätze, Schiffsarten und Modelle |
| [grundgeruest.md](grundgeruest.md) | Technik: Spielobjekt, Module, Koordinaten, Dateibesitz |
| [veroeffentlichen.md](veroeffentlichen.md) | GitHub Pages, Pfadregeln |
| [stile/README.md](stile/README.md) | Stilvergleich, Entscheidung Flat Vector |
| [pixel-art.md](pixel-art.md) | Pixel-Fassung unter `pixel/` |

---

## 1. Vision

Ein kleines, gemütliches Aufbauspiel in 3D. Du fängst mit einem Badesteg an einem Dünensee an und arbeitest dich hoch zu einer großen Marina, in der Traditionssegler, Kreuzfahrtschiffe und Marineschiffe festmachen und die Seenotretter ihre Station haben. Eine Art Tycoon, nur ruhiger, schöner und ohne Verwaltungskram.

**Was das Spiel ist**

- **Cozy:** kein Scheitern, kein Zeitdruck, keine Story, keine Figuren mit Namen. Höchstens ein kurzer Einstieg am Anfang („Der alte Steg gehört jetzt dir“).
- **3D:** Der ganze Hafen ist eine echte 3D-Szene im Flat-Vector-Stil (flache Farben, weiche Schatten), drehbar, frei zoombar. Die Oberfläche darüber ist im Pixel-Stil (Abschnitt 10). Die Draufsichten in `docs/hafen/` sind nur Bauplan, nicht das Aussehen.
- **Genug Tiefe, dass es interessant bleibt:** Passregel nach Länge, Breite und Tiefgang, Wünsche der Gäste, Ruf, Ausbauentscheidungen, Ereignisse, Sammelziele.
- **Genug Inhalt für lange Zeit:** acht Ausbaustufen, über 20 Schiffsarten, viele Services, dazu ein Logbuch zum Sammeln mit Hafenchronik (P21) und eine zweite Hafenregion, die Nordsee, für einen neuen Durchgang (P57).
- **Lebendig:** Schiffe laufen sichtbar ein, legen an, werfen Leinen, bergen Segel. Möwen, Wellen, Abendlicht, Fenster, die angehen. Soundeffekte und ruhige Hintergrundmusik.
- **Überraschend gute Steuerung:** kleine Gesten, die sich gut anfühlen (Abschnitt 8).
- **Überall spielbar:** PC, Tablet und Handy, hoch und quer, im Browser über GitHub Pages (https://hafenmeister.jorven.de/), installierbar als Web-App.

**Was das Spiel nicht ist**

- Kein Logistik-Puzzle, keine Lieferketten, kein Personal mit Gehältern.
- Keine Story-Kampagne, keine Dialoge, keine Charaktere.
- Kein Echtzeit-Mehrspieler.

## 2. Leitlinien

- **Eine Ansicht.** Keine Untermenüs, keine zweite Karte. Zoomen und Verschieben ja, aber immer derselbe Hafen.
- **Höchstens zwei Tipps pro Aktion.** Boot antippen, Steg antippen. Bauplatz antippen, Preis bestätigen.
- **Nur zwei Zahlen:** Geld und Ruf.
- **Kein Scheitern.** Kein Bankrott, keine laufenden Kosten. Schlechte Entscheidungen bremsen nur.
- **Feste Bauplätze.** Nichts wird frei platziert. Die Stegformen kommen aus dem Katalog.
- **Pro Ausbaustufe nur wenige neue Dinge**, damit man nie viel auf einmal lernen muss.
- **Jede Aktion hat eine sichtbare und hörbare Antwort** (Animation plus Ton).

**Leitregeln seit der Spielidee (Jorven, 14.12.2026, [spielidee.md](spielidee.md) Abschnitte 1 und 9):**

> **Du liest jedes Boot, gibst ihm den richtigen Platz und lässt deinen Hafen wachsen, bis die großen Schiffe kommen.**

- **Drei Säulen:** Einweisen, Ausbauen, Hafenleben. Ein neues Feature muss eine davon stärker machen; was nur "noch etwas" ist, kommt nicht ins Spiel.
- **Verkehr vor Inhalt.** Keine neue Stufe, solange auf einer angebotenen Küste Boote dauerhaft über Land oder durch Stege fahren (Verkehrsabnahme P90).
- **Eine Stufe, eine neue Entscheidung.** Was dazukommt (Schiffe, Gebäude), dient dieser einen Entscheidung.
- **Je größer der Hafen, desto größer die Entscheidung.** Die Automatik nimmt Kleinarbeit ab, nie die Wahl (Abschnitt 3).
- **Drei Zielplätze, nicht mehr** (Zielbrett, Abschnitt 9).
- **Meldungsbudget:** eine neue Meldungsart nur, wenn eine alte dafür zusammengelegt wird.
- **Jedes Feature kommt im normalen Spiel vor.** Was in einer Saison ohne Testadresse nie auftaucht, wird häufiger gemacht oder ruht.
- **Nah am echten Hafen:** Jede neue Sache hat ein echtes Vorbild.

## 3. Spielablauf

Ein Spieltag dauert 5 Minuten bei normaler Geschwindigkeit: 270 Sekunden Tag, 30 Sekunden Abend (seit PR 319, Jorven 14.11.2026: längere Tage). Tempo von Anfang an mit vier Knöpfen unten links: Pause, 1x, 3x, 8x; am PC schaltet Taste F 3x an und aus (Jorven, 12.11.2026: "Tempo so bleiben"). Das Tempo läuft durch, bis der Spieler selbst etwas anderes wählt (Jorven, 14.11.2026).

1. **Vormittags** legen die Gäste der Nacht ab, Dauerlieger fahren zum Tagestörn hinaus. **Den ganzen Tag** kommen neue Boote von weit draußen auf See aus verschiedenen Richtungen, nie über Land; vormittags und mittags vor allem **Kurzhalter** (WC, Brötchen, Eis, Tanken, ein Achtel bis ein halber Tag ohne Nacht), nachmittags eher Übernachter. Jedes Boot hat eine Geschichte, die die Bootskarte in einem Satz erzählt ([bootsgeschichten.md](bootsgeschichten.md)). Ankommende warten an Wartebojen seitlich neben den Stegen oder im Ankerfeld; schon auf der Anfahrt im Hafenrevier lassen sie sich antippen. Du tippst ein Boot an (oder ziehst es an der Schleppleine), die passenden Plätze leuchten, du tippst einen an. Tust du nichts, fährt das Boot nach 8 Sekunden an der Boje selbst in eine passende freie Box; die Geduld läuft erst, wenn es sichtbar an der Boje liegt. Wer abends noch wartet, bleibt über Nacht an der Boje, wartende Kurzhalter fahren abends ohne Ärger weiter.
2. **Kassieren:** Liegegeld wird beim Anlegen fällig, Gäste zahlen alle Nächte auf einmal. Über dem Boot erscheint eine Münze, eingestrichen bekommt das Boot einen Bezahlt-Wimpel; streichst du sie selbst ein, fliegt ihr Wert hoch („22 € + 11 €“ mit Wunschbonus), ein langer Strich über viele Münzen bringt Trinkgeld. Was liegen bleibt, holt abends der Hafenmeister auf seinem Rundgang, er bringt aber nur vier Fünftel. Ab dem Hafenbüro (erste Stufe "Hafenmeister") gibt es den Knopf "Alle kassieren", ab dem Kassenautomaten kommt das Geld von selbst. Mit derselben Freischaltung kassiert das Hafenhorn alles: das Hafenmeisterhaus gedrückt halten (Abschnitt 8).
3. **Jederzeit** kannst du bauen und ausbauen: Baumodus mit Vorschau und Bestätigung ([bauen.md](bauen.md)).

**Regeln**

- Ein Boot passt an einen Platz, wenn es nicht länger und nicht breiter ist als der Platz und die Wassertiefe mindestens 0,3 m größer ist als sein Tiefgang. Rechnen muss niemand, es leuchten nur passende Stege.
- Jedes Boot hat bis zu 3 Wünsche, als Symbole über dem wartenden Boot; beim Anlegen bekommt jeder erfüllte Wunsch einen Haken, jeder unerfüllte wird grau ([vorschau.md](vorschau.md)).
- Liegegeld pro Nacht = Preis je angefangenem Meter der Klasse × Faktor der Bootsart × (1 + 0,25 × erfüllte Wünsche) (B10, P19). Die Zahlen stehen in `web/js/data/economy.js`, Erklärung in [balancing.md](balancing.md).
- Boote bleiben kurz (Kurzhalter, kleines Tagesliegegeld) oder 1 bis 3 Nächte. Gäste mit mehreren Nächten fahren tagsüber zum Törn hinaus, ihre Box bleibt reserviert.
- Bei der Abreise bewertet jeder Gast mit 1 bis 5 Ankern: keiner seiner Wünsche erfüllt ergibt 2,5, alle erfüllt 4,5, ein Boot ohne Wünsche 4,5. Die volle Note gibt es nur mit gutem Platz: Fingersteg +0,5, passgenaue Box +0,25, von Hand eingewiesen +0,25 (P19, [ruf.md](ruf.md)). Liegt die Box weit vom WC oder der Dusche, zählt der Wunsch halb.
- **Ruf** ist der Schnitt der Bewertungen der letzten zwei Tage, mindestens der letzten 10 (P19, seit PR 331 zwei statt drei Tage, [ruf.md](ruf.md)). Bei 1 Anker kommen drei Viertel so viele Boote, bei 3 normal viele, bei 5 ein Viertel mehr. Ab 4 kommen große Yachten öfter, ab 4,5 seltene Modelle; zwei Abende mit gutem Ruf bringen eine Auszeichnung mit Wimpel am Hafenmeisterhaus.
- Wer keinen Platz bekommt, fährt weiter und drückt den Ruf leicht.
- Ab Hafenbüro Stufe 1 zeigt der Funk die nächsten 3 Boote mit Umriss, Uhrzeit, Länge und Wünschen ([vorschau.md](vorschau.md)).
- **Anmeldung per Funk** (P28): Ab Hafenbüro 1 melden sich morgens ein bis zwei Boote an. Hält der Spieler ihnen eine Box frei, fahren sie direkt hinein und zahlen einen Bonus ([funk-anmeldung.md](funk-anmeldung.md)).
- **Umlegen** (P33): Ein liegender Gast lässt sich gedrückt halten und in eine andere Box ziehen; ab dem zweiten Mal kostet es einen halben Anker ([spielregeln.md](spielregeln.md)).
- **Päckchen** (P27): Ist keine Box frei, legt sich ein Boot ab Stufe 2 längsseits an ein gleich großes oder größeres Boot an Stegkopf, Kai oder Yachtsteg: halbes Liegegeld, eine Nacht, beide Crews einen halben Anker weniger, außen legt zuerst ab ([paeckchen.md](paeckchen.md)).

Die kleine Entscheidung, die das Spiel trägt: Gebe ich den Stirnplatz jetzt der Motoryacht, oder halte ich ihn für den Katamaran frei, der gleich kommt?

**Hafenbüro in vier Stufen:** 1 Hafenmeister mit Funk (Knopf „Kassieren“ und Vorschau der nächsten drei Boote, [vorschau.md](vorschau.md)), 2 Kassenautomat (kassiert S und M; große Boote zahlen persönlich mit Trinkgeld), 3 Hafenbüro (schlägt für jedes Boot die beste Box vor, goldene Raute, der Spieler bestätigt; rechnet Strom, Wasser und Duschen ab, 10 % auf jedes Liegegeld), 4 Hafenleitstelle ab Ausbaustufe 4 (volle Automatik, je Größe abschaltbar). Ohne Büro nimmt „Einfahren lassen“ die Box, die sich das Boot selbst suchen würde. Von Hand eingewiesene Gäste geben einen Viertelanker mehr.

**Automatik:** Die Leitstelle weist Standardfälle selbst zu. Sonderfälle bleiben beim Spieler und werden mit einer orangen Raute hervorgehoben: Mehrrumpfboote, Sondergäste, große Schiffe und Boote, für die nur noch ein einziger Platz passt. Sie fahren erst nach 25 Sekunden an der Boje selbst ein. Großschiffe werden nie automatisch zugewiesen.

**Je größer der Hafen, desto größer die Entscheidung (Spielidee, 14.12.2026):** Die Kernentscheidung schrumpft mit der Automatik nicht auf Sonderfälle, sondern wandert nach oben:

| Stufen | Der Spieler entscheidet über | Stand |
|---|---|---|
| 1 bis 3 | jedes Boot | im Spiel |
| 4 bis 6 | Sonderfälle und Stege: Belegungsplan schon mit der Leitstelle (geplant, P93), ab Stufe 5 Vorrang am Hafensignal (geplant, P91) | Sonderfälle im Spiel |
| 7 bis 9 | den Hafenplan: Belegungsplan je Steg, Fähre gegen Gästeverkehr, Werftplätze im Winter; je Stufe eine Entweder-oder-Wahl (geplant, P93) | Belegungsplan und Fähre im Spiel, Werft in PR 517 |
| 10 bis 14 | die Häfen: welcher Hafen, welches Profil, Törngäste (geplant, P73 bis P77) | geplant |
| 15 bis 20 | die großen Schiffe: Großschiff-Kalender, ab Stufe 19 für alle Häfen (geplant, P78 bis P82) | geplant |

Von Hand eingewiesene Gäste geben weiter einen Viertelanker mehr; geplant ist ein kleines Zeichen, wenn die Leitstelle einen Gast schlechter platziert hat, als es möglich war (P93).

**Hafensignal und Reede (geplant, P91):** Ab Stufe 5 regelt ein Signalmast an der Molenspitze Ein- und Auslaufen wie die Lichtsignale echter Häfen. Er schaltet selbst; bei Rot warten Ankommende an den Wartebojen oder auf der Reede, ohne Geduld zu verlieren. In der Einfahrt ist nur eine Richtung frei (schmal) oder je Bahn ein Boot nach dem anderen. Der Spieler kann einem Boot "Vorrang" geben. Das löst Pulks durch eine sichtbare Regel statt durch immer neue Ausweichtricks.

## 4. Ausbaustufen

Die Stufen 1 bis 5 stehen mit Bildern und Liegeplätzen im [Katalog](hafen-und-schiffe.md#1-vom-bootssteg-am-see-zur-küstenmarina). Neu ist Stufe 6 für die große Marina aus der Vision.

| Stufe | Name | Liegeplätze | Neue Schiffe | Großes Bauprojekt |
|---|---|---|---|---|
| 1 | Bootssteg am See | 6 | S | |
| 2 | Dorfhafen am See | 30 | M | |
| 3 | Durchstich zur Ostsee | 54 | L | Durchstich mit Molen und Fahrrinne |
| 4 | Marina | 76 | Mehrrumpf, Behördenboote | Schwimmsteg D |
| 5 | Küstenmarina | 94 | XL | Außenhafen mit Kai |
| 6 | Seehafen | 94, mit Yachtsteg 96, plus Großschiffsliegeplätze | XXL | Pier für Großschiffe |

**Stufe 6: Seehafen (neu)**

Der Außenhafen bekommt eine lange Pier im tiefen Wasser. Dort machen Kreuzfahrtschiffe fest, an einem eigenen Anleger besuchen Marineschiffe den Hafen. Die Seenotrettungsstation bekommt einen großen Seenotrettungskreuzer. Großschiffe bringen keine Liegeplatzgebühr pro Nacht, sondern Tagesgäste, die Kiosk, Restaurant, Läden und Ausflugsboote füllen. Die Wirtschaft der Stufe 6 dreht sich also um Services, nicht um Plätze.

Für die nächste Stufe braucht man eine Gästezahl, einen Mindestruf und das Geld für das Bauprojekt. Stufe 6 endet mit dem Abschlussziel der Region (Großschiffbesuche, Ruf 4,5, alle Plätze). Nach dem Ausbau zeigt die Startansicht den größeren Hafen, neue Bauplätze erscheinen. Ziele und Preise rechnet `tools/balance.mjs` ([balancing.md](balancing.md)).

## 5. Schiffe

Grundlage ist der [Schiffskatalog](hafen-und-schiffe.md#4-schiffe): 4 Größen, 16 Arten, je 5 Modelle. Neu dazu kommt die Größe XXL für Stufe 6.

| Größe | Länge | Arten | Ab Stufe | Liegt an |
|---|---|---|---|---|
| S | bis 6 m | Ruderboot, Paddel- und Tretboot, Beiboot, Segeljolle, offenes Motorboot | 1 | Steg A |
| M | 6 bis 9 m | Kleinkreuzer, Holzklassiker, Kajütmotorboot, Fischerboot | 2 | Steg B, Stichsteg |
| L | 9 bis 14 m | Fahrtenyacht, Mehrrumpfboot, Motoryacht, Arbeits- und Behördenboot | 3 | Hauptsteg C, Schwimmsteg D, Stirnplätze |
| XL | 14 bis 40 m | Traditionssegler, Großyacht, Fahrgast- und Arbeitsschiff | 5 | Kai im Außenhafen |
| XXL | über 40 m | Kreuzfahrtschiff, Marineschiff, Seenotrettungskreuzer | 6 | Pier für Großschiffe |

**XXL im Überblick (neu)**

| Art | Modelle | Rolle im Spiel |
|---|---|---|
| Kreuzfahrtschiff | kleines Expeditionsschiff, Flusskreuzer-Format, mittleres Kreuzfahrtschiff | kommt angekündigt für einen Tag, bringt viele Tagesgäste |
| Marineschiff | Minenjagdboot, Korvette, Segelschulschiff | Hafenbesuch zu Festtagen, hebt den Ruf stark, zieht Zuschauer an |
| Seenotrettungskreuzer | 20-m-Klasse, 28-m-Klasse | wird stationiert, läuft bei Sturm aus und kommt zurück, kein Gast |

Seenotrettungsboote der kleineren Klassen gehören zu L4 (Arbeits- und Behördenboot) und kommen schon ab Stufe 4.

**Für Version 1.0** baut jeder Schiffs-Thread je Art 2 Modelle, dazu Farbvarianten. Die übrigen Modelle kommen danach. Die Modelle werden aus Teilen zusammengesetzt, siehe [Baukasten](hafen-und-schiffe.md#5-baukasten-für-die-modelle).

**Grundpreise pro Nacht** (Richtwerte; was gilt, steht in `web/js/data/economy.js`; seit B10 je angefangenem Meter Bootslänge, die Tabelle nennt den Schnitt der Klasse)

| Größe | Grundpreis |
|---|---|
| S | 10 € |
| M | 20 € |
| L | 40 € |
| XL | 100 € |
| XXL | kein Liegegeld, dafür Tagesgäste |

Sondergäste (Behördenboote, Marineschiffe) zahlen wenig und heben den Ruf.

## 6. Wünsche und Services

**Die 5 Wünsche der Gäste** bleiben, wie sie sind:

| Wunsch | Erfüllt durch | Ab Stufe |
|---|---|---|
| WC | Toilette, später Sanitärgebäude | 1 |
| Dusche | Dusche, später Duschhaus | 2 |
| Essen | Kiosk, Imbiss, Hafenrestaurant | 2 |
| Strom | Liegeplatz an Schwimmsteg oder Kai | 3 |
| Diesel | Tankstelle (nur Motorboote) | 4 |

Ein Bauwerk „versorgt n Boote“ heißt: pro Tag bekommen n Boote diesen Wunsch erfüllt; ein Schild am Gebäude zeigt die Auslastung, bei knapper Versorgung stehen Gäste Schlange (P55). Kosten und Kapazitäten stehen in `web/js/data/economy.js` und [balancing.md](balancing.md). Dazu wünschen sich manche Bootsarten Angebote wie Café, frische Brötchen, Segelclub oder Werft (P19). Weitere Wünsche (WLAN, Waschmaschine, Frischwasser, Absaugstation, Brötchen am Steg) sind geplant (P31).

**Services:** Gebäude, die keinen Wunsch erfüllen, sondern etwas Neues ins Spiel bringen. Jedes hat eine eigene kleine Animation und eine eigene Wirkung im Spiel (P23): Dienste verlängern den Aufenthalt, Trailerboote kommen über Land, Angebote an Land verdienen nach Auslastung, große Schiffe bringen Tagesgäste in den Ort, an drei Wahlplätzen passt nur eine von zwei Anlagen, und die Karte zeigt, wann sich ein Bau bezahlt macht. Im Spiel sind 21 Services mit ein bis drei Ausbaustufen, dazu die Angebote an Land (Bäcker, Hafencafé, Grillplatz, Fahrradverleih, Eisdiele); alle mit Stufen, Kosten und Wirkung in [services.md](services.md). Die Tabelle zeigt die wichtigsten:

| Service | Ab Stufe | Wirkung |
|---|---|---|
| Bootsverleih | 1 | kleines Einkommen pro Tag, Leihboote fahren über den See |
| Slip | 2 | Trailerboote kommen über Land, gehen am Slip ins Wasser und fahren eine Runde, ohne Liegeplatz |
| Hafenmeisterbüro | 2 bis 4 | Stufe 1: Knopf "Kassieren" und Funk-Vorschau (vorher streicht man Münzen einzeln), 2: Kassenautomat für S und M, 3: Vorschläge und Nebenkosten (+10 % Liegegeld), 4: Leitstelle mit Automatik für Standardfälle |
| Mastenkran | 3 | Segler lassen den Mast legen und bleiben eine Nacht länger, mehr M-Gäste |
| Segelclub | 3 | Regatten möglich, mehr Jollen |
| Seenotretter-Station | 4 | Sturm richtet weniger Schaden an, Rettungsboot rückt sichtbar aus |
| Travellift und Werft | 4 | Reparaturaufträge bringen Geld außerhalb der Saison |
| Winterlager | 4 | Einnahmen im Winter (Abschnitt 7) |
| Segelmacher | 4 | Segelyachten zahlen mehr |
| Fischhalle | 5 | Fischerboote bringen Besucher an Kiosk und Restaurant |
| Fahrgastanleger | 5 | Ausflugsschiffe bringen Tagesgäste |
| Kreuzfahrtterminal | 6 | Kreuzfahrtschiffe möglich |
| Marineanleger | 6 | Marinebesuche möglich |

## 7. Ereignisse und Jahreslauf

Ereignisse werden vorher angekündigt, viele lassen sich vorbereiten (Sturm: Boote nach innen verholen; Regatta und Hanse-Woche: Plätze freihalten). Keines bestraft hart. Am Abend zeigt eine Karte das Ergebnis, danach gibt es ein Nachspiel (P24).

| Ereignis | Ab Stufe | Was passiert |
|---|---|---|
| Sturm | 3 | Niemand läuft von See ein, Boote im See bleiben eine Nacht länger, die Seenotretter rücken aus |
| Regatta | 3 (mit Segelclub) | Einen Tag lang viele Segelboote, Bahn mit Tonnen vor dem Hafen, freigehaltene Plätze bringen Startgeld |
| Hafenfest | 4 | Traditionssegler und ein Marinebesuch, viele Tagesgäste |
| Nebel, Sommertag | 1 | weniger Ankünfte; mehr kleine Boote und Badegäste |
| Kreuzfahrttag | 6 | Ein Kreuzfahrtschiff kommt, der Ort ist voll (Besuch über das Kreuzfahrtterminal) |
| Mittsommer | 2 | Am Saisontag 7: abends Feuer am Grillplatz, viele Badegäste |
| Heringstage | 2 (mit Räucherei) | Im Frühling: Heringsmarkt, Besucher im Ort |
| Holzboot-Treffen | 3 | Holzklassiker und Ruderboote, mit Museumshafen Traditionssegler |
| Hanse-Woche | 5 | Einmal im Jahr, 5 Tage vorher angekündigt: große Schiffe auf freigehaltenen Plätzen zahlen Festgeld |

Einzelheiten in [ereignisse.md](ereignisse.md). Gebaute Services (Räucherei, Museumshafen, Grillplatz und andere) machen Ereignisse größer und verdienen an Ereignistagen extra.

**Jahreslauf:** Eine Saison hat 16 Spieltage (Frühling 1 bis 4, Sommer 5 bis 12, Herbst 13 bis 16), danach kommt ein kurzer Winter von 2 Tagen mit Schnee und ohne Gäste; ein gebautes Winterlager verdient in dieser Zeit Geld (seit PR 331). Am ersten Wintertag kommt die Winterpause mit Saisonbilanz und Winterarbeiten, die die nächste Saison verbessern; der Winter lässt sich überspringen. Dauerlieger gehen an Krantagen ins Winterlager und kommen zum Saisonbeginn zurück ([winter.md](winter.md)). Die Jahreszeiten fühlen sich verschieden an (G5): Im Frühling kommen wenige Boote, im Sommer ist Hochsaison mit vollen Stegen und vielen kleinen Booten, im Herbst weht mehr Wind und es kommen die letzten Fahrtensegler. An den Krantagen und beim Segelmacher bringen Dauerlieger den Services Arbeit (H5).

## 8. Steuerung, die positiv überrascht

Ziel: Jede Geste fühlt sich an wie mit echten Booten. Alle Gesten haben eine Alternative mit einfachem Antippen.

| Geste | Was passiert | Stand |
|---|---|---|
| Boot antippen, Platz antippen | Grundbedienung, funktioniert immer | gebaut |
| Boot an der Schleppleine zum Platz ziehen | Das Boot hängt an einer Leine, über einem passenden Platz rastet sie ein, dann fährt es selbst hinein | gebaut |
| Kassierstrich | Abends in einem Strich über alle Münzen streichen, jede klingt einen Ton höher | gebaut |
| Zwei Finger drehen und neigen, rechte Maustaste | Hafen frei drehen und neigen, Kompass zeigt Norden ([kamera.md](kamera.md)) | gebaut (PR 137) |
| Boot gedrückt halten | Boot hupt | gebaut |
| Hafenmeisterhaus gedrückt halten (Hafenhorn) | Ab Hafenbüro 1: Ring füllt sich, das Horn tutet, alle Münzen fliegen mit steigenden Tönen aufs Dach in die Kasse | gebaut (P26) |
| Doppeltipp auf ein Boot (PC: Doppelklick) | Fernglas: Kamera fährt heran und folgt dem Boot, Steckbrief mit Pixelbild, Art, Maßen, Heimathafen, Stammgast, Knopf ins Logbuch. Wartende Boote haben ihre eigene Karte (PC-Doppelklick fährt sie ein) | gebaut (P26) |
| Möwe antippen, Handy schütteln oder Taste H | Möwen auf Dächern und Wasser fliegen auf, kreisen und landen wieder; Boote und das Hafenhorn scheuchen sie auch (reine Freude, kein Nutzen) | gebaut (P26) |
| Lange auf das Wasser drücken | Wellenring und leises Plätschern, solange der Finger liegt | gebaut (P26) |
| Glocke am Hafenmeisterhaus antippen | Glocke schwingt und läutet; abends schwingt sie leise von selbst | gebaut (P26); steht ab Hafenbüro 1. Vorspulen läuft über die Tempo-Knöpfe |

Kleine Rückmeldungen: Haptik auf dem Handy (`navigator.vibrate`), wo verfügbar. Alle Gesten je Gerät stehen in [ui/oberflaeche.md](ui/oberflaeche.md#bedienung-je-gerät).

## 9. Inhalt für lange Zeit

- **Dauerlieger, Stammgäste und Tagesziele** (Abschnitt 9a) geben dem Alltag im Hafen Abwechslung.
- **Logbuch** (P21, [logbuch.md](logbuch.md)): Jede Schiffsart und jedes Modell wird beim ersten Anlegen eingetragen, mit Pixelbild aus dem 3D-Modell, fehlende als Schattenriss; große Schiffe zählen, wenn man sie sieht. Dazu die Hafenchronik (jeder Tag eine Zeile), der Reiter "Geschichten" mit 68 Bootsgeschichten und die Erfolge. Bei fast 90 Modellen ein langes Sammelziel.
- **Zwei Hafenregionen (Entscheidung Jorven, 11.11.2026; Nordsee geplant, P57):** Ostsee und Nordsee. Keine länderspezifischen Regionen. Gebäude und Stimmung sind ein Mix aus deutschen, dänischen und schwedischen Häfen (rote Holzhäuser, Reetdächer, Backstein, Fachwerk), weil sich die Hafenkulturen nicht stark genug unterscheiden, um eigene Regionen zu tragen. Der erste Durchgang spielt an der Ostsee, nach dessen Abschluss wird die Nordsee frei.

| Region | Landschaft | Besonderheit |
|---|---|---|
| Ostsee | Binnensee hinter einer Nehrung, Dünen, Kiefern, Schären-Felsen am Rand | Startregion, wie im Katalog, kaum Gezeiten |
| Nordsee | Deich, Watt, Sielhafen, Priele | Gezeiten: bei Ebbe liegen Boote trocken, Tiefgang zählt doppelt |

- **Erfolge** (gebaut, P22, docs/erfolge.md): 30 Erfolge in sechs Gruppen, zum Beispiel „Großer Bahnhof“ (zwei Traditionssegler zugleich im Hafen) und „Ein Abend mit 5 Sternen“. Sie stehen im Logbuch und als Wimpel, Pokale und Schilder beim Hafenmeisterhaus.
- **Zielbrett (geplant, P92):** Das Ziel-Schild links wird der einzige Ort für Ziele, mit drei festen Plätzen: 1 Hafenziel (Stufenziel, im Endlosspiel die Saisonziele), 2 Heute (Tagesziel aus drei Karten; das Wochenziel wird ein Stern auf diesem Platz, fünf erfüllte Tagesziele in einer Woche), 3 Auftrag (höchstens einer: Fotoauftrag, Ereignis vorbereiten oder seltener Besucher). Erfolge bleiben im Logbuch und als Dinge im Hafen. Herausforderungen, Wochenhafen und Kreativmodus bleiben eigene Spielarten.
- **Endlosmodus** nach dem Spielziel: jede Saison vier Saisonziele mit Sternen, Belohnung und Rang (im Spiel, P16, [aufstieg.md](aufstieg.md)); Bestenliste online nur für den Wochenhafen (geplant, P58, Abschnitt 12).

### 9a. Neue Features (Entscheidung Jorven, 11.11.2026)

Alle sechs sind gebaut, Einzelheiten in [neue-features.md](neue-features.md). Hier nur die Kurzfassung; was noch fehlt, steht dahinter.

| Feature | Was es ist |
|---|---|
| **Dauerlieger** | Ein Teil der Plätze wird fest vermietet: Der Spieler gibt eine freie Box einem Bewerber (höchstens ein Viertel der Gastboxen), die Saisonpacht kommt im Voraus und ist auch bei Sturm sicher (P01). Dauerlieger fahren tagsüber hinaus zum Segeln oder Angeln und kommen abends zurück. Solange sie draußen sind, zeigt ihr Platz ein grünes Schild und darf für einen Gast genutzt werden (Rot-Grün-System echter Ostseehäfen). Kommt der Dauerlieger früher zurück, legt der Spieler den Gast um. Im Winter liegen sie im Winterlager. |
| **Stammgäste** | Gäste, die zufrieden waren, kommen wieder, erkennbar am Bootsnamen und einem kleinen Symbol; ab dem 5. Besuch fragen sie nach einem Dauerplatz. Sie zählen beim Ruf doppelt, haben einen Lieblingsplatz (+0,5 Anker), tragen je fünf Besuche einen Treuewimpel, wachsen mit und schreiben Post an die Pinnwand im Hafenbüro ([stammgaeste.md](stammgaeste.md), P25). |
| **Wetter an der Flagge** | Die Flagge am Hafenbüro zeigt Wind und Wetter für morgen. Wer hinsieht, kann sich auf Sturm oder Regatta vorbereiten. |
| **Fotomodus** | Leisten ausblenden, Kamera frei drehen, Bild speichern. |
| **Hafen schauen** | Nichts tun und zusehen: Die Kamera fährt langsam durch den Hafen, Musik läuft, das Spiel geht weiter. |
| **Tagesziele** | Jeden Morgen drei Karten (leicht, mittel, schwer), der Spieler nimmt eine, zum Beispiel „3 Segelboote an Plätze mit Strom legen“. Es zählt nur, was er selbst tut. Belohnung: Geld, ein halber Anker, ein seltener Gast, ein Gutschein oder ein Deko-Stück im Hafen. Fünf geschaffte Tagesziele in einer Woche füllen den Stern der Woche. Alle Ziele stehen auf dem Zielbrett mit drei Plätzen: Hafenziel, Heute, Auftrag ([zielbrett.md](zielbrett.md), [neue-features.md](neue-features.md), Abschnitt 6). |

Dauerlieger und Menschen im Hafen (Abschnitt 11a) hängen zusammen: Die Crew der Dauerlieger geht morgens an Bord und abends an Land.

## 10. Oberfläche

Pixel-Oberfläche über der 3D-Welt (PR 119, 134, 138), auf PC, Tablet und Handy gleich aufgebaut, nur die Größen ändern sich. Keine weißen Leisten, sondern kleine Pixel-Schilder, zwischen denen der Hafen sichtbar bleibt. Einzelheiten in [ui/oberflaeche.md](ui/oberflaeche.md).

```
+------------------------------------------------------------+
| (Geld) (Ruf)                              [Übersicht][Menü]|
| [Wetter]                                                   |
| [Ziele]            Hafen in 3D, zoombar                    |
| [Nächste Stufe]                                            |
|                                                            |
| [Tag 3 ~~Sonne~~ ][II][1x][3x][8x]   [Kassieren]   [Bauen] |
+------------------------------------------------------------+
```

- **Oben links:** Geld und Ruf. **Oben rechts:** Übersicht und Menü (Fotomodus, Ton, Spielstand, am PC Maus und Tastatur).
- **Links:** Schilder für Wetter, Tagesziele und das Ziel der nächsten Stufe, je mit einer Tafel zum Aufklappen. Geplant (P92): ein Zielbrett mit drei Plätzen statt getrennter Ziel-Schilder.
- **Meldeplatz:** Kurze Meldungen (Ankündigungen, Tageserlös, Bewertungen, Tipps, Erfolge, Logbuch) stehen an genau einem Platz und nacheinander, am Handy unten über Zeit und Bauen ([meldungen.md](meldungen.md)). Meldungsbudget seit 14.12.2026: je Spieltag bei 1x nicht mehr Meldungen als heute; Dauerlieger-, Stammgast- und Gästepost-Hinweise stehen als eine Abendzeile im Tagesabschluss (P94); eine neue Meldungsart nur gegen eine alte, geprüft in `tests/meldungen.test.mjs`.
- **Unten links:** Tag, Himmelsbalken mit Sonne und Mond, Tempo Pause, 1x, 3x, 8x. **Unten Mitte:** Kassieren, nur wenn Münzen offen sind. **Unten rechts:** Bauen.
- **Wartende Boote** liegen sichtbar an Wartebojen und im Ankerfeld, nicht in einer Leiste.
- **Infokarte** (`#card`): auf großen Bildschirmen rechts, sonst als Blatt von unten, am Handy quer als Seitenblatt.
- **Einstieg:** kein Tutorial-Text. Ein pulsierender Kreis zeigt die ersten Handgriffe (Boot, Platz, Münze, Bauen, Tagesziele), danach je einmal bei jeder neuen Sache ([einstieg.md](einstieg.md)).
- **Geräte:** PC `(min-width: 1024px) and (pointer: fine)`, Tablet ab 600 x 500 px mit Touch, Handy darunter. Alles Antippbare am Touchgerät mindestens 44 Pixel.

## 11. Grafik, Ton und Animationen

**Stil:** Die Welt ist Flat Vector in 3D: flache Farben ohne Texturen, weiche lange Schatten als halbdurchsichtige Flächen, Pastellwasser mit kurzen weißen Wellenstrichen. Vorbild ist [02-flat-vector-max.png](stile/bilder/02-flat-vector-max.png). Die Oberfläche darüber ist im Pixel-Stil (Abschnitt 10). Daneben gibt es eine eigene **Pixel-Fassung** des ganzen Spiels unter https://hafenmeister.jorven.de/pixel/ , nach festen Regeln gezeichnet statt gefiltert ([pixel-art.md](pixel-art.md)). Ob sie das Hauptspiel wird, entscheidet Jorven (offene Frage 9 der Roadmap); bis dahin bleibt sie eine eigene Fassung.

**Kamera:** Schrägsicht, frei zoombar, frei drehbar und neigbar (PR 137, [kamera.md](kamera.md)).

**Animationen** (je mit Ton)

| Was | Animation |
|---|---|
| Einlaufen | Boot fährt den betonnten Weg aus dem [Katalog](hafen-und-schiffe.md#3-einlaufen), Bugwelle, Kielwasser |
| Anlegen | Boot dreht in die Box, Fender raus, Leinen fliegen an die Pfähle |
| Segelboote | Segel werden vor dem Hafen geborgen und beim Auslaufen gesetzt |
| Abend | Licht wird warm, Fenster gehen an, Molenfeuer blinken grün und rot |
| Wetter | Wolkenschatten, Regen, bei Sturm Gischt an den Molen |
| Leben | Möwen, Leihboote auf dem See, Menschen als kleine Figuren ohne Gesicht (Abschnitt 11a) |

### 11a. Menschen im Hafen (Entscheidung Jorven, 11.11.2026)

Jedes Schiff bringt eine zufällige Zahl Menschen mit, die zu seiner Größe passt. Sie gehen an Land und laufen im Hafen herum. Keine Namen, keine Gesichter, keine Dialoge, nur kleine Figuren, die den Hafen lebendig machen.

| Schiff | Menschen an Bord |
|---|---|
| S | 1 bis 3 |
| M | 2 bis 5 |
| L | 2 bis 8 |
| XL | 6 bis 40 (Traditionssegler mit Gästen, Fahrgastschiff mehr) |
| Kreuzfahrtschiff | 80 bis 200 (im Spiel gebündelt dargestellt) |
| Marineschiff | 20 bis 60, gehen in Gruppen |

Die genaue Obergrenze steht je Schiffsart in den Schiffsdaten (Feld `crew: [min, max]`).

**Verhalten**

- Menschen verlassen ihr Boot über den Steg und laufen auf einem Wegenetz (Stege, Promenade, Wege zwischen den Gebäuden). Der Weg wird mit A* auf diesem Netz gesucht.
- Sie wählen zufällige Ziele: Toilette, Dusche, Kiosk, Restaurant, Läden, Aussichtspunkte, Bank an der Mole. Abends gehen die meisten zurück an Bord, ein paar sitzen noch im Restaurant.
- Erfüllte Wünsche sind sichtbar: Wer zur Dusche will, geht zur Dusche.
- Tagesgäste von Großschiffen laufen als Gruppe vom Anleger in den Ort und füllen Kiosk, Restaurant und Läden. Das bringt mehr Einnahmen, aber keine eigene Zahl in der Oberfläche.
- Leistung: höchstens etwa 300 Figuren gleichzeitig sichtbar, als `InstancedMesh`. Bei mehr wird gebündelt (eine Figur steht für mehrere Menschen).

**Ton:** Soundeffekte (Wellen, Möwen, Tauwerk, Glocke, Hafenhorn, Münzen, Motoren) und ruhige Hintergrundmusik, die sich mit Tag und Abend ändert. Musik und Effekte getrennt einstellbar. Ton startet erst nach dem ersten Antippen, sonst bleibt er auf iPhone und iPad stumm.

## 12. Technik

Die Schnittstellen stehen in [grundgeruest.md](grundgeruest.md), das Veröffentlichen in [veroeffentlichen.md](veroeffentlichen.md).

- **Three.js 0.187.0** mitgeliefert unter `web/vendor/` (P61), per Import-Map, kein Build-Schritt, Ordner `web/` wird auf GitHub Pages veröffentlicht.
- **Spielregeln getrennt von der Grafik:** `web/js/sim.js` kennt kein Three.js. So lässt sich das Balancing per Skript testen.
- **Alle Zahlen in Daten-Dateien** unter `web/js/data/`.
- **Leistung auf Handys:** Stege, Services und Gebäude gebündelt, keine Schattenberechnung, Pixeldichte höchstens 1,5.
- **Speichern:** nach jedem Abend, jedem Kauf und Stufenaufstieg in `localStorage`, bis zu 8 Speicherplätze mit "Neues Spiel", Papierkorb, Probe-Kopie und Export als Datei (P09, [speichern.md](speichern.md)). Safari löscht Website-Daten nach 7 Tagen ohne Besuch, deshalb ist das Spiel als Web-App installierbar (Manifest und Service Worker, startet auch offline), dann gilt das nicht.
- **Online mit Supabase** (Nach 1.0, als letzter Schritt, P58; nichts davon ist gebaut): Hafenname und Bestenliste für den Wochenhafen (seit 14.12.2026 nur das; Gastboote mit den Hafennamen anderer Spieler nicht in 1.0). Anonyme Anmeldung, Tabelle mit Präfix `hafen_`. SQL und Verbindung stehen in [archiv/plan-v1.md](archiv/plan-v1.md#11-online-mit-supabase). Die Supabase-Bibliothek wird mit fester Version eingebunden: `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/+esm`.

**Lokal testen**

```bash
python3 -m http.server 8000 --directory web
```

Danach `http://localhost:8000` öffnen. Vor jedem Merge (Anleitung in [tests.md](tests.md)):

```bash
bash tests/pruefen.sh --schnell
```

## 13. Stand: Gebaut, Als Nächstes, Nach 1.0

Stand dieses Abschnitts: "Gebaut" am 15.11.2026 am Code geprüft (`main` bei `c0d1d93`, PR 332) und seitdem nachgetragen; "Als Nächstes" und "Nach 1.0" am 14.12.2026 nach der Spielidee neu geschrieben (`main` bei `12262c3`, PR 532).

**Reihenfolge (Jorven, seit 12.11.2026):** Zuerst Gelände und Bootswege (Welle 0), dann die Grundprobleme, dann die Kernschleife, zuletzt die Extras. Seit dem 13.11. laufen neue Pakete parallel, Welle 0 behält Vorrang. Jeder Thread prüft sein Feature vor dem Weiterbauen sehr oft und mit Randfällen und schreibt auf, wo es mit anderen kollidieren kann. Was gerade läuft und was als Nächstes startet, steht im [Arbeitsplan](arbeitsplan.md); alle Punkte mit Paket und Status in der [Roadmap](roadmap.md) (interaktiv: https://hafenmeister.jorven.de/roadmap/). Was für Spieler neu ist, steht in [aenderungen.md](aenderungen.md).

### Gebaut (auf `main`, spielbar unter https://hafenmeister.jorven.de/)

- **Grundgerüst:** 3D-Szene, freie Kamera (Neigen, Drehen, Zoomen), Startansicht je Stufe und Gerät, Modul-Lader, GitHub Pages, Web-App mit Offline-Start (Three.js mitgeliefert, P61), abgesicherte GitHub Actions (Audit C07).
- **Gelände (Welle 0):** 15 Küsten, zehn erzeugte Küstentypen nach echten Häfen und fünf nach echten Karten (Marstrand, Punat, Shilshole Bay, Kotor, Porto Cervo), jede mit Seeweg hinaus, Bodden mit Seegatt (P62); Zonen und Seezugänge für die Wegsuche; Umgebung je Küste (P64); Marinebasis und Anlagen mit eigenen Piers (P63); Wetter und Effekte flüssig (P65). Bootswege (P66) laufen noch.
- **Boote:** Anfahrt von weit draußen auf See aus verschiedenen Richtungen, Wartebojen seitlich neben den Stegen, Ankerfeld, Vorrang für Auslaufende (P66, PR 280, 327); Liegeplätze passgenau ohne Berührung von Steg, Kai, Land und Nachbarn ([liegeplaetze.md](liegeplaetze.md)); S, M, L, XL und XXL als 3D-Modelle, Einlaufen, Anlegen, Ablegen, Segel bergen, Vorbeifahrer, Kreuzfahrt- und Marinebesuche.
- **Spielschleife Stufe 1 bis 8 an der Ostsee:** 5-Minuten-Tag mit Kurzhaltern und Übernachtern, 68 Bootsgeschichten, echte Liegeplatzdaten, 12 Stegbilder, Passregel, Selbst-Einfahren in die nächste freie Box (P10), Wunschplätze in Gold, Geduldsring, Ankunftsvorschau (P11), Anmeldung per Funk (P28), Liegegeld je Meter beim Festmachen mit Bezahlt-Wimpel, Grün-Rot-Schild an jeder Gastbox, Tagesausflüge, Hafenmeister-Rundgang, Umlegen liegender Boote (P33), Päckchen bei vollem Hafen (P27), Ruf über zwei Tage mit Wünschen je Bootsart und Auszeichnung (P19), Stufenziele, Abschlussziel Stufe 6 mit einem Zähler (P04), Boote auf wegfallenden Plätzen geregelt (P05); nach der Regionsfeier Stufe 7 Hafenstadt mit Steg E, Läden an der Promenade und Belegungsplan (P70, [hafenstadt.md](hafenstadt.md)) und Stufe 8 Fährhafen mit Inselfähre nach Fahrplan (P71, [faehrhafen.md](faehrhafen.md)).
- **Hafenbüro (P02):** Funk mit Vorschau und Knopf "Kassieren", Kassenautomat für S und M, Vorschläge, Leitstelle; Sonderfälle bleiben beim Spieler.
- **Bauen:** Baumodus mit Vorschau, Bestätigen und "Als Nächstes", Ausbau in Abschnitten mit Baustelle über Nacht, Sparziel, Kauf zurücknehmen (P18), erstes Bauwerk geschenkt (J4), Stegprojekte, Stege nachrüsten mit Fingerstegen und Laternen (P30), Doppelboxen und Yachtsteg (P59), Versorgung, 21 Services mit eigener Wirkung (P23: Dienste, Trailerboote, Tagesgäste, Entweder-oder-Plätze, Bilanz), Angebote an Land, Großschiffpier; Gebäude, Dorf und Häuserzeile wachsen sichtbar je Stufe ([wachstum.md](wachstum.md)).
- **Rückmeldung:** Bewertungen über dem Boot und Gästebuch (P14), Tagesabschluss als Zettel mit Karte (P15), Statistik der letzten 30 Tage und Saisonbilanz (P41), Auslastung an der Versorgung mit Schlange und Zeiger am Bildrand (P55), Feier beim Stufenaufstieg und Endlosspiel (P16), Logbuch mit Hafenchronik und Geschichten (P21), 38 Erfolge mit Dingen im Hafen (P22), ein Meldeplatz für alle kurzen Meldungen.
- **Hafenleben:** Dauerlieger mit Saisonvertrag und Obergrenze (P01), Stammgäste, Tagesziele zum Auswählen (P13), Wetter an der Flagge, neun Ereignisse zum Vorbereiten mit Ergebnis und Nachspiel, Regatta mit Bahn draußen (P24), Jahreszeiten mit eigener Wirkung, Winterpause mit Winterarbeiten und Krantagen, Dauerlieger als Kunden von Kran, Werft und Segelmacher (P20), Menschen mit Wegfindung auf dem echten Gelände, Gesten Hafenhorn, Fernglas, Möwen, Wellenring und Glocke (P26), Ton und Musik, Fotomodus, Hafen schauen.
- **Oberfläche und Technik:** Pixel-Oberfläche für alle Geräte, Tempo Pause, 1x, 3x, 8x ohne automatische Bremsung (P07), Einstieg mit Hinweisen und Hilfe (P03, J5 offen), Einstellungen für Sicht und Bewegung (P50), bis zu 8 Speicherplätze mit "Neues Spiel" (P09), eine Zahlenquelle `economy.js` mit Übersicht `docs/zahlen.md` (P06).
- **Prüfwerkzeuge:** automatische Tests auf Handy, Tablet und PC (`tests/pruefen.sh`), Zeitraffer, Schichttest, Härtetest in 16 Extremlagen (`tests/extrem/`), Liegeplatzprüfung (`tools/liegeplaetze/pruefen.mjs`).
- **Pixel-Fassung** als eigene Seite unter `pixel/`, als Spielerei ohne Weiterarbeit (14.12.2026).
- **Balancing:** `tools/balance.mjs` mit den echten Regeln; seit P17 Teil 2 (PR 331) rund 100 Spieltage bis zum Abschluss der Ostsee (geschickt 99, gemütlich 113), 8 bis 9,5 Stunden bei 1x; Rechnung und Zeitraffer liegen 2,7 % auseinander.

### Als Nächstes

Reihenfolge nach der Spielidee vom 14.12.2026 ([spielidee.md](spielidee.md) Abschnitt 11, Pakete in [roadmap.md](roadmap.md) Welle 6 und 7). Jedes Paket läuft einzeln, wird für sich spielbar gemacht und mit dem Bestehenden zusammen geprüft.

- **Verkehrsabnahme nachmessen (P90):** Zeitraffer-Serie auf aktuellem `main` mit festen Grenzen (hängt und fest höchstens 5, über Land und durch Steg 0 dauerhaft, Speichern ohne Abweichung). Küsten, auf denen Boote dauerhaft über Land oder durch Stege fahren, werden für neue Spiele vorübergehend nicht angeboten.
- **Hafensignal und Reede ab Stufe 5 (P91)**, nach P90.
- **Zielbrett mit drei Plätzen (P92)**, parallel.
- **Stufe 9 Werfthafen (P72, PR 517)** nach P90.
- **Belegungsplan ab Stufe 4 und Entweder-oder-Ausbauten in Stufe 7 bis 9 (P93)** nach P72.
- **Meldungsbudget und Abendzeile (P94)** nach P92.

**Ruhen (14.12.2026):** Diese Extras bleiben im Spiel, werden aber nicht weiter ausgebaut und bekommen keine neuen Meldungen: das Wochenziel als eigenes Ziel (geht im Zielbrett auf), weitere Gästewünsche (mit Stufe 9 ist die letzte freie Signalflagge vergeben), die Pixel-Fassung. Gelöscht wird nichts.

### Nach 1.0 (Welle 5 und 6)

- **Nordsee** mit Deich, Watt und Gezeiten (P57) ist im Spiel, mit eigenem Hafenleben (P89).
- **Ausbau Stufe 10 bis 20** (Welle 6, P73 bis P82, [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md), am 14.12.2026 neu geordnet): Kapitel "Neue Häfen" (Stufe 10 bis 14) mit höchstens drei Häfen: zweiter Hafen aus drei Postkarten, Hafenprofil und Törngäste, Profilgebäude, Großes Fest, dritter Hafen am anderen Meer. Kapitel "Große Schiffe" (Stufe 15 bis 19): Offshore-Basis mit Großschiff-Kalender, Kreuzfahrt-Wechselhafen, Marinestützpunkt, Großseglertreffen, Revierzentrale. Stufe 20 Hafenimperium. Jeder Hafen wird ganz in 3D gespielt, verlassene Häfen ruhen mit festem Ertrag. Stufe 7 (P70) und 8 (P71) sind im Spiel, Stufe 9 in PR 517.
- **Online** nur mit Hafenname und Bestenliste für den Wochenhafen (P58), als letzter Schritt, erst alles lokal.
- **Kanalhafen** mit Küstentyp 16, vielleicht, erst nach 1.0.

## 14. Entscheidungen

| Frage | Entscheidung |
|---|---|
| Stil | Welt in Flat Vector 3D, Oberfläche im Pixel-Stil; die Pixel-Fassung `pixel/` bleibt Spielerei ohne Weiterarbeit (14.12.2026, beantwortet Frage 9) |
| Zuweisen von Hand oder automatisch | von Hand, ab Hafenbüro Vorschläge, ab Hafenleitstelle Automatik nur für Standardfälle; die Entscheidung wandert mit dem Hafen nach oben (14.12.2026) |
| "Alle kassieren" | erst ab Hafenbüro Stufe 1, vorher streicht man Münzen ein (12.11.2026) |
| Wartende Boote | an Wartebojen oder im Ankerfeld, keine Leiste |
| Liegegeld | beim Festmachen, bezahlte Boote tragen einen Wimpel |
| Oberfläche | Pixel-Schilder statt weißer Leisten, Knöpfe in Daumenreichweite |
| Kamera | frei neigen und drehen, am PC mit gedrückter rechter Maustaste (PR 137) |
| Vorspulen | Pause, 1x, 3x, 8x von Anfang an, Taste F für 3x (Jorven, 12.11.2026) |
| Schauplatz | Zwei Regionen: Ostsee (Start) und Nordsee (danach). Gebäude als Mix aus deutschen, dänischen und schwedischen Häfen |
| Dritte Zahl für Tagesgäste | nein. Tagesgäste bringen mehr Einnahmen und sind als Menschen im Hafen zu sehen |
| Tretboote und Kanus als Gäste | in Stufe 1 zahlende Gäste (Paddel- und Tretboot S2), sonst Kulisse (12.11.2026) |
| Klappbrücke über den Durchstich | nicht in 1.0 |
| Dauerlieger | ja, schon in 1.0 (Abschnitt 9a) |
| Stammgäste, Wetter an der Flagge, Fotomodus, Hafen schauen, Tagesziele | ja, alle fünf (Abschnitt 9a, Einzelheiten in [neue-features.md](neue-features.md)) |
| Story und Figuren | keine, nur ein kurzer Einstieg |
| Selbst-Einfahren | nach 8 s in die nächste oder eine der freien Boxen am Steg, nicht mehr in die knappste; Boote berühren sich dabei nie (12.11.2026) |
| Dauerlieger | Spieler legt fest, welche Boxen Dauerplätze sind, höchstens ein Viertel der Gastboxen, Saisonpacht im Voraus (12.11.2026, Einzelheiten Roadmap P01) |
| Feature-Vorschläge aus dem Überblick | alle 42 werden gebaut ([roadmap.md](roadmap.md)); seit 14.12.2026 ruhen nur die Extras aus Abschnitt 6 der Spielidee |
| Online | als letzter Schritt, erst alles lokal |
| Tempo beim Vorspulen | läuft durch, nichts bremst automatisch (14.11.2026) |
| Woher Boote kommen | von außerhalb der ganz herausgezoomten Karte über See, nie über Land, aus verschiedenen Richtungen; Wartebojen seitlich, getrennte Wege für Ein- und Ausfahrt, Ausfahrende haben Vorrang (14.11.2026) |
| Länge eines Spieltags | 5 Minuten, mit Kurzhaltern und Bootsgeschichten (14.11.2026, PR 319) |
| Hafen je Stufe | Gebäude, Dorf und Häuserzeile wachsen sichtbar mit (14.11.2026, PR 303) |
| Ausbau nach Stufe 6 | bis Stufe 20 als Hafenverbund (13.11.2026); seit 14.12.2026 höchstens drei Häfen, ruhende Häfen mit festem Ertrag statt Kurzrechnung, Kanalhafen nach 1.0 |
| Spielidee | geschärfte Fassung [spielidee.md](spielidee.md) freigegeben, alle Empfehlungen aus ihrem Abschnitt 12 angenommen (14.12.2026) |
| Verkehr | Hafensignal mit Reede ab Stufe 5 als Spielregel; Küsten, die die Verkehrsabnahme dauerhaft nicht schaffen, vorübergehend nicht für neue Spiele (14.12.2026) |
| Ziele | ein Zielbrett mit drei Plätzen, das Wochenziel geht im Tagesziel auf (14.12.2026) |
| Online | nur Hafenname und Bestenliste für den Wochenhafen (14.12.2026) |
| Warten auf Jorven | nichts wartet; Threads entscheiden selbst und schreiben es auf (12.11.2026) |

**Noch offen:** keine Frage (Frage 9 am 14.12.2026 beantwortet, siehe [Roadmap](roadmap.md#offene-fragen-an-jorven)). Die Arbeitsliste steht in [roadmap.md](roadmap.md).

## 15. Bewusst weggelassen

- Personal, Gehälter, laufende Kosten
- freies Platzieren und Drehen von Gebäuden
- Story, Dialoge, benannte Figuren
- Einnahmen, während das Spiel geschlossen ist
- Echtzeit-Mehrspieler
- mehr als drei Häfen im Verbund, Kurzrechnung für andere Häfen (14.12.2026)
- Kanalhafen in 1.0 (kommt vielleicht nach 1.0)
- Spielstand über mehrere Geräte (Export und Import als Ersatz)
