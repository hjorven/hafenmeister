# Nordsee mit Ebbe und Flut (P57)

Stand: 28.11.2026. Status: **Teil 1 bis 3 gebaut** (Gezeiten in den Spielregeln, Revierfaktoren, Tide sichtbar, Trockenfallplätze). Die übrigen Teile sind in Arbeit, siehe Abschnitt 7. Die Nordsee ist für Spieler noch nicht zu erreichen (nur `?revier=nordsee&stufe=n` zum Ausprobieren), bis Teil 5 (Freischalten und Seekarte) gemergt ist.

Ergänzt [regionen.md](regionen.md) (Aussehen der Reviere) und Abschnitt 9 im [Spielplan](plan.md). Roadmap: P57, Punkte K2 bis K6.

## 1. Die Idee

Die Nordsee ist der zweite Durchgang: ein neuer Hafen vom Bootssteg bis zum Seehafen, aber mit Ebbe und Flut. Der Hafen liegt hinter einem Priel im Watt. Ob ein Boot hinein- oder hinauskommt, hängt vom Wasserstand ab. Man sieht das Wasser steigen und fallen, Boote warten vor der Zufahrt auf die Flut und laufen dann nacheinander ein. Rechnen muss niemand: Das Spiel sagt, ab wann ein Boot einlaufen kann.

## 2. Regeln (gebaut)

Code: `web/js/features/gezeiten-regeln.js` (ohne DOM, auch für Tests und Balancing), im Browser `web/js/features/gezeiten.js`. Zahlen: `ECONOMY.nordsee` in `web/js/data/economy.js`, Übersicht in [zahlen.md](zahlen.md). Alles wirkt nur in einem Hafen mit `state.region === 'nordsee'`; die Ostsee bleibt Zahl für Zahl gleich (Test in `tests/gezeiten.test.mjs`).

**Wasserstand.** Meter über Seekartennull (mittleres Niedrigwasser). Die Tiefen der Hafendaten gelten bei Niedrigwasser, wie auf einer Seekarte. Gerechnet wird aus der Uhrzeit im Spiel (Tag 6:30 bis 19:00, Abend bis 22:00, kurze Nacht; seit W2-32 eigene Abbildung `uhrzeitGezeiten`, die Nacht im Bild ist länger, siehe [licht-wasser-wetter.md](licht-wasser-wetter.md)):

```
w(h) = hub/2 + hub/2 * spring(h) * cos(2 * PI * (h - hochwasserTag1) / periodeStunden)
spring(h) = 1 + springFaktor * cos(2 * PI * (h / 24) / springNippTage)
```

`h` sind die Stunden seit Tag 1, 0:00 Uhr. Mit 12,42 Stunden kommt jedes Hochwasser rund 50 Minuten später als am Vortag, wie an der echten Küste. Jeder Spieltag hat mindestens ein Hoch- und ein Niedrigwasser bei Tageslicht. Bei Springtide fällt das Wasser etwas unter Seekartennull, bei Nipptide bleibt es darüber.

**Zufahrt.** Priel durchs Watt, ab Stufe 3 Fahrrinne und Schleuse. Ihre Tiefe bei Niedrigwasser steht je Stufe in `nordsee.zufahrt`. Ein Boot kommt hindurch, wenn

```
zufahrt + w >= Tiefgang + 0,3 m
```

| Fall | Was passiert |
|---|---|
| Ankommendes Boot, zu wenig Wasser | Grund `tide` beim Zuweisen ("Ebbe: ... läuft ab etwa 14:20 Uhr ein"), es wartet an der Boje. Seine Geduld läuft nicht ab, solange es auf die Flut wartet, und beginnt neu, sobald die Zufahrt offen ist. Dann fährt es wie immer nach kurzer Zeit selbst in eine freie Box, die Wartenden nacheinander. |
| Alle Bojen belegt | Wer auf die Flut wartet, ankert im Ankerfeld, statt abzudrehen (Hook `hold`). |
| Abreise am Vormittag | Ablegen erst, wenn genug Wasser da ist (Hook `departAt`). Die Box bleibt so lange belegt. Gibt es bis kurz vor Abend kein Fenster mehr, legt das Boot zum höchsten Wasser des Tages ab. |
| Kurzhalter | bleiben in der Box, bis sie hinauskommen (spätestens nachts wie immer). |
| Tagestörn | Hinaus und zurück im Tidenfenster, mindestens ein Viertel Tag draußen; passt das nicht, bleibt das Boot heute im Hafen. |
| Skipper planen | 75 % der Boote, deren Ankunft bei zu wenig Wasser läge, tauschen ihre Ankunftszeit mit einem Boot, das dann hindurch kann (`planen`). Der Tageslauf bleibt gleich dicht. |
| Liegende Boote, Umlegen, feste Plätze, Havarist, Optis, seltene Besucher, Großschiffe | betrifft die Zufahrt nicht (Havarist im Schlepp, Optis über den Slip, Besucher und Großschiffe haben eigene Abläufe). |

