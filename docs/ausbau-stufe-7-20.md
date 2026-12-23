# Ausbau Stufe 7 bis 20: vom Seehafen zum Hafenverbund

Stand: 13.11.2026, abgeglichen mit `main` bei Commit `87c7016` (PR 218); am 15.11.2026 an den neuen Takt und die neuen Küsten angepasst (`main` bei `c0d1d93`, PR 332, siehe Abschnitt "Abgleich vom 15.11.2026"). Am 14.12.2026 nach der freigegebenen [Spielidee](spielidee.md) (Abschnitt 8) neu geordnet: höchstens drei Häfen, ruhende Häfen mit festem Ertrag statt Kurzrechnung, Kanalhafen nach 1.0, Stufe 10 bis 14 Kapitel "Neue Häfen", Stufe 15 bis 19 Kapitel "Große Schiffe". Status: **Planung. Stufe 7 Hafenstadt (P70, PR 477) und Stufe 8 Fährhafen (P71, PR 497) sind im Spiel, Stufe 9 Werfthafen liegt in PR 517, ab Stufe 10 ist nichts davon im Spiel.** Auftrag von Jorven (13.11.2026): die Stufen nach Stufe 6 bis Stufe 20 vorausplanen, noch nichts bauen, aber so, dass alles zu Bestehendem und zu den geplanten Paketen passt und am Ende ein riesiges Hafen-Imperium möglich ist.

