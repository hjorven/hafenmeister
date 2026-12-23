# Segeln wie echt (W2-04)

Segelboote sind die häufigsten Boote im Spiel. Seit Welle 2 (Paket W2-04, Funde `bootsanim` A1, A2, B1 bis B5, C1 bis C3 aus Welle 1) sehen sie für Segler richtig aus.

Regeln ohne Three in `web/js/render/segeln.js`, geprüft in `tests/segeln.test.mjs` mit festen Kursen 0/45/90/180 Grad. Eingebaut in `web/js/render/boat-anim.js` (`applyParts`, `apply`, `segelRegeln`, `applySchraube`), `web/js/render/boats/s.js` und `web/js/render/kielwasser.js`.

## Regeln

| Was | Regel | Zahl |
|---|---|---|
| Großbaum | am Wind dicht, vor dem Wind weit offen, nach dem Scheinwind (wahrer Wind plus Fahrtwind) | `0,08 + 0,8 * (1 - cos(rel)) / 2` rad |
| Fock | dreht mit nach Lee, etwas weniger weit | `0,04 + 0,5 * (1 - cos(rel)) / 2` rad |
| Halsen | Seite wechselt erst, wenn der Wind deutlich von der anderen Seite kommt (`sin(rel)` über 0,12) | |
| Gegen den Wind | unter 40 Grad zum wahren Wind Segel bergen, unter Motor weiter; erst ab 45 Grad wieder setzen | `GEGENWIND_GRAD`, `SETZEN_GRAD` |
| Im Hafen | Segel erst setzen, wenn rundum 25 m freies Wasser ist (`game.fahrwasser.freiRadius`) und das Boot hinter der Hafeneinfahrt ist; beim Einlaufen spiegelbildlich bergen | `HAFEN_ABSTAND_M` |
| Kein Flattern | jede neue Lage muss 4 s halten, bevor das Boot Segel setzt oder birgt; zu Beginn einer Überfahrt gilt die Lage sofort | `NACHLAUF_S` |
| Krängung | am Wind 1, halber Wind 0,7, raum 0,4, vor dem Wind 0,1 (mal Wind und Segel) | |
| Kurven | Verdränger (Segler, Kutter, Fähren, große Schiffe) legen sich klein nach außen, gleitende Motorboote S/M nach innen | |
| Drehrate | klingt je Zeit ab, nicht je Bild (gleich bei 30 und 60 Bildern) | |
| Heckflagge | weht ganz nach Lee, mit dem Scheinwind | |
| Rückwärts | Schraubenwasser: unruhiger Schaumfleck am Heck, der am Rumpf nach vorn zieht; die lange Spur beginnt am Bug | |
| Drehen auf der Stelle | ab M Querstrahler-Schaum, S kurzer Schwall am Heck | |

## Wer behält die Segel

Die Regeln für Hafen und Gegenwind gelten nur auf Überfahrten: `PathTask` mit Fahrweg (`route`) oder von See (`see`), also Ablegen hinaus und Anfahrt von See. Regatta (`sailTo` ohne Fahrweg), Tagestörn-Runden und Warten (`hold`) behalten ihre Segel. Die Optis im Jugendtraining fahren mit eigener Animation (`render/jugend-bild.js`) und sind nicht betroffen. Seit W2-37 kreuzen sie draußen (Abschnitt "Kreuzen gegen den Wind").

`segelWunsch` ist, was der Auftrag will (`setSails`), `sailTarget`, was das Boot wirklich führt. `boat:sails` meldet nur echte Wechsel.

## S-Boote

`render/boats/s.js` `animateBoat` stellt Baum, Fender und Flagge nur noch, wenn die gemeinsame Animation fehlt (`state.gemeinsam`, Stufe-0-Strand in `features/anfang.js`). Im Spiel macht das `boat-anim.js`: Baum nach dem Wind, Fender schon vor dem Anlegen und eingedrückt (P96).

## Nebenbei behoben

L-Segelboote wurden mit geborgenen Segeln gebaut (Maß 0,001) und zeigten gesetzte Segel nie: `collectParts` nimmt für Segel jetzt Maß 1 als gesetzt.

## Prüfen

- `node --test tests/segeln.test.mjs`
- Messung im Spiel (Stufe 4, Seed 7, 3x, PC): Bilder mit vollen Segeln unter 35 Grad zum Wind vorher 489, nachher 0; Baum am Wind vorher 0,77 rad, nachher 0,11 rad; vor dem Wind nachher 0,76 rad; Rückwärtsfahrt mit Schraubenwasser vorher 0 von 131, nachher 58 von 58 Bildern. Bilder unter `/mnt/project-files/welle2/W2-04/`.

## Kreuzen gegen den Wind (W2-37)

