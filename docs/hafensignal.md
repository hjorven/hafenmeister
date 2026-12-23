# Hafensignal mit Reede (P91, überarbeitet in W2-08)

Ab Stufe 5 regelt ein Lichtsignal an der Westmole, wer durch die Hafeneinfahrt einläuft, wie in echten größeren Häfen. Ziel: Die Pulks vor der Einfahrt ab Stufe 5 entstehen gar nicht erst. Begründung in [spielidee.md](spielidee.md) Abschnitt 7.1.

## Was man sieht

- Auf der Westmole, kurz vor dem grünen Molenfeuer, steht ein Signalmast mit drei Lichtern übereinander. Rot heißt "nicht einlaufen", Grün heißt "frei". Die Lichter leuchten zur See und in den Hafen.
- Bei Rot laufen ankommende Boote nicht ins Fahrwasser vor der Einfahrt, sondern machen draußen an einer Warteboje oder am Anker fest (der Reede) und warten dort. Bei Grün legen sie ab und laufen nacheinander ein.
- Antippen des Masts (oder eines Boots, das auf der Reede wartet) öffnet die Tafel "Hafensignal" am Meldeplatz: Farbe, warum, und wer draußen wartet (am PC höchstens vier, am Handy hochkant und quer zwei, mit Wartezeit in Spieluhr-Zeit, etwa "seit 2 Std."). Vom Spieler geöffnet hat sie Vorrang 66 am Meldeplatz und steht auch, wenn gerade ein Funkspruch oder Besuch gemeldet ist.
- Beim ersten Rot mit wartenden Booten öffnet sich die Tafel einmal von selbst (je Gerät), und im Hafenwissen kommt der Eintrag "Hafensignal" dazu (Feuer und Lichter).

## Die eine Entscheidung

In der Tafel steht neben jedem wartenden Boot "Vorrang". Das Boot läuft als Nächstes ein, auch wenn gerade Boote auslaufen. Es gibt immer nur ein Boot mit Vorrang. Sonst schaltet das Signal selbst.

## Regeln

Zahlen in `ECONOMY.hafensignal` ([economy.js](../web/js/data/economy.js), Übersicht in [zahlen.md](zahlen.md)).

| Regel | Wert |
|---|---|
| ab Stufe | 5 (vorher gibt es keine Molen mit Signal, die Einfahrt bleibt Einbahn mit Konvois wie bisher) |
| Rot, solange Boote auslaufen | ablegende Boote, die noch durch die Einfahrt müssen und näher als 120 m sind, alle Auslaufenden in 60 m um die Einfahrt, und Auslaufende bis 260 m, die vor einer inneren Engstelle (Durchstich) stehen oder darin fahren |
| Rot, solange ein Großschiff in der Nähe fährt | Schiffe ab 40 m Länge in Fahrt (Kreuzfahrt, Marine, Fähre), näher als 220 m plus halbe Länge. Barkasse, Ausflugsschiff und Trailerboote zählen nicht. "In Fahrt" heißt: in Spielzeit gemessen schneller als 0,3 m/s |
| Grün: wie viele zugleich | höchstens 6 Boote nahe der Einfahrt (70 m, `konvoi`) und höchstens 10 auf dem Weg von der Reede. Wer freigegeben ist, aber weit draußen 40 s still steht oder nach 240 s nicht durch ist, zählt nicht mehr. Ein Boot an Boje oder Anker hält nur seinen Platz in der Reihe, bis es wirklich ablegt (Nachbar höchstens 12 s, dann Ablegetakt) |
| Großes Schiff | ein XL oder XXL läuft allein ein. Kleine Boote überholen es, solange es weniger als 20 s wartet (`grossVorlaufS`); danach wartet die Reihe hinter ihm |
| Ablegen aus der Box | solange Einlaufende von der Reede kommen, wartet ein Boot in seiner Box mit dem Ablegen; wartet eines 20 s (`ausWarteS`), ist danach wieder das Auslaufen dran |
| Niemand wartet ewig | wartet das älteste Boot 30 Spielsekunden (oder hat es Vorrang), gilt 30 s lang "Einlaufen", auch wenn Boote auslaufen; danach hat das Auslaufen mindestens 20 s |
| In der Einfahrt | wer hereingelassen ist, hat Vorrang vor Auslaufenden in der Einbahn-Engstelle (sonst stünde es doch wartend im Fahrwasser) |
| Tafel sagt warum | Boote laufen aus; Einfahrt voll; großes Schiff fährt vor der Einfahrt; großes Schiff ist als Nächstes dran |
| Geduld und Geld | Wer auf das Signal wartet, hat seinen Platz schon (die Spielregeln führen es als fest). Warten auf der Reede kostet keine Geduld. Das Liegegeld wird erst fällig, wenn das Boot in der Box fest ist. Wer auf der Reede liegt, zahlt dort einmal das Bojengeld (Anteil `ECONOMY.warten.bojengeld`), das später vom Liegegeld abgeht. Wer die Box nie erreicht, bewertet wie ein Bojenlieger: Wünsche an den Platz (Strom) fehlen, Wünsche an Land zählen nach Versorgung wie bei jedem Gast, kein Komfort der Box; Gästebuch "Wir lagen die ganze Zeit draußen auf der Reede" |