**Verhältnis zu den anderen Dokumenten:** [plan.md](plan.md) bleibt der gültige Plan für Vision, Regeln und Entscheidungen. Dieses Dokument beschreibt, wie es nach Stufe 6 weitergeht. Die Arbeitspakete dazu stehen als **Welle 6** in der [Roadmap](roadmap.md#welle-6-ausbau-stufe-7-bis-20-nach-welle-4-und-p57). Zahlen in diesem Dokument sind **Richtwerte**; was gilt, steht später nur in `web/js/data/economy.js` und wird mit `tools/balance.mjs` festgelegt.

**Regel für Doku und Spiel:** Einstieg, Hilfe, Karten, Baumodus, Aufstiegsfeier und [aenderungen.md](aenderungen.md) erwähnen eine Stufe ab 7 erst, wenn genau diese Stufe gebaut ist und am Handy und am PC spielbar ist ("Fertig heißt spielbar", [abnahme.md](abnahme.md)). Bis dahin endet das Spiel sichtbar mit Stufe 6 und dem Endlosspiel.

---

## 1. Die Idee in drei Sätzen

1. Ein einzelner Hafen wächst nicht endlos weiter: Ab Stufe 6 ist der Hafen voll (96 Gastplätze mit dem Yachtsteg aus PR 326, plus Großschiffpier), mehr Boote in einer Szene machen das iPhone langsam und die Bedienung unübersichtlich.
2. Deshalb wächst das Imperium so, wie echte Marinagruppen an der Ostsee wachsen: Der Heimathafen bekommt noch drei große Ausbauten (Stufe 7 bis 9), danach übernimmt der Spieler **zwei weitere Häfen** (Stufe 10 und Stufe 14, der dritte am anderen Meer) und baut sie zu einem **Hafenverbund** aus. Ab Stufe 15 kommen die großen Schiffe, die der Spieler mit einem Großschiff-Kalender auf die Häfen verteilt.
3. Jeder Hafen im Verbund ist ein ganz normaler Hafen des heutigen Spiels (eigene Küste aus Typ und Seed, eigenes Stegbild, Ausbaustufen, Regeln, Services) und wird ganz in 3D gespielt und gebaut. Das Spiel zeigt immer nur einen Hafen; die anderen **ruhen** und bringen an jedem Spieltag einen festen Ertrag (Abschnitt 6.5).

**Je größer der Hafen, desto größer die Entscheidung** ([spielidee.md](spielidee.md) Abschnitt 3.2): Die Automatik nimmt Kleinarbeit ab, nie die Wahl. Stufe 7 bis 9 entscheidet der Spieler über den Hafenplan (Belegungsplan, Fähre gegen Gästeverkehr, Werftplätze), Stufe 10 bis 14 über die Häfen und ihre Profile, Stufe 15 bis 19 über die großen Schiffe.

So bleibt alles, was heute gebaut ist, gültig und wiederverwendbar: Spielregeln (`sim.js`), Liegeplatzdaten (`harbor.js`), Gelände aus Seed (`natur.js`), Services, Hafenbüro mit Automatik, Speichern.

## 2. Leitlinien, die bleiben

| Leitlinie aus plan.md | Wie der Ausbau sie einhält |
|---|---|
| Cozy, kein Scheitern | Kein Standort kann verloren gehen, keine Schulden. Ein schlecht laufender Standort bringt nur weniger. |
| Keine laufenden Kosten, kein Personal | Übernahmen und Bauprojekte kosten einmal. Kein Unterhalt, keine Gehälter, auch nicht für Standorte. |
| Kein Logistik-Puzzle, keine Lieferketten | Fähren, Werft und Offshore-Versorger sind Besuche und Abfahrten mit Geld je Fahrt, wie heute Kreuzfahrt und Ausflugsschiff. Keine Waren, keine Ketten. |
| Eine Ansicht | Immer genau ein Hafen in 3D. Der Wechsel zu einem anderen Standort geht über **Hafenkarten** (Postkarten mit Vorschaubild, wie bei den Speicherplätzen), nicht über eine zweite Karte. Siehe Abschnitt 7. |
| Nur zwei Zahlen: Geld und Ruf | Eine gemeinsame Kasse für den Verbund. Ruf zeigt der Hafen, in dem man gerade ist. Ziele, die den Verbund betreffen, nennen den Ruf je Standort. |
| Feste Bauplätze | Auch neue Anlagen haben feste Plätze aus den Hafendaten. Standorte kommen als feste Angebote, nichts wird frei platziert. |
| Wenige neue Dinge je Stufe | Jede Stufe bringt **eine** neue Entscheidung (Tabelle in Abschnitt 3); was dazukommt, dient ihr. Ab Stufe 7 hat jede Stufe mindestens eine Entweder-oder-Wahl (Abschnitt 3a). |
| Nur Ostsee und Nordsee, keine Story, keine Figuren | Alle Standorte liegen an Ost- oder Nordsee, mit erfundenen Namen. Keine Personen mit Namen, auch kein "Hafenleiter" je Standort. |
| Keine Einnahmen bei geschlossenem Spiel | Ruhende Häfen bringen ihren festen Ertrag nur an Spieltagen, nie für die Zeit, in der das Spiel zu war. |
| Nah am echten Hafenleben | Vorbilder aus der Wirklichkeit, Abschnitt 4. |

## 3. Die Stufen 7 bis 20

Stufe 7 ist gebaut (P70, 29.11.2026), Beschreibung in [hafenstadt.md](hafenstadt.md). Abweichung vom Plan: Das Ziel zum Kauf ist der Regionsabschluss plus Ruf 4,5; der Ausbau kommt in drei Abschnitten, Steg E wächst danach mit zwei Stegprojekten. Stufe 8 ist gebaut (P71, 29.11.2026, [faehrhafen.md](faehrhafen.md)). Stufe 9 ist gebaut (P72, 30.11.2026, [werfthafen.md](werfthafen.md)): wie geplant 260.000 € und 40 Fährabfahrten plus 700 Gäste und Ruf 4,5; die Werft liegt auf einem neuen Kai östlich des Yachthafens Ost, Überholungen laufen auch in der Saison (alle 3 bis 4 Tage), im Winter liegen zwei bis drei große Schiffe an Land, im Frühjahr läuft eins aus.

Die Stufe, die der Spieler sieht, ist eine Zahl von 1 bis 20. Bis Stufe 6 ist sie die Ausbaustufe des Heimathafens, wie heute. Ab Stufe 7 heißt sie **Verbundstufe**: Jede Stufe wird mit einem großen Bauprojekt oder einer Übernahme gekauft, wenn ihr Ziel erreicht ist (wie heute `stufen[].ziel` und `ausbau`). Jeder Standort hat daneben seine eigene **Ausbaustufe** 1 bis 9 mit den heutigen Stegprojekten, Versorgung und Services.

| Stufe | Name | Wo | Was dazukommt (die eine neue Sache) | Großes Projekt | Kosten (Richtwert) | Ziel, um es zu kaufen (Richtwert) |
|---|---|---|---|---|---|---|
| 7 | Hafenstadt | Heimathafen, Ausbaustufe 7 | Yachthafen Ost mit Steg E (etwa 28 Finger- und Stirnplätze für L und XL) und Hafenpromenade mit Läden. Die Leitstelle bekommt den **Belegungsplan**: je Steg festlegen, wer dort liegt (nur Segler, nur Motorboote, nur L und XL, Dauerlieger). | Yachthafen Ost | 120.000 € (bis 29.11. 54.000 €) | Abschlussziel Stufe 6 erreicht (Regionsabschluss) |
| 8 | Fährhafen | Heimathafen, Ausbaustufe 8 | Fähranleger mit Rampe: eine Inselfähre fährt nach Fahrplan (zwei Abfahrten am Tag), Fahrgäste gehen über die Promenade und füllen Läden und Gastronomie. Bei Sturm fällt die Fähre aus. | Fähranleger | 230.000 € | 600 Gäste in Stufe 7, Ruf 4,5 |
| 9 | Werfthafen | Heimathafen, Ausbaustufe 9 | Werft mit Schiffslift für XL und großes Winterlager: Traditionssegler und Großyachten kommen im Winter zum Überholen, im Frühjahr laufen sie frisch gestrichen aus. Gibt dem Winter (P20) Arbeit für große Schiffe. | Werft mit Schiffslift | 260.000 € | 40 Fährabfahrten, 700 Gäste in Stufe 8 |

**Stufe 10 bis 20 (neu geordnet 14.12.2026, [spielidee.md](spielidee.md) Abschnitt 8.2).** Kosten und Ziele sind Richtwerte nach dem Geldrahmen (Projekt rund 10 Tage Einnahmen der Vorstufe); gültig wird nur, was das Stufenpaket in `economy.js` schreibt und mit `node tools/balance.mjs --langzeit` misst.

| Stufe | Name | Kapitel | Was dazukommt | Die eine neue Entscheidung | Kosten (Richtwert) | Ziel, um es zu kaufen (Richtwert) | Paket |
|---|---|---|---|---|---|---|---|
| 10 | Zweiter Hafen | Neue Häfen | **Hafenübernahme** aus drei Postkarten (Küste, Meer, Startstufe 3 oder 4, Stege dieser Stufe ohne Versorgung und Services); **Hafenkarten** zum Wechseln; eine gemeinsame Kasse | welcher Hafen | 290.000 € (200.000 bis 380.000 je nach Angebot) | Heimathafen Ausbaustufe 9 mit allen Plätzen, Ruf 4,6 | P73 |
| 11 | Hafenprofil | Neue Häfen | Profil für den zweiten Hafen: Yacht-, Traditions-, Fischerei- oder Familienhafen (ändert Ankunftsmix, Wünsche, passende Services); **Törngäste** mit Törnkarte, Bonus, wenn beide Häfen zu ihren Wünschen passen; volle Häfen schicken Abgewiesene ohne Rufabzug in den Schwesterhafen | welches Profil (im Winter einmal änderbar) | 150.000 € | zweiter Hafen Ausbaustufe 4 | P74 |
| 12 | Zweiter Hafen wächst | Neue Häfen | Ausbaustufe 5 mit dem Gebäude des Profils (Regattazentrum, Museumskai, Fischmarkt, Strandbad) | wie das Profil den Hafen formt | 330.000 € | 100 Törngäste | P75 |
| 13 | Großes Fest | Neue Häfen | Großereignis des Profils einmal je Saison: Regattawoche, Holzbootwoche, Kutterkorso oder Hafenfest, gebaut aus den heutigen Ereignissen (P24, P38, P89) | Plätze freihalten, Gäste lenken | 540.000 € | zweiter Hafen Ausbaustufe 5 mit Profilgebäude | P76 |
| 14 | Dritter Hafen | Neue Häfen | Übernahme am **anderen Meer** als der zweite Hafen (Nordsee mit Tide aus P57 oder Ostsee), eigenes Profil | welcher Hafen, welches Profil | 600.000 € | Großes Fest einmal ausgerichtet, Ruf beider Häfen mindestens 4,2 | P77 |
| 15 | Offshore-Basis | Große Schiffe | Crew-Transfer-Katamarane morgens hinaus, abends zurück, bei Sturm im Hafen; **Großschiff-Kalender** startet | Pierzeiten verteilen | 720.000 € | dritter Hafen Ausbaustufe 5 | P78 |
| 16 | Kreuzfahrt-Wechselhafen | Große Schiffe | zweite Kreuzfahrtpier, Kreuzfahrten beginnen und enden hier, das Schiff bleibt bis abends, Gäste reisen mit Bus und Bahn an (als Menschen sichtbar) | Kreuzfahrer gegen Offshore an der Pier | 820.000 € | 30 Großschiffbesuche im Verbund | P79 |
| 17 | Marinestützpunkt | Große Schiffe | Flottenbesuche, Segelschulschiffe, Tag der offenen Tür | Besuche in ruhige Tage legen | 920.000 € | Offshore-Basis 60 Fahrten, Ruf 4,6 | P80 |
| 18 | Großseglertreffen | Große Schiffe | jährliche Einlaufparade unter Segeln über alle drei Häfen, Feuerwerk am letzten Abend | Großsegler auf die Häfen verteilen | 1.000.000 € | 3 Windjammertreffen im Verbund | P80 |
| 19 | Revierzentrale | Große Schiffe | ein Kalender und ein Hafensignal (P91) für alle drei Häfen; Lotsenboot und Schlepper begleiten Großschiffe | die ganze Woche aller Häfen planen | 1.100.000 € | ein Großseglertreffen ausgerichtet, alle drei Häfen Ausbaustufe 6 | P81 |
| 20 | Hafenimperium | Abschluss | Kein neues Bauwerk: Abschlussfeier mit Kamerafahrt durch alle drei Häfen, Titel, danach Endlosspiel über den Verbund | - | keins | alle drei Häfen voll ausgebaut, Ruf aller Häfen 4,5, 6 Großseglertreffen oder Große Feste | P82 |

Höchstens **drei Häfen**: Heimathafen, zweiter Hafen (Stufe 10), dritter Hafen am anderen Meer (Stufe 14). Jeder wird ganz gespielt und gebaut; drei sind auf dem Handy überschaubar, im Speicher klein und genug für ein Imperium. Ostsee und Nordsee kommen beide sicher vor, ohne eigene Stufe. Die frühere Fassung (13.11.2026) hatte bis zu sechs Standorte, einen eigenen Nordseehafen in Stufe 14 und einen Kanalhafen mit neuem Küstentyp 16 in Stufe 19. Der **Kanalhafen kommt nach 1.0 (vielleicht)**: neuer Küstentyp, Schleusenverkehr aller Größen und neue Wege, während der heutige Verkehr noch nicht abgenommen ist, war das höchste Risiko im ganzen Plan.

**Leitschiff je Stufe:** Jede Stufe endet mit dem Erstanlauf ihres Leitschiffs (Stufe 3 erste Yacht von See, 5 erster Traditionssegler, 6 erstes Großschiff, 8 Fähre, 9 Schiff im Lift, ab 15 die großen Schiffe). Großschiffe werden nie automatisch zugewiesen; ihr Einlaufen ist immer ein Moment mit Horn und Kamerafahrt (P47).

**Spielzeit (Ziel für das Balancing):** Stufe 1 bis 6 dauern seit P17 Teil 2 (PR 331) rund 100 Spieltage zu 5 Minuten (8 bis 9,5 Stunden bei 1x, [balancing.md](balancing.md)). Stufe 7 bis 20 sollen zusammen 180 bis 260 Spieltage dauern (rund 15 bis 22 Stunden bei 1x), jede Stufe 10 bis 20 Spieltage, also etwa eine Saison zu 16 Tagen; mit drei statt sechs Häfen eher am unteren Ende, weil keine Stufe mehr nur aus Warten auf Geld besteht. Kein Abschnitt darf mehr als drei Viertel Leerlauf haben (`tools/balance.mjs`, Wert "Leerlauf" in [balancing.md](balancing.md)); jede Stufe bringt neben dem Bauprojekt eine Entscheidung (Tabelle oben, Spalte "Die eine neue Entscheidung").

**Geldrahmen ab Stufe 7 (29.11.2026, Kostenspalte oben):** Gemessen mit `node tools/balance.mjs --langzeit 4`: Stufe 6 bringt rund 16.000 €, Stufe 7 rund 20.000 bis 24.000 € am Tag, beim Regionsabschluss liegen rund 100.000 € in der Kasse. Wird in Stufe 7 das Ziel der Stufe 8 (600 Gäste) eingerechnet, dauert Stufe 7 17 bis 20 Spieltage (gemütlich 15 bis 18), und am Ende liegen 260.000 bis 380.000 € in der Kasse (gemütlich 160.000 bis 300.000 €). Die alten Richtwerte (Stufe 8: 81.000 €) wären nach 3 bis 4 Tagen bezahlt gewesen.

**Hafenprojekte und Tageswert (W2-25, 23.12.2026), für P73:** Nach dem Regionsabschluss sind Hafenprojekte die Geldsenke (Musikpavillon, Hafenmuseum, Leuchtturm, Museumsschiff; [hafenprojekte.md](hafenprojekte.md)). Ihre Preise und die Saisonbelohnung rechnen in `ECONOMY.endlos.tageswert` (Einnahmen eines Tages je Stufe, Stufe 9: 32.000 €). Bekommt Stufe 10 eigene Einnahmen, braucht `tageswert` einen Eintrag 10; dann wachsen Projekte, Belohnungen und das Einnahmen-Ziel von selbst mit. Saisonziele starten erst, wenn kein Ausbau mehr wartet: mit Stufe 10 beginnen sie dort, nicht schon in Stufe 9.

Regel für die Kostenspalte: **Großes Projekt rund 10 Tage Einnahmen der Stufe davor, die Ausbauten innerhalb der Stufe (Stegprojekte, Angebote) zusammen rund 4 bis 5 Tage.** Dann trägt das Gästeziel die Länge der Stufe, und das Geld reicht knapp, wenn das Ziel steht: wer gut spielt, baut sofort, wer gemütlich spielt, spart ein paar Tage. Für die Stufen ab 8 ist das Einkommen geschätzt: je Stufe im Heimathafen etwa +12 % (Stufe 8 rund 26.000 €, Stufe 9 rund 29.000 €), je weiterer Hafen etwa +35 % aus dem festen Ertrag und dem aktiven Spiel zusammen (Stufe 11 rund 45.000 €, Stufe 14 rund 60.000 € am Tag; nach dem Umbau auf drei Häfen neu zu messen). Jedes Stufenpaket misst vor dem Merge mit `--langzeit` nach und passt Kosten und Ziel an; Stufe 7 ist so gerechnet (Projekt 120.000 € = 7 bis 8 Tage, Ausbauten 102.000 € = rund 4,5 Tage). Stufe 8 (P71, gemessen 29.11.): Einnahmen rund 24.500 bis 26.000 € am Tag, wie geschätzt; Fährlinie geschenkt, ihre Ausbauten 115.000 € = rund 4,5 Tage; Stufe 8 steht 22 bis 24 Tage nach Stufe 7 ([faehrhafen.md](faehrhafen.md)). Stufe 9 (P72, gemessen 30.11.): Stufe 8 dauert mit 40 Fährabfahrten und 700 Gästen 25 bis 26 Spieltage, Stufe 9 bringt rund 31.000 bis 32.600 € am Tag; Werft geschenkt, ihre Ausbauten 135.000 € = rund 4 Tage ([werfthafen.md](werfthafen.md)).

**Keine laufenden Kosten** (Entscheidung 29.11.2026, Koordinator, wie die Leitlinie oben und plan.md "bewusst weggelassen"): kein Unterhalt, kein Personal. Geld wird über einmalige Ausgaben gebunden: Stufenprojekte, Ausbauten in der Stufe, Verschönern (ab Stufe 7 ein vierter Abschnitt Bänke am Wasser für 12.000 € und der Anstrich für 9.000 € je Saison). Mehr Senken über Verschönern gehen nicht, weil jede Art höchstens 12 Stücke hat (Bild und Wegsuche am Handy). Leerlauf bleibt die Aufgabe der Stufenpakete: Stufe 7 hat beim Bot nur an 3 bis 5 von 17 bis 20 Tagen einen Kauf (Spieler, die Fingerstege, Laternen, Deko und Anstrich kaufen, mehr); jedes neue Paket bringt deshalb mehrere Ausbauten in der Stufe mit. Einzelheiten in [balancing.md](balancing.md#geldrahmen-ab-stufe-7-29112026).

### 3a. Entweder-oder-Ausbauten ab Stufe 7 (Paket P93)

Damit Geld nach dem Regionsabschluss eine Wahl bleibt und kein Zähler, hat jede Stufe ab 7 mindestens eine Entweder-oder-Wahl. Sie lässt sich erst im nächsten Winter ändern, der Umbau kostet die Hälfte. Vorschläge: Stufe 7 ein Wahlplatz an der Promenade (Markthalle oder Hafenbad), Stufe 8 Fähranleger für Inselfähre oder Ausflugsschiffe, Stufe 9 Schiffslift für Großyachten oder Traditionssegler. Ab Stufe 10 ist das Hafenprofil die Wahl. Dazu kommt der **Belegungsplan schon mit der Hafenleitstelle in Stufe 4** statt erst ab Stufe 7 (die Regeln gibt es seit P70, nur die Freischaltung wandert).

### Abgleich vom 15.11.2026

Seit der ersten Fassung hat sich im Spiel einiges geändert. Die Planung gilt weiter, mit diesen Anpassungen:

| Was sich geändert hat | Folge für Stufe 7 bis 20 |
|---|---|
| Ein Spieltag dauert 5 statt 2 Minuten, die Saison hat 16 plus 2 Wintertage (PR 319, 331) | Spielzeiten oben in Spieltagen neu gerechnet. "Einmal je Saison" (Regattawoche) heißt alle 18 Spieltage; Ereignisse mit festem Tag (Großseglertreffen) bekommen einen Saisontag zwischen 1 und 16 |
| Bauen kostet etwa die Hälfte (Faktor 0,45, PR 331; Pier für Großschiffe 31.500 €) | Kosten in der Tabelle mit demselben Faktor umgerechnet; gültig wird erst, was P67 und die Stufenpakete in `economy.js` schreiben |
| 15 statt 10 Küstentypen (PR 300) | Übernahme-Angebote (Stufe 10 und 14) würfeln aus den angebotenen Küsten (ohne die, die die Verkehrsabnahme P90 sperrt); kein Küstentyp 16 (Kanal nach 1.0, 14.12.2026) |
| Stufe 6 hat den Yachtsteg mit zwei XL-Plätzen (P59, PR 326) und Doppelboxen (PR 321) | Steg E in Stufe 7 ergänzt den Yachtsteg statt ihn zu ersetzen; Belegungsplan gilt auch für Doppelboxen |
| Päckchen (P27, PR 330), Umlegen (P33, PR 314), Liegelage je Platz (`data/liegelage.js`, PR 329) | Neue Plätze ab Stufe 7 bekommen ihre Liegelage und werden von `tools/liegeplaetze/pruefen.mjs` geprüft; Päckchen auch an neuen Kais |
| `SAVE_VERSION` ist seit P44 (Hafenflagge) 4 | Der Verbund (P73) braucht die Migration auf 5 (Stand 14.12.2026) |
| Stegbild-Generator wieder repariert (P83, 15.11.): findet Varianten, prüft Stufe 6 mit Yachtsteg, behält bestehende Stegbilder | Neue Stege (Steg E, P70) kommen als weitere Stufe in `tools/stegbilder/` dazu; `node tools/stegbilder/erzeugen.mjs --pruefen` muss danach alle 12 Varianten bestehen lassen |

## 4. Vorbilder aus dem echten Hafenleben

Alle Namen im Spiel sind erfunden, die Vorbilder sind nur Anregung (wie in [vorbilder.md](vorbilder.md)).

| Im Spiel | Echtes Vorbild |
|---|---|
| Hafenverbund, Übernahme alter Häfen | Marinagruppen an der Ostsee, die verfallene Stadt- und Fischereihäfen übernehmen und zu Sportboothäfen umbauen |
| Belegungsplan je Steg | Hafenmeister teilen Stege nach Bootsart und Größe ein, Gastlieger und Dauerlieger getrennt |
| Weitergabe an den Schwesterhafen, Törngäste | Hafenpässe mehrerer Häfen, Segeltörns von Hafen zu Hafen, Hafenmeister funken Nachbarhäfen an, wenn sie voll sind |
| Hafensignal und Reede (P91) | Lichtsignale an der Einfahrt größerer Häfen (drei Lichter übereinander), große Schiffe warten auf der Reede |
| Großschiff-Kalender, Revierzentrale | Liegeplatzplanung in Kreuzfahrt- und Fährhäfen, Verkehrszentralen mit Lotsen und Schleppern |
| Inselfähre | Fährverkehr zu Inseln in Ost- und Nordsee mit festem Fahrplan |
| Werft mit Schiffslift, Winterlager | Werften in Ostseehäfen, die Traditionsschiffe im Winter überholen |
| Großes Fest (Regattawoche, Holzbootwoche, Kutterkorso) | große Segelwochen an der Ostsee mit Bahnen vor dem Hafen, Holzbootfestivals, Kutterkorsos an der Nordsee |
| Sielhafen mit Tide | Sielhäfen an der Nordseeküste ([regionen.md](regionen.md)) |
| Offshore-Hafen | Servicehäfen für Windparks in Ost- und Nordsee mit Crew-Transfer-Katamaranen |
| Kreuzfahrt-Wechselhafen | Kreuzfahrthäfen an der Ostsee, in denen Reisen beginnen und enden |
| Großseglertreffen | jährliche Treffen von Traditionsseglern mit Einlaufparade |
| Kanalhafen mit Schleuse (nach 1.0) | der Kanal zwischen Ost- und Nordsee mit Schleusen, Lotsen und Yachthäfen an der Strecke |

## 5. Neue Schiffe

Gebaut wie die heutigen Modelle aus dem [Baukasten](hafen-und-schiffe.md#5-baukasten-für-die-modelle). Je Art zuerst zwei Modelle, wie für Version 1.0.

| Art | Größe | Ab Stufe | Rolle |
|---|---|---|---|
| Inselfähre | XXL (60 bis 90 m) | 8 | fester Fahrplan, kein Gast, Geld je Abfahrt |
| Schiffe zum Überholen (Großyacht, Traditionssegler im Lift) | XL | 9 | liegen im Winter an Land in der Werft |
| Crew-Transfer-Katamaran | XL (20 bis 30 m) | 15 | fährt morgens zum Windpark, abends zurück |
| Offshore-Serviceschiff | XXL (80 bis 90 m) | 15 | liegt einige Tage, dann wieder draußen |
| Großes Kreuzfahrtschiff | XXL (bis 250 m) | 16 | Wechseltage, bleibt bis abends |
| Fregatte, Segelschulschiff | XXL | 17 | internationale Flottenbesuche |
| Großsegler (Vollschiff, Bark) | XXL | 18 | Großseglertreffen, Einlaufparade unter Segeln |
| Lotsenboot, Schlepper | XL | 19 | begleiten Großschiffe in allen drei Häfen (Revierzentrale), kein Gast |
| Küstenmotorschiff | XXL | nach 1.0 | Kanalverkehr, nur mit dem Kanalhafen |

Große Schiffe liegen nur an fest vergebenen Plätzen (wie heute `pier`, `marine`, `seenotretter`, `gast: false` in `economy.js`) und melden sich bei `game.boatAnim.hindernis` an, damit Gastboote ausweichen.

## 6. Technik: so bleibt es kompatibel

### 6.1 Erst die Stufe-6-Annahmen lösen (Paket P67, vor allem anderen)

Heute gilt an vielen Stellen "die letzte Stufe ist 6". Gefunden am Stand `87c7016`:

| Stelle | Annahme | Was sich ändern muss |
|---|---|---|
| `sim.js` (`regionGoal`, Besuch großer Schiffe, `regionDone`) | Abschlussziel gilt in `maxStage` (= Länge von `stufen`) | eigene Zahl `verbund.abschlussStufe: 6`; sonst wäre der Regionsabschluss mit einer Stufe 7 in den Daten nie mehr zu erreichen |
| `features/aufstieg.js` (Regionsfeier, Endlosspiel) | Region fertig = letzte Stufe | Regionsfeier bleibt bei Stufe 6 ("Hafenmeister der Ostsee"); neue Feier für Stufe 20 |
| `services/rules.js` | `stufen.length` als Ende | unverändert für Services, aber Tests mit Stufe 7 bis 9 |
| `render/landschaft/vielfalt.js` | Stufe auf 1 bis 6 begrenzt | Grenze aus den Daten |
| `render/landschaft/gelaende.js`, `terrain.js`, `strand.js`, `world/fahrwasser.js`, `data/verkehr.js` (`seeBahnen`) | `stufe >= 6` für Pier, Wellenbrecher, Straße, Bahnen | bleibt richtig für 7 bis 9 (größer gleich), wird aber mit Test für Stufe 7 bis 9 abgesichert |
| `economy.js` `warten.plaetze`, `tagesziele.geld` | Schlüssel 1 bis 6 | Einträge 7 bis 9 (ein fehlender Schlüssel darf nie `undefined` ergeben) |

P67 baut nichts Sichtbares. Es macht die Daten erweiterbar und prüft mit einer Test-Stufe 7 (nur in Tests), dass nichts bricht. Danach darf ein Spielstand mit Stufe 6 nie etwas von Stufe 7 sehen, solange Stufe 7 nicht gebaut ist.

**Stand nach P67 Teil 1 (28.11.2026):**

- **Abschluss der Region:** `rules.regionStage` (aus `data/rules.js`) ist die Stufe, in der das Abschlussziel gilt: `verbund.abschlussStufe`, ohne diesen Eintrag die erste Stufe, deren `ziel` Besuche großer Schiffe verlangt, sonst die letzte Stufe. `sim.regionGoal`, `sim.addBigVisit`, die Preisstufen-Bots (`klugeWahl`), die Aufstiegsfeier ("Letztes Ziel der Region") und die Kaufreihenfolge der Bots in `tools/` lesen diese Stufe statt `maxStage`. Heute sind beide 6.
- **Über die Abschlussstufe hinaus erst nach dem Regionsabschluss:** `sim.canAdvanceStage` liefert in der Abschlussstufe ohne `state.regionDone` `{ ok: false, missing: ['region'] }` ohne `goal`. Bauen, Hafenziel und Tipps zeigen dann weiter das Abschlussziel, genau wie heute in Stufe 6; das Projekt der Stufe 7 erscheint erst nach der Regionsfeier. Auch Bauabschnitte (`advanceStage` mit `prepaid`) kommen nicht daran vorbei. `?stufe=n` über der Abschlussstufe setzt `regionDone`.
- **Tabellen je Stufe:** `data/stufen-werte.js` mit `stufenWert(tabelle, stufe, sonst)`: fehlt der Eintrag einer Stufe, gilt der der höchsten Stufe darunter, nie `undefined`. Genutzt für Kurzhalter, Angebotswünsche, Havaristen, seltene Besucher und Tagesziel-Geld (das fiel bisher auf Stufe 1 zurück). Warteplätze, Flottillen, Regatta-Plätze, Nordsee-Zufahrt und Parkplatz hatten schon einen Rückfall.
- **Bildgrenzen:** `data/stufen-grenzen.js` mit `BILD_MAX_STUFE` (höchste Stufe in `harbor.js`, heute 6) und `bildStufe(s)`. Ersetzt das feste `Math.min(6, ...)` in `vielfalt.js` (Dorf und Hafenort zusätzlich durch die Länge ihrer Tabellen begrenzt), `zonen.js`, `karte.js`, `landschaft/index.js`, `stege.js`, `buildings.js`, `people.js`, `people/netz.js` und `render/services.js`; das Fotohonorar begrenzt sich an seiner Tabelle. Kommt Stufe 7 mit P70 in `harbor.js`, wachsen alle diese Grenzen mit.
- **Tests:** `tests/stufe7.test.mjs` mit Test-Stufe 7 (nur im Test: Stufe 6 bekommt einen Ausbau, Stufe 7 übernimmt Plätze und Stege der Stufe 6): Abschluss bleibt in Stufe 6, Ausbau auf 7 erst danach, keine Plätze verschwinden, Tage laufen, alle Tabellen liefern für Stufe 7 bis 20 eine Zahl, Gelände und Dorf zeigen für Stufe 7 genau Stufe 6, echte Daten unverändert.
- **Teil 2 (28.11.2026, nach P45):** `verbund: { abschlussStufe: 6 }` steht in `economy.js` (`docs/zahlen.md` bleibt unverändert, `tools/zahlen.mjs` listet den Block nicht). Die Einträge 7 bis 9 der Tabellen kommen mit den Stufenpaketen P70 bis P72, weil erst dort die Zahlen feststehen; bis dahin gilt sicher der Wert der Stufe 6.

**Berührungspunkte für P70 (bewusst nicht in P67 geändert):**

- Diese Stellen lesen fest die Stufe 6, weil dort Pier und Yachtsteg entstehen; sie bleiben mit Stufe 7 richtig, solange Stufe 7 Pier und Yachtsteg behält: `landschaft/strand.js` (Yachtsteg), `render/services.js` und `services-models.js` (Pier), `data/besuchswege.js` (Seenotretter).
- `world/fahrwasser.js`, `features/platzschilder.js`, `features/wind.js`, `data/liegelage.js` und `data/doppelboxen.js` lesen `lage[stufe]` und `HAFEN.stufen[stufe]` direkt. Das ist richtig, sobald `harbor.js` Stufe 7 hat; ohne Eintrag fänden sie nichts. P70 trägt Stufe 7 darum in `harbor.js` und `economy.js` im selben PR ein.
- `ziel.ruf` der Stufe 6 gilt für Abschluss und Ausbau zugleich. Braucht Stufe 7 einen anderen Ruf, bekommt das Ausbauziel ein eigenes Feld.
- `sim.regionGoal` bleibt in Stufe 7 aktiv (mit `done: true`). Hafenziel und Tipps zeigen nach dem Abschluss die Saisonziele (`aufstieg.zielDaten`); P70 muss dort das Ziel der Stufe 7 vor die Saisonziele stellen.
- Erfolge "Ausbaustufe n" (`features/erfolge-daten.js`) gibt es für 2 bis 6; Stufe 7 bringt ihren eigenen Eintrag mit.
- Kreativmodus (P45, docs/kreativ.md): Startstufen 1 bis 6 in `START_STUFEN` (`features/kreativ.js`) und die Stufenliste im Fenster Neues Spiel (`save/save-panel.js`, `#hm-neu-stufen`) um Stufe 7 ergänzen. Im Kreativ-Hafen fallen Gäste- und Rufziel weg; die Sperre "erst Regionsabschluss" aus `canAdvanceStage` gilt dort aber weiter. P70 entscheidet, ob der Kreativmodus sie überspringt (zum Beispiel `regionDone` beim Kreativ-Start über Stufe 6 setzen wie `?stufe=n`).

### 6.2 Zahlen nur in economy.js

Alles Neue kommt in `web/js/data/economy.js`, gelesen über `data/rules.js` (`rulesFromEconomy`), danach `node tools/zahlen.mjs --schreiben` und `docs/zahlen.md` committen:

| Abschnitt | Inhalt |
|---|---|
| `stufen` | Einträge 7 bis 9 für die Ausbaustufen eines Hafens (Ankünfte, Mix, Ziel, Ausbau mit Platz-ids aus `harbor.js`) |
| `stegprojekte`, `bauwerke`, `services` | neue Projekte mit `stufe` bzw. `abStufe` 7 bis 9 |
| `verbund` (neu) | `abschlussStufe`, `stufen` 7 bis 20 (Name, Ziel, Projekt, Kosten), `maxStandorte: 3`, `uebernahme` (Startstufe, Preise der Angebote), `ruhen` (Anteil 0,5 am Schnitt der letzten 5 Tage), `weitergabe`, `toern` |
| `profile` (neu) | je Hafenprofil: Faktoren für Ankunftsmix, Wünsche, Services, Gebäude der Stufe 12, Großes Fest der Stufe 13 |
| `fahrplaene` (neu) | Fähre, Offshore-Versorger: Abfahrten je Tag, Geld je Fahrt, Sturmregel |
| `kalender` (neu) | Großschiff-Kalender ab Stufe 15: Schiffsarten, Liegezeiten, Plätze |
| `endlos` | Saisonziele ab Stufe 10 über den ganzen Verbund |

Kein `Math.random` in Regeln. Alles Zufällige (Angebote, Törnkarten) kommt aus `seed`/`rng` mit Standort-id und Tag.

`tools/balance.mjs` bekommt `--bis 20` und spielt den ganzen Weg durch, damit Spielzeit und Leerlauf je Stufe gemessen werden.

### 6.3 Liegeplätze und Gelände bei wachsender Fläche

- **Liegeplätze:** Stufe 7 bis 9 kommen wie heute aus der Zeichnung (`skripte/konzeptbilder/hafen_von_oben.py`) nach `harbor.js` (`python3 skripte/liegeplaetze_export.py`). Bestehende Platz-ids bleiben, neue Stege bekommen neue Buchstaben (E und folgende). Positionen immer über `HAFEN` und `game.stege.platz(id)`, nie fest im Code.
- **Gelände:** Die Ausbauten graben sich wie ab Stufe 3 ins Land (`graben`, `wellenbrecher(stufe)` in `natur.js`). Sie dürfen den Bedarf der Stufen 1 bis 6 (`BEDARF`) **nicht** ändern, sonst sähen alte Spielstände mit ihrem Seed plötzlich anders aus. Was erst ab Stufe 7 nötig ist, kommt in eigene Bedarfsflächen, die nur ab dieser Stufe gelten.
- **Jeder Küstentyp muss jede Stufe schaffen:** `node tools/seeds-pruefen.mjs` und `tests/gelaendeform.test.mjs` prüfen zusätzlich Stufe 7 bis 9 in allen zehn Typen und beiden Revieren. Wo eine Lage nicht passt (Insel, enge Förde), nimmt der Typ eine Ausweichlage auf der anderen Hafenseite, die ebenfalls geprüft ist. Kein Spielstand darf beim Aufstieg ohne Platz dastehen.
- **Fahrwasser:** Fähre (etwa 5 m Tiefgang), großes Kreuzfahrtschiff und Offshore-Katamarane brauchen zusammenhängend tiefes Wasser bis zum Kartenrand. `node tools/fahrwasser-pruefen.cjs --gelaende 1-10` bekommt die neuen Tiefgänge.
- **Welt und Kamera:** Die Welt (`WELT`, etwa 1,6 mal 1,3 km Spielbereich) reicht für Stufe 7 bis 9; `spielRect()` wächst mit, `rig.maxWidth` bleibt bei höchstens 1000 m, damit das Handy schnell bleibt.
- **Neue Standorte** brauchen keine neue Geländetechnik: Jeder Standort hat eigenes `{ nr, seed }` und eigenes Stegbild. Ein Küstentyp 16 "Kanal" kommt erst mit dem Kanalhafen nach 1.0. Übernommen werden nur Küsten, die die Verkehrsabnahme (P90) bestehen.

### 6.4 Spielstand und Migration

- **Eine Speicherdatei je Verbund.** Der heutige Spielstand bleibt der Stand des gerade aktiven Hafens. Neu ist `state.modules.verbund`:

```js
modules.verbund = {
  stufe: 12,                 // Verbundstufe 1..20, die der Spieler sieht
  aktiv: 'heimat',           // id des Standorts, der gerade in 3D läuft
  standorte: [
    { id: 'heimat', name: 'Hafen am Haken', region: 'ostsee', gelaende: { nr: 9, seed: 4711 },
      stegbild: 3, ausbau: 9, profil: null },                       // aktiv: Stand liegt in state
    { id: 's2', name: 'Alter Fischerhafen', region: 'ostsee', gelaende: { nr: 4, seed: 812 },
      stegbild: 7, ausbau: 5, profil: 'tradition', ruht: { /* siehe unten */ } },
  ],                         // höchstens drei Einträge
}
```

- **Migration:** `SAVE_VERSION` 4 auf 5 in `web/js/save/storage.js` (Version 3 ist seit P21 das Logbuch, Version 4 seit P44 die Hafenflagge). `MIGRATIONS[4]` legt `modules.verbund` mit genau einem Standort an (dem bisherigen Hafen, `stufe` = `state.stage`). Test in `tests/speicherplaetze.test.mjs`: jeder Stand der Versionen 1 bis 4 lädt und spielt weiter wie vorher.
- **Ruhende Häfen** speichern keine einzelnen Boote und keine Tagesrechnung, nur die Kurzform `ruht`: gebaute Projekte, Bauwerke, Services, Dauerlieger, Ruf (bleibt stehen), Belegung je Klasse, Einnahmen der letzten fünf aktiven Tage. Ziel: höchstens 30 KB je Standort, der ganze Verbund unter 150 KB, damit acht Speicherplätze weiter in den Browserspeicher passen ([speichern.md](speichern.md)).
- **Speichern an der Nordsee** muss vor P73 in der Zeitraffer-Serie ohne Abweichung sein (Ursache mit PR 523 behoben, Nachweis in P90), weil der Verbund auf Speichern aufbaut.
- **Prüfung beim Laden** wie heute streng (`deserialize`, Audit C03): jeder Standort einzeln, Platz-ids gegen `harbor.js`, Zahlen begrenzt. Standortnamen werden nie per `innerHTML` gezeigt (Audit C05).
- **Eine Kasse:** `state.money` gehört dem Verbund. Beim Wechsel wandert das Geld mit.
- **Speicherplätze bleiben:** Ein Speicherplatz ist ein ganzer Verbund. Der Name im Verzeichnis ist der Name des Heimathafens, `info.stufe` die Verbundstufe.

### 6.5 Ruhende Häfen (statt Kurzrechnung, 14.12.2026)

- Nur der aktive Hafen läuft mit `sim.js` in Echtzeit und in 3D.
- **Verlassene Häfen ruhen:** Sie bringen an jedem Spieltag (nie bei geschlossenem Spiel) einen festen Ertrag, die Hälfte ihres Schnitts der letzten fünf aktiven Tage. Ihr Ruf bleibt stehen. Beim Zurückkommen wird belegt wie geplant (Belegungsplan, Dauerlieger, Boote aus dem Katalog nach Klasse mit `rng`).
- **Warum statt Kurzrechnung:** kein zweites Regelwerk, das mit dem ersten übereinstimmen muss, und kein Anreiz, Häfen absichtlich nicht zu besuchen, weil der aktive Hafen immer mehr bringt als der ruhende. Der frühere Abgleichstest Kurzrechnung gegen `sim.js` (10 %) entfällt; dafür prüft ein Test, dass der feste Ertrag nie über dem Schnitt des aktiven Spiels liegt.
- **Wechsel:** In der ersten Fassung wie der Wechsel der Speicherplätze: speichern, Seite neu laden. Ein Wechsel ohne Neuladen kommt erst, wenn die Messung (Abschnitt 6.6) zeigt, dass die alte Szene vollständig freigegeben wird.
- **Tagesabschluss** zeigt den festen Ertrag je ruhendem Hafen als eigene Zeile (Quelle `standort` in `sim.QUELLEN`, Tagesabschluss P15).

### 6.6 Leistung am iPhone

Messgrundlage wie in [landschaft.md](landschaft.md#leistung) (Qualität niedrig, Handy) und der Leistungstest des Kamera-Threads. Budget je Szene, gilt ab Stufe 7 als Abnahmebedingung:

| Größe | Grenze (Handy) |
|---|---|
| Bildzeit in der Startansicht | höchstens 10 % mehr als Stufe 6 am selben Gerät und Seed |
| Dreiecke in der Startansicht | etwa 80.000 |
| Gastplätze in einem Hafen | höchstens etwa 130 (heute 94) |
| Menschen gleichzeitig | so viele wie heute, nicht mehr |
| Andere Standorte | werden nie gezeichnet, nur ihr Vorschaubild |

Dafür nötig (Paket P68): Detailstufen für liegende Boote (nah volles Modell, mittel vereinfacht, fern ein Block mit Farbe), gleiche Modelle gesammelt zeichnen, liegende Boote schaukeln im Shader statt einzeln animiert, große Schiffe in der Ferne ohne Kleinteile. Jede Stufe ab 7 misst vor dem Merge auf Handy und PC und schreibt die Zahlen in ihren PR.

## 7. Bedienung bei sehr großen Häfen und vielen Standorten

| Problem | Lösung | Paket |
|---|---|---|
| Wo wartet ein Boot? | Zeiger am Bildrand zu wartenden Booten (wie P55 "Bed P3"), Tippen auf den Zeiger fährt die Kamera hin; ein zweites Tippen springt zum nächsten | P69 (baut auf P55) |
| Steg finden | Stegschilder antippen fährt hin; zweimal tippen zeigt den ganzen Steg mit freien Plätzen | P69 |
| Viele gleiche Entscheidungen | Belegungsplan je Steg (gebaut mit Stufe 7, ab 14.12.2026 geplant schon ab der Leitstelle in Stufe 4): die Leitstelle hält sich daran, der Spieler entscheidet Sonderfälle und den Plan | P70, P93 |
| Warum warten Boote vor der Einfahrt? | Hafensignal an der Molenspitze ab Stufe 5, Reede für große Schiffe, Geste "Vorrang" | P91 |
| Viele große Schiffe | Großschiff-Kalender ab Stufe 15, ab Stufe 19 für alle drei Häfen | P78, P81 |
| Viele Münzen | Kassenautomat und Hafenhorn (P26) decken das ab, im Verbund kassiert die Leitstelle | vorhanden, P26 |
| Zwischen Häfen wechseln | **Hafenkarten:** Im Hafenbüro und über einen Knopf in Daumenreichweite eine Reihe Postkarten, je Standort Vorschaubild, Name, Ausbaustufe, Ruf, heutige Einnahmen. Tippen wechselt. Kein Pop-up, wenn anderswo etwas passiert, nur ein ruhiger Punkt an der Karte. | P73 |
| Überblick über alles | Tagesabschluss mit Zeilen je Hafen, Saisonbilanz des Verbunds (P41); Ziele nur auf dem Zielbrett mit drei Plätzen | P15, P41, P92 |

Am Handy liegen alle neuen Knöpfe unten in Daumenreichweite, im Pixel-Stil mit Symbolen aus `ui/pixel-symbole.js` und Pixelify Sans, wie die ganze Oberfläche ([ui/oberflaeche.md](ui/oberflaeche.md)).

## 8. Zusammenspiel mit geplanten Paketen

| Paket | Wie es zum Ausbau passt |
|---|---|
| P16 Aufstieg und Endlosspiel | Regionsfeier bleibt bei Stufe 6. Danach erscheint das Projekt der Stufe 7 im Baumodus unter "Als Nächstes" (nur wenn gebaut). Saisonziele und Ränge laufen weiter; ab Stufe 10 zählen sie über den Verbund. Neue große Feier bei Stufe 20. |
| P18 Bauen in Bauabschnitten | Große Projekte ab Stufe 7 nutzen die Bauabschnitte (Baustelle sichtbar über mehrere Tage). |
| P20 Winter | Werft und Winterlager (Stufe 9) brauchen den Winter mit Inhalt; Stufe 9 startet erst nach P20. |
| P21 Logbuch, P22 Erfolge | Neue Schiffsarten und Standorte kommen ins Logbuch; Erfolge für Verbund-Meilensteine. |
| P24 Ereignisse, P38 Hafenfest, P39 Jugendtraining, P89 Nordsee-Hafenleben | Das Große Fest (Stufe 13) baut auf Regatta, Holzboot-Treffen, Hafenfest, Kutterkorso und dem Segelclub auf. |
| P26 Hafenhorn | Sammelkassieren für große Häfen. |
| P32 Flottillen | Törngäste fahren oft als Flottille. |
| P41 Statistik und Saisonbilanz | Bilanz je Standort und für den Verbund. |
| P44 Hafenname | Namen für jeden Standort, sicher angezeigt (C05). |
| P55 Sichtbarkeit | Zeiger am Rand ist Voraussetzung für P69. |
| P57 Nordsee | Bleibt wie geplant ein eigener Durchgang mit eigenem Spielstand. Liegt der zweite oder dritte Hafen an der Nordsee, nutzt er dieselben Tide-Regeln; dafür muss die Tide am Stand hängen (`state.region`), nicht am Gerät. |
| P58 Online (zuletzt) | Nur Hafenname und Bestenliste für den Wochenhafen (Spielidee 14.12.2026). Sicherheitsreview C08 gilt auch hier. |
| P59 Stege umbauen | Gilt auch für Stege ab Stufe 7. |
| P66 Bootswege, P90 Verkehrsabnahme, P91 Hafensignal | Fähre, Offshore-Versorger und Großschiffe fahren über die Fahrwasserkarte, kein Durchfahren von Land oder Stegen; vor jeder neuen Stufe die Verkehrsabnahme, Großschiffe warten am Hafensignal auf der Reede. |

## 9. Reihenfolge

Die Pakete stehen als **Welle 6** und **Welle 7** in der [Roadmap](roadmap.md#welle-6-ausbau-stufe-7-bis-20-nach-welle-4-und-p57). Stand 14.12.2026 nach [spielidee.md](spielidee.md) Abschnitt 11:

1. **Grundlage ohne sichtbare Änderung:** P67 (Stufe-6-Annahmen), P68 (Leistung), P69 (Bedienung), alle erledigt.
2. **Heimathafen wächst:** P70 Stufe 7 und P71 Stufe 8 erledigt, P72 Stufe 9 (PR 517) nach der Verkehrsabnahme P90.
3. **Vor Stufe 10 (Welle 7):** P90 Verkehrsabnahme nachmessen, danach P91 Hafensignal und Reede; parallel P92 Zielbrett; nach P72 P93 Belegungsplan ab Stufe 4 und Entweder-oder-Ausbauten (hält `economy.js`); P94 Meldungsbudget nach P92.
4. **Kapitel "Neue Häfen":** P73 Zweiter Hafen (Stufe 10, nach P72, P90, P91), P74 Hafenprofil und Törngäste (11), P75 Zweiter Hafen wächst (12), P76 Großes Fest (13), P77 Dritter Hafen (14).
5. **Kapitel "Große Schiffe":** P78 Offshore-Basis und Großschiff-Kalender (15), P79 Kreuzfahrt-Wechselhafen (16), P80 Marinestützpunkt und Großseglertreffen (17, 18), P81 Revierzentrale (19), P82 Hafenimperium und Endlosspiel im Verbund (20).
6. **Balancing** läuft in jedem Paket mit (`tools/balance.mjs --langzeit`, später `--bis 20`), Schlussabgleich in P82.

Leitregel: **Verkehr vor Inhalt.** Keine neue Stufe, solange auf einer angebotenen Küste Boote dauerhaft über Land oder durch Stege fahren. Online (P58) bleibt der letzte Schritt, der Kanalhafen kommt nach 1.0.

## 10. Entscheidungen dieses Plans (13.11.2026)

Jorven: "Nichts soll auf meine Entscheidungen warten." Deshalb hier festgelegt und begründet; Jorven kann jede davon ändern, dann wird dieses Dokument im selben PR angepasst. Am 14.12.2026 hat Jorven die [Spielidee](spielidee.md) freigegeben; die Zeilen mit "(14.12.)" sind danach geändert.

| Frage | Entscheidung | Warum |
|---|---|---|
| Ein Riesenhafen oder mehrere Häfen? | Heimathafen bis Ausbaustufe 9, danach mehrere Häfen im Verbund | iPhone-Leistung und Übersicht; echte Marinagruppen wachsen genauso |
| Zweite Karte für den Verbund? | Nein, Hafenkarten (Postkarten) statt Karte | Leitlinie "Eine Ansicht" |
| Andere Häfen live in 3D? | Nein; sie ruhen mit festem Ertrag statt Kurzrechnung (14.12.) | Leistung, Speicher, kein zweites Regelwerk |
| Geld je Hafen oder gemeinsam? | Eine Kasse | Leitlinie "nur zwei Zahlen" |
| Wie viele Standorte? | höchstens drei (14.12.; vorher sechs) | jeder Hafen wird ganz gespielt; Übersicht am Handy, Speicher |
| Neue Häfen von Stufe 1 an? | Nein, Übernahme alter Häfen ab Ausbaustufe 3 oder 4 | Kein zweites Mal die Anfangsphase, nah am echten Vorbild |
| Nordsee | P57 bleibt eigener Durchgang; der dritte Hafen (Stufe 14) liegt am anderen Meer als der zweite (14.12.) | Ostsee und Nordsee kommen beide sicher vor, ohne eigene Stufe |
| Kanal zwischen Ost- und Nordsee | nach 1.0, vielleicht (14.12.; vorher Stufe 19) | neuer Küstentyp und Schleusenverkehr aller Größen sind das höchste Risiko, solange der Verkehr nicht abgenommen ist |
| Was füllt Stufe 15 bis 19? | Kapitel "Große Schiffe" mit Großschiff-Kalender, Stufe 19 Revierzentrale (14.12.) | eine große Idee je Kapitel statt neun neuer Systeme |
| Laufende Kosten für Standorte | keine | Leitlinie "keine laufenden Kosten" |

## 11. Risiken

| Risiko | Gegenmaßnahme |
|---|---|
| Ruhende Häfen bringen mehr als das aktive Spiel | Test: fester Ertrag nie über dem Schnitt des aktiven Spiels (Abschnitt 6.5) |
| Verkehr hält größere Häfen nicht aus | Verkehrsabnahme vor jeder Stufe (P90), Hafensignal ab Stufe 5 (P91) |
| Ein Küstentyp hat keinen Platz für Stufe 7 bis 9 | Ausweichlage je Typ, Prüfung über `tools/seeds-pruefen.mjs` mit den neuen Stufen vor jedem Merge |
| Alte Spielstände sehen nach einem Update anders aus | Bedarf der Stufen 1 bis 6 bleibt unverändert; neuer Bedarf nur ab der neuen Stufe |
| Spielstand wird zu groß | Kurzform ohne Boote, Grenze im Test |
| Zu viele Entscheidungen auf einmal | eine neue Entscheidung je Stufe, Belegungsplan und Leitstelle nehmen Routine ab, Ziele nur auf dem Zielbrett (P92) |
| Doku verspricht, was nicht geht | Regel oben: erst erwähnen, wenn die Stufe spielbar ist |
