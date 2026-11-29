# Stufe 7 Hafenstadt (P70)

Stand: 29.11.2026. Status: gebaut. Paket P70 aus der [Roadmap](roadmap.md), Welle 6. Plan: [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md), Abschnitt 3 (Stufe 7), 6.1, 6.3 und 6.6.

Nach der Regionsfeier („Hafenmeister der Ostsee“ oder „der Nordsee“) geht der Ausbau weiter: Der Seehafen wird zur **Hafenstadt**. Die Saisonziele des Endlosspiels laufen daneben wie bisher.

## So spielt es sich

- **Ausbau Yachthafen Ost:** Erst nach der Regionsfeier steht im Baumenü (Reiter Hafen) und im Ziel-Schild oben links „Nächster Ausbau: Yachthafen Ost“. Ziel: Ruf 4,5, kein Gästeziel. Preis 54.000 €, gebaut in drei Abschnitten (je über Nacht). Das Ziel-Schild zeigt den Ausbau vor den Saisonzielen; danach wieder die Saisonziele.
- **Steg E:** Ein Becken wird östlich des Hafens ins Land gegraben, mit Steg E (Schwimmsteg mit Fingern) und einem Kopf. Insgesamt 28 Plätze: 26 Fingerboxen für L und 2 Stirnplätze für XL am Kopf. Mit dem Ausbau kommen die ersten 12 Boxen; **Steg E verlängern** (14 Boxen, 15.400 €) und **Kopf an Steg E** (2 XL-Plätze, 14.500 €) stehen danach im Reiter Stege. Alle Plätze der Stufe 6 bleiben, wo sie sind.
- **Mehr große Gäste:** Etwa 36 Boote am Tag statt 31, fast die Hälfte der Größe L, jedes zehnte XL.
- **Hafenpromenade mit Läden:** Zwischen Becken und Hafenort liegt eine gepflasterte Promenade. Dort lassen sich **Läden an der Promenade** bauen (Ladenzeile 9.800 €, später Ladenzeile mit Markthalle 21.500 €, ab Ruf 4,4). Crews und Tagesgäste bummeln und kaufen ein (Einnahmen im Tagesabschluss, bei Regen und Sturm weniger), die Markthalle zieht mehr Tagesgäste an und arbeitet mit der Fischhalle zusammen. Neuer Gästewunsch **Bummeln** (Signalflagge U) für Gäste der Größen M bis XL.
- **Hafenort wächst:** Häuser im Hafenort und im Dorf bekommen mehr Geschosse (die halbe Häuserzeile am Hafen ist dreigeschossig).
- **Belegungsplan je Steg:** Mit der Hafenleitstelle steht im Baumenü (Reiter Hafen) unter „Leitstelle weist zu“ der Belegungsplan. Jedes Steg-Schild wechselt beim Antippen: Alle, Segler, Motor, L/XL, Dauer.
  - Leitstelle, Vorschläge des Büros, „Einfahren lassen“ und Boote, die selbst einfahren, nehmen einen passenden Steg lieber und einen Steg mit anderem Plan nur, wenn sonst nichts frei ist.
  - Du selbst darfst jedes Boot überall hinlegen.
  - Gäste an einem Steg, dessen Plan zu ihnen passt, liegen unter Gleichgesinnten und geben 0,25 Anker mehr (nicht bei „Alle“ und „Dauer“).
  - „Dauer“: An diesem Steg liegen keine Gäste (außer als letzte Wahl); Dauerlieger behalten ihren Platz bei jedem Plan.
  - Der Plan gilt für jeden Platz des Stegs, auch für Doppelboxen (P59) und Päckchen. Bojenfeld, Pieren für XXL und feste Plätze (Marine, Seenotkreuzer, Fischer) bekommen keinen Plan.
  - Das Baumenü zeigt, wie viele Boote gerade gegen den Plan liegen.
- **Erfolg:** Messingschild „Hafenstadt“ an der Ehrentafel (jetzt sechs Plätze).
- **Kreativmodus:** Startstufe 1 bis 7. Im Kreativmodus gilt die Regionssperre nicht, der Ausbau zur Hafenstadt geht sofort.

## Zahlen

Alle in `web/js/data/economy.js`, Übersicht in [zahlen.md](zahlen.md): `stufen[5].ausbau` (yachthafen-ost), `stufen[6]` (Hafenstadt), `stegprojekte` e-lang und e-kopf, `services.laeden`, `angebotWunsch.wuensche.bummeln`, `belegungsplan` (`abStufe`, `office`, `anker`, `vorrang`, `fremd`), Stufe-7-Werte in `tagesziele.geld`, `warten.plaetze`, `angebotWunsch.anteil`.

## Technik