Wer nicht durch die Einfahrt muss (Umlegen im Hafen, Boote zu Bojen und Ankerplätzen draußen, Großschiffe der Services), merkt vom Signal nichts.

## Technik

| Teil | Datei |
|---|---|
| Regeln ohne Bild (Reihe, Konvoi, Einlauf-Phase, Vorrang) | [features/hafensignal-regeln.js](../web/js/features/hafensignal-regeln.js), Test [tests/hafensignal.test.mjs](../tests/hafensignal.test.mjs) |
| Lage an der Einfahrt messen, Mast, Tafel, `game.hafensignal` | [features/hafensignal.js](../web/js/features/hafensignal.js) |
| Boote warten an Boje oder Anker statt im Fahrwasser | [bootsansicht/fahrten.js](../web/js/render/bootsansicht/fahrten.js) `fahreZu`, `einlaufSignal`, `zurReede`; Dauerlieger vom Törn in [toerns.js](../web/js/render/bootsansicht/toerns.js); Stufenwechsel in [abgleich.js](../web/js/render/bootsansicht/abgleich.js) |
| Warten vor dem Ablegen von der Boje | [boat-anim.js](../web/js/render/boat-anim.js) `dock(..., { signal })`, zuletzt vor dem Leinenloswerfen |
| Vorrang in der Einfahrt | `boat-anim.js` PathTask `engstelle`: `b.signalVorrang` zählt nur in der Hafeneinfahrt |
| Einfahrt und "muss das Boot hindurch?" | [bootsansicht/fahrwasser-karte.js](../web/js/render/bootsansicht/fahrwasser-karte.js) `game.fahrwasser.einfahrt`, `game.fahrwasser.durchEinfahrt(boot, ziel)` |

| Liegegeld beim Festmachen, Bojengeld, Bewertung | [regeln/hafengeld.js](../web/js/regeln/hafengeld.js) `chargeFee` (mit `ctx.gebuehrBeimFest`), `reedeWartet`, `reedeFest`, `reedeBewertung` (Hook 'rating'); Gästebuch-Grund `reede` in [ui/gaestebuch-daten.js](../web/js/ui/gaestebuch-daten.js) |
| Lage der Reede | [render/landschaft/gelaende.js](../web/js/render/landschaft/gelaende.js) `warteplaetze`: ab Stufe 5 acht Bojen `reede-1..8` östlich der Rinne, Ankerfeld `reede-anker` um Planpunkt (330, 400), Radius 54 (125 m vor der Einfahrt), Großschiff-Reede `reede-gross` (30, 440) |

Schnittstelle `game.hafensignal`: `aktiv()`, `einlaufen(boot, ziel, { bereit })`, `ablegen(boot)`, `drinnen(boot)`, `zustand`, `farbe`, `vorrang(id)`, `abmelden(boot)`, `oeffnen(id, { hand })`, `schliessen()`. Ereignis `'hafensignal:farbe' { farbe, grund }` bei jedem Wechsel.

Ablauf für ein Boot, das unterwegs eine Box bekommt (Selbst-Einfahren, Hafenbüro, Spieler): `fahreZu` fragt das Signal. Ist es frei, fährt das Boot gleich in die Box und zählt bis zur Einfahrt als unterwegs. Sonst fährt es weiter zu seiner Boje (oder bekommt einen Warteplatz) und merkt sich die Box (`e.spaeter`). Ist es dort fest, legt es ab, sobald das Signal es lässt (`dock(..., { signal })`).