Das Grün-Rot-Schild einer Box bleibt bei Ebbe grün: Die Box ist frei, nur die Zufahrt ist zu.

**Revierfaktoren** (Hook `modifiers`): Hafengeld mal 0,9 (die kleinen Sielhäfen sind günstiger; bis zum Angleich 29.11. 1,1, davor 1,15), Ankünfte mal 1,0 (bis 29.11. 0,9), mehr Kutter und Mehrrumpfboote, weniger Kielyachten. Abschnitt 12.

**Neue Hooks in `sim.js`** (allgemein, auch für andere Pakete): `hold` (ankommendes Boot wartet auf etwas, ankert bei vollen Bojen) und `departAt` (Ablegezeit verschieben). Beschreibung bei `addHook`.

## 3. Was man sieht (Teil 2)

| Was | Wo im Code |
|---|---|
| Das Wasser steigt und fällt, Platen im Watt fallen trocken | Landschaft (`game.landscape.setzePegel`), Pegel aus `features/gezeiten.js` |
| Boote, Bojen, Schwäne und Besucherschiffe schwimmen mit dem Pegel | `render/boat-anim.js`, `render/stege.js`, `render/boat-view.js`, `render/besucher-tiere.js`, `render/services-besuch.js` |
| Stege und Kai stehen um 1,8 m höher (über Springhochwasser), ihre Pfähle reichen bis unter Niedrigwasser; Liegeplatzflächen und Fingerstege schwimmen | `render/stege.js` (`hoch()`, `schwimmend`) |
| Pegellatte (rot-weiß je halber Meter, dunkler Strich je Meter) neben der Wurzel von Steg A, Null bei Seekartennull | `render/stege.js` (`pegellatte`) |
| Im Wetterknopf der Pegel: "Flut 2,4 m" (steigt) oder "Ebbe 0,8 m" (fällt), Meter über Seekartennull | `events/banner.js`, `game.gezeiten.chipText()` |
| Im Wetterknopf am Scheitel (höchstens eine Dreiviertelstunde entfernt) "Hochwasser 3,1 m" oder "Niedrigwasser -0,3 m", dazwischen "Flut" oder "Ebbe" (`gezeiten-regeln.js` `phase()`) | `game.gezeiten.chipText()` |
| Im Wetterbericht oben "Gezeiten jetzt": Tageskurve mit Strich bei jetzt, Hoch- und Niedrigwasser bei Tageslicht, "Zufahrt jetzt bis 1,9 m Tiefgang" oder, wenn der Priel fast trocken ist, "Ab etwa 17:30 Uhr kommen wieder Boote herein" | `game.gezeiten.berichtZeile()` |
| Wartet ein Boot auf die Flut, steht der Geduldsring grau-blau (ruht), sein Titel sagt, ab wann es einläuft | `ui/vorschau.js`, `bridge.js` (`geduldRuht`) |
| Bootskarte: "Ebbe: Mit 1,9 m Tiefgang kommt es erst ab etwa 18:10 Uhr durch die Zufahrt. Bis dahin wartet es ohne Eile." Statt "kein passender Platz frei": "Sobald die Flut reicht, leuchten hier die passenden Plätze." | `ui/hud.js`, `game.gezeiten.kartenSatz()` |
| Einmal je Spielstand erklärt eine Meldung die Tide, wenn das erste Boot auf die Flut wartet | `features/gezeiten.js` (`state.modules.gezeiten.erklaert`) |

Vorschaubilder: `nordsee/teil2-*.png` in den Projektdateien.

## 4. Trockenfallplätze (Teil 3)

An der Nordsee liegt das Bojenfeld (P36, [bojenfeld.md](bojenfeld.md)) auf einer Plate im Watt: Im Baumenü heißt es "Trockenfallplätze im Watt" (später "Trockenfallplätze erweitern"), Preise und Bauabschnitte wie das Bojenfeld.

