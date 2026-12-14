# Hafenmeister: Spielidee, überarbeitet

Stand: 14.12.2026, abgeglichen mit `main` bei `36de156` (PR 530) und dem offenen PR 517 (Stufe 9). Status: **Von Jorven freigegeben am 14.12.2026** ("Ja, hört sich gut an"), alle Empfehlungen aus Abschnitt 12 gelten damit als angenommen. Noch nicht umgesetzt. Die Pakete aus Abschnitt 11 laufen je als eigener Thread oder zusammen; jedes Feature muss dabei einzeln laufen, mit dem Bestehenden zusammen geprüft und in [plan.md](plan.md), [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md) und [roadmap.md](roadmap.md) eingearbeitet werden. Bis das geschehen ist, gilt bei Widerspruch dieses Dokument.

Auftrag (Jorven, 14.12.2026): "Überarbeite die Spielidee nochmal." Gelesen als: das Konzept mit dem heutigen Spielstand vergleichen und eine geschärfte Spielidee vorschlagen. Der Rahmen bleibt Jorvens Vision vom 11.11.2026 (Abschnitt 10). Wo dieses Dokument vom bisherigen Plan abweicht, steht die Begründung dabei.

Grundlage: [plan.md](plan.md), [roadmap.md](roadmap.md), [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md), [arbeitsplan.md](arbeitsplan.md), [balancing.md](balancing.md), [zusammenspiel.md](zusammenspiel.md), [abnahme.md](abnahme.md), die Zeitraffer-Abnahme `b56c868` vom 30.11.2026 (40 Läufe bis Stufe 8, Bericht `zeitraffer/2026-11-30-b56c868/abnahme.md` im Projektordner) und der Code unter `web/js/`.

---

## 0. Kurzfassung: die acht wichtigsten Änderungen

1. **Ein Satz als Maßstab:** "Du liest jedes Boot, gibst ihm den richtigen Platz und lässt deinen Hafen wachsen, bis die großen Schiffe kommen." Jedes Feature muss einem der drei Teile dienen: Einweisen, Ausbauen, Hafenleben.
2. **Je größer der Hafen, desto größer die Entscheidung.** Heute nimmt die Leitstelle ab Stufe 4 die Kernentscheidung (welches Boot an welchen Platz) fast ganz ab, und das Spiel wird zum reinen Bauspiel. Neu: Die Entscheidung wandert mit dem Hafen nach oben, vom einzelnen Boot über den Steg zum Großschiff-Kalender (Abschnitt 3).
3. **Verkehr ist Spielinhalt, nicht nur Technik.** Ab Stufe 5 regelt ein **Hafensignal** an der Mole (wie die Lichtsignale echter Häfen) Ein- und Auslaufen, große Schiffe warten auf der Reede. Das löst die Pulks durch eine Regel statt durch immer neue Ausweichtricks und ist nah am echten Hafenleben (Abschnitt 7).
4. **Verkehrsabnahme als Tor:** Feste Grenzen für Pulks, Boote über Land und durch Stege, gemessen vor jeder neuen Stufe. Heute fiele die Mehrheit der Läufe noch durch, darum sind sie das Ziel für das Hafensignal; sofort gilt nur: Eine Küste, auf der Boote dauerhaft über Land oder durch Stege fahren, wird bis zur Reparatur nicht mehr für neue Spiele angeboten (Abschnitt 7).
5. **Ein Zielbrett statt sechs Zielsysteme.** Stufenziel, Tagesziel, Wochenziel, Fotoauftrag, Saisonziele und Ereignisziele laufen heute nebeneinander. Neu: ein Brett mit drei festen Plätzen (Abschnitt 5).
6. **Geld bekommt nach dem Regionsabschluss wieder Gewicht:** jede Stufe ab 7 bringt Entweder-oder-Ausbauten statt "alles kaufen", damit Geld eine Wahl bleibt und kein Zähler (Abschnitt 4).
7. **Stufe 10 bis 20 neu geordnet:** höchstens drei Häfen statt sechs, jeder Hafen wird ganz in 3D gespielt, verlassene Häfen ruhen und bringen einen festen Ertrag statt einer Kurzrechnung, der Kanalhafen wandert nach 1.0. Stufe 15 bis 19 werden das Großschiff-Kapitel (Abschnitt 8).
8. **Weniger, dafür fertig:** einige Extras ruhen (keine Weiterarbeit, nicht gelöscht), die Pixel-Fassung bleibt Spielerei, neue Meldungen nur, wenn eine alte geht (Abschnitt 6).