Seit Paket W2-37 (Ideen `bootsanim` I1, I2, I3) kreuzen Segelboote draußen gegen den Wind, statt die Segel zu bergen. Regeln in `web/js/render/segeln.js` (Winkel, Polare, Reff, Ausweichregeln, Schlagpunkte) und `web/js/render/kreuzen.js` (Zustand je Fahrt), geprüft in `tests/kreuzen.test.mjs`.

| Was | Regel | Zahl |
|---|---|---|
| Wann kreuzen | Bahn voraus (über `max(15 m, 2 L)` gemittelt) näher als 44 Grad am wahren Wind | `KREUZEN_UNTER_GRAD` |
| Schlag | Bug 47 Grad zum Wind, über der Setzgrenze: die Segel bleiben stehen | `KREUZ_GRAD` |
| Kreuzfeld | seitlicher Versatz zur geplanten Bahn, höchstens `clamp(8 + 1,5 L, 12, 32)` m; Wende, wenn ausgereizt oder voraus (halbe und ganze Bootslänge plus 6 m) Land, Steg oder ein Boot liegt | `kreuzBreite` |
| Wende | frühestens 4 s nach der letzten; das Boot dreht langsamer (Ruder 1,3), verliert Fahrt (0,55), das Tuch schlägt, der Baum kommt mittschiffs und geht über; Ereignis `boat:wende` | `WENDE_PAUSE_S` |
| Kein Platz | zweimal in 10 s wegen Enge gewendet: 25 s auf der Bahn (Motor, wenn sie gegen den Wind führt) | `ENGE_S`, `KREUZ_PAUSE_S` |
| Kein Stau | hält ein Kreuzer ein anderes Boot 3 s auf oder steht er selbst 3 s, kreuzt er 25 s nicht | `traffic()` |
| Wo | nur draußen: Überfahrten wie die Segelregel (hinter der Einfahrt, 25 m frei), Runden und Vorbeifahrer mit `kreuzen: true` bei 25 m frei; nicht vor einer Engstelle (Hafeneinfahrt, Rinne auf See) und nicht auf den letzten `kreuzEnde` Metern einer Fahrt; nicht außerhalb des Bildes (Zeitraffer fährt gerade) | `darfKreuzen` |
| Fahrt | Polare: am Wind 0,7, halber Wind 1,0, raum 0,9, vor dem Wind 0,75 der Reisefahrt; Flaute (Wind unter 0,2) gut halb so schnell | `polare` |
| Reffen | ab Starkwind (`ECONOMY.wind.stark`, 0,55) steht das Segel nur zu 0,62; Krängung höchstens wie bei Wind 0,72 | `segelHoehe`, `kraengungsGrenze` |
| Flaute | Überfahrten unter Motor, Runden im Kreis, der Baum pendelt schlaff | `FLAUTE_UNTER` |
| Ausweichen | nur wenn beide auf freiem Wasser sind (`aufSee`): Segel vor Motor, Steuerbordbug vor Backbordbug; sonst wie bisher (Auslaufende zuerst) | `segelVorrang` |

Wer kreuzt:

- Überfahrten (Ablegen hinaus mit `route`, Seeweg `see`): Gäste, Dauerlieger, abreisende Segler.
- Tagestörn-Runden (`hold` mit `runde: true`, ab 12 m Radius): hinauf zur Luvmarke kreuzen, raumschots über eine Seite zur Leemarke, jede Runde auf der anderen Seite. Kleine Kreise unter Segeln (Warten an der Startlinie) wenden am Rand des Windkegels statt durch den Wind zu drehen.
- Regatta (`toerns.js`) und Jugendtraining (`jugend-bild.js`): feste Schläge aus `kreuzPunkte`, nur über freies Wasser.
- Vorbeifahrer (`boats/verkehr.js`, `sailTo` mit `kreuzen: true`).

Messung (Stufe 4, Küste 1, Seed 7, PC, 90 s bei Tempo 30, gleichzeitig main und neu): Proben mit vollen Segeln unter 40 Grad zum Wind im Bild 84 vorher, 34 nachher (Rest: Anlegen und kurze Wartekreise); Segler auf Überfahrt gegen den Wind unter Motor 181 vorher, 46 nachher; 127 Wenden. Stehen und Überlappen schwanken zwischen den Läufen stärker als zwischen main und neu; Kreuzer waren an weniger als 5 % beteiligt. Bilder `/mnt/project-files/welle2/W2-37/`.

## Offen

- Segel in Falten bergen (Idee N1 im Welle-1-Bericht), Klang "Segel schlagen" bei der Wende (Haken `boat:wende`, Ton gehört W2-30/W2-39).
- Gerade Endstrecke vor dem Ziel (letzte `kreuzEnde` Meter) unter Motor; ein letzter Anlieger-Schlag wäre schöner.
- S-Boote drehen auf der Stelle noch ohne Eindampfen in Zügen (nur Schwall am Heck).