| Regel | Was passiert |
|---|---|
| Wer darf dort liegen? | Nur Boote ohne tiefen Kiel: Ruder- und Paddelboote, Beiboote, Jollen, Motorboote, Kutter (`nordsee.trockenfallen.arten`). Kielyachten bekommen beim Ziehen den Grund `kiel`. Wie im Bojenfeld nur Klassen S und M. |
| Wann hin und weg? | Nur, wenn über der Plate genug Wasser steht: Wasserstand minus Höhe der Plate über Seekartennull mindestens Tiefgang plus 0,3 m (Grund `platte`). Ablegen wird ins Fenster gelegt (Hook `departAt`), wie bei der Zufahrt. |
| Bewertung | Kutter +0,3 Anker, Motorboote +0,1 Anker, wenn sie auf der Plate lagen (`nordsee.trockenfallen.bonus`). |
| Liegegeld, letzte Wahl, offen bei Sturm | wie im Bojenfeld |

Im Bild: Unter dem Bojenfeld liegt eine Schlickplate (`render/stege.js`, `platen`), auch wo noch keine Boje liegt. Bei Ebbe fällt sie trocken, die Bojen liegen auf dem Schlick, die Boote liegen leicht schräg darauf und schwojen nicht (`render/boat-anim.js`). Bei Flut steht Wasser darüber. Lage: `render/landschaft/bojenfeld-lage.js` sucht an der Nordsee Wasser mit mindestens `suche` Metern (sonst wie im Bojenfeld), die Plate liegt immer auf Höhe `platte`, damit Regeln und Bild dieselbe Höhe haben.

Ausprobieren: `?revier=nordsee&stufe=4&bojenfeld=2`. Vorschaubilder: `nordsee/teil3-*.png`.

## 5. Schleuse (Teil 4)

Jeder Nordsee-Hafen bekommt mit dem Ausbau zu Stufe 3 eine Schleuse. Auf Küsten mit Durchstich heißt der Ausbau "Durchstich mit Schleuse" und die Stufe danach "Hafen mit Schleuse"; an offenen Küsten "Seeschleuse zwischen den Molen" und "Hafen mit Seeschleuse". Die Namen stehen in `nordsee.schleuse.namen`, `data/kuestennamen.js` wählt sie (`setzeRevier`).

| Regel | Was passiert |
|---|---|
| Takt | Das Tor steht alle `takt` (16) Sekunden Spielzeit `offen` (7) Sekunden offen. Dazwischen wird geschleust. |
| Ankommende | Ist die Zufahrt tief genug, das Tor aber zu, bekommt das Boot beim Ziehen den Grund `schleuse` ("Die Schleuse ist gerade zu. Mit der nächsten Schleusung um etwa ... Uhr läuft es ein."). Es wartet an der Boje (Hook `hold`), ohne Geduld zu verlieren, und läuft mit der nächsten Schleusung selbst ein. |
| Ablegen, Tagestörn, Dauerlieger | Ablegen fällt auf die nächste Schleusung (Hook `departAt`), Dauerlieger kommen nur bei offenem Tor zurück. |
| Ausgenommen | Großschiffe (XXL), Havarist im Schlepp, Optis über den Slip: eigene Abläufe wie bei der Zufahrt. |
| Wozu die Schleuse? | Sie hält das Hafenbecken und macht die tiefere Fahrrinne ab Stufe 3 möglich (`nordsee.zufahrt`): Ab Stufe 3 kommen auch Kielyachten den größten Teil der Tide hinein (1,4 m statt 0,5 m bei Niedrigwasser), nur eben im Takt der Schleuse. |

Im Bild (`render/schleuse.js`): zwei Schiebetore quer im Durchstich oder, an offenen Küsten, zwischen den Molen mit eigenen Kammerwänden aus Beton (ab Stufe 5 liegen die Molen weiter außen, dann steht die Kammer im Vorhafen), die in Torkammern neben der Ostmauer rollen, je Haupt ein Signalmast mit Rot und Grün, ein Schleusenwärterhaus. Stemmtore wurden verworfen: Bei der lichten Weite des Durchstichs (rund 34 m) ragten die offenen Flügel aus der kurzen Kammer heraus, und große Seeschleusen der Nordseeküste haben ohnehin Schiebetore. Die Tore öffnen zur Schleusung und bleiben offen, solange ein Boot in der Kammer oder kurz davor ist. In der Konsole: `hafenmeister.schleuse.offen()`, `hafenmeister.schleuse.naechste()`.