---

## 1. Die Idee in einem Satz und drei Säulen

> **Du liest jedes Boot, gibst ihm den richtigen Platz und lässt deinen Hafen wachsen, bis die großen Schiffe kommen.**

| Säule | Was der Spieler tut | Was er davon hat | Heute im Spiel |
|---|---|---|---|
| **Einweisen** | Boot ansehen (Länge, Breite, Tiefgang, Wünsche), Platz wählen, Leine ziehen | Liegegeld, Ruf, das gute Gefühl, wenn das Boot sauber in die Box gleitet | stark in Stufe 1 bis 3, wird ab Stufe 4 durch die Leitstelle dünn |
| **Ausbauen** | Stege, Versorgung, Services, Stufenprojekte wählen und bauen | sichtbares Wachstum vom Badesteg zum Seehafen | stark bis Stufe 6, danach Leerlauf (Abschnitt 2) |
| **Hafenleben** | zusehen, Fernglas, Fotomodus, Logbuch füllen, Ereignisse vorbereiten | Ruhe, Staunen, Sammeln | sehr breit, teils zu viele Meldungen |

**Regel:** Ein neues Feature muss eine der drei Säulen stärker machen. Ein Feature, das nur "noch etwas" ist, kommt nicht ins Spiel. Das ist Jorvens Qualitätsregel "lieber weniger, aber jedes funktioniert" ([abnahme.md](abnahme.md)) als Entwurfsregel.

---

## 2. Befund: Was trägt, was nicht

### 2.1 Was gut ist und bleibt

- **Die kleine Entscheidung** aus [plan.md](plan.md) Abschnitt 3: "Gebe ich den Stirnplatz jetzt der Motoryacht oder halte ich ihn frei?" Passregel, Wünsche, Geduldsring, goldene Wunschplätze und die Schleppleine machen das Einweisen zu einem echten, kurzen Rätsel.
- **Kurzer Einstieg:** erstes Boot nach wenigen Sekunden, Hinweiskreise statt Text.
- **Sichtbares Wachstum:** Häuser, Dorf und Stege wachsen je Stufe mit ([wachstum.md](wachstum.md)).
- **Cozy ohne Scheitern:** kein Bankrott, keine laufenden Kosten, kein Personal.
- **Zwei Meere** mit eigenem Charakter (Nordsee mit Tide, Schleuse, eigenen Festen, P57 und P89).
- **Ostsee-Länge:** rund 99 bis 113 Spieltage, 8 bis 9,5 Stunden bei 1x, mit fast jedem Tag etwas zu kaufen ([balancing.md](balancing.md)).

### 2.2 Was heute nicht trägt

