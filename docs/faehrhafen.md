# Stufe 8 Fährhafen (P71)

Stand: 29.11.2026. Status: gebaut. Paket P71 aus der [Roadmap](roadmap.md), Welle 6. Plan: [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md), Abschnitt 3 (Stufe 8). Vorbild im Aufbau: [hafenstadt.md](hafenstadt.md) (P70).

Aus der Hafenstadt wird der **Fährhafen**: Eine Inselfähre legt an der Kreuzfahrtpier an und fährt nach Fahrplan mehrmals am Tag hinaus und zurück. Die Saisonziele des Endlosspiels laufen daneben wie bisher.

## So spielt es sich

- **Ausbau Fähranleger:** In der Hafenstadt (Stufe 7) steht im Baumenü (Reiter Hafen) und im Ziel-Schild oben links „Nächster Ausbau: Fähranleger“. Ziel: 600 Gäste in der Hafenstadt und Ruf 4,5. Preis 230.000 €, gebaut in drei Abschnitten (je über Nacht). Das Baumenü nennt, was kommt: „Mit dabei: Fährlinie, ab dem ersten Tag in Betrieb.“
- **Fähranleger FA01:** an der Westseite der Kreuzfahrtpier, mit Landklappe am Südende, Dalben im Wasser, Pflasterfläche, Fahrkartenhäuschen und Fahrplantafel. Alle Plätze der Stufe 7 bleiben, wo sie sind.
- **Inselfähre:** eine 52 m lange Doppelendfähre (Autodeck, Passagierdeck, zwei Schornsteine, Klappen an beiden Enden). Sie kommt mit dem Ausbau geschenkt und fährt ab dem ersten Tag nach Fahrplan: zwei Abfahrten am Tag (Vormittag, Nachmittag), mit dem Sommerfahrplan drei. Vor jeder Abfahrt tutet sie, die Klappen gehen hoch, sie läuft nach Norden aus und kommt rund ein Fünftel Tag später zurück, ohne zu wenden (Doppelender). Bis hinter die Pierspitze hält sie ihren Kurs und fährt notfalls quer (Voith-Schneider-Antrieb), erst dann dreht sie auf den Weg nach See. Am Anleger steigen Tagesgäste aus und gehen in den Ort.
- **Sturm und Winter:** Bei Sturm bleibt die Fähre am Anleger, die Abfahrten des Tages fallen aus (keine Einnahmen, keine Strafe), am nächsten Tag fährt sie wieder. Im Winter liegt sie am Anleger.
- **Ausbauten der Fährlinie** (Reiter Services, Gruppe große Schiffe), zusammen 115.000 €:
  - Fährterminal mit Wartehalle (30.000 €): mehr Fahrgäste, Regen schadet weniger, Ruf +0,05.
  - Sommerfahrplan (40.000 €, ab Ruf 4,6): drei Abfahrten am Tag, Fahrradständer und Abfahrtstafel, Ruf +0,05.
  - Autodeck mit Vorstau (45.000 €): Autos auf dem Fährdeck, Vorstauspuren mit wartenden Autos vor jeder Abfahrt, mehr Einnahmen je Abfahrt, Ruf +0,1.
- **Mehr Gäste:** Etwa 36 Boote am Tag wie in der Hafenstadt, aber mehr große (46 % L, 10 % XL).
- **Gästewunsch Inselausflug** (Signalflagge N): Crews der Größen M bis XL wollen einen Tag mit der Fähre zur Insel. Erfüllt, sobald die Fährlinie fährt.
- **Hafenort wächst:** Im Hafenort sind sieben von zehn Häusern dreigeschossig, im Dorf stehen mehr hohe Häuser.
- **Erfolg:** Messingschild „Fährhafen“ an der Ehrentafel (jetzt zwei Reihen zu vier Plätzen).
- **Kreativmodus:** Startstufe 1 bis 8.
- **Weiter zu Stufe 9:** Seit P72 hat der Fährhafen ein Ausbauziel: 700 Gäste, Ruf 4,5 und 40 Abfahrten der Inselfähre, dann das Werftgelände mit Schiffslift für 260.000 € ([werfthafen.md](werfthafen.md)).

## Zahlen

Alle in `web/js/data/economy.js`, Übersicht in [zahlen.md](zahlen.md): `stufen[6].ziel` und `stufen[6].ausbau` (faehranleger), `stufen[7]` (Fährhafen), `platzarten.faehre`, `services.faehre` (`abStufe: 8`, `geschenkt: true`, `besuch.fahrten` = Abfahrten am Tag, `einnahme` und `gaeste` je Abfahrt), `angebotWunsch.wuensche.insel`, `angebotWunsch.anteil[8]`, `verschoenern.anstrich.kosten[7]`. Messung: [balancing.md](balancing.md), Abschnitt „Langzeitspiel: Stufe 8 Fährhafen“.

## Technik