Ausprobieren: `?revier=nordsee&stufe=3`. Vorschaubilder: `nordsee/teil4-*.png`.

## 6. Freischalten und Revierwahl (Teil 5)

| Was | Wie |
|---|---|
| Freischalten (K6) | Die Nordsee wird frei, sobald einer deiner Häfen an der Ostsee Stufe 5 erreicht (`nordsee.start.abStufe`). Das gilt für das ganze Gerät: Der beste Ostsee-Stand (Stufe und Ruf) steht unter `hafenmeister.reviere` im Browser und bleibt, auch wenn der Hafen gelöscht wird. Spielstände aus der Zeit davor zählen über das Verzeichnis der Plätze sofort. Nordsee-Häfen, Testmodus und Probe-Kopien schalten nichts frei. |
| Meldung | Beim ersten Mal kommt ein Hinweis "Die Nordsee ist frei" mit dem Weg dorthin (Spielstände, Neues Spiel). |
| Seekarte | Im Fenster "Neues Spiel" steht oben eine kleine Pixelkarte mit Nord- und Ostsee. Antippen wählt das Revier; die gesperrte Nordsee sagt, ab wann sie frei ist und welche Stufe du bisher hast. |
| Spielstand je Revier | Jeder Hafen merkt sich sein Revier (`state.region`), die Liste der Spielstände zeigt "Nordsee" vor der Stufe. Wechseln zwischen den Revieren heißt: anderen Hafen spielen. |
| Startgeld (K5) | Ein neuer Nordsee-Hafen bekommt Startgeld aus dem Ruf des besten Ostsee-Hafens: je Anker 200 €, auf Hundert gerundet, 600 bis 1.000 € (`nordsee.start`). Bei 4,2 Ankern sind es 800 € (bis zum Angleich 29.11.: 300 € je Anker, bis 1.500 €). |
| Namen | Stufe 3 heißt an der Nordsee "Hafen mit Schleuse" (offene Küste "Hafen mit Seeschleuse"), der Erfolg der Stufe "Zur Nordsee", der Pokal "Hafenmeister der Nordsee". Texte, die nur an der Ostsee stimmten, sind allgemein. |

Code: `save/reviere.js` (ohne Browser testbar, `tests/reviere.test.mjs`), Seekarte in `save/save-panel.js`, Anlegen in `save/index.js`. Vorschaubilder: `nordsee/teil5-*.png`.

## 6b. Nordsee-Küsten (Teil 6)

Ein neuer Nordsee-Hafen wählt nur aus Küsten, die es an der deutschen Nordsee gibt (`REVIERE.nordsee.kuesten` in `data/regions.js`): Watt (7, Halligen, Priele, Deich), Flussmündung (3, Sielhafen an Ems, Weser oder Elbe), Nehrung (1, Barriereinseln wie die Ostfriesischen Inseln), Inselhafen (10) und Strandhaken (9, wie der Ellenbogen auf Sylt). Schären, Förde, Bodden, Steilküste und die echten Karten 11 bis 15 gibt es nur an der Ostsee. Im Fenster "Neues Spiel" zeigt die Reihe "Küste" nach der Wahl auf der Seekarte nur die Küsten dieses Reviers; "Zufall" würfelt nur unter ihnen. An der Ostsee bleibt alles wie bisher (alle Küsten).

Gemessen (je Küste 10 Seeds): Auf allen fünf Küsten findet das Watt Platz für mindestens 6 Trockenfallplätze, auf 46 von 50 für alle 12. Die Schleuse gibt es auf allen, im Durchstich auf 11 von 50, sonst zwischen den Molen. Test: `tests/regionen.test.mjs`.

## 7. Ausprobieren

```
http://localhost:8000/?revier=nordsee&stufe=2
```

Im Testmodus (`?stufe=n`) gilt `?revier=nordsee` jetzt auch für die Spielregeln. In der Browser-Konsole: `hafenmeister.gezeiten.scheitel()` (Hoch- und Niedrigwasser heute), `hafenmeister.gezeiten.wasserstand()`.

Balancing:

```bash
node tools/balance.mjs --laeufe 10 --revier nordsee
```

Angleich 29.11.2026 (Abschnitt 12, 30 Läufe, mit Startgeld): Nordsee 107 Tage im Zeitraffer-Profil (Ostsee 107), 102 geschickt (102), 121 gemütlich (125).