| Befund | Beleg | Folge für die Spielidee |
|---|---|---|
| **Die Kernentscheidung verschwindet mit dem Wachstum.** Ab Hafenleitstelle (Stufe 4) weist die Automatik alle Standardfälle zu, nur Sonderfälle bleiben beim Spieler. | [plan.md](plan.md) Abschnitt 3 "Automatik"; Belegungsplan erst ab Stufe 7 ([hafenstadt.md](hafenstadt.md)) | Der Plan verspricht, dass die Kernentscheidung bis zum Schluss bleibt; sie schrumpft aber auf Sonderfälle. Nicht gemessen; Vorschlag: zählen, wie viele Zuweisungen der Spieler ab Stufe 4 noch selbst macht. Abschnitt 3 setzt größere Entscheidungen daneben. |
| **Geld verliert nach dem Regionsabschluss seine Bedeutung.** Stufe 7: der Bot kauft nur an 3 bis 5 von 17 bis 20 Tagen, rund vier Fünftel Leerlauf. Vor dem Geldrahmen lagen nach vier Saisons 1,5 Mio. € in der Kasse. | [balancing.md](balancing.md) Abschnitt "Geldrahmen ab Stufe 7", [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md) Abschnitt 3 | Abschnitt 4: Entweder-oder-Ausbauten statt "alles kaufen". |
| **Viele Zielsysteme gleichzeitig.** Stufenziel, Tagesziel (drei Karten), Wochenziel, Fotoauftrag, Saisonziele im Endlosspiel, Ereignis-Vorbereitung, dazu 38 Erfolge. | `features/tagesziele.js`, `features/fotoauftraege.js`, `features/aufstieg.js`, `features/erfolge.js` | Der Spieler weiß nicht mehr, was gerade wichtig ist. Abschnitt 5. |
| **Der Meldeplatz ist fast immer belegt.** Bei 3x rund 92 % Belegung, auch nach der Prüfwelle "Zu viel" (PR 520). | Messung mit `tools/pruefwelle/ueberladung.cjs` in der Prüfwelle "Zu viel" (PR 493 in 518, PR 520) | Regel "eine neue Meldung nur, wenn eine alte geht" (Abschnitt 6). |
| **Verkehr unter Last.** Abnahme `b56c868`, Fundzahlen Stufe 1-4 / 5-6 / 7-8: Boote hängen in Pulks bis 70 (Ostsee Handy Küste 10, Stufe 5-6), 39 (Küste 4), 34 (PC Küste 13), 33 (Nordsee PC Küste 10), aber auch schon in Stufe 1-4 (Ostsee Handy Küste 14: 16 hängt, Nordsee PC Küste 9: 54 fest); über Land Küste 9 am PC 7 / 16 / 23 und Küste 1 in Stufe 1-4 mit 11 (Handy) und 13 (PC); an der Nordsee Boote durch Stege in fast jeder Stufengruppe (0 bis 10 je Gruppe). | Bericht `zeitraffer/2026-11-30-b56c868/abnahme.md` | Boote sind das Herz des Spiels. Wer sie hängen oder über Land fahren sieht, glaubt dem Hafen nicht mehr. Abschnitt 7. |
| **Speichern an der Nordsee wich ab:** 4 bis 9 von 16 oder 17 Prüfungen je Nordsee-Lauf, an der Ostsee 0. Ursache (Ereignis des Tages) mit PR 523 behoben, im Zeitraffer noch nicht nachgemessen. | gleicher Bericht, Spalte "Speichern abw."; PR 523 | Muss vor Stufe 10 nachweislich 0 sein, weil der Hafenverbund auf Speichern aufbaut. |
| **Der Plan für Stufe 10 bis 20 ist das teuerste und riskanteste Stück:** bis zu sechs Standorte, Kurzrechnung mit 10-%-Abgleich, Gästeweitergabe zwischen Kurzrechnungen, neuer Küstentyp 16 für den Kanal, neun neue Spielsysteme in elf Stufen. | [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md) Abschnitt 3 und 6.5 | Die anderen Häfen wären unsichtbare Rechnungen, kein Spiel. Abschnitt 8 vereinfacht. |

---

## 3. Die Kernschleife, geschärft

### 3.1 Drei Zeitebenen

| Ebene | Dauer | Schleife | Die Entscheidung |
|---|---|---|---|
| **Moment** | Sekunden | Boot kommt, Platz wählen, Leine, Münze | Welcher Platz für dieses Boot? |
| **Tag** | 5 Minuten | Morgens Funk und Tagesziel, mittags Kurzhalter, nachmittags Übernachter, abends Bilanz | Was halte ich frei, worauf bereite ich mich vor? |
| **Saison** | 16 Spieltage plus Winter | Ausbauen, Ereignisse, Winterarbeiten, Stufenziel | Was baue ich, welchen Weg nimmt mein Hafen? |

Das bleibt wie heute. Neu ist, dass jede Ebene in jeder Stufe eine echte Entscheidung hat.

### 3.2 Je größer der Hafen, desto größer die Entscheidung

Statt die Kernentscheidung mit der Automatik abzuschalten, wandert sie nach oben. Die Automatik nimmt dem Spieler die Kleinarbeit ab, nie die Entscheidung.

| Stufen | Der Spieler entscheidet über | Die Automatik übernimmt | Schon im Spiel | Neu |
|---|---|---|---|---|
| 1 bis 3 | **jedes Boot** | nichts (Selbst-Einfahren nach 8 s) | ja | - |
| 4 bis 6 | **Sonderfälle und Stege:** Mehrrumpf, Großyacht, letzter passender Platz; Päckchen, Funk-Anmeldungen; ab Stufe 5 Vorrang am Hafensignal (Abschnitt 7) | Standardboote | ja | Belegungsplan schon ab Leitstelle in Stufe 4 statt erst ab Stufe 7 (die Regeln gibt es seit P70, nur die Freischaltung wandert); Hafensignal ab Stufe 5 |
| 7 bis 9 | **den Hafenplan:** Belegungsplan je Steg, Fahrplan der Fähre gegen Gästeverkehr, Werftplätze im Winter | Boote nach dem Plan | teilweise (Belegungsplan, Fähre, Werft in PR 517) | Belegungsplan wird zur Hauptsache der Stufe: ein guter Plan gibt sichtbar Ruf, ein schlechter erzeugt Wartende |
| 10 bis 14 | **die Häfen:** welcher Hafen, welches Profil, welche Gäste gehen wohin (Törngäste) | der ruhende Hafen | nein | Abschnitt 8 |
| 15 bis 20 | **die großen Schiffe:** Großschiff-Kalender, welches Schiff wann an welche Pier, ab Stufe 19 für alle Häfen zugleich | alles darunter | nein | Abschnitt 7 und 8 |

