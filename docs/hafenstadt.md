# Stufe 7 Hafenstadt (P70)

Stand: 29.11.2026. Status: gebaut. Paket P70 aus der [Roadmap](roadmap.md), Welle 6. Plan: [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md), Abschnitt 3 (Stufe 7), 6.1, 6.3 und 6.6.

Nach der Regionsfeier („Hafenmeister der Ostsee“ oder „der Nordsee“) geht der Ausbau weiter: Der Seehafen wird zur **Hafenstadt**. Die Saisonziele des Endlosspiels laufen daneben wie bisher.

## So spielt es sich

- **Ausbau Yachthafen Ost:** Erst nach der Regionsfeier steht im Baumenü (Reiter Hafen) und im Ziel-Schild oben links „Nächster Ausbau: Yachthafen Ost“. Ziel: Ruf 4,5, kein Gästeziel. Preis 120.000 € (seit 29.11., vorher 54.000 €, [balancing.md](balancing.md#langzeitspiel-stufe-7-und-saisonziele-29112026)), gebaut in drei Abschnitten (je über Nacht). Das Ziel-Schild zeigt den Ausbau vor den Saisonzielen; danach wieder die Saisonziele.
- **Steg E:** Ein Becken wird östlich des Hafens ins Land gegraben, mit Steg E (Schwimmsteg mit Fingern) und einem Kopf. Insgesamt 28 Plätze: 26 Fingerboxen für L und 2 Stirnplätze für XL am Kopf. Mit dem Ausbau kommen die ersten 12 Boxen; **Steg E verlängern** (14 Boxen, 38.000 €) und **Kopf an Steg E** (2 XL-Plätze, 32.000 €) stehen danach im Reiter Stege. Alle Plätze der Stufe 6 bleiben, wo sie sind.
- **Mehr große Gäste:** Etwa 36 Boote am Tag statt 31, fast die Hälfte der Größe L, jedes zehnte XL.
- **Hafenpromenade mit Läden:** Zwischen Becken und Hafenort liegt eine gepflasterte Promenade. Dort lassen sich **Läden an der Promenade** bauen (Ladenzeile 14.000 €, später Ladenzeile mit Markthalle 32.000 €, ab Ruf 4,4). Crews und Tagesgäste bummeln und kaufen ein (Einnahmen im Tagesabschluss, bei Regen und Sturm weniger), die Markthalle zieht mehr Tagesgäste an und arbeitet mit der Fischhalle zusammen. Neuer Gästewunsch **Bummeln** (Signalflagge U) für Gäste der Größen M bis XL.
- **Hafenort wächst:** Häuser im Hafenort und im Dorf bekommen mehr Geschosse (die halbe Häuserzeile am Hafen ist dreigeschossig).
- **Belegungsplan je Steg (seit P93, 14.12.2026, schon ab Stufe 4):** Mit der Hafenleitstelle steht im Baumenü (Reiter Hafen) unter „Leitstelle weist zu“ der Belegungsplan. Jedes Steg-Schild wechselt beim Antippen: Alle, Segler, Motor, L/XL, Dauer.
  - Leitstelle, Vorschläge des Büros, „Einfahren lassen“ und Boote, die selbst einfahren, nehmen einen passenden Steg lieber und einen Steg mit anderem Plan nur, wenn sonst nichts frei ist.
  - Du selbst darfst jedes Boot überall hinlegen.
  - Gäste an einem Steg, dessen Plan zu ihnen passt, liegen unter Gleichgesinnten und geben 0,25 Anker mehr (nicht bei „Alle“ und „Dauer“).
  - „Dauer“: Der Steg hält so viele Plätze für Dauerlieger frei, wie Dauerplätze noch erlaubt sind (höchstens ein Viertel aller Plätze, abzüglich der schon vermieteten, W2-18). Dort liegen Gäste nur als letzte Wahl; die übrigen Plätze des Stegs bleiben Gastplätze. Das Baumenü nennt die Zahl („Steg B: 18 von 22 Plätzen für Dauerlieger frei gehalten“). Neue Bewerber fragen meist für einen dieser Plätze an. Dauerlieger behalten ihren Platz bei jedem Plan.
  - XL-Plätze (Kopf von Steg E, Kai) nehmen S- und M-Boote nur als letzte Wahl, mit und ohne Plan (W2-18); der Spieler darf jedes Boot dorthin legen.
  - Der Plan gilt für jeden Platz des Stegs, auch für Doppelboxen (P59) und Päckchen. Bojenfeld, Pieren für XXL und feste Plätze (Marine, Seenotkreuzer, Fischer) bekommen keinen Plan.
  - Das Baumenü zeigt, wie viele Boote gerade gegen den Plan liegen, und wer heute eingewiesen hat (du oder die Leitstelle).
  - Klemmbrett (P93): Legt die Leitstelle einen Gast an einen Platz, an dem weniger seiner Platz-Wünsche erfüllt sind als an einem anderen freien passenden Platz (weil der Plan oder freigehaltene Plätze ihn dorthin schieben), steht in seiner Wunschreihe beim Festmachen ein lila Klemmbrett. Kein Abzug; Umlegen nimmt es weg. Zählung je Tag in `state.stats.heute.zuweisung` (`spieler`, `leitstelle`, `selbst`, `statt`), im Tagesbericht als `zuweisung`.
- **Erfolg:** Messingschild „Hafenstadt“ an der Ehrentafel (jetzt sechs Plätze).
- **Kreativmodus:** Startstufe 1 bis 9 (docs/kreativ.md). Im Kreativmodus gilt die Regionssperre nicht, der Ausbau zur Hafenstadt geht sofort.

## Zahlen

Alle in `web/js/data/economy.js`, Übersicht in [zahlen.md](zahlen.md): `stufen[5].ausbau` (yachthafen-ost), `stufen[6]` (Hafenstadt), `stegprojekte` e-lang und e-kopf, `services.laeden`, `angebotWunsch.wuensche.bummeln`, `belegungsplan` (`abStufe`, `office`, `anker`, `vorrang`, `fremd`), Stufe-7-Werte in `tagesziele.geld`, `warten.plaetze`, `angebotWunsch.anteil`.

## Technik

- **Plätze:** `skripte/konzeptbilder/hafen_von_oben.py` (Steg E, `BECKEN7`), Export `python3 skripte/liegeplaetze_export.py` nach `web/js/data/harbor.js`. Stufe 1 bis 6 sind unverändert; jeder Platz der Stufe 6 liegt in Stufe 7 an derselben Stelle.
- **Gelände:** `render/landschaft/gelaende.js` gräbt ab Stufe 7 `BECKEN7` (3,8 m tief, nach Norden bis y 220 offen, damit XL-Yachten am Kopf auf jeder Küste Platz haben), pflastert `KAI7` und legt die Promenade in den Wegeplan. `HAFENFLAECHE_OST7` hält Natur und Bewuchs fern. Die Naturecke (P52) zieht nur um, wenn sie im neuen Becken läge (`naturLage(region, 7)`); in Stufe 1 bis 6 bleibt jede Lage wie vorher.
- **Belegungsplan:** Regeln `features/belegungsplan-regeln.js` (Hooks `score` und `rating`), Browser `features/belegungsplan.js` (`game.belegungsplan`), Schalter in `ui/bauen/`. Spielstand `state.modules.belegungsplan = { stege: { E: 'gross' } }`; ohne Eintrag gilt überall „Alle“, darum keine Umwandlung alter Spielstände (`SAVE_VERSION` bleibt).
- **Hafencode:** `e-lang`, `e-kopf` und `laeden` hinten an die Listen angehängt; alte Codes bleiben gültig.
- **Ziel und Rat:** `ui/oberflaeche.js` zeigt nach der Regionsfeier zuerst den offenen Ausbau, `ui/bauen-rat.js` schlägt nach dem Abschluss wieder Neues vor (Läden), `features/aufstieg.js` nennt den Ausbau in der Regionsfeier.
- **Balancing:** Die Rechnung in `tools/balance.mjs` endet weiter mit dem Regionsabschluss (Stufe 6); der Ausbau zur Hafenstadt zählt nicht hinein.

## Geprüft

- Alle Tests ohne Browser (`bash tests/node-tests.sh`), neu `tests/belegungsplan.test.mjs`, erweitert auf Stufe 7: `stufe7`, `fahrwasser` (jeder Platz auf allen Küsten von der Warteboje erreichbar), `gelaendeform`, `gelaende-vielfalt`, `besuchswege` (Barkasse, Bauplätze), `yachtsteg`, `erfolge`, `kreativ`, `hafencode`, `services`.
- `node tools/liegeplaetze/pruefen.mjs` (alle Stegbilder und Küstenformen bis Stufe 7): 0 Funde.
- `node tools/stegbilder/erzeugen.mjs --pruefen`: alle 12 Varianten bestehen Stufe 1 bis 7.
- `node tools/seeds-pruefen.mjs 20 1` (Ostsee und Nordsee, 15 Küsten, Stufe 1 bis 7): 300 Seeds, 0 durchgefallen.
- Im Spiel an Handy und PC: `?stufe=7&services=alle`, Steg E füllt sich, Belegungsplan im Baumenü, Ziel „Yachthafen Ost“ nach der Regionsfeier. Bilder in `/mnt/project-files/stufe7-p70/`.

## Leistung am Handy (Messung 29.11.2026, nach P68 Teil 2, PR 473, 479)

`/mnt/project-files/leistung-p68/vergleich.cjs`, iPhone 13, `?stufe=6|7&services=alle&testtempo=150&seed=3`, Startansicht, Detailstufen der Boote an, Sammeln an. Startansicht je Stufe viermal gemessen, voller Hafen einmal (Software-Grafik, Schwankung rund ±5 %):

| Szene | Dreiecke | Aufrufe | davon Boote | CPU je Bild | Boote |
|---|---|---|---|---|---|
| Stufe 6, voller Hafen | 176.398 | 395 | 132 | 4,69 ms | 143 |
| Stufe 7, voller Hafen | 211.085 | 497 | 176 | 4,90 ms (+4 %) | 170 |
| Stufe 6, nach 30 s Spiel (4 Läufe) | 163.000 bis 179.000 | 383 bis 397 | 131 bis 138 | 3,50 bis 3,72 ms, Mittel 3,60 | 63 bis 76 |
| Stufe 7, nach 30 s Spiel (4 Läufe) | 194.000 bis 207.000 | 505 bis 590 | 179 bis 245 | 3,97 bis 4,78 ms, Mittel 4,25 (+18 %, Median +15 %) | 75 bis 90 |

Vor P68 Teil 2 lag Stufe 7 nach 30 s bei 1.854 Aufrufen und 7,5 ms; das Sammeln der festen Teile und das Fahrbild der fahrenden Boote haben das auf rund 520 Aufrufe und 4,2 ms gedrückt.

**Entscheidung (P70):** Maßgeblich ist der volle Hafen in der Startansicht, so sieht ein Spieler Stufe 7 wirklich (er kommt mit vollem Hafen aus Stufe 6): +4 %, im Budget von 10 %. Die ersten 30 Sekunden mit Testtempo 150 sind ein künstlicher Ansturm; dort liegt Stufe 7 noch 15 bis 18 % über Stufe 6. Das kommt fast nur von mehr Booten zugleich (Stufe 7 hat 36 statt 31 Gäste am Tag, dazu Steg E zum Füllen), die neuen Teile selbst (Steg E, 28 Schilder, Läden, höhere Häuser) kosten nach dem Sammeln nur wenige Aufrufe. Weiter drücken lässt sich das bei den Booten (P68, Detailstufen), nicht bei Stufe 7.

## Zum Ausprobieren

- `?stufe=7` Hafenstadt im Testmodus (Region gilt als geschafft), dazu `&services=alle`.
- `?stufe=6`, dann im Spiel die Region abschließen: Ausbau Yachthafen Ost erscheint.