- **Plätze:** `skripte/konzeptbilder/hafen_von_oben.py` (Steg E, `BECKEN7`), Export `python3 skripte/liegeplaetze_export.py` nach `web/js/data/harbor.js`. Stufe 1 bis 6 sind unverändert; jeder Platz der Stufe 6 liegt in Stufe 7 an derselben Stelle.
- **Gelände:** `render/landschaft/gelaende.js` gräbt ab Stufe 7 `BECKEN7` (3,8 m tief, nach Norden bis y 220 offen, damit XL-Yachten am Kopf auf jeder Küste Platz haben), pflastert `KAI7` und legt die Promenade in den Wegeplan. `HAFENFLAECHE_OST7` hält Natur und Bewuchs fern. Die Naturecke (P52) zieht nur um, wenn sie im neuen Becken läge (`naturLage(region, 7)`); in Stufe 1 bis 6 bleibt jede Lage wie vorher.
- **Belegungsplan:** Regeln `features/belegungsplan-regeln.js` (Hooks `score` und `rating`), Browser `features/belegungsplan.js` (`game.belegungsplan`), Schalter in `ui/bauen.js`. Spielstand `state.modules.belegungsplan = { stege: { E: 'gross' } }`; ohne Eintrag gilt überall „Alle“, darum keine Umwandlung alter Spielstände (`SAVE_VERSION` bleibt).
- **Hafencode:** `e-lang`, `e-kopf` und `laeden` hinten an die Listen angehängt; alte Codes bleiben gültig.
- **Ziel und Rat:** `ui/oberflaeche.js` zeigt nach der Regionsfeier zuerst den offenen Ausbau, `ui/bauen-rat.js` schlägt nach dem Abschluss wieder Neues vor (Läden), `features/aufstieg.js` nennt den Ausbau in der Regionsfeier.
- **Balancing:** Die Rechnung in `tools/balance.mjs` endet weiter mit dem Regionsabschluss (Stufe 6); der Ausbau zur Hafenstadt zählt nicht hinein.

## Geprüft

- Alle Tests ohne Browser (`bash tests/node-tests.sh`), neu `tests/belegungsplan.test.mjs`, erweitert auf Stufe 7: `stufe7`, `fahrwasser` (jeder Platz auf allen Küsten von der Warteboje erreichbar), `gelaendeform`, `gelaende-vielfalt`, `besuchswege` (Barkasse, Bauplätze), `yachtsteg`, `erfolge`, `kreativ`, `hafencode`, `services`.
- `node tools/liegeplaetze/pruefen.mjs` (alle Stegbilder und Küstenformen bis Stufe 7): 0 Funde.
- `node tools/stegbilder/erzeugen.mjs --pruefen`: alle 12 Varianten bestehen Stufe 1 bis 7.
- `node tools/seeds-pruefen.mjs 20 1` (Ostsee und Nordsee, 15 Küsten, Stufe 1 bis 7): 300 Seeds, 0 durchgefallen.
- Im Spiel an Handy und PC: `?stufe=7&services=alle`, Steg E füllt sich, Belegungsplan im Baumenü, Ziel „Yachthafen Ost“ nach der Regionsfeier. Bilder in `/mnt/project-files/stufe7-p70/`.

## Leistung am Handy (Messung 29.11.2026, vor P68 Teil 2)

`/mnt/project-files/leistung-p68/vergleich.cjs`, iPhone 13, `?stufe=6|7&services=alle&testtempo=150&seed=3`, Startansicht, Detailstufen der Boote an:

| Szene | Dreiecke | Aufrufe | davon Boote (Dreiecke / Aufrufe) | CPU je Bild | Boote |
|---|---|---|---|---|---|
| Stufe 6, voller Hafen | 182.566 | 1.694 | 63.333 / 781 | 6,18 ms | 140 |
| Stufe 7, voller Hafen | 213.420 | 1.925 | 86.338 / 871 | 6,59 ms (+7 %) | 164 |
| Stufe 6, nach 30 s Spiel | 162.034 | 1.401 | 40.551 / 484 | 4,6 bis 5,4 ms | 79 |
| Stufe 7, nach 30 s Spiel | 191.519 | 1.854 | 64.530 / 773 | 7,5 ms | 106 |

Ohne Boote kommt Stufe 7 auf rund 5.000 Dreiecke und 165 Aufrufe mehr (Steg E, Grün-Rot-Schilder der 28 Plätze, Läden, höhere Häuser). Der Rest ist die größere Zahl Boote: In den ersten Sekunden laufen in Stufe 7 viel mehr Boote zugleich ein, und fahrende Boote werden noch einzeln gezeichnet. Im vollen Hafen liegt die Bildzeit 7 % über Stufe 6 und damit im Budget.

## Zum Ausprobieren

- `?stufe=7` Hafenstadt im Testmodus (Region gilt als geschafft), dazu `&services=alle`.
- `?stufe=6`, dann im Spiel die Region abschließen: Ausbau Yachthafen Ost erscheint.
