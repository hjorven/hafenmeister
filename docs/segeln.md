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

Die Regeln für Hafen und Gegenwind gelten nur auf Überfahrten: `PathTask` mit Fahrweg (`route`) oder von See (`see`), also Ablegen hinaus und Anfahrt von See. Regatta (`sailTo` ohne Fahrweg), Tagestörn-Runden und Warten (`hold`) behalten ihre Segel. Die Optis im Jugendtraining fahren mit eigener Animation (`render/jugend-bild.js`) und sind nicht betroffen. Kreuzen in Schlägen kommt mit W2-37.

`segelWunsch` ist, was der Auftrag will (`setSails`), `sailTarget`, was das Boot wirklich führt. `boat:sails` meldet nur echte Wechsel.

## S-Boote

`render/boats/s.js` `animateBoat` stellt Baum, Fender und Flagge nur noch, wenn die gemeinsame Animation fehlt (`state.gemeinsam`, Stufe-0-Strand in `features/anfang.js`). Im Spiel macht das `boat-anim.js`: Baum nach dem Wind, Fender schon vor dem Anlegen und eingedrückt (P96).

## Nebenbei behoben

L-Segelboote wurden mit geborgenen Segeln gebaut (Maß 0,001) und zeigten gesetzte Segel nie: `collectParts` nimmt für Segel jetzt Maß 1 als gesetzt.

## Prüfen

- `node --test tests/segeln.test.mjs`
- Messung im Spiel (Stufe 4, Seed 7, 3x, PC): Bilder mit vollen Segeln unter 35 Grad zum Wind vorher 489, nachher 0; Baum am Wind vorher 0,77 rad, nachher 0,11 rad; vor dem Wind nachher 0,76 rad; Rückwärtsfahrt mit Schraubenwasser vorher 0 von 131, nachher 58 von 58 Bildern. Bilder unter `/mnt/project-files/welle2/W2-04/`.

## Offen

- Kreuzen (W2-37), Reffen bei Starkwind, Segel in Falten bergen (Ideen I1, I2, N1 im Welle-1-Bericht).
- S-Boote drehen auf der Stelle noch ohne Eindampfen in Zügen (nur Schwall am Heck).