**Warum:** Jorvens Vision sagt "Tycoon, aber besser". Ein guter Tycoon gibt mit dem Wachstum größere Hebel, nicht weniger. Wer in Stufe 17 einen Kreuzfahrer, einen Marinebesuch und den Großseglertreffpunkt in dieselbe Woche legen muss, hat die gleiche schöne Frage wie in Stufe 1 ("Wer bekommt den Platz?"), nur in groß.

### 3.3 Einweisen bleibt spürbar, auch spät

- Von Hand eingewiesene Boote geben heute einen Viertelanker mehr. Das bleibt; neu wäre ein kleines Zeichen, wenn die Leitstelle einen Gast schlechter platziert hat, als der Spieler es getan hätte (zum Beispiel Wunsch nicht erfüllt, obwohl ein passender Platz frei war). So lohnt sich Hinsehen, ohne Pflicht zu sein.
- Großschiffe werden nie automatisch zugewiesen. Ihr Einlaufen ist immer ein Moment mit Horn und Kamerafahrt (P47 gibt es schon).

---

## 4. Was den Reiz über lange Zeit trägt

| Träger | Heute | Vorschlag |
|---|---|---|
| **Sichtbares Wachstum** | bis Stufe 9 im Heimathafen | Jede Stufe endet mit dem Erstanlauf ihres Leitschiffs (Stufe 3 erste Yacht von See, 5 erster Traditionssegler, 6 erstes Großschiff, Kreuzfahrer oder Marine je nach Wahl am Großschiffplatz, 8 Fähre, 9 Schiff im Lift, ab 15 die großen Schiffe). Diese Momente gibt es teilweise schon, sie werden zur festen Regel jeder Stufe. |
| **Entscheidungen beim Bauen** | drei Wahlplätze mit Entweder-oder (P23), sonst wird am Ende alles gekauft | **Ab Stufe 7 hat jede Stufe mindestens eine Entweder-oder-Wahl**, die man erst im nächsten Winter ändern kann (Umbau kostet die Hälfte). Beispiele: Stufe 7 ein Wahlplatz an der Promenade (heute ist die Markthalle nur der Ausbau der Ladenzeile; neu etwa Markthalle oder Hafenbad), Stufe 8 Fähranleger für Inselfähre oder Ausflugsschiffe, Stufe 9 Schiffslift für Großyachten oder Traditionssegler. So bleibt Geld nach dem Regionsabschluss eine Wahl. |
| **Sammeln** | Logbuch mit fast 90 Modellen, 38 Erfolge | bleibt; seltene Modelle häufiger ab Ruf 4,5 (offen aus [arbeitsplan.md](arbeitsplan.md) 2a) |
| **Zwei Meere** | Ostsee, danach Nordsee als zweiter Durchgang | bleibt; ab Stufe 10 auch als Standort im Verbund (Abschnitt 8) |
| **Ereignisse mit Vorbereitung** | zwölf Ereignisse, Nordsee mit eigenen | bleibt; je Profil ein eigenes Großereignis (Abschnitt 8) |
| **Endlosspiel** | Saisonziele ab Regionsabschluss | bleibt, zieht in das Zielbrett (Abschnitt 5) |

---

## 5. Ein Zielbrett

Das Ziel-Schild links wird zum einzigen Ort für Ziele. Drei feste Plätze, nie mehr:

| Platz | Inhalt | Ersetzt |
|---|---|---|
| **1. Hafenziel** | das Ziel der nächsten Stufe, im Endlosspiel die Saisonziele | Stufenziel, Abschlussziel, Saisonziele (wie heute, nur fester Platz) |
| **2. Heute** | ein Tagesziel aus drei Karten, wie heute | Tagesziel; das Wochenziel wird ein Stern auf diesem Platz (fünf erfüllte Tagesziele in einer Woche) statt eines eigenen Ziels |
| **3. Auftrag** | höchstens ein besonderer Auftrag zur Zeit: Fotoauftrag, Ereignis vorbereiten, seltener Besucher | Fotoaufträge, Ereignis-Vorbereitung, Besucher-Hinweise |