Prüfwelle 29.11.2026 (60 Läufe, damals ohne Startgeld gerechnet): Nordsee 104 Tage geschickt (Ostsee 103), 123 gemütlich (Ostsee 121). Abschnitt 10.

Messung 28.11.2026 (10 Läufe, geschickt): Nordsee 101 Tage bis zum Abschluss, Ostsee 103. Nach Teil 6 (Schleuse an allen Küsten): Nordsee 102 Tage geschickt, 122 gemütlich. Einnahmen bis Tag 30 höher (Hafengeld mal 1,15), der Aufstieg gleich lang.

## 8. Entscheidungen (P57, selbst getroffen und notiert)

| Frage | Entscheidung | Warum |
|---|---|---|
| Was ist die Kernregel der Tide (K2)? | Die Zufahrt, nicht der Liegeplatz. Liegeplätze behalten ihre Tiefe bei Niedrigwasser, Kielyachten liegen also nie trocken. | Wie im echten Sielhafen hängt alles an der Barre im Priel. So bleibt die Passregel der Box gleich, und man sieht die Tide an den wartenden Booten. |
| Ein oder zwei Hochwasser je Tag? | Echte Tide mit 12,42 Stunden auf die Uhrzeit im Spiel | Bei 12,5 Stunden Tageslicht gibt es jeden Tag mindestens ein Hochwasser, das jeden Tag später kommt. |
| Wer wartet, verliert Geduld? | Nein, solange die Zufahrt zu ist. | Der Spieler kann nichts tun, Warten auf die Flut ist normal. |
| Tidenzahlen in `regions.js` oder `economy.js`? | Nur in `economy.js` (`nordsee.gezeiten`), `regions.js` sagt nur noch, dass die Nordsee eine Tide hat (`REVIER_FORMAT` 2). Die zweite Gezeitenrechnung in `world/region.js` ist entfernt. | Eine Zahlendatei (Regel aus P06). |
| Trockenfallplätze als eigene Platzart oder als Bojenfeld im Watt (K4)? | Das Bojenfeld liegt an der Nordsee auf einer Plate. | So wie in echten Wattenhäfen (Muringbojen, die trockenfallen). Bau, Lage, Liegegeld, Bauvorschau und Antippen gibt es schon; neu sind nur die Regeln für Kiel und Wasserstand und das Bild. Mehrrumpfboote (Klasse L) passen nicht auf die kleinen Bojenplätze, darum liegen dort Kutter und kleine Boote. |
| Plate aus dem Gelände oder eigene Fläche? | Eigene Schlickfläche auf fester Höhe unter dem Bojenfeld. | Das Gelände hat an kaum einer Küste ein ebenes Watt in passender Höhe nahe den Stegen. Mit fester Höhe stimmen Regeln (Node, ohne Gelände) und Bild überein. |
| Schleuse als Wartezeit oder als Gewinn? | Beides: Die Schleuse ist der Grund für die tiefere Fahrrinne ab Stufe 3 (mehr Boote kommen bei jeder Tide hinein), kostet dafür kurze Wartezeiten im Takt. | Echte Sielhäfen mit Schleuse sind tideunabhängiger. Der Takt ist kurz (höchstens 9 s Wartezeit), damit es nicht nervt. |
| Seekarte als eigenes Fenster oder im Fenster "Neues Spiel"? | Im Fenster "Neues Spiel", dazu "Nordsee" in der Liste der Spielstände. | Ein Revier wechselt man, indem man einen anderen Hafen spielt; ein eigenes Fenster hätte nur dieselben Häfen noch einmal gezeigt. |
| Freischalten je Spielstand oder je Gerät? | Je Gerät, nur besser, nie schlechter. | Wer einmal Stufe 5 erreicht hat, soll die Nordsee nicht verlieren, wenn er den Hafen löscht. |
| Schleuse nur im Durchstich? | An allen Nordsee-Küsten; an offenen Küsten zwischen den Molen. | Nur 11 von 50 Nordsee-Häfen hätten sonst eine Schleuse gehabt; Seeschleusen in der Hafeneinfahrt sind an der Nordsee üblich. |
| Eigene Nordsee-Küsten neu bauen oder auswählen? | Aus den zehn freien Küstentypen die fünf auswählen, die es an der Nordsee gibt. | Jede Küste ist mit allen Features erprobt (Stegbilder, Wege, Großschiffe); eine neue hätte all das neu gebraucht. Farben, Deich und Watt kommen ohnehin aus dem Revier. |
| `economy.js` für andere Pakete frei? | Alle Nordsee-Zahlen stehen im eigenen Block `ECONOMY.nordsee`; P57 ändert nichts außerhalb davon. | P45 und Welle 6 können parallel an `economy.js` arbeiten. |