- **Platz:** `skripte/konzeptbilder/hafen_von_oben.py` (`kind == 'ferry'`, `FAEHRE_START`), Export `python3 skripte/liegeplaetze_export.py` nach `web/js/data/harbor.js` (Steg FA, Platzart `faehre`, Klasse XXL). Stufe 1 bis 7 sind unverändert; Stufe 8 = Stufe 7 plus FA01. Die Liegewanne der Kreuzfahrtpier (`PIERWANNE6`) ist auf allen Küsten tief genug; die Ankerreihe der Traditionssegler (x -195) bleibt 8 m entfernt.
- **Service:** `data/services.js` (Texte, Lage, Stufennamen), Regeln `services/rules.js`: `geschenke(z, kontext)` baut geschenkte erste Stufen, sobald der Hafen `abStufe` erreicht (Aufruf in `render/services.js`, Meldung `services:gebaut` mit `geschenkt: true`); `tagesabschluss` rechnet `fahrten` Abfahrten, zählt sie in `z.anzahl.faehre` (Ziel für P72) und meldet bei Sturm `out.ausfall` (`services:ausfall`).
- **Fahrplan und Fahrt:** `data/besuchswege.js` `AUFTRITTE.faehre` (`jedenTag`, `fahrplan` je Abfahrtszahl, `doppelend`), `faehrplan(n)`. `render/services-besuch.js` fährt die Fähre nach Fahrplan (`fahrplan`-Zweig in `seeAnteil`), dreht sie als Doppelender nicht um, bewegt Klappen und Autos, tutet beim Ablegen (`boat:horn`, `faehre:ablegen`, `faehre:angelegt`); `game.services.besuche.faehre()` gibt Lage, Fahrplan und Stand.
- **Modelle:** `render/services-models.js` `inselfaehre()` (Fähre) und `faehre(stufe)` (Anleger, Terminal, Vorstau). Bewegliche Teile tragen `userData.nichtSammeln`.
- **Tagesgäste:** `render/services-wirkung.js` lässt am Anleger FA01 bis zu 40 Fahrgäste aussteigen.
- **Hafencode:** `faehre` hinten an `SERVICES_V1` angehängt; alte Codes bleiben gültig.
- **Weg der Fähre:** `wege()` in `render/services-besuch.js` rechnet für die Fähre jede mögliche Fahrt so durch, wie `pose()` sie fährt (`faehreKontakt`: Land, Stege, Plätze, fremde Liegewannen mit 2 m Rand), und nimmt die erste ohne Berührung: wie weit sie quer fährt (`QUER`, `querBis`, `querUeber`), wie weit sie geradeaus nach Norden fährt und mit wie viel Abstand der Weg draußen sucht. Reicht das nicht (Küste 4, hinter der Pierspitze flach), fährt sie quer an eine Stelle mit freiem Drehkreis (`faehreDrehpunkt`).
- **Prüfwerkzeug:** `tools/grossschiffe/pruefen.cjs` kennt die Wanne der Fähre (ab Stufe 8). Seit 29.11. zählt jeder Rumpfpunkt auf einem Steg, einer Pier, einem Liegeplatz oder in einer fremden Liegewanne als Fund (vorher nur Hinweis); `--nur-land` zählt wie früher nur Land.

## Geprüft

- Alle Tests ohne Browser, erweitert auf Stufe 8: `stufe7`, `besuchswege` (Fährweg im tiefen Wasser auf allen Küsten und Stegbildern), `erfolge` (Schild Fährhafen), `services` (geschenkt, Abfahrten, Sturm), `gaestewuensche`, `kreativ`, `yachtsteg`, `verschoenern`, `balance`, `zahlen`.
- `node tools/liegeplaetze/pruefen.mjs`: 0 Funde. `node tools/stegbilder/erzeugen.mjs --pruefen`: alle 12 Varianten bestehen Stufe 1 bis 8. `node tools/seeds-pruefen.mjs 20 1` (Stufe 1 bis 8): 300 Seeds, 0 durchgefallen.
- `node tools/grossschiffe/pruefen.cjs --stufe 8 --kuesten 1-15 --seeds 1,2,3`: Die Fähre berührt auf keiner Küste Land, Steg, Pier, Platz oder eine fremde Liegewanne. (Kartenprüfung 29.11.: Vorher streifte sie beim Einlaufen mit 3 Rumpfpunkten Pier P, auf Küste 11 mit 11 Punkten und quer durch die Wanne des Kreuzfahrtschiffs; das Werkzeug zählte Stege nur als Hinweis.)
- Im Spiel an Handy (iPhone 13) und PC: `?stufe=8&services=alle`, Fähre am Anleger, Ablegen mit Horn und Klappen, Rückkehr, 40 Tagesgäste am Anleger, Vorstau vor der Abfahrt, keine Fehler in der Konsole. Bilder in `/mnt/project-files/ausbau-p71/`.

## Leistung am Handy (Messung 29.11.2026)

`/mnt/project-files/leistung-p68/vergleich.cjs`, iPhone 13, `?stufe=7|8&services=alle&testtempo=150&seed=3`, Startansicht, je Stufe zweimal (Software-Grafik, die Zahl der Boote schwankt):

| Stufe | Dreiecke | Aufrufe | CPU je Bild | Boote |
|---|---|---|---|---|
| 7 | 209.000 / 226.000 | 517 / 666 | 2,9 / 4,3 ms | 104 / 98 |
| 8 | 209.000 / 222.000 | 599 / 572 | 3,4 / 3,9 ms | 104 / 105 |

Stufe 8 liegt im Mittel gleichauf mit Stufe 7 (Budget: höchstens rund 10 % mehr). Die Fähre bewegt sich und wird darum nicht von `render/sammler.js` gesammelt; ihre Teile sind je Material zu einem Netz zusammengefasst (`zusammenfassen` in `render/services-models.js`), Klappen und Autos je eine eigene Gruppe.