Erfolge bleiben im Logbuch und als Dinge im Hafen, aber ohne eigenes Ziel-Schild. Herausforderungen, Wochenhafen und Kreativmodus bleiben eigene Spielarten im Menü "Neues Spiel"; sie stören das normale Spiel nicht.

**Warum:** Wer gleichzeitig ein Stufenziel, drei Tageskarten, ein Wochenziel, einen Fotoauftrag und eine Sturmwarnung hat, spielt ein Verwaltungsspiel. [plan.md](plan.md) verspricht "ohne Verwaltungskram". Drei Plätze sind auf dem Handy auch auf einen Blick lesbar.

---

## 6. Zu viel: zusammenlegen oder ruhen lassen

"Ruhen" heißt: bleibt im Spiel, wie es ist, wird nicht weiter ausgebaut und bekommt keine neuen Meldungen. Gelöscht wird nichts. Jorvens Entscheidung vom 12.11.2026 lautet "Jedes Feature wird komplett ausgebaut" ([roadmap.md](roadmap.md) Abschnitt 11); Ruhenlassen weicht davon ab und steht darum als Frage in Abschnitt 12.

| Was | Vorschlag | Begründung |
|---|---|---|
| Wochenziel als eigenes Ziel | in Platz 2 des Zielbretts aufgehen lassen | Abschnitt 5 |
| Meldungen | **Budget:** je Spieltag bei 1x höchstens so viele Meldungen wie heute; eine neue Art nur, wenn eine alte dafür zusammengelegt wird | Belegung 92 % bei 3x |
| Pixel-Fassung (`pixel/`) | bleibt als Spielerei, keine Weiterarbeit (beantwortet offene Frage 9 als Vorschlag) | doppelte Pflege für ein zweites Spiel; die Pixel-Oberfläche im Hauptspiel trägt den Stil schon |
| Dauerlieger-, Stammgast-, Gästepost-Hinweise | zu einer Abendzeile im Tagesabschluss zusammenlegen | gleiche Art Nachricht, drei Wege |
| Neue Gästewünsche | keine weiteren; mit Stufe 9 (PR 517, Wunsch Werftblick) ist die letzte freie Signalflagge vergeben | fünf Grundwünsche plus Angebotswünsche reichen, mehr wird nicht mehr gelesen |
| Online (P58) | bleibt zuletzt, nur Hafenname und Bestenliste für den Wochenhafen | kleinster Teil, der echten Mehrwert bringt |

---

## 7. Verkehr als Teil der Spielidee

Bisher wird der Verkehr technisch geflickt: Ausweichen, Bahnen, Engstellenregeln, Abfahrtsgrenze. Das hat viel gebracht (P66, P88), aber die Abnahme zeigt in Stufe 5 bis 8 weiter Pulks. Vorschlag: Der Verkehr bekommt eine sichtbare Spielregel, wie im echten Hafen.

### 7.1 Hafensignal und Reede (neu, ab Stufe 5)

- **Vorbild:** Größere Häfen regeln Ein- und Auslaufen mit Lichtsignalen an der Einfahrt (drei Lichter übereinander: rot heißt "nicht einlaufen", grün "frei"), große Schiffe warten auf der Reede, bis die Einfahrt frei ist.
- **Im Spiel:** An der Molenspitze steht ab Stufe 5 ein Signalmast. Er schaltet selbst: Solange Boote auslaufen oder ein Großschiff in der Einfahrt ist, steht er auf Rot, ankommende Boote warten an den Wartebojen oder auf der Reede. Das Signal macht sichtbar, warum Boote warten, statt sie im Pulk zu verkeilen.
- **Die Entscheidung:** Der Spieler kann einem Boot Vorrang geben (Boot antippen, "Vorrang"), zum Beispiel dem Kreuzfahrer, der um 10 Uhr an der Pier sein soll. Mehr nicht; die Ampel schaltet sonst selbst.
- **Regel für die Technik:** In der Einfahrt ist zu jeder Zeit nur eine Richtung frei (bei schmalen Einfahrten) oder je Bahn ein Boot nach dem anderen. Das ersetzt keine Ausweichregeln, begrenzt aber, wie viele Boote überhaupt gleichzeitig in der Engstelle sein können. Pulks entstehen so gar nicht erst.
- **Cozy:** Das Signal bestraft nicht. Warten an der Reede kostet keine Geduld, solange das Signal rot zeigt.

### 7.2 Verkehrsabnahme als Tor