## 9. Teile

| Teil | Inhalt | Stand |
|---|---|---|
| 1 | Gezeiten in den Spielregeln, Zufahrt, Warten auf Flut, Abreise im Tidenfenster, Revierfaktoren, Balancing `--revier nordsee`, Reviertest im normalen Testlauf | gebaut |
| 2 | Tide sichtbar: Boote und Schwimmstege heben und senken sich, Pegellatte, Pegel im Wetterknopf, Gezeiten im Wetterbericht, Bootskarte "ab etwa ... Uhr" | gebaut |
| 3 | Trockenfallplätze (K4): das Bojenfeld liegt an der Nordsee auf einer Plate im Watt, nur für Boote ohne tiefen Kiel, Kutter liegen dort gern | gebaut |
| 4 | Schleuse als Ausbau zu Stufe 3: Tor im Takt, Warten auf die Schleusung, Schiebetore im Bild, Namen an der Nordsee | gebaut |
| 5 | Freischalten ab Ostsee Stufe 5 (K6), Seekarte im Fenster "Neues Spiel", eigener Spielstand je Revier, Startgeld aus dem Ruf (K5), Namen und Texte je Revier | gebaut |
| 6 | Nordsee-Küsten: eigene Auswahl an Küstentypen für die Nordsee, Schleuse an allen Küsten, Revierdaten aufgeräumt | gebaut |

## 10. Prüfwelle 29.11.2026

Nordsee an Handy und PC gespielt (`?revier=nordsee`, Stufe 1 bis 4, Niedrigwasser, Trockenfallplätze, Schleuse) und gegen die Ostsee gerechnet (`tools/balance.mjs`, neu `spiel(seed, profil, { revier })`).

| Fund | Vorher | Jetzt |
|---|---|---|
| Tide kaum zu spüren | Im Schnitt warteten nur 5 bis 25 Bootssekunden am Tag (von 270) auf die Flut. Die Schleuse ab Stufe 3 änderte für kleine Boote nichts. | Zufahrt in Stufe 1 bis 4 flacher (`nordsee.zufahrt` 0 / 0,2 / 1,2 / 1,6 statt 0,3 / 0,5 / 1,4 / 1,8): In Stufe 1 und 2 fällt der Priel bei Niedrigwasser fast trocken (etwa ein Viertel des Tages zu, rund 40 Bootssekunden Warten am Tag, Geduld ruht). Ab Stufe 3 kommen kleine Boote immer, die Schleuse ist spürbar ein Gewinn. |
| Nordsee zu reich | Einnahmen je Tag 16 bis 25 % über der Ostsee, dazu Startgeld, längste Pause ohne Kauf 16 Tage (Ostsee 11) | Hafengeld mal 1,1 statt 1,15: Einnahmen je Tag 5 bis 15 % über der Ostsee, 104 statt 103 Spieltage. Wer auf die Flut wartet, verliert keine Geduld, darum weist die Nordsee weniger ab (25 statt 33 %). |
| Pegel las sich falsch | "Ebbe 3,0 m" direkt nach Hochwasser, "Flut -0,1 m" am Niedrigwasser | "Hochwasser 3,1 m", "Niedrigwasser -0,3 m", dazwischen Flut oder Ebbe |
| "Zufahrt jetzt bis 0,0 m Tiefgang" | | "Der Priel ist gerade fast trocken. Ab etwa ... Uhr kommen wieder Boote herein." |
| Stufen hießen "am See" | "Bootssteg am See", "Dorfhafen am See" an Watt und Flussmündung | "Bootssteg am Priel", "Dorfhafen am Priel" (`nordsee.stufenNamen`) |
| Ausbau-Namen nie revierabhängig | `createContext` kopierte die Regeln mit `structuredClone`, das den Getter `stageGoals[n].name` einmal auslas: An der Nordsee stand "Nächster Ausbau: Dorfhafen am See" und statt "Durchstich mit Schleuse" der Ostsee-Name. | `sim.createContext` hängt den Getter wieder an (Test in `tests/gezeiten.test.mjs`). |

Geprüft und in Ordnung: Startgeld (1.300 € bei 4,2 Ankern), Erklär-Meldung beim ersten Warten, Bootskarte "ab etwa ... Uhr", Trockenfallplätze bei Ebbe, Schleusentakt (höchstens 9 s), Großschiffe in Stufe 5 und 6 (XL mit 3,5 m Tiefgang kommen gut die Hälfte des Tages).