## Zusammenspiel

- Wartebojen und Ankerfeld (P36, P88, PR 280): die Reede sind die vorhandenen Warteplätze vor der Einfahrt, auch das Ankerfeld für XL. Neue Wartepunkte gibt es nicht. Stufe 3 hat seit W2-08 sieben Wartebojen wie Stufe 4 (vorher fünf, weniger als Stufe 2).
- Einbahn in der Einfahrt (PR 351) bleibt. Das Signal begrenzt nur, wie viele Einlaufende überhaupt dorthin fahren.
- Ablegetakt (`ablegeTakt`) gilt für Ablegen von der Boje weiter; das Signal wird danach gefragt.
- Großschiffwege (P84): Besuchsschiffe fahren nach Fahrplan und warten nicht auf das Signal; sie machen es rot.
- Dauerlieger vom mehrtägigen Törn: bei Rot erst an Boje oder Anker, dann wie ein Gast.
- Meldeplatz: Tafel mit Vorrang 54 (zwischen großer Ankunft und Ankündigung), vom Spieler geöffnet 66.

## Prüfen

```bash
node --test tests/hafensignal.test.mjs
node tools/zeitraffer/lauf.cjs --geraet handy --gelaende 6 --seed 22 --stufe 5 --bis 6 --minuten 40 --out /tmp/zr/ostsee-6-handy
```

## Messung

Lokal, Stufe 5 bis 6, gleiche Seeds, Funde nur Stufe 5 und 6 (`lauf.cjs`, Grenzen wie in `grenzen.cjs`: hängt und fest höchstens 5):

| Lauf | hängt | fest | über Land | durch Steg | lange unterwegs | Stufe 6 an Tag |
|---|---|---|---|---|---|---|
| Ostsee 6 Handy, vorher | 57 | 10 | 0 | 2 | 349 | 31 |
| Ostsee 6 Handy, mit Signal | 2 | 0 | 0 | 0 | 84 | 32 |
| Ostsee 10 Handy, vorher | 54 | 16 | 3 | 1 | 522 | 32 |
| Ostsee 10 Handy, mit Signal | 0 | 0 | 0 | 1 | 67 | 31 |
| Ostsee 13 PC, vorher | 24 | 22 | 3 | 0 | 519 | 33 |
| Ostsee 13 PC, mit Signal | 1 | 0 | 0 | 0 | 197 | 32 |

Der Aufstieg dauert nicht länger. Die Sim-Meldung "erreicht Boje nicht" (Boot ist nach 9 Spielminuten noch nicht am Warteplatz) kommt auf Küste 6 öfter vor (12 auf 24), auf Küste 10 seltener (16 auf 13): Die Reede ist voller, neue Gäste fahren weiter hinaus.

Zeitraffer-Serien auf GitHub (`zeitraffer.yml`, 15 Ostsee- und 5 Nordsee-Küsten, PC und Handy, bis Stufe 8), Summen über alle Läufe, verglichen mit der P90-Serie fe4cfaa:

| Wert | P90 (fe4cfaa) | Serie 1 (0a93327, 40 Läufe) | Serie 2 (b94f65a, 39 Läufe) |
|---|---|---|---|
| Läufe in allen Grenzen | 10 | 14 | 14 |
| Stufe 5-6 hängt | 464 | 116 | 142 |
| Stufe 5-6 fest | 316 | 101 | 91 |
| Stufe 7-8 hängt | 112-114 | 100 | 73 |
| Stufe 7-8 fest | 171-176 | 100 | 213 |
| über Land dauerhaft (Boote) | 4 | 6 | 9 |

Stufe 7-8 schwankt je Lauf stark (ein Lauf 50, 4 und 7 fest in drei Serien); im Mittel bleibt es gleich. Über Land dauerhaft liegt fast immer an derselben Stelle: an der Wurzel der Westmole (x 1 bis 29, z -188 bis -200, Stufe 5), wo Auslaufende beim Ausweichen über die schmale Mole rutschen. Das gab es schon in der P90-Serie (4 Boote) und hängt nicht am Signal (die Wartebojen liegen östlich der Einfahrt); es ist als eigene Aufgabe gemeldet. Berichte: `/mnt/project-files/zeitraffer/2026-12-14-0a93327-hafensignal/`, `/mnt/project-files/zeitraffer/2026-12-15-b94f65a-hafensignal/`.