Vor jedem Merge einer neuen Stufe läuft die Zeitraffer-Serie auf GitHub (`zeitraffer.yml`). Grenzen je Lauf und Stufengruppe:

| Wert | Grenze |
|---|---|
| hängt | höchstens 5 |
| fest | höchstens 5 |
| über Land | 0 dauerhaft, höchstens 2 kurz |
| durch Steg | 0 dauerhaft, höchstens 2 kurz |
| Speichern abweichend | 0 |

Ehrlich gesagt: Mit diesen Grenzen fiele nach `b56c868` die Mehrheit der Läufe durch (hängt und fest über 5 an vielen Küsten, durch Steg in fast jedem Nordsee-Lauf). Die Grenzen sind darum das Ziel, das das Hafensignal (7.1) erreichen soll, nicht ein sofortiger Stopp. Sofort gilt nur: Eine Küste, auf der Boote **dauerhaft** über Land oder durch Stege fahren und die das nach zwei Reparaturversuchen weiter tut, wird für neue Spiele vorübergehend nicht angeboten (bestehende Spielstände laufen weiter). Kandidaten nach `b56c868`: Küste 9 am PC (über Land) und Küste 1 in Stufe 1-4; erst nachmessen, dann entscheiden.

**Warum:** Jorvens Vision sagt "schöne Schiffsanimationen" und "nah am echten Hafenleben". Ein Boot, das über Land fährt, zerstört beides in einer Sekunde. Lieber eine Küste weniger anbieten als eine, auf der das passiert.

---

## 8. Stufe 10 bis 20, neu geordnet

### 8.1 Was sich am Verbund ändert

| Bisher ([ausbau-stufe-7-20.md](ausbau-stufe-7-20.md)) | Neu | Begründung |
|---|---|---|
| bis zu sechs Standorte | **höchstens drei Häfen:** Heimathafen, zweiter Hafen (Stufe 10), dritter Hafen am anderen Meer (Stufe 14) | Jeder Hafen wird ganz gespielt und gebaut. Drei sind auf dem Handy überschaubar, im Speicher klein und genug für "Imperium". |
| andere Standorte rechnen jede Nacht eine Kurzrechnung, Abgleich mit `sim.js` auf 10 % | **verlassene Häfen ruhen:** Sie bringen an jedem Spieltag (nie bei geschlossenem Spiel) einen festen Ertrag (Hälfte ihres Schnitts der letzten fünf Tage), ihr Ruf bleibt stehen. Beim Zurückkommen wird belegt wie geplant. | Kein zweites Regelwerk, das mit dem ersten übereinstimmen muss. Kein Anreiz, Häfen absichtlich nicht zu besuchen, weil der aktive Hafen immer mehr bringt als der ruhende. |
| Gästeweitergabe zwischen Kurzrechnungen | **Törngäste** reichen: Ein Gast kommt mit einer Törnkarte ("war im Hafen am Haken, will weiter zum Fischerhafen"); passen beide Häfen zu seinen Wünschen, gibt es einen Bonus. Volle Häfen schicken Abgewiesene ohne Rufabzug in den Schwesterhafen. | gleiches Gefühl, viel weniger Technik |
| eigener Nordseehafen in Stufe 14 | der dritte Hafen liegt am **anderen Meer** als der zweite | Ostsee und Nordsee kommen beide sicher vor, ohne eigene Stufe |
| Kanalhafen in Stufe 19 mit neuem Küstentyp 16 | **nach 1.0 (vielleicht)** | neuer Küstentyp, Schleusenverkehr aller Größen und neue Wege, während der heutige Verkehr noch nicht abgenommen ist; höchstes Risiko im ganzen Plan |
| je Stufe ein neues System (neun neue Systeme) | **zwei Kapitel mit je einer großen Idee**: Kapitel "Neue Häfen" (Stufe 10 bis 14) und Kapitel "Große Schiffe" (15 bis 19) | jede Stufe bringt eine neue Entscheidung, aber innerhalb eines Kapitels dieselbe Art Entscheidung |

### 8.2 Die neue Stufentabelle

Kosten und Ziele bleiben Richtwerte nach dem Geldrahmen (Projekt rund 10 Tage Einnahmen der Vorstufe); gültig wird nur, was in `economy.js` steht und mit `node tools/balance.mjs --langzeit` gemessen ist.