## 11. Eigenes Hafenleben (P89)

Bis P89 hatte die Nordsee eigene Tide, Schleuse und Küsten, aber dieselben Feste, Tiere und dieselbe Musik wie die Ostsee (Fund aus PR 482). Jetzt:

| Was | Wie | Wo |
|---|---|---|
| Eigene Feste | Krabbenfest (statt Mittsommer), Matjestage (statt Heringstage), Kutterkorso (statt Hanse-Woche), gleiche Zahlen wie die Ostsee-Feste. Sturm heißt "Sturm mit Windstau", das Wasser steht dann sichtbar höher. | `data/events.js` (`revier`, `statt`, `fassung`), `events/scheduler.js`, [ereignisse.md](ereignisse.md) |
| Krabbenkutter | Zwei Modelle mit Auslegern, Baumkurren und Kocher: Kleiner Krabbenkutter (ab Stufe 2), Krabbenkutter (ab Stufe 3). Auf den Fischerplätzen liegen an der Nordsee zuerst sie, an der Ostsee nie. | `data/boats/m.js` (`revier`), `render/boats/m.js` (`ausleger`, `kocher`), `sim.js` `modelleImRevier` |
| Fang mit Folge | Kutter laufen wie in PR 482 auf Fangfahrt. Zurück kreist ein Möwenschwarm über ihnen; nach dem Festmachen kommen Leute zum Kutter (Krabben frisch vom Kutter), mit Fischhalle und Räucherei gehen ein paar dorthin. Gilt in beiden Revieren. | `features/nordsee-leben.js`, `ui/hafengesten.js` `begleite` |
| Krabbenfest und Kutterkorso im Bild | Am Krabbenfest bleiben die Kutter über die Toppen geflaggt im Hafen, abends leuchten Laternen an den Festleinen. Am Kutterkorso laufen mittags alle Kutter nacheinander geschmückt aus und kommen am Nachmittag zurück. | `features/nordsee-leben.js`, `features/hafenfest.js` `REVIERFEST`, `render/fest-deko.js` |
| Seehunde | Seltener Besuch statt der Schwanenfamilie: Bei Ebbe liegen 3 bis 6 Seehunde auf einer Sandbank vor dem Hafen, bei Flut schauen nur die Köpfe heraus. Fotomotiv im Logbuch. | `data/besucher.js`, `render/besucher-tiere.js`, `ECONOMY.seltenerBesuch.tiere.seehunde` |
| Austernfischer | Ein Trupp von 6 bis 10 Vögeln stochert im trockenen Watt am Hafen. Läuft die Flut auf oder kommt ein Boot zu nah, fliegen sie rufend weiter. Nachts, bei Sturm und im Winter sind sie fort. | `render/austernfischer.js` |
| Musik und Ton | Eigene Musikfarbe: G-Dur, Akkordeon-Stimme über einem Bordun, ruhiger. Austernfischer rufen statt eines Teils der Möwen, der Kutter tuckert beim Auslaufen. | `audio/audio.js` `MUSIK_NORDSEE`, Klänge `austernfischer`, `kutter` |
| Revierdaten | `data/regions.js` verspricht nur noch, was es gibt: Feld `eigenes`, vom Test geprüft (`REVIER_FORMAT` 4). | [regionen.md](regionen.md) |

Alles außer den Festen ist nur Bild und Ton: Pacht, Liegegeld und Balancing bleiben gleich. Die Ostsee spielt genau wie vorher (gleiche Ereignisfolge, gleiche Boote).

Ausprobieren: `?revier=nordsee&stufe=3`, in der Konsole:

```js
hafenmeister.nordseeLeben.fangZurueck(hafenmeister.nordseeLeben.geschmueckt()[0] ?? 1)
hafenmeister.besucherTiere.zeige('seehunde', { seed: 1, dauer: 240 })
hafenmeister.austernfischer.stand()
```

Entscheidungen (selbst getroffen):

| Frage | Entscheidung | Warum |
|---|---|---|
| Neue Feste mit eigenen Zahlen? | Nein, dieselben Zahlen wie das Ostsee-Fest, das sie ersetzen. | Das Balancing beider Reviere bleibt vergleichbar; Unterschiede kommen aus Bild und Ton. |
| Fang mit Folge nur an der Nordsee? | In beiden Revieren, an der Nordsee mit mehr Leuten. | Fischkutter gibt es an beiden Küsten, die Folge am Kai ist an der Ostsee genauso echt. |
| Schafe auf dem Deich? | Nicht in P89. | Der Deich ist je Küste anders geformt; lieber zwei Tiere, die sicher stimmen. |

## 12. Angleich an die Ostsee (29.11.2026)

Anlass: Die Zeitraffer-Abnahme auf `main` 0ae327e8 (`/mnt/project-files/zeitraffer/2026-11-29-0ae327e8/bericht.md`, Fund 2) zeigte die Nordsee 5 bis 9 Tage schneller als die Ostsee (Ziel Stufe 6 an Tag 102 am PC und 107 am Handy, Ostsee rund 111) und mit weniger Abweisungen (18 bis 22 % statt 24 %).

**Warum die Rechnung das nicht zeigte:** `tools/balance.mjs --revier nordsee` begann mit 0 €, das Spiel (und der Zeitraffer) aber mit dem Startgeld aus dem Ostsee-Ruf (1.200 € bei 4 Ankern). Seit diesem Angleich rechnet `spiel()` an der Nordsee mit demselben Startgeld (`START_RUF` 4, Option `startgeld`). Damit zeigte auch die Rechnung den Abstand: Nordsee 100 Tage, Ostsee 107 (Zeitraffer-Profil, 16 Läufe). Weitere Gründe: Hafengeld mal 1,1 und weniger Abweisungen, weil Boote beim Warten auf die Flut keine Geduld verlieren.

**Gesucht** (je 16 Läufe, Zeitraffer-Profil, Ostsee 107 Tage, Quote 21,6 %):

| Hafengeld | Ankünfte | Startgeld | Tage | Quote |
|---|---|---|---|---|
| 1,1 | 0,9 | 1.200 | 100 | 16,4 % |
| 1,0 | 0,9 | 1.200 | 102 | 16,0 % |
| 0,9 | 0,9 | 1.200 | 107 | 17,0 % |
| 1,0 | 1,0 | 1.200 | 100 | 19,3 % |
| 0,9 | 1,0 | 1.200 | 105 | 19,7 % |
| 0,9 | 1,0 | 600 | 108 | 20,4 % |

`planen` (Skipper legen ihre Ankunft ins Tidenfenster) änderte Tage und Quote kaum (0,4 bis 0,75 innerhalb von einem Tag).

**Neu:** Hafengeld mal 0,9, Ankünfte mal 1,0, Startgeld 200 € je Anker, 600 bis 1.000 € (bei 4 Ankern 800 €). Die Zufahrt je Stufe (`nordsee.zufahrt`) und damit die Spürbarkeit der Ebbe aus der Prüfwelle bleibt unverändert.

| 30 Läufe, Median (Mittel) | Ostsee | Nordsee vorher | Nordsee jetzt |
|---|---|---|---|
| Zeitraffer-Profil, Ziel-Tag | 107 (106,3) | 100 (100,0), 16 Läufe | 107 (106,4) |
| Zeitraffer-Profil, Quote | 21,5 % | 16,4 % | 20,0 % |
| geschickt, Ziel-Tag | 102 (101,7) | 100 (99,1), 16 Läufe | 102 (101,5) |
| gemütlich, Ziel-Tag (20 Läufe) | 125 | | 121 |

Langzeit (`--langzeit 4 --laeufe 8`, geschickt): Abschluss Ostsee Tag 102, Nordsee Tag 101; Einnahmen je Tag Stufe 5 / 6 / 7 / 8 Ostsee 9.154 / 15.251 / 21.901 / 26.236 €, Nordsee 8.780 / 14.133 / 20.971 / 25.272 €; Saisonziele gleich oft erreicht.

Die Quote bleibt bewusst 1 bis 2 Punkte unter der Ostsee: Wer auf die Flut wartet, verliert keine Geduld (Abschnitt 8). Nachgemessen am 30.11. auf main 920981a (nach PR 511, Boote fahren an der Nordsee nicht mehr über Land): dieselben Werte, 30 Läufe Zeitraffer-Profil Nordsee 107 (Ostsee 107), geschickt 102 (102), Quote 20,0 % (21,5 %). PR 511 ändert Wege und Bild, nicht die Spielregeln, darum bleibt die Rechnung gleich; eine neue Zeitraffer-Serie im Browser zeigt, ob sich im Spiel noch etwas verschiebt.