| Stufe | Name | Kapitel | Was dazukommt | Die eine neue Entscheidung |
|---|---|---|---|---|
| 1 bis 6 | Bootssteg bis Seehafen | Ostsee | wie heute | jedes Boot, dann Sonderfälle |
| 7 | Hafenstadt | Heimathafen wächst | Steg E, Läden, Belegungsplan (gebaut, P70) | Hafenplan je Steg; neu: Läden oder Markthalle |
| 8 | Fährhafen | Heimathafen wächst | Inselfähre nach Fahrplan (gebaut, P71) | Fähre gegen Gästeverkehr in der Einfahrt (Hafensignal) |
| 9 | Werfthafen | Heimathafen wächst | Werft mit Schiffslift (PR 517) | welche Schiffe im Winter in die Werft |
| 10 | Zweiter Hafen | Neue Häfen | Übernahme aus drei Postkarten (Küste, Meer, Startstufe 3 oder 4); Hafenkarten zum Wechseln | welcher Hafen |
| 11 | Hafenprofil | Neue Häfen | Profil für den zweiten Hafen: Yacht-, Traditions-, Fischerei- oder Familienhafen; Törngäste | welches Profil (im Winter einmal änderbar) |
| 12 | Zweiter Hafen wächst | Neue Häfen | Ausbaustufe 5 mit dem Gebäude des Profils (Regattazentrum, Museumskai, Fischmarkt, Strandbad) | wie das Profil den Hafen formt |
| 13 | Großes Fest | Neue Häfen | Großereignis des Profils einmal je Saison: Regattawoche, Holzbootwoche, Kutterkorso oder Hafenfest, aus den heutigen Ereignissen (P24, P38, P89) gebaut | Plätze freihalten, Gäste lenken |
| 14 | Dritter Hafen | Neue Häfen | Übernahme am anderen Meer (Nordsee mit Tide oder Ostsee), eigenes Profil | welcher Hafen, welches Profil |
| 15 | Offshore-Basis | Große Schiffe | Crew-Transfer-Katamarane morgens hinaus, abends zurück; **Großschiff-Kalender** startet | Pierzeiten verteilen |
| 16 | Kreuzfahrt-Wechselhafen | Große Schiffe | zweite Kreuzfahrtpier, Schiff bleibt bis abends, Gäste reisen an | Kreuzfahrer gegen Offshore an der Pier |
| 17 | Marinestützpunkt | Große Schiffe | Flottenbesuche, Segelschulschiffe, Tag der offenen Tür | Besuche in ruhige Tage legen |
| 18 | Großseglertreffen | Große Schiffe | jährliche Einlaufparade unter Segeln über alle drei Häfen, Feuerwerk | Großsegler auf die Häfen verteilen |
| 19 | Revierzentrale | Große Schiffe | ein Kalender und ein Hafensignal für alle drei Häfen; Lotsenboot und Schlepper begleiten Großschiffe (Modelle aus dem alten Kanalplan) | die ganze Woche aller Häfen planen |
| 20 | Hafenimperium | Abschluss | Abschlussfeier mit Kamerafahrt durch alle drei Häfen, danach Endlosspiel über den Verbund | - |

**Spielzeit:** wie geplant 10 bis 20 Spieltage je Stufe; mit drei statt sechs Häfen eher am unteren Ende, weil keine Stufe mehr nur aus Warten auf Geld besteht.

### 8.3 Technik, die sich dadurch vereinfacht

- `modules.verbund` mit Migration bleibt wie geplant, braucht aber `SAVE_VERSION` 5 (Version 4 ist seit der Hafenflagge vergeben, `web/js/save/storage.js`; ausbau-stufe-7-20.md und roadmap.md nennen noch 4), aber `standorte` hat höchstens drei Einträge und ruhende Häfen speichern ihre Kurzform ohne Tagesrechnung.
- Der Abgleichstest Kurzrechnung gegen `sim.js` entfällt; dafür ein Test, dass der feste Ertrag nie über dem Schnitt des aktiven Spiels liegt.
- Kein Küstentyp 16.
- Der Großschiff-Kalender baut auf den heutigen festen Plätzen (`pier`, `marine`, `gast: false`) und `game.boatAnim.hindernis` auf; das Hafensignal auf den Bahnen und der Abfahrtsgrenze aus P66, P88 und PR 461.

---

## 9. Leitregeln für alle weitere Arbeit

1. **Verkehr vor Inhalt.** Keine neue Stufe, solange auf einer angebotenen Küste Boote dauerhaft über Land oder durch Stege fahren; die übrigen Grenzen aus 7.2 sollen mit dem Hafensignal erreicht werden.
2. **Eine Stufe, eine neue Entscheidung.** Was dazukommt (Schiffe, Gebäude), dient dieser einen Entscheidung. Braucht eine Stufe zwei neue Entscheidungen, sind es zwei Stufen oder eine zu viel.
3. **Je größer der Hafen, desto größer die Entscheidung.** Automatik nimmt Kleinarbeit, nie die Wahl.
4. **Drei Zielplätze, nicht mehr.**
5. **Meldungsbudget.** Neue Meldung nur gegen eine alte.
6. **Jedes Feature kommt im normalen Spiel vor.** Was in einer Saison ohne Testadresse nie auftaucht, wird häufiger gemacht oder ruht ([arbeitsplan.md](arbeitsplan.md) 3a).
7. **Nah am echten Hafen.** Jede neue Sache hat ein echtes Vorbild (Tabelle in [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md) Abschnitt 4 gilt weiter, ohne Kanal).

---

## 10. Was sich an Jorvens Vision nicht ändert

- 3D, cozy Tycoon "aber besser", keine Story, keine Charaktere, kurzer Einstieg.
- Tiefe und Inhalt für lange Zeit, Ton und Musik.
- Vom Badesteg zur riesigen Marina mit Kreuzfahrtschiffen, Traditionsseglern, Kriegsschiffen und Seenotrettern; Seenotretter und Marine bekommen mit Stufe 17 und dem Kalender mehr Gewicht.
- Nur Ostsee und Nordsee.
- Überraschend gute Steuerung; die Schleppleine und die Gesten bleiben, "Vorrang" am Hafensignal kommt als einfache Geste dazu.
- Fertig heißt spielbar.
- Ausbau bis Stufe 20 (Jorven, 13.11.2026); geändert wird nur, was in den Stufen 10 bis 20 passiert.

---

## 11. Reihenfolge nach Jorvens Freigabe

| Nr | Paket | Inhalt | Hängt ab von |
|---|---|---|---|
| 1 | Verkehrsabnahme nachmessen | Zeitraffer-Serie auf aktuellem `main` (nach PR 523), Grenzen aus 7.2 einziehen, Liste der Küsten über der Grenze | - |
| 2 | Hafensignal und Reede | Abschnitt 7.1, ab Stufe 5 | 1 |
| 3 | Zielbrett | Abschnitt 5 | - (parallel zu 2) |
| 4 | Stufe 9 mergen | PR 517 nach Abnahme | 1 |
| 5 | Belegungsplan ab Stufe 4, Entweder-oder in Stufe 7 bis 9 | Abschnitte 3.2 und 4 | 4 (`economy.js`) |
| 6 | Plan übernehmen | [plan.md](plan.md), [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md), [roadmap.md](roadmap.md) Welle 6 (P73 bis P82 neu zuschneiden) | Jorvens Ja |
| 7 | Stufe 10 Zweiter Hafen | Abschnitt 8 | 1, 2, 6 |

Freigegeben am 14.12.2026: Alle Pakete dürfen starten, in der Reihenfolge der Spalte "Hängt ab von". Jedes Feature wird einzeln fertig und spielbar gemacht (Fertig heißt spielbar) und mit den bestehenden zusammen geprüft.

---

## 12. Fragen an Jorven, mit Empfehlung

| Frage | Empfehlung | Wenn nein |
|---|---|---|
| Hafensignal mit Reede ab Stufe 5 als Spielregel? | ja | Verkehr wird weiter nur technisch geflickt |
| Ein Zielbrett mit drei Plätzen (Wochenziel geht in Tagesziel auf)? | ja | alle Zielsysteme bleiben nebeneinander |
| Stufe 10 bis 20 mit höchstens drei Häfen, ruhende Häfen mit festem Ertrag? | ja | alter Plan mit sechs Standorten und Kurzrechnung |
| Kanalhafen nach 1.0? | ja | Stufe 19 Kanalhafen bleibt, mit Küstentyp 16 |
| Küsten, die die Verkehrsabnahme nicht schaffen, vorübergehend nicht für neue Spiele anbieten? | ja | alle 15 Küsten bleiben, auch mit sichtbaren Fehlern |
| Pixel-Fassung als Spielerei ohne Weiterarbeit? | ja | Frage 9 bleibt offen |
| Extras "ruhen" lassen (Abschnitt 6), obwohl am 12.11. "jedes Feature wird komplett ausgebaut" galt? | ja, nur für die Liste in Abschnitt 6 | alle Features werden weiter ausgebaut |
