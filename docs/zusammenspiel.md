# Zusammenspiel nach Welle 0 (P85)

Jorvens Auftrag vom 14.11.2026: Prüfen, ob alles im Zusammenspiel funktioniert, ob alle Features noch da sind, ob neue Features im Spiel wirklich genutzt werden, ob alles aus Welle 1 wirklich gefixt ist und ob etwas übersehen wurde. Drei Threads, je Bereich ein Abschnitt in dieser Datei ([Arbeitsplan Abschnitt 3a](arbeitsplan.md)).

## Kernschleife und Regeln (Zusammenspiel 1)

Stand: 20.11.2026, gemessen auf `main` bei `64cbe84` (nach PR 348).

### Wie gemessen wurde

Ein Zähllauf spielt das echte Spiel im Browser im Zeitraffer von Tag 1 bis zum Abschlussziel der Stufe 6 und zählt jedes Ereignis, das Regeln und Module melden (`game.emit`), samt Merkmalen. Beispiel: `sim:collected.hand=true` heißt "Münze von Hand eingestrichen", `sim:moored.paeckchen=ja` heißt "längsseits im Päckchen festgemacht". So steht für jede Regel da, wie oft sie in einem ganzen Spiel wirklich greift. Beim ersten Auftreten jeder wichtigen Regel entsteht ein Bild.

Zwei Spieler:

- **aktiv** spielt wie ein Mensch: weist drei von vier Booten an der Boje selbst zu (Wunschplatz zuerst, bei vollem Hafen ins Päckchen), lässt jedes vierte selbst einfahren, überlässt dem Hafenbüro, was es selbst zuweist, kassiert zwei von drei Münzen von Hand (den Rest holt der Rundgang), wählt jeden Morgen ein Tagesziel, hält für jede zweite Funk-Anmeldung eine Box frei, legt Gäste in eine bessere Box um, vergibt alle fünf Tage einen Dauerplatz, weist ab, wenn alle Bojen voll sind und nichts passt, und kauft alles über das Bauen-Menü (Vorschau, Knopf "Bauen für ...", Ausbau in Bauabschnitten, Nachrüsten, Doppelboxen).
- **passiv** ist der Zeitraffer-Bot: kassiert alles sofort, weist nie zu, kauft direkt über die Regeln. Er zeigt, was ohne Zutun des Spielers passiert.

Befehle (im Hauptordner, einmal vorher `cd tests && npm ci && cd ..`):

```bash
node tools/zusammenspiel/kernschleife.cjs --spieler aktiv --geraet pc --gelaende 2 --seed 11 --minuten 100 --out /tmp/zs/aktiv-pc-k2
node tools/zusammenspiel/kernschleife.cjs --spieler passiv --geraet pc --gelaende 13 --seed 7 --minuten 100 --out /tmp/zs/passiv-pc-k13
node tools/zusammenspiel/bericht.cjs /tmp/zs
```

Ein Lauf dauert im Container 11 bis 15 Minuten, zwei gleichzeitig gehen. Der Bericht steht dann in `/tmp/zs/bericht.md` (Regeln, Bojen je Stufe, Aktionen, Summen, alle Zähler). Optionen wie beim Zeitraffer: `--geraet pc|handy|handyquer|tablet`, `--tempo`, `--bis`, `--gelaende`, `--seed`, `--stegbild`, `--web`.

Läufe dieser Messung (alle Bilder und `ergebnis.json` unter `/mnt/project-files/zusammenspiel/2026-11-20-64cbe84/`):

| Lauf | Spieler | Gerät | Küste | Ziel Stufe 6 erreicht | Konsolenfehler |
|---|---|---|---|---|---|
| aktiv-pc-k2 | aktiv | PC | 2 Offene Bucht, Seed 11 | Tag 114 | 0 |
| aktiv-handy-k8 | aktiv | Handy | 8 Förde, Seed 22 | Tag 113 | 0 |
| passiv-pc-k13 | passiv | PC | 13 (echte Küste), Seed 7 | Tag 100 | 0 |
| passiv-pc-k2-alt | passiv | PC | 2 Offene Bucht, Seed 11, Stand `cd533e4` (15.11.) | Tag 103 | 0 |

Aufstieg (Tag): aktiv PC 6 / 22 / 45 / 69 / 101, aktiv Handy 6 / 21 / 44 / 68 / 100, passiv 6 / 17 / 39 / 62 / 88. Der aktive Spieler ist langsamer, weil er über das Bauen-Menü baut: Der Ausbau läuft dort in Bauabschnitten (P18), jeder über Nacht, und er kauft auch Nachrüsten und Angebote. Die Rechnung in `tools/balance.mjs` und der Zeitraffer überspringen die Bauabschnitte; ein echtes Spiel dauert darum rund 10 Spieltage länger als dort gerechnet.

![Abschlussziel Stufe 6 am PC, aktiver Spieler, Tag 113](zusammenspiel/kern-pc-ziel-stufe6.jpg)

### Welle 1 und 2 im laufenden Spiel

Zahlen: wie oft die Regel in einem ganzen Spiel gegriffen hat (aktiv PC / aktiv Handy / passiv Küste 13). "-" heißt: der passive Spieler handelt dort nie selbst, 0 ist erwartet.

| Paket | Punkt | Im Spiel gesehen | Anzahl | Ergebnis |
|---|---|---|---|---|
| P01 Ü1, Ü20 | Dauerplatz vergeben, Pacht | Dauerplatz vergeben; Pacht der Dauerlieger und Fischer | 17 / 17 / -; Pacht 195 / 194 / 170 | ja |
| P02 Ü2, Ü11 | Hafenbüro: Sonderfälle bleiben beim Spieler, Büro weist zu | Sonderfall ab Stufe 4; Spieler überlässt dem Büro 283 Boote (aktiv PC) | 172 / 210 / 151 | ja |
| P04 Ü4 | Großschiffbesuche zählen fürs Abschlussziel | Besuche; Ziel "6 große Schiffe" erreicht | 34 / 32 / 34 | ja |
| P05 Ü5 | Boote auf wegfallenden Plätzen | Umzug beim Ausbau (`grund: umbau`); Abreise wegen Umbau | 8 / 9 / 11; 0 / 1 / 0 | ja (Abreise ist der Randfall ohne Ersatzbox) |
| P06 Ü6, Ü24 | eine Quelle für Zahlen, Regeltests | nicht im Spiel sichtbar; `tests/regeln.mjs`, `node tools/zahlen.mjs` | - | über die Tests |
| P07 Ü7 | Tempo | Oberfläche, Bereich 2 | - | Bereich 2 |
| P08 | Doku | - | - | Bereich 2 |
| P09 Ü25 | Speichern und Laden | Zeitraffer prüft nach jedem Aufstieg und alle 40 Tage ([zeitraffer.md](zeitraffer.md)) | - | dort |
| P10 Ü8 | Selbst-Einfahren nach 8 s | an der Boje; direkt, wenn alle Bojen voll | 473 / 512 / 1069; direkt 95 / 150 / 156 | ja |
| P10 | Zuweisen von Hand | festgemacht mit `hand` | 531 / 510 / - | ja |
| P10 Ü9 | Wunschplätze | Spieler wählt Wunschplatz (gold) 66-mal; Liegegeld mit mindestens einem erfüllten Platz-Wunsch | 795 / 809 / 740 | ja |
| P10 Ü13 | Abweisen und Wegfahren | abgewiesen; weggefahren (Geduld, Bojen voll, spät) | 29 / 24 / -; 779 / 731 / 578 | ja |
| P11 Ü10 | Wünsche über dem Boot, Vorschau | Ankunftsvorschau und Funk-Anmeldung | angemeldet 93 / 93 / 80 | ja |
| Liegegeld | Liegegeld beim Festmachen, Bändchen | fällig beim Festmachen | 3193 / 3271 / 2992 | ja |
| P12 Ü12, B5 | Kassieren, Rundgang, Trinkgeld | von Hand; Rundgang am Abend; Trinkgeld großer Boote | 725 / 743 / 1094; 357 / 401 / -; 18.146 € / 17.678 € / 25.134 € | ja |
| B | Ehrlichkeitskasse, Bojengeld | Kasse für Kurzhalter am Abend; Bojengeld | 168 / 172 / -; 74 / 80 / 69 | ja |
| P13 Ü14 | Tagesziele, Wochenziele | gewählt; erreicht; Wochenziel erreicht | 102 / 101 / -; 61 / 54 / -; 10 / 8 / 12 | ja |
| P14 Ü21 | Bewertung im Gästebuch | Bewertungsblase | 2550 / 2521 / 2234 | ja |
| P15 Ü22 | Tagesabschluss | Bericht an jedem der rund 100 Tagesenden; Karte oder Zettel gesehen | ja (Bild) | ja, siehe Hinweis 4 |
| P16 Ü23 | Aufstieg und Abschluss feiern | 5 Aufstiege mit Feier, Abschluss "Hafenmeister der Ostsee" | 5 / 5 / 5; 1 / 1 / 1 | ja |
| P17 Ü15, Ü16 | Start und Takt | geschenktes WC beim ersten Bauen (`bauen:geschenk`), Stufe 1 in 6 Tagen | 1 / 1 / - | ja |
| P18 Ü18 | Ausbau in Bauabschnitten | beauftragt; fertig über Nacht; alles über das Bauen-Menü | 10 / 10 / -; 6 / 6 / -; 98 / 98 / - | ja |
| P19 Ü17 | Ruf, Auszeichnung | Auszeichnung steigt; sinkt | 5 / 5 / 3; 2 / 2 / 0 | ja |
| P20 Ü19 | Winter | Winterpause mit Karte, rund 6 Winter je Spiel | 6 / 6 / 7 | ja (G5 und H5-Rest offen, P20-Rest) |
| P21 | Logbuch | neue Einträge | 81 / 84 / 81 | ja |
| P22 | Erfolge | erreicht in einem Spiel | 28 / 28 / 27 | ja |

Weitere Features der Kernschleife, die neu dazukamen, kommen in einem normalen Spiel alle vor:

| Feature | Anzahl (aktiv PC / aktiv Handy / passiv) |
|---|---|
| Kurzhalter (Liegegeld ohne Nacht, P86) | 1005 / 1022 / 904 |
| Tagestörn der Gäste | 734 / 752 / 722 |
| Päckchen längsseits (P27) | 62 / 65 / - |
| Umlegen von Hand (P33) | 5 / 6 / - |
| Funk: Box freigehalten und genutzt (P28) | 69 und 69 / 67 und 67 / - |
| Steg nachgerüstet (P30) | 11 / 11 / - |
| Ereignisse (P24) | 42 / 42 / 36 |
| Bootsgeschichten (P86) | 63 / 62 / 60 |

Nicht von den Läufen erreicht, weil der Spieler-Bot es nicht macht: Trinkgeld beim langen Wischen über Münzen (`sim:strokeTip`, Geste, geprüft in `tests/specs/`).

![Bauabschnitt fertig, während die Winterpause-Karte offen ist](zusammenspiel/kern-pc-bauabschnitt-winter.jpg)

![Handy: Funk-Anmeldung, Box freigehalten (Knopf "Funk" oben rechts)](zusammenspiel/kern-handy-funk-freigehalten.jpg)

### Funde

| Nr | Prio | Fund | Beleg | Was passiert |
|---|---|---|---|---|
| K1 | B | **Bojen ab Stufe 4 oft schon belegt, bevor jemand dort ankommt.** Die Warteplätze zählen ab der Ankunft weit draußen; mit der langen Anreise sind sie die meiste Zeit von Booten auf der Anfahrt belegt. Neue Boote fahren dann direkt in eine Box oder drehen ab, ohne je zu sehen zu sein. | Stand 15.11. (`cd533e4`), passiv: Stufe 5 nur 39 von 860 Ankünften an einer Boje, 472 direkt, 242 abgedreht; Stufe 6 3 von 438. Probe `?stufe=5` auf `64cbe84`: 12 Proben über 8 Tage, jedes Mal 8 von 8 Warteplätzen belegt, 0 bis 1 Boot an der Boje. Auf `64cbe84` im ganzen Spiel milder: Stufe 5 an der Boje 194 bis 303 von rund 1000, abgedreht 73 bis 137. | an "Staus an Bojen und Ankerfeld auflösen" (P66) gemeldet; `sim.js` dort nicht selbst geändert |
| K2 | B | **Jeder zufriedene Gast wird Stammgast.** `stammgaeste.abBewertung` ist 4, aber neun von zehn Abreisen bekommen 4,5 oder 5 Anker. So gibt es rund 1500 "neue Stammgäste" je Spiel, die Liste (höchstens 40) wechselt ständig, und der Erfolg "25 Stammgäste" ist kein Ziel mehr. | `stammgast:neu` 1564 / 1611 / 1435 je Spiel; Notenverteilung `sim:departed.note` | Vorschlag: `abBewertung: 5` oder Stammgast erst ab dem zweiten Besuch. Zahl in `economy.js`, darum über den Services-Thread (einziger an `economy.js`) |
| K3 | C | **`einstieg:ende` kam nach dem Einstieg bei jedem Anlegen und Kassieren erneut** (rund 6000-mal je Spiel), und jedes Mal rechnete das Bauen-Menü den Tipp "Als Nächstes" neu. | Zähler `einstieg:ende` 53 / 379 / 1080 / 1468 / 2025 / 961 je Stufe | behoben in diesem PR (`features/einstieg.js`: nur beim Übergang zu "fertig") |
| K4 | C | Rechnung und Zeitraffer kennen die Bauabschnitte nicht: Ein Spieler, der über das Bauen-Menü baut, erreicht das Ziel rund 10 Spieltage später (Tag 113 statt 100 bis 103). | Aufstiegstage oben | Hinweis für das Balancing (`tools/balance.mjs`), kein Fehler im Spiel |
| K5 | C | Doppelbox und Rückbau standen dauerhaft im Bauen-Menü; wer beides abwechselnd kaufte, zahlte jedes Mal (990 € und Rückbau). | erster Lauf des aktiven Spielers: 15 Umbauten und 14 Rückbauten | erledigt (PR 356): Doppelbox nur, solange am Steg keine freie Doppelbox steht; Rückbau nur, wenn eine Doppelbox frei ist und alle schmalen Boxen belegt sind |

Hinweise zur Messung:

1. Ereignisse, die nur der aktive Spieler auslöst (Zuweisen von Hand, Päckchen, Umlegen, Funk, Dauerplatz, Tagesziele), kommen beim passiven Spieler nicht vor; das ist erwartet.
2. Die Ehrlichkeitskasse greift nur, wenn Münzen liegen bleiben. Der passive Spieler kassiert alles sofort, darum dort 0.
3. Die Bilder "beim ersten Auftreten" entstehen beim nächsten Abfragen (bis 0,7 s Echtzeit, bei Tempo 500 einige Spielminuten später). Sie zeigen den Hafen kurz nach der Regel, nicht immer den Augenblick selbst.
4. Tagesabschluss-Karte und -Zettel bleiben in echter Zeit stehen (Sekunden). Bei Tempo 500 läuft in dieser Zeit ein ganzer Spieltag, darum meldet der Zettel nur selten "fertig". Das ist eine Eigenheit des Zeitraffers, im Spiel bei 1x bis 8x nicht.

---

## Oberfläche und Geräte (Zusammenspiel 2)

Stand 20.11.2026 (Nachfunde F4 am selben Abend, F6 am 21.11.), Thread "Zusammenspiel prüfen: Oberfläche und Geräte". Geprüft auf `main` nach PR 345, im laufenden Spiel (`?stufe=3&seed=7`, Ostsee, Tag 1) auf fünf Geräten: iPhone 13 hochkant (390 x 664) und quer (750 x 342), Galaxy Tab S4 hochkant (712 x 1138) und quer, PC 1440 x 900.

### Wie geprüft wurde

| Prüfung | Werkzeug | Umfang |
|---|---|---|
| Jede Taste drücken, bis drei Ebenen tief (Taste, was sie öffnet, was darin steht), je Weg ein Bild | `node tools/zusammenspiel/oberflaeche.cjs <ordner> <gerät>` | Handy hoch 86 Wege, Handy quer 86, Tablet hoch 81, PC 70. Gleichartige Tasten (Listenzeilen, Bauplätze) zweimal je Art. Gesperrt: alles, was den Spielstand löscht oder die Seite verlässt |
| Bei jedem Weg: Taste verdeckt (3 von 5 Punkten unter etwas anderem), ragt aus dem Bild, am Touchgerät kleiner als 40 px, Schrift nicht Pixelify Sans, Text unter 11 px | dasselbe Werkzeug, `bericht.json` | alle sichtbaren Tasten und Texte |
| Jede Taste aus der PC-Tastenhilfe (`?`) einmal drücken und prüfen, ob passiert, was dort steht | `node tools/zusammenspiel/tasten.cjs` | 40 Tasten |
| Verdeckte Spielfläche je Gerät und Lage | `node tools/zusammenspiel/bilder.cjs <ordner>` (Raster aus `tools/verdeckung/`) | 7 Lagen x 5 Geräte, Bilder in doppelter Auflösung |
| Texte in Hilfe, Einstieg, Bauen-Rat und Tastenhilfe gegen den Code | von Hand | alle Sätze, die eine Taste, ein Tempo oder eine Regel versprechen |

Server für alle Werkzeuge: `bash tools/build-pages.sh && (cd tests && node server.mjs 4180)`.

### Ergebnis

- **Schrift:** Kein einziger sichtbarer Text auf keinem Gerät ist nicht Pixelify Sans, auch nicht Ziffern und Euro. Keine Texte unter 11 px (nur unsichtbare Vorlesetexte mit 0 px).
- **PC-Tasten:** Alle 40 Tasten der Tastenhilfe wirken wie beschrieben (F, G, Leertaste, B, N, J, T, M, P, L, ?, F1, Esc, Q, E, R, V, Bild auf/ab, +, -, W A S D, Pfeile, 0, Pos1, 1 bis 9, Tab, Enter). W und Pfeil links bewegen am Kartenrand nichts, weil die Kamera dort schon an der Grenze steht; das ist gewollt.
- **Verdeckt:** Wichtige Tasten werden nur von Tafeln verdeckt, die der Spieler selbst geöffnet hat und die ein Schließen-Kreuz haben (Logbuch, Gästebuch, Hilfe, Einstellungen, Statistik). Keine schwebende Meldung liegt über Zeit, Bauen, Geld oder Menü.
- **Kein Text zu etwas, das es nicht gibt:** Zwei Sätze in der Hilfe stimmten nicht mehr (Funde 1 und 2), sonst passt jeder geprüfte Satz zu dem, was im Spiel passiert.
- **Alle Oberflächen-Features noch da:** Meldeplatz, Einstieg (6 Schritte), Hilfe, Einstellungen (5 Schalter), Tempo (Pause, 1x, 3x, 8x), Bauen mit Reitern, Vorschau, Bestätigung und Rückgängig, Logbuch mit Booten, Chronik, Erfolgen, Geschichten, Gästebuch über den Ruf, Fotomodus mit "Bild sichern" und "Rundflug", Ton-Fenster mit vier Reglern, Spielstand, Statistik, Tagesabschluss mit Blättern, Tagesziele mit drei Karten, Stufenziel mit "Im Baumenü ansehen", Wetter mit Vorhersage. Jedes öffnet sich auf jedem Gerät und lässt sich wieder schließen.
- **Offline-Start:** abgedeckt durch die bestehenden Tests `tests/offline.test.mjs` und `tests/specs/offline.spec.mjs` (laufen in `bash tests/pruefen.sh`).

### Funde und was damit passiert ist

| Nr | Fund | Gerät | Behoben |
|---|---|---|---|
| 1 | Hilfe "Zeit": "Kommt ein Boot an die Boje, schaltet 8x von selbst zurück." Seit Jorvens Entscheidung vom 14.11. bremst nichts mehr automatisch | alle | Text sagt jetzt: Das Tempo bleibt, bis du selbst ein anderes wählst; nur Bauen und Spielstand halten die Zeit kurz an. Am PC zusätzlich G für 8x und die Leertaste (`features/hilfe.js`) |
| 2 | Hilfe "Tagesziele": "Links stehen drei kleine Ziele, die etwas Geld bringen". Tatsächlich wählt man eins von drei, und die Belohnung ist Geld, Bau-Gutschein, Deko oder Ruf | alle | Text an das Spiel angepasst |
| 3 | Logbuch: Die vier Reiter (Boote, Chronik, Erfolge, Geschichten) passen hochkant nicht in eine Zeile; der vierte war halb unter dem Schließen-Kreuz, ohne Hinweis, dass man seitlich schieben kann | Handy hoch | Reiter brechen hochkant in eine zweite Zeile um (`css/logbuch.css`) |
| 4 | Baumenü am Tablet hochkant fast bildschirmhoch (bis 927 von 1138 px): Bauplätze und Preisschilder waren nicht zu sehen | Tablet hoch | höchstens halbe Bildhöhe wie am Handy; Hafen und Schilder bleiben darüber sichtbar (`css/oberflaeche.css`) |
| 5 | Ruf (öffnet das Gästebuch) nur 25 px hoch | Handy, Tablet | Trefferfläche reicht am Touchgerät über das ganze Statusschild (`css/gaestebuch.css`) |
| 6 | Bauplätze als Punkt (wenn für ein Schild kein Platz ist) nur 22 x 22 px | Handy, Tablet | sieht gleich aus, nimmt den Finger aber auf 40 px an (`css/oberflaeche.css`, `ui/bauen.js`) |
| 7 | Tagesabschluss: Blättern-Pfeile 34 x 34 px | Handy hoch und quer, Tablet 36 px | 40 x 40 (`css/tagesabschluss.css`) |
| 8 | Einstellungen "Boote fahren selbst ein": Normal, Langsam, Nie 36 px hoch | Handy | 40 px (`css/oberflaeche.css`) |
| 9 | Baumenü: Reiter 38 px, "Rückgängig (10 s)" 32 px, Zeilen quer 36 px | Handy, Tablet, quer | Reiter 40, Rückgängig 40 (man hat nur 10 s), Zeilen quer 40 (`ui/bauen.js`, `css/ui-phone.css`) |
| 10 | Statistik am ersten Tag: zwei große leere gelbe Kästen ohne Erklärung | alle | Ein Satz, bis die ersten Boote zahlen (`ui/statistik.js`) |
| 11 | Tagesziel-Karten trennen kurze Wörter ("Wunsch Es-sen") | Handy | Silbentrennung erst ab Wörtern mit 8 Buchstaben (`features/tagesziele.js`) |
| 12 | Doku `ui/oberflaeche.md`: Menü-Liste ohne Tagesabschluss, Statistik, Hilfe, Einstellungen, Gästebuch, Logbuch; Tastenliste ohne G, K, N, J, T, R, V; Satz "Ziffern bleiben in der Systemschrift" (seit PR 282 falsch) | Doku | nachgezogen |
| 13 | Nachfund aus dem Schichttest (F4, 20.11.): Die Funk-Liste rechts lag über den Wartebojen am Kartenrand, ein wartendes Boot ließ sich in der Übersicht nicht antippen | Tablet quer (alle Geräte möglich) | Liegt ein wartendes Boot unter der Liste, wird sie durchlässig: blass, Tipps gehen hindurch zum Boot, der Kopf "Funk" bleibt bedienbar. Nachgemessen: Tipp auf das Boot unter der Liste trifft jetzt das Spiel (`ui/vorschau.js`, Bild `zusammenspiel/oberflaeche/f4-tabletquer-funk-durchlaessig.png`) |
| 14 | Nachfund aus dem Schichttest (F6, 21.11.): Am Handy hochkant (Pixel 7) lag die Funk-Anmeldung halb über der Zeitsteuerung, und der Knopf "Einfahren" ragte rechts aus dem Bild, wenn das Boot am Rand wartete | Handy hoch | Der Knopf "Einfahren" bleibt immer ganz im Bild, mindestens 8 px vom Rand; liegt das Boot ganz oben, steht er darunter (`ui/gesten.js`). Ragte er hinaus, wurde die Seite breiter, das Handy zoomte heraus und die Zeitsteuerung rutschte unter die Meldung (im Schichttest: Seite 431 x 878 statt 412 x 839, Zeit bei 809 bis 855). Zusätzlich rechnet der Meldeplatz die Zeitsteuerung auch dann mit, wenn sie hinter einer offenen Tafel links kurz versteckt ist, damit die Meldung beim Schließen nicht auf Pause und Tempo steht (`ui/meldungen.js`). Nachgemessen am Pixel 7: Knopf am rechten Rand 289 bis 404 von 412, am linken 8 bis 123; Meldung endet bei 728, Zeitsteuerung beginnt bei 736, alle vier Zeitknöpfe frei antippbar |

Bewusst so gelassen (kein Fund):

- Reiter im Baumenü quer 36 px und Knöpfe im Einstiegs-Tipp quer 36 px: Am Handy quer sind nur 342 px Höhe; 40 px würden die Liste um eine Zeile kürzen. Beide sind breit genug (über 60 px), der Finger trifft sie.
- Säulen der Statistik und Zeilen der Tagesabschluss-Chronik (22 bis 29 px hoch): Listen, die über die ganze Breite gehen; man tippt sie nur zum Nachlesen.
- Ein Boot im Einstieg wartet anfangs noch draußen, bevor es an der Boje ist; der Kreis folgt ihm. Der Einstieg selbst ist mit `tests/specs/einstieg.spec.mjs` abgedeckt (jedes Hinweisziel existiert, kein Text zu Gelöschtem).

Gemeldet statt selbst behoben: nichts. Zu Booten und Wegen ist bei dieser Prüfung nichts aufgefallen, was nicht schon P66 oder P84 ist.

### Verdeckte Spielfläche je Gerät

Anteil der Bildfläche in Prozent, an dem nicht der Hafen zu sehen ist (Raster 6 px, wie [ui/verdeckung.md](ui/verdeckung.md)), nach den Fixes:

| Lage | Handy hoch | Handy quer | Tablet hoch | Tablet quer | PC |
|---|---|---|---|---|---|
| Grundansicht | 29,6 | 27,9 | 12,2 | 12,2 | 6,3 |
| Menü offen | 65,8 | 65,3 | 27,6 | 27,6 | 16,2 |
| Bauen | 67,2 | 62,6 | 51,4 | 39,3 | 31,3 |
| Logbuch (Vollbild-Tafel mit Abdunklung) | 100 | 100 | 100 | 100 | 100 |
| Hilfe | 79 | 65,4 | 72,5 | 57,3 | 43,3 |
| Einstellungen | 80 | 72,6 | 42,7 | 38,3 | 22 |
| Tagesziel-Wahl | 50,4 | 53,1 | 24,3 | 25 | 13,7 |

Die Grundansicht liegt am Handy bei 30 und 28 %, wie nach PR 261 und 282 (32 und 30 %). Bauen am Tablet hochkant fiel durch Fund 4 von fast ganz bedeckt auf 51 %. Logbuch, Hilfe und Einstellungen sind Tafeln, die man selbst öffnet und mit einem Tipp schließt; sie dürfen viel verdecken.

### Bilder

Alle Bilder liegen in den Projektdateien unter `zusammenspiel/oberflaeche/`: je Gerät Grundansicht, Menü, Bauen, Logbuch, Hilfe, Einstellungen, Tagesziel-Wahl (`<gerät>-<lage>.png`), dazu die Bilder aller gedrückten Wege (`wege/<gerät>/`, Liste in `wege/<gerät>/bericht.json`).

---

## Ausbauten je Küste (Zusammenspiel 3, Teil 1)

Stand 21.11.2026, Thread "Unnötige Ausbauten je Küste finden". Jorvens Frage vom 21.11.: Werden auf manchen Karten manche Ausbauten gar nicht gebraucht, oder tun sie dort nichts? Sein Beispiel aus einem neuen Spiel: Den Durchstich zur Ostsee gibt es durch die neuen Küsten nicht überall, oder er wird dort nicht gebraucht.

### Wie geprüft wurde

| Prüfung | Werkzeug | Umfang |
|---|---|---|
| Was der Ausbau zu Stufe 3 auf jeder Küste baut: Liegt am Engpass Land (Nehrung) oder schon offenes Wasser? | `node tools/zusammenspiel/kuesten.mjs --seeds 1-24` | 15 Küsten x 24 Seeds |
| Tiefenkarte Stufe 2 und 3 je Küste (Land, flaches Wasser, offene See, geschütztes Wasser) | Rechnung über `gelaende.js punkt()` | 15 Küsten, Seed 1 |
| Stufe 6 mit allen Services im laufenden Spiel: Steht jedes Gebäude an Land, jede Anlage am Wasser, jede Pier im tiefen Wasser? | `?stufe=6&services=alle&gelaende=N&seed=1`, Übersicht, PC | 15 Küsten |
| Erreichen die Besuchsschiffe der Services (Kreuzfahrtschiff, Korvette, Minenjagdboot, Traditionssegler, Ausflugsschiff) ihre Pier ohne Land? | `node tools/grossschiffe/pruefen.cjs --kuesten 1-15 --seeds 1,3` | 15 Küsten x 2 Seeds |
| Hängt die Wirkung eines Ausbaus im Code von der Küste ab? | Lesen: `data/economy.js`, `sim.js`, `ui/bauen.js`, `render/services*.js` | alle Bauten |

### Ergebnis: der Durchstich

Nur auf zwei Küsten trennt eine Nehrung den Hafen vom Meer. Auf allen anderen liegt der Hafen schon in Stufe 1 und 2 am offenen Wasser; dort sticht der Ausbau nichts durch, sondern baut im Bild Molen und einen Wellenbrecher vor den Hafen (`wellenbrecher()` in `gelaende.js` setzt ihn nur über Wasser).

| Küste | Durchstich (Seeds von 24) | Molen und Wellenbrecher | Wellenbrecher in Stufe 3 (min bis max) |
|---|---|---|---|
| 1 Nehrung | 20 | 4 | 0 bis 3 |
| 2 Offene Bucht | 0 | 24 | 2 bis 2 |
| 3 Flussmündung | 4 | 20 | 1 bis 2 |
| 4 Bodden | 0 | 24 | 2 bis 2 |
| 5 Schären | 0 | 24 | 1 bis 5 |
| 6 Steilküste | 0 | 24 | 2 bis 3 |
| 7 Watt | 0 | 24 | 2 bis 2 |
| 8 Förde | 0 | 24 | 2 bis 2 |
| 9 Strandhaken | 0 | 24 | 1 bis 2 |
| 10 Inselhafen | 0 | 24 | 2 bis 2 |
| 11 Marstrand | 0 | 24 | 2 bis 2 |
| 12 Punat | 0 | 24 | 2 bis 2 |
| 13 Shilshole Bay | 24 | 0 | 0 bis 1 |
| 14 Bucht von Kotor | 0 | 24 | 2 bis 2 |
| 15 Porto Cervo | 0 | 24 | 3 bis 3 |

Gebraucht wird der Ausbau trotzdem auf jeder Küste: Er macht die Einfahrt 4 m tief (vorher 2,2 m im Seegatt), erst danach kommen L-Yachten; er bringt die Plätze B23 bis B26 und F02 und führt zu Stufe 3. Falsch war nur der Name.

**Entscheidung (Thread, 21.11.):** Das Spiel misst beim Laden, ob am Engpass auf beiden Seiten Land liegt (`engpassArt()` in `render/landschaft/formen.js`: westlich x 40 bis 140 und östlich x 216 bis 316 im Band y 184 bis 236 je mindestens die Hälfte der Spalten Land). Wenn ja, bleibt es beim "Durchstich zur Ostsee". Sonst heißt der Ausbau "Molen und Wellenbrecher" und Stufe 3 "Hafen hinter der Mole" (`nameOffen` in `data/economy.js`, gelesen über `data/kuestennamen.js`). Das gilt im Baumenü samt Bauschild und "Als Nächstes", beim Aufstieg, in der Winterkarte und in der Spielstand-Zeile. Kosten, Bauabschnitte und Wirkung bleiben gleich. Test: `tests/kuestennamen.test.mjs`.

![Küste 2 Offene Bucht, Stufe 2: Baumenü mit "Molen und Wellenbrecher, Abschnitt 1 von 2"](zusammenspiel/kuesten-bauen-k2-pc.jpg)

### Ausbau x Küste

"ja" heißt: auf dieser Küste sichtbar am richtigen Ort und mit derselben Wirkung wie auf Küste 1. Die Regeln der Bauten (Liegegeld, Wünsche, Kunden, Besuche, Ruf) hängen im Code nirgends von der Küste ab; ob ein Bau auf einer Küste Sinn ergibt, entscheidet darum, ob er dort steht, wo er hingehört, und ob die Schiffe, die er bringt, ihn erreichen.

| Ausbau | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | Anmerkung |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Dorfhafen (Stufe 2) | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | Uferstreifen der Stege ist auf jeder Küste Pflicht (`natur.js` BEDARF) |
| Durchstich zur Ostsee (Stufe 3) | ja | M | ja/M | M | M | M | M | M | M | M | M | M | ja | M | M | M = heißt jetzt "Molen und Wellenbrecher"; Wirkung überall gleich |
| Schwimmsteg D (Stufe 4) | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | |
| Außenhafen mit Kai (Stufe 5) | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | wird auf allen Küsten als Hafeninsel mit Kai vor dem Hafen aufgeschüttet |
| Pier für Großschiffe (Stufe 6) | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | Schiffswege siehe unten |
| Stegprojekte A bis D, Kai, Yachtsteg | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | Liegeplätze überall gleich, Tiefe geprüft von `node tools/liegeplaetze/pruefen.mjs` |
| Toilette, Dusche, Gastronomie, Stromsäulen | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | Wünsche aller Klassen, unabhängig von der Küste |
| Tankstelle | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | Motorboote kommen auf jeder Küste; die Bootsmischung hängt nur an Stufe und Jahreszeit |
| Bootsverleih, Slipanlage | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | Slip am Steg-Ufer (Pflichtbereich) |
| Räucherei, Fischhalle, Bäcker, Café, Grillplatz, Eisdiele, Fahrradverleih | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | an Land hinter dem Hafen, Flächen planiert (`anlagen-flaechen.js`) |
| Segelclub, Mastenkran, Ausrüster, Werft, Winterlager, Segelmacher | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | |
| Hafenbüro (alle Stufen), Steglaternen, Fingerstege, Doppelbox | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | |
| Seenotretter, Fahrgastanleger, Barkasse, Museumshafen, Kreuzfahrtterminal, Marineanleger | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | ja | Besuchsschiffe, siehe unten |

### Funde

| Nr | Fund | Was passiert ist |
|---|---|---|
| W1 | Der Ausbau zu Stufe 3 hieß auf 13 von 15 Küsten "Durchstich zur Ostsee", obwohl dort keine Nehrung ist und er Molen und einen Wellenbrecher ins offene Wasser baut. | behoben in diesem PR: Name je Küste (siehe oben) |
| W2 | Text der Wahl "Ausbau der Großschiffpiers": "Nur ein großer Ausbau hat Platz auf der Nehrung". Eine Nehrung gibt es auf den meisten Küsten nicht. | Text: "Platz an den Großschiffpiers" (`data/services.js`) |
| W3 | Der Schwimmwellenbrecher vor den Stegen (ab Stufe 4, kein Kauf, kommt mit der Stufe) liegt auf Küste 13 hinter dem natürlichen Wellenbrecher von Shilshole Bay, schützt dort also doppelt. | bewusst so gelassen: kostet nichts, schadet nicht, gehört zum Bild der Marina |
| W4 | Kommen die Besuchsschiffe (Kreuzfahrtschiff, Korvette, Minenjagdboot, Traditionssegler, Ausflugsschiff, XL-Yachten) auf jeder Küste ohne Land an ihre Pier? `tools/grossschiffe/pruefen.cjs --kuesten 1-15 --seeds 1,3`: **0 Funde**, kein Rumpfpunkt auf Land, alle 7 Schiffe auf allen 30 Läufen. Hinweise bleiben nur beim Verholen mit Schleppern: Das Kreuzfahrtschiff streift achteraus die eigene Pier P oder die Liegewanne (Küste 11, 12, 14, 15 je Seed 3), auf Küste 15 Seed 3 kreuzen Korvette und Minenjagdboot die Wanne des Kreuzfahrtschiffs. | an den Großschiff-Thread (P84-Rest, wie schon dort notiert); Pier und Schiffe haben auf jeder Küste ihre Wirkung |

Kein Bau ist auf einer Küste ohne Wirkung. Gestrichen oder ausgeblendet wurde nichts.

Noch offen aus Teil 3 (Welt, Boote, Ereignisse): jede Kombination aus Küste und Stegbild, jedes Ereignis einmal ausgelöst, Bildrate je Wetter am Handy.

---

## Stegbilder, Ereignisse und Bildrate (Zusammenspiel 3, Teil 2)

Stand 21.11.2026, Thread "Unnötige Ausbauten je Küste finden", Auftrag des Koordinators: Rest von Teil 3 (Stegbilder je Küste, Ereignisse, Bildrate je Wetter). An `sim.js` wurde nichts geändert.

### Stegbilder je Küste

Jedes neue Spiel würfelt Küste, Seed und Stegbild unabhängig voneinander. Geprüft wurde jede Kombination aus den 12 Stegbildern, den 15 Küsten und den Seeds 1 bis 7 (1260 Fälle), mit den Regeln des Stegbild-Generators (keine Überlappung, Gasse vor jeder Box 1,5 Bootslängen frei, Platz mindestens 0,5 m tief, freie Einfahrt vom offenen Wasser) und der Liegeplatzprüfung (liegendes Boot frei von Land, Steg und Nachbarn), in jeder Stufe 1 bis 6.

```bash
for f in $(seq 1 15); do for s in 1 2 3 4 5 6 7; do node tools/zusammenspiel/stegbilder-kuesten.mjs --form $f --seed $s; done; done
```

| | vorher | nachher |
|---|---|---|
| Fälle mit Fund | 55 von 1260 | 0 von 1260 |
| betroffene Küsten | 1, 2, 3, 4, 5 Schären (18 von 84), 6 Steilküste (15 von 84), 7, 9 | keine |
| betroffene Stegbilder | 1, 5, 11, auf den Schären auch 4 und 8 | keine |
| Art | Land oder Flachwasser in der Gasse vor A09 bis A11 und A15 bis A18 (Westende von Steg A) und B13 bis B15 (Kopf von Steg B); auf den Schären mit Stegbild 11 kam ein S-Boot gar nicht bis vor A15, A17, A18 | |

Das Grundbild (Stegbild 0) hat auf jeder Küste dieselben 67 Gassen-Hinweise an Steg C ab Stufe 3; es wird nur in Tests und alten Spielständen benutzt, ist älter als die Generator-Regeln und hat sich durch den Fix nicht verändert.

**Fund S1, behoben:** Das Pflicht-Wasser, das jede Küste vor den Stegen freihalten muss (`BEDARF.wasser` in `render/landschaft/natur.js`), reichte nur von x -152 bis -16. Die Boxen am Westende von Steg A und am Kopf von Steg B liegen bei einigen Stegbildern so, dass ihre Gasse darüber hinausreicht; wo die Küste dort Felsen oder einen Hang hatte, musste ein Boot beim Ausparken über Land. Jetzt reicht das Pflicht-Wasser bis x -2, dazu ein Streifen am Westende von Steg A (x -172 bis -140, erst ab y 22, damit der Grillplatz bei (-163, -9) an Land bleibt; geprüft mit `tests/besuchswege.test.mjs`) und eine Zufahrt um den Kopf von Steg A (x -172 bis -100, y 100 bis 150). Gegenproben: `node tools/seeds-pruefen.mjs` (750 Seeds, 0 durchgefallen), `node tools/liegeplaetze/pruefen.mjs` (0 Funde), `node tools/stegbilder/erzeugen.mjs --pruefen`, Großschiffwege (siehe unten), `tests/gelaendeform.test.mjs`, `tests/gelaende-vielfalt.test.mjs`, `tests/landschaft.test.mjs`.

### Ereignisse

**Im normalen Spiel:** Der Ereignisplan (`events/scheduler.js`) wurde für 200 Spielstände über 110 Spieltage gerechnet, mit dem Aufstieg eines echten Spiels aus Zusammenspiel 1 (Stufe 2 ab Tag 6, 3 ab 22, 4 ab 45, 5 ab 69, 6 ab 100) und einer Räucherei ab Tag 10 und einem Segelclub ab Tag 30. Jedes Ereignis kommt in jedem der 200 Spiele vor.

```bash
node tools/zusammenspiel/ereignisse.mjs --spiele 200
```

| Ereignis | in Spielen (von 200) | je Spiel im Mittel | erstes Mal (Median Tag) |
|---|---|---|---|
| nebel | 200 | 7.3 | 9 |
| sommertag | 200 | 5.2 | 6 |
| sturm | 200 | 4.4 | 29 |
| regatta | 200 | 7.6 | 32 |
| hafenfest | 200 | 1.8 | 63 |
| mittsommer | 200 | 5.7 | 7 |
| heringstage | 200 | 5.0 | 21 |
| holzboote | 200 | 3.2 | 41 |
| hansewoche | 200 | 2.0 | 83 |

Spät kommen nur die Ereignisse, die eine Stufe oder einen Bau brauchen: Regatta (Segelclub) um Tag 32, Holzboot-Treffen (Stufe 3) um Tag 41, Hafenfest (Stufe 4) um Tag 63 und die Hanse-Woche (Stufe 5) um Tag 83, im Mittel zweimal je Spiel.

**Im laufenden Spiel:** Jedes Ereignis wurde einmal angekündigt, vorbereitet (wo eine Karte kommt) und gestartet, Stufe 6 mit allen Services auf Küste 2, am PC (`node tools/zusammenspiel/ereignisse-im-spiel.cjs <ordner> pc 2`).

| Ereignis | Karte am Vortag | Vorbereitet mit | Wirkung auf die Regeln am Tag (Auszug) | Fehler |
|---|---|---|---|---|
| Nebel | keine | - | 0,7-mal so viele Ankünfte | 0 |
| Sommertag | keine | - | 1,25-mal Ankünfte, doppelt so viele S-Boote, 1,5-mal Besucher | 0 |
| Sturm | "Morgen Sturm" | Sturmklar machen | keine Ankünfte von See, offene Plätze -0,2 Anker (mit Seenotretter Stufe 2 statt -1) | 0 |
| Regatta | "Morgen Regatta" | Plätze freihalten | 1,6-mal Ankünfte, dreimal Jollen und Segelyachten, Bewertung +0,25 | 0 |
| Hafenfest | keine | - | 1,3-mal Ankünfte, sechsmal Traditionssegler, dreimal Besucher | 0 |
| Mittsommer | "Morgen: Mittsommer" (Grillplatz, Eisdiele) | Hinweis | 1,6-mal Besucher, eine Nacht länger | 0 |
| Heringstage | "Morgen: Heringstage" (Räucherei, Fischhalle) | Hinweis | 1,5-mal Besucher, doppelt so viele Fischkutter | 0 |
| Holzboot-Treffen | "Morgen: Holzboot-Treffen" | Hinweis | fünfmal Holzboote, dreimal Traditionssegler | 0 |
| Hanse-Woche | "Morgen: Hanse-Woche" (zwei Tage vorher: Plätze freihalten) | Hinweis | 1,5-mal Ankünfte, sechsmal Traditionssegler, Bewertung +0,3 | 0 |

Jedes Ereignis steht während des Tages in der linken Spalte und ändert die Regeln. Die Ereignisse hängen nicht von der Küste ab (keine Regel fragt nach der Landschaft), darum genügt eine Küste.

![Alle neun Ereignisse im laufenden Spiel, PC, Stufe 6, Küste 2](zusammenspiel/ereignisse-laeuft-pc.jpg)

### Bildrate je Wetter und Tageszeit

Handy hochkant (iPhone 13), Küste 2, Wetter direkt gesetzt, 6 s bei Tempo 1 gezählt (`node tools/zusammenspiel/bildrate.cjs handy 6 2`). Im Container rechnet die Grafik in Software (SwiftShader); die Zahlen sagen wenig über ein echtes iPhone, der Vergleich zwischen den Lagen schon.

| Lage | Stufe 2 | Stufe 6, alle Services |
|---|---|---|
| klar, Mittag | 17,1 | 9,9 |
| Regen | 16,1 | 10,0 |
| Nebel | 17,4 | 9,9 |
| Sturm | 16,6 | 9,9 |
| Schnee (Winter) | 16,8 | 9,5 |
| Abend | 16,6 | 9,6 |
| Nacht | 17,6 | 8,5 |

Kein Wetter kostet merklich Bildrate (höchstens 6 % weniger als klar). Die Nacht in Stufe 6 kostet rund 14 % (Lichter von Stegen, Molenfeuern und Gebäuden); was Bildrate kostet, ist die Größe des Hafens, nicht das Wetter. Kein Fund.

### Funde Teil 2

| Nr | Fund | Was passiert ist |
|---|---|---|
| S1 | Land oder Flachwasser in der Gasse vor Boxen an Steg A und B auf 55 von 1260 Kombinationen aus Küste, Seed und Stegbild | behoben (Pflicht-Wasser breiter, siehe oben) |
| E1 | Ereignisse: alle neun kommen in jedem Spiel vor, Karten und Vorbereitung funktionieren, keine Fehler | kein Fund |
| B1 | Bildrate: kein Wetter kostet merklich; Nacht in Stufe 6 rund 14 % | kein Fund |

Damit ist P85 Teil 3 vollständig.

## Nordsee und Gezeiten (P57)

Stand 28.11.2026, Teil 1 (Regeln). Was die Zufahrt im Tidenfenster mit anderen Features macht. Alles gilt nur in einem Nordsee-Hafen; die Ostsee ist Zahl für Zahl gleich (Test "ein ganzer Spieltag mit und ohne die Gezeiten-Hooks" in `tests/gezeiten.test.mjs`). Beschreibung: [nordsee.md](nordsee.md).

| Mit | Was passiert | Stand |
|---|---|---|
| Selbst-Einfahren, Hafenbüro-Automatik, Zuweisen von Hand | gehen über den Hook `fit` (Grund `tide`); wer wartet, bleibt an der Boje, bis die Zufahrt offen ist, dann nacheinander | geprüft (Test) |
| Geduld an der Boje | läuft nicht, solange die Zufahrt zu ist, beginnt danach neu (Hook `tick`) | geprüft (Test) |
| Volle Bojen | wer auf die Flut wartet, ankert (neuer Hook `hold` in `sim.js`) | geprüft (Test) |
| Funk-Anmeldung (P28) | die frei gehaltene Box wird erst bei genug Wasser angefahren (`reservedBerthReady` fragt den Hook `fit`) | im Code geprüft |
| Päckchen (P27) | `raftWhyNot` fragt den Hook `fit`, also auch bei Ebbe kein Päckchen für ein Boot, das nicht hineinkommt | im Code geprüft |
| Grün-Rot-Schild | bleibt grün (Probeboot ohne Tiefgang), die Box ist frei | geprüft (Test) |
| Abreise, Kurzhalt | Ablegen erst im Tidenfenster (neuer Hook `departAt`); die Box bleibt so lange belegt | geprüft (Test) |
| Tagestörn | in das Tidenfenster gelegt oder fällt aus | geprüft (Test) |
| Dauerlieger auf Törn (P20, H9) | kommen nachmittags erst zurück, wenn genug Wasser in der Zufahrt ist (`dauerlieger.js` fragt den Hook `hold`); sonst abends wie bisher | geprüft (Test) |
| Wetterflagge (Mast mit Windsack) | stand 2 m hinter dem landnächsten Platz von Steg A im Wasser (auch an der Ostsee), in der Nordsee bei Ebbe auf dem Grund; steht jetzt auf dem Kai (`wetterflagge.js`, erste Landstelle landwärts plus 1,2 m) | behoben |
| Wetterbericht | Gezeiten stehen oben im Bericht, der Pegel im Wetterknopf; an der Ostsee unverändert | geprüft (Bild) |
| Bojenfeld (P36) | an der Nordsee Trockenfallplätze: Hook `fit` sagt `kiel` (Kielboot) oder `platte` (zu wenig Wasser über der Plate), auch beim Umlegen; Ablegen im Fenster; Name und Text im Baumenü; Lage sucht nur Wasser, die Plate liegt darunter | geprüft (Test, Bild) |
| Naturecke (P52) | hält Abstand zum Bojenfeld über `bojenfeldLage`; an der Nordsee liegt das Feld an anderer Stelle (Suche nach Wasser statt Tiefe), die Naturecke rechnet mit derselben Lage | im Code geprüft |
| Bootsgeschichten (Zeiten tauschen) | die Gezeiten tauschen danach; im Browser hängt sich `features/gezeiten.js` als letztes Modul ein, im Balancing als letzter Hook | so eingerichtet |
| Havarist (P37), Jugendtraining (P39), seltene Besucher (P40), Großschiffe (XXL) | von der Zufahrt ausgenommen (eigene Abläufe mit Fristen) | so entschieden |
| Niedrigwasser bei Westwind (P29) | ein Ostsee-Vorgang (Westwind drückt das Wasser aus der westlichen Ostsee); in der Nordsee aus (`baggern.js` setzePegel), dort bestimmt die Tide den Wasserstand | behoben |
| Spielstände (P05), Probe-Kopie | jeder Hafen trägt sein Revier; Probe-Kopien und Testmodus schalten die Nordsee nicht frei; Verzeichnis zählt alte Stände mit | geprüft (Test, Bild) |
| Einstieg, erstes Bauwerk geschenkt | gilt auch an der Nordsee; das Startgeld kommt dazu | im Bild geprüft |
| Erfolge (Stufe 3, Pokal) | Titel folgen dem Revier des laufenden Spiels (`aktuellesRevier`) | im Code geprüft |
| Küstenformen (P31/P59 Gelände) | an der Nordsee nur Küsten 1, 3, 7, 9, 10 (`REVIERE.nordsee.kuesten`); Stegbilder, Wege und Großschiffe sind auf ihnen schon erprobt; alte Spielstände behalten ihre Küste | geprüft (Test) |
| Schleuse an offenen Küsten mit Molen (Stufe 3 und 4) und Vorhafen (ab Stufe 5) | Kammer zwischen den Molen bei y 230 bis 262, Kammerwände auf den Molen-Innenkanten; ab Stufe 5 stehen die Wände allein im Vorhafen; im Zeitraffer fuhr kein Boot durch eine Kammerwand (Küste 7 und 10, Stufe 5) | geprüft (Bild, Messung) |
| Schleuse (Teil 4) mit Selbst-Einfahren, Hafenbüro, Funk, Päckchen | alle fragen den Hook `fit`, der bei geschlossenem Tor `schleuse` sagt; Wartende halten ohne Geduldverlust und laufen mit der nächsten Schleusung ein | geprüft (Test) |
| Schleuse mit Dauerliegern und Tagestörn | Rückkehr nur bei offenem Tor (`wartetAufFlut`), Ablegen auf die nächste Schleusung (`kommtDurch`) | geprüft (Test) |
| Schleuse mit Großschiffen (P84), Havarist, Optis | ausgenommen; die Tore öffnen im Bild trotzdem, sobald irgendein fahrendes Boot in der Kammer oder kurz davor ist, damit nichts durch ein Tor fährt | so entschieden |
| Stufennamen (Erfolge, Rundgang, Bauen) | an der Nordsee heißen Stufe 3 und ihr Ausbau anders (`kuestennamen.js`, `setzeRevier`); alle Stellen holen den Namen über `stufenName`/`ausbauName` | im Code geprüft |
| Ausbau-Namen in den Regeln (Prüfwelle 29.11.) | `sim.createContext` klonte `stageGoals[n].name` mit `structuredClone` zu einem festen Wert: an der Nordsee "Nächster Ausbau: Dorfhafen am See", an offenen Küsten blieb der Durchstich-Name möglich. Der Getter wird nach dem Klonen wieder angehängt; Stufe 1 und 2 heißen an der Nordsee "am Priel" | behoben (Test, Bild) |
| Tide mit Geduld, Abweisen, Balancing (Prüfwelle 29.11.) | wer auf die Flut wartet, verliert keine Geduld und ankert bei vollen Bojen: die Nordsee weist darum weniger ab (25 statt 33 %). Flachere Zufahrt in Stufe 1 bis 4 und Hafengeld 1,1 halten den Aufstieg gleich lang (104 zu 103 Tage, docs/nordsee.md Abschnitt 10) | gerechnet |


## Einstieg und Spielarten (Prüfwelle 29.11.2026)

Stand 29.11.2026, auf `main` bei `1362183`. Geprüft wurde, was ein neuer Spieler in den ersten Minuten erlebt, und wie Neues Spiel, alte Spielstände, Kreativmodus, Herausforderungen, Hafen als Code und Wochenhafen zusammenpassen. Gespielt mit einem Skript, das wie ein Mensch tippt, zieht und klickt (iPhone 13 hochkant und quer, PC 1440 x 900), Bilder unter `/mnt/project-files/pruefwelle/einstieg-spielarten/`.

| Was | Wie geprüft | Ergebnis |
|---|---|---|
| Einstieg, schneller Spieler (Antippen, Einfahren lassen) | Handy und PC, frischer Browser | alle sechs Schritte, rund 50 s bis "Los geht's" |
| Einstieg, Ziehen auf den leuchtenden Platz | Handy hochkant, Handy quer, PC | geht; am PC flog die Kamera vorher zum weit draußen anfahrenden Boot, ohne Steg im Bild: **behoben** (Rahmen mit Zoom) |
| Einstieg, zögernder Spieler (90 s nichts tun) | Handy | vorher fuhr jedes gehaltene Boot nach 30 s Geduld weiter, am ersten Tag 2 € Einnahmen: **behoben** (Geduld ruht, solange der Einstieg hält) |
| Einstieg hinter Fenstern | beschädigter Spielstand beim Start | Willkommen lief hinter dem Fenster ab: **behoben** |
| Neues Spiel, Vorbelegung "Einführung zeigen" | erst Kreativ Stufe 7, dann normaler Hafen und Wochenhafen | Kreativ-Hafen schaltete die Einführung ab: **behoben** |
| Alte Spielstände | echte Stände aus drei alten Spielversionen (Version 2 vor P21, Version 3 vor P44, Version 4 vor P70), Stufe 4 bis 5, je 15 Tage gespielt, im heutigen Spiel geladen, 2 Tage weitergespielt, neu geladen | alle laden ohne Fehler, Umbau auf Version 4, Name, Flagge, Geld, Boote bleiben |
| Kaputte Stände | abgeschnitten, Version 99, beide Kopien kaputt, Verzeichnis gelöscht | jeweils das richtige Fenster, Spiel hält an; Verzeichnis wird wiedergefunden |
| Kreativ Stufe 7 | über die Oberfläche angelegt | Kasse "Kreativ", Chip "Kreativ frei", Gestalten da, keine Einführung |
| Herausforderung (alle drei Regeln) mit Einführung | über die Oberfläche | Einführung läuft, erstes Boot ein Kajak (ohne Motor), Hilfe passt |
| Hafen als Code | Kreativ Stufe 1, 4, 6, 7 als Code und zurück (Node), Stufe 7 über die Oberfläche geteilt und als normaler Hafen geöffnet | Ausbau gleich, Stufe 7 mit Steg E; normaler Hafen startet auf Stufe 1 |
| Wochenhafen | über die Oberfläche | Chip "KW 48 · Tag 1/30"; Chip hatte dasselbe Symbol wie die Tagesziele: **geändert** |

Berührungspunkte für andere Threads:

- `sim.holdBoat(state, id, held, { geduld: false })` lässt die Geduld ruhen (`boat.geduldRuht`), `sim.patienceFrom` liefert dann `Infinity`. Nur der Einstieg nutzt das. Ausgewählte Boote (Bootskarte offen) behalten ihre Geduld wie bisher.
- Wer ein neues Fenster über allem baut, das den Einstieg aufhalten soll, nimmt `.hm-save-backdrop` oder meldet sich bei `game.meldungen` an.
- Beobachtet, nicht geändert: In Pixelify Sans sieht die 5 auf kleinen Bildschirmen der 8 ähnlich ("35 €" las sich im Bild wie "38 €"). Betrifft alle Zahlen im Spiel; wer die Schrift anfasst, kann das prüfen.

## PC- und Tablet-Bedienung (Prüfwelle 29.11.2026)

Thread "PC- und Tablet-Bedienung durchspielen", Stand `main` vom 29.11. (nach P70). Bilder in den Projektdateien unter `pruefwelle/pc-tablet/`.

### Wie geprüft wurde

- Alle 40 Tasten aus der Tastenhilfe einzeln (`node tools/zusammenspiel/tasten.cjs`): alle wirken.
- Fenstergrößen am PC 800x600, 960x1040 (halber Bildschirm), 1024x640, 1280x500, 1280x720, 1366x600, 1440x900, 1920x1080, 2560x1440 und Tablets (Galaxy Tab S4, iPad 7, iPad Pro 11, je hoch und quer) in Stufe 1, 3 und 7: kein Knopf ragt aus dem Bild oder ist verdeckt, keine Skriptfehler.
- Boot mit der Maus und mit dem Finger (Tablet) von der Boje in eine Box gezogen: legt an, Platzwert erscheint beim Einrasten.
- Jede Fenster-Taste (N, J, T, L, F1, B, P, Menü) geöffnet und darin 16 andere Tasten gedrückt.
- Startansicht und Übersicht je Stufe 1 bis 7 am PC und Tablet verglichen.

### Funde und was damit passiert ist

| Fund | Was passiert ist | Status |
|---|---|---|
| Fenster lagen übereinander: N, J, T, B und P öffneten ihr Fenster auch, wenn schon Gästebuch, Logbuch, Statistik, Baumenü oder Tastenhilfe offen war; die Tastenhilfe blieb dann halb verdeckt darunter | `ui/fenster.js` (`einFenster`): Gästebuch, Logbuch, Statistik, Bauen, Fotomodus und Tastenhilfe schließen sich gegenseitig, Ereignis `fenster:auf` | behoben, Test `tests/specs/tastatur.spec.mjs` |
| Pfeiltasten in Logbuch (Steckbrief) und Statistik (Tag wählen) schoben zugleich die Karte | `ui/input-pc.js` lässt die Pfeile dort dem Fenster | behoben, Test |
| Taste 1 im Baumenü drückte "Schließen" | Kreuz (`.hm-zu`) zählt nicht mehr als Kartenknopf; 1 ist jetzt "Als Nächstes" | behoben, Test |
| Taste R im Gestalten (Kreativmodus) drehte das Stück und neigte zugleich die Kamera | Gestalten setzt `preventDefault`, `ui/input-pc.js` übergeht Tasten, die schon jemand benutzt hat | behoben |
| Logbuch am PC: von sieben Reitern (bis Geschichten) waren Postkarten und Geschichten nicht zu sehen, mit der Maus nicht erreichbar (kein Wischen, keine Leiste) | Logbuch am PC breiter (960 px, ab 1920 px Bildbreite 1160 px, ab 2400 px 1400 px), Mausrad über den Reitern schiebt die Leiste | behoben |
| Texte am PC sagten "Tippe", "antippen", "Tippen:" (Dauerlieger-Hinweise, Ziel der Region, Leitstelle und Belegungsplan, Sparziel, Gestalten, Tagesziel Kassieren, Wochenhafen, Spielstände, Probe-Kopie, Hilfe) | `core/geraet.js` (`wort('Tippe', 'Klicke')`), am PC "Klicke", "anklicken", "Klicken:" | behoben, Test |
| Startansicht ab Stufe 2 zeigt den ganzen Weg bis zu den Wartebojen; der Hafen ist darin klein (PC Stufe 7: 844 m Bildbreite) | so gewollt (Boote kommen von See, Wartebojen müssen im Bild sein); Übersicht-Knopf und Startansicht sind gleich | beobachtet, nicht geändert |
| PC-Fenster schmaler als 1024 px (halber Bildschirm) bekommt die Tablet-Oberfläche ohne "?"-Knopf; die Tasten gehen trotzdem alle, F1 und ? zeigen die Hilfe | Gerätegrenze aus `docs/ui/oberflaeche.md` bleibt | beobachtet |
| Platzwert beim Ziehen: "WC" sieht in der Pixelschrift bei 13 px fast wie "WO" aus | Schrift, kein Fehler in der Logik | beobachtet |

### Überschneidungen mit anderen Threads

- Wer ein neues großes Fenster baut, hängt es mit `einFenster(game, 'name', schliessen)` an und ruft die zurückgegebene Funktion in `oeffnen()` auf, bevor es sichtbar wird.
- Neue Texte mit "tippen" bitte über `wort()` aus `web/js/core/geraet.js`.
- Eigene Tasten, die auch in `ui/input-pc.js` belegt sind (W A S D, Q E R V, Pfeile, Zahlen), mit `e.preventDefault()` als benutzt markieren; Listener auf `document` laufen vor `input-pc.js`.

## Ton und Stimmung (Prüfwelle 29.11.)

- Leinenklick (`render/boat-anim.js`) nur für Boote im Bild und bei `game.speed > 1` nur die letzte Leine. Wer `leine-einrasten` zählt oder Leinen-Tests schreibt: der Klick fehlt jetzt absichtlich für Boote außerhalb des Bilds.
- Bewertungston (`ui/gaestebuch.js`): im Bild höchstens alle 1,5 s, außerhalb leise und höchstens alle 6 s.
- Logbuch und Hafenwissen nutzen den neuen leisen Klang `eintrag` (Abstand 12 s) statt `hinweis`; `hinweis` bleibt für Einstieg und Tipps.
- `audio.js` hört selbst auf `licht` (Nacht) und `sim:change` (liegende Boote). Sturmwarnung, Seenotretter und Ablegen hat PR 482 angebunden.
- Auslastungsschilder (`ui/hafenzeichen.js`) rücken bei Überlappung unter das vorige Schild, nicht nach oben (dort stehen die Stegschilder aus P69).

## Prüfwelle 29.11.2026: Balancing Stufe 1 bis 3

Durchstich zur Ostsee (Ausbau von Stufe 2 auf 3) kostet 1.500 statt 2.200 € (Abschnitte 800 und 700 €), Begründung und Messung in [balancing.md](balancing.md), Abschnitt "Prüfwelle 29.11.2026". Berührt:

- **Nordsee (P57):** Die Nordsee nutzt dieselben Stufen aus `ECONOMY.stufen`; der Ausbau zu Stufe 3 wird im gleichen Maß billiger. Der Nordsee-Thread der Prüfwelle misst mit `node tools/balance.mjs --revier nordsee` nach.
- **Balancing Stufe 4 bis 7:** Stufe 3 beginnt im Mittel 2 bis 3 Tage früher; der erste Winter fällt dadurch öfter in Stufe 3 statt an das Ende von Stufe 2. Gesamtdauer geschickt 103 auf 102, zeitraffer 107 auf 106 Spieltage.
- **Zeitraffer-Abnahme:** Stufe 2 endet im Zeitraffer früher; Vergleichswerte in `docs/balancing.md` ("Rechnung und Spiel") gelten bis zur nächsten Messung mit diesem Stand.
- **Tests:** `tests/bauen.test.mjs` benutzt eigene Beispielpreise und ist nicht betroffen.

## Handy-Bedienung (Prüfwelle 29.11.2026)

Ein Thread der Prüfwelle hat das Spiel am Handy hochkant und quer (iPhone 13, iPhone SE, iPhone 14 Pro Max) mit echten Fingergesten durchgespielt: erstes Boot im frischen Spiel per Schleppleine, Boot antippen und einfahren lassen, Bauen über Liste und Bauplatz-Schilder, Kneifen, Drehen, Wischen, Stegschilder, Menü und alle Tafeln in Stufe 1, 2, 3, 5 und 7. Dazu `node tools/zusammenspiel/oberflaeche.cjs` (jede Taste bis zwei Ebenen, Stufe 1 und 7, hoch und quer) und `node tools/verdeckung/messen.cjs <ordner> handy,handy-quer`. Bilder: `/mnt/project-files/pruefwelle/handy/`. Browser-Test: `tests/specs/handy-bedienung.spec.mjs`.

### Funde und was damit passiert ist

| Fund | Behoben |
|---|---|
| Ab Stufe 7 stehen elf Stegschilder mitten im Hafen. Landete der Finger auf einem Schild, bewegte Wischen die Karte gar nicht, Kneifen zoomte nicht (das Schild schluckte den Finger, `.hm-neu button` setzt `touch-action: manipulation`, der Browser brach den Finger ab) | Schild gibt den Finger nach 10 px oder beim zweiten Finger an die Karte ab (`game.input.uebernehmen`, `ui/stegschilder.js`), `touch-action: none` auf den Schildern. Kurz antippen fährt weiter hin |
| Stegschilder nur 17 bis 25 px hoch, "P" 12 px breit | Unsichtbar größere Tippfläche am Touchgerät (`::before`, 10 px oben und unten, 6 px seitlich) |
| Stegschilder überlappten ("F 0" unter "B 28"): versteckte Schilder maßen 0 px, der Ersatzwert 34 x 18 blieb hängen | Maße werden geschätzt und gemessen, sobald das Schild steht |
| Hohe Reihen standen halb über dem oberen Rand, lange Stiele liefen quer über die Zahl des Schilds darunter ("Y 8" unter "FK" und "Kai") | Nur ganz sichtbare Schilder; untere Reihen liegen über den Stielen der oberen |
| Quer: Die Einstiegsblase "Ein Boot wartet" lag halb über dem leuchtenden Boot, wenn es knapp links der Mitte wartete | Blase steht quer immer ganz neben dem Kreis, lieber etwas schmaler (`lege` in `features/einstieg.js`) |
| Quer: Boot antippen öffnete die Bootskarte rechts, das Boot lag darunter | Liegt das Boot unter der Karte, rückt die Ansicht es in die Mitte der freien Fläche; hochkant zusätzlich, falls das Boot nach dem üblichen Verschieben noch unter der Karte läge (`ui/input-touch.js`). Beim Schließen geht die Ansicht zurück |

Geprüft und in Ordnung: Schleppleine vom ersten Boot zur Box (hoch und quer), Bauen über Liste mit Vorschau, Bestätigen und "Rückgängig", Bauplatz-Schilder (22 px sichtbar, 40 px Tippfläche über `::after`), Menü am iPhone SE mit "weiter unten", Kneifen und Drehen (60 Grad) mit zwei Fingern. Bewusst kleiner bleiben wie bisher: Bau-Reiter quer 36 px, Ruf oben 25 px hoch (Tippfläche über `::after` größer).

Verdeckung Stufe 3 (`messen.cjs`, Prozent): Grundbild Handy 33,6, quer 30,7; Bootskarte Handy 50,6, quer 61,3; Baumenü Handy 64,4, quer 62,1. Die Stegschild-Ebene zählt mit ihrer Tippfläche jetzt 3 bis 4 % statt 2 % (das Werkzeug misst Tippflächen, nicht Sichtbares).

Überschneidung mit anderen Prüf-Threads: Wer `ui/stegschilder.js`, `ui/input-touch.js` (Bootskarte verschieben) oder die Lage der Einstiegsblase anfasst, bitte `tests/specs/handy-bedienung.spec.mjs` mitlaufen lassen.

## Prüfwelle Überladung (29.11.2026)

Stand: 29.11.2026, gemessen auf `main` bei `1362183`. Frage: Was ist im laufenden Spiel zu viel (Meldungen, Fenster, Knöpfe, doppelte Wege)?

Werkzeug: `node tools/pruefwelle/ueberladung.cjs --geraet handy --stufe 6 --seed 11 --tempo 3 --minuten 14 --out /tmp/ul/handy-6` spielt mit dem aktiven Spieler aus `kernschleife.cjs` bei echtem 3x und zählt je Spieltag jeden Meldungswunsch (`game.meldungen`), wer wie lange steht, wer wartet und wer steht, ohne zu sehen zu sein (Blockierer).

Befund vorher (Handy Stufe 6, PC Stufe 2 und 4, je 5 bis 7 Spieltage):

- Der Meldeplatz war bei 3x 91 bis 100 % der Spielzeit belegt, 9 bis 10 neue Meldungen je Spieltag, bis zu 13 warteten zugleich; der Zähler „+N“ stand fast immer.
- Neu im Logbuch und Neu im Hafenwissen lösten einander im Sekundentakt ab (jedes neue Bootsmodell eine eigene Meldung mit Ton).
- Ein früher zurückgekehrter Dauerlieger (Vorrang 65) hielt den Platz bis zum Abend: 643 Spielsekunden in 7 Tagen, Funk, Notruf (62) und Ereignisse warteten dahinter.
- Eine neue Auszeichnung meldete sich schon am Abend an, ihre Karte kam erst nach dem Morgen-Zettel: rund 60 Spielsekunden unsichtbar besetzt.
- Ein seltener Besucher brachte vier Meldungen (Anmeldung, läuft ein, liegt am Ehrenplatz, Schaulustige); die letzte wiederholte nur den Betrag, der schon über dem Schiff aufstieg.
- Sturm und Regatta: Ergebnis am Abend und am Morgen danach noch eine Karte „Nach dem Sturm“.
- Fotoauftrag Sonnenuntergang: Erinnerung an jedem der drei Auftragstage.

Behoben (PR dieser Prüfwelle): Atempause für kleine Neuigkeiten und „+N“ nur für Wichtiges ([meldungen.md](meldungen.md)), Dauerlieger-Hinweis ruht nach 20 s und erinnert einmal, Auszeichnung meldet sich erst beim Zeigen an, Schaulustige ohne Karte, Nachspiel auf der Ergebnis-Karte, Foto-Erinnerung einmal je Auftrag, Ereignisschild blitzt nicht mehr 0,2 s neben einer stehenden Meldung auf.

Nachher (gleiche Seeds; die Läufe streuen, weil der Spieler in Echtzeit handelt): Dauerlieger-Belegung 643 auf 43 Spielsekunden, unsichtbare Auszeichnung 61 auf 5, Meldungen je Spieltag PC Stufe 2 10,2 auf 7,8, PC Stufe 4 9,0 auf 7,2, Handy Stufe 6 8,6 auf 6,7 bis 8,9 (zweiter Lauf mit Hafenfest und Jugendtraining).

Offen (größere Entscheidung, nicht in diesem PR): Auch nachher ist der Meldeplatz bei 3x über 90 % der Zeit belegt. Die Summe der Anzeigezeiten (Funk 25 s, Tipps 20 s, Ereigniskarten 9 bis 15 s, alles echte Sekunden) ist bei 3x fast so lang wie ein Spieltag (100 s). Weiter ruhiger würde es nur mit kürzeren Zeiten bei schnellem Tempo oder mit Funk und Besuchern nur in der Funkliste statt im Meldeplatz.

Folge-PR (Anzeigezeit beim Vorspulen, [meldungen.md](meldungen.md)): Uhr der längeren Meldungen läuft beim Vorspulen um die Wurzel des Tempos schneller, nie unter 6 s. Gemessen bei 3x (`--tempo 1 --spieltempo 3`, gleiche Seeds): Im Mittel warteten wichtige Meldungen (ohne Logbuch, Wissen, Post, Gästebuch) Handy Stufe 6 2,5 auf 1,6 zugleich, PC Stufe 4 1,6 auf 1,4; Funk stand 544 auf 407 Spielsekunden, Einstieg-Tipps 370 auf 224. Die Belegung bleibt um 92 %, weil wartende Meldungen jetzt früher nachrücken statt veraltet zu warten. Die längere „unsichtbare“ Zeit im Werkzeug ist der Bau-Rat „Als Nächstes“, der nur bei freiem Platz steht. Funk und Besucher bleiben im Meldeplatz (Entscheidung Koordinator).

Bewusst gelassen: „Ton“ steht im Menü und in den Einstellungen (schneller Weg zum Stummschalten); Hilfe hat sechs kurze Abschnitte, nichts ohne Wirkung gefunden.

Bilder: `/mnt/project-files/pruefwelle/ueberladung/` (Sturm-Ergebnis mit dem Folgetag an Handy und PC).

## Kartenprüfung Küste 4 bis 6 (29.11.2026)

Bodden, Schären und Steilküste in Stufe 1 bis 8, PC und Handy, mit Bildern: [docs/kartenpruefung-4-6.md](kartenpruefung-4-6.md). Behoben: Die Reede lag im flachen Wasser als scharfes Rechteck (`gelaende.js` `punkt()`). Neues Prüfwerkzeug für Draufsichten: `node tools/kuesten/karte-bild.mjs <ordner> <kuesten> <seeds> <stufen>`.

## Karten 13 bis 15 (Prüfwelle 29.11.2026)

Thread "Karten 13 bis 15 mit Screenshots prüfen". Shilshole Bay (13), Bucht von Kotor (14) und Porto Cervo (15), je Ostsee und Nordsee (`?revier=nordsee`), Stufe 1 bis 7, Handy und PC, Seed 1: 84 Lagen, je ein Bild der Startansicht und eins der ganzen Küste von oben; dazu Stufe 8 (Fährhafen, P71) an der Ostsee nach dem Merge von P71.

```bash
bash tools/build-pages.sh && (cd tests && node server.mjs 4180) &
node tools/zusammenspiel/karten-bilder.cjs /tmp/karten --kuesten 13-15 --stufen 1-7 --reviere ostsee,nordsee --geraete handy,pc
```

Bilder: `/mnt/project-files/kartenpruefung/kueste-13/` bis `kueste-15/` (je Küste eine Übersicht Stufe 1 bis 7 je Revier, `daten.json` mit Stufenname, Ausbauname und Engpassart je Lage).

| Prüfung | Ergebnis |
|---|---|
| Konsolenfehler in 84 Lagen | keine |
| `node tools/seeds-pruefen.mjs 30 1 13,14,15` (Fahrwasser, Bojen, Anker, Liegeplätze, Leuchttürme, Seeweg) | 90 Seeds, 0 durchgefallen |
| Engpass | 13 Durchstich (Lücke im Wellenbrecher), 14 und 15 Molen |
| Nordsee | Küste 13 bis 15 sind nicht in der Nordsee-Auswahl (`data/regions.js` kuesten 7, 3, 1, 10, 9); nur über die Adresse erreichbar |

### Funde

| Nr | Fund | Was passiert ist |
|---|---|---|
| K13-1 | Bucht von Kotor und Porto Cervo: Der Ausbau "Molen und Wellenbrecher" zog in Stufe 3 und 4 einen rund 250 m langen Steinwall quer durch die Bucht, an beiden Enden offen im Wasser. | Erst mit kurzen Molenflügeln gelöst (PR 504, erster Stand). Inzwischen schwenken die Wälle auf main an jeder offenen Küste bis ans Ufer (Fund K13-4, "Wellenbrecher an offenen Küsten reichen jetzt bis ans Ufer"): Auf 14 und 15 entsteht so ein geschlossenes Hafenbecken mit Einfahrt, wie in einer echten Marina. Kurze Flügel hätten dort mitten durch die Stege zum Ufer schwenken müssen; darum gilt jetzt die Lösung auf main, PR 504 ändert am Gelände nichts mehr. |
| K13-2 | Küste 13: Ausbau "Durchstich zur Ostsee", obwohl dort eine schon vorhandene Lücke im Wellenbrecher ausgebaut wird; Küste 14 und 15 "Bootssteg am See". | an Thread "Karten 7 bis 9" gegeben, der die Namen in `data/kuestennamen.js` zentral setzt ("Einfahrt im Wellenbrecher", "in der Bucht") |
| K13-3 | Ab Stufe 5 liegen Kai und Piers auf 14 und 15 frei im Wasser (auf 13 hängt der Wall im Westen am Land). | gemeldet an Thread "Karten 10 bis 12", der das zentral in `gelaende.js` behebt |
| K13-4 | Nordsee an offenen Küsten: Die "Seeschleuse zwischen den Molen" sitzt zwischen Wällen, die an ihren Enden offen sind; Boote könnten außen herum fahren. Auf 13 bis 15 nur über die Adresse zu sehen, betrifft aber die Nordsee-Küsten 9 und 10. | an den Koordinator gemeldet, auf main behoben (Wälle schwenken zum Ufer) |

Geprüft und in Ordnung: Stege, Gebäude und Bojen an Land beziehungsweise im Wasser auf allen drei Küsten, Ankerfeld und Wartebojen im freien Wasser, Großschiffpiers ab Stufe 6 im tiefen Wasser, Steg E (Stufe 7) im Becken Ost, Fähranleger (Stufe 8) an der Westseite der Pier P im tiefen Wasser auf allen drei Küsten. Auf Shilshole Bay trägt der natürliche Wellenbrecher ab Stufe 5 Kai und Piers mit Landanschluss im Westen, das passt zum echten Vorbild.

![Küste 14 und 15, Stufe 3 auf main 30.11.: oben Küste 14, unten 15, links Nordsee, rechts Ostsee; Becken bis ans Ufer geschlossen](zusammenspiel/karten-14-15-wellenbrecher.jpg)
## Kartenprüfung Küste 1 bis 3 (29.11.2026)

Thread "Karten 1 bis 3 mit Screenshots prüfen" (Jorven: alle Karten mit Bildern prüfen, weil zum Beispiel der Durchstich nicht überall gebraucht wird). Geprüft: Küste 1 Nehrung, 2 Offene Bucht, 3 Flussmündung, Seeds 1 und 5, Ostsee und Nordsee (Nordsee nur 1 und 3, `REVIERE.nordsee.kuesten`), Stufen 1 bis 7 (Stufe 8 ist noch nicht auf main), PC und Handy: 280 Bilder, je Lage Startansicht und Draufsicht. Dazu Geländekarten aus `punkt()` für 24 bis 100 Seeds. Bilder: `/mnt/project-files/kartenpruefung/kueste-1/` bis `kueste-3/`.

| Was | Ergebnis |
|---|---|
| Ausbau zu Stufe 3 je Küste | Küste 1: Durchstich auf 20 von 24 Seeds, sonst Molen; Küste 2: immer Molen und Wellenbrecher; Küste 3: Molen auf 20 von 24, Durchstich auf 4 (dort schneidet er eine Sandbank vor dem Becken). Name und Bild passen (`engpassArt()`). |
| Stege, Bojen, Seezugänge, Wellenbrecher | in allen Bildern im Wasser, Einfahrt frei; `node tools/seeds-pruefen.mjs 30 1 1,2,3,4`: 120 Seeds, 0 durchgefallen |
| Hafenort am Festland | **Fund L1**, siehe unten |
| Außenhafen und Pierfläche ab Stufe 5/6 als Insel (Küste 3) | an den Thread "Karten 10 bis 12" (behebt es zentral in `gelaende.js`) |
| Nehrungsstraße ab Stufe 6 führt auf Küste 1 Seed 5 über das Wasser der Lagune (x -378, y -40 bis 182) | an den Thread "Karten 10 bis 12" (`strasseNehrung`) |
| Handy: Schilder, Leisten, Baumenü | nichts verdeckt die Stege |

**Fund L1, behoben: Hafenort auf einer Insel.** Die Pflicht-Landschaft (`natur.js` BEDARF) verlangt Land nur für Ort, Gebäude und Landstraße. Lag dahinter Wasser, stand der Hafenort auf einer Insel und die Landstraße endete an beiden Enden im Wasser: Küste 1 Seed 5 (Lagune hinter dem Ort), Küste 3 Seeds 21, 24, 53, 63 (Ort zwischen zwei Flussarmen), Küste 4 Seed 33 (Seeds 1 bis 100 geprüft). Jetzt sucht `bauen()` nach dem Vermessen, ob der Ort über Land (mindestens 5 m breit) mit dem Südrand der Welt zusammenhängt. Wenn nicht, führt ein Damm mit Straße vom Ort (0, -88) zum nächsten Festland (`natur().landweg = { punkte, halb: 16 }`, Richtung Süden bis 90 Grad zur Seite, kürzester Weg über Wasser). Über einen Flussarm führt kein Damm, weil er den Fluss abschneiden würde; dann ist `natur().ohneLandweg` wahr, und ein neues Spiel nimmt diesen Seed nicht (`seedTauglich`). Alte Spielstände behalten ihre Landschaft. Der Inselhafen (Küste 10) liegt mit Absicht auf einer Insel (`insel: true` im Typ), echte Karten (11 bis 15) bekommen keinen Damm. Test: `tests/landweg.test.mjs`.

![Küste 1 Seed 5, Stufe 1: Damm mit Straße vom Hafenort zum Festland](zusammenspiel/landweg-k1-s5-pc.jpg)
## Kartenprüfung Küste 7 bis 9 (29.11.2026)

Thread "Karten 7 bis 9 mit Screenshots prüfen". Küste 7 Watt, 8 Förde, 9 Strandhaken, je Seed 1 bis 3, Ostsee und Nordsee, Stufe 1 bis 7 (Stufe 8 war noch nicht auf main), PC und Handy: 252 Ladevorgänge, je drei Bilder am PC (Startansicht, Hafen, Draufsicht), Bilder unter `/mnt/project-files/kartenpruefung/kueste-7/` bis `kueste-9/`. Werkzeug: `node tools/kartenpruefung/bilder.cjs <ordner> --kuesten 7,8,9 --seeds 1,2,3 --stufen 1-7 --reviere ostsee,nordsee --geraete pc,handy` (Server wie bei `tools/zusammenspiel/bilder.cjs`, rund 70 min). Dazu `node tools/liegeplaetze/pruefen.mjs --form N --seed S` (9 Läufe, 0 Funde) und `node tools/grossschiffe/pruefen.cjs`.

| Nr | Fund | Was passiert ist |
|---|---|---|
| K1 | Stufe 1 und 2 hießen an der Ostsee auf jeder Küste "Bootssteg am See" / "Dorfhafen am See". Ein See liegt nur hinter einer Nehrung (engpassArt 'durchstich'). | `data/kuestennamen.js`: an offenen Küsten Namen je Küste ("an der Förde", "am Priel", "hinter dem Haken", "am Bodden", "in den Schären", "unterm Kliff", "in der Bucht" ...); `kuesteNr()` meldet `formen.js`. Nordsee bleibt "am Priel". Test `tests/kuestennamen-stufe12.test.mjs` |
| K2 | Küste 13 Shilshole Bay misst 'durchstich' (Steinwall links und rechts des Seegatts), dort gibt es aber weder See noch Nehrung (Wunsch Thread Karten 13 bis 15) | Stufe 1/2 "in der Bucht", Ausbau "Einfahrt im Wellenbrecher", Stufe 3 "Hafen hinter dem Wellenbrecher" |
| K3 | Baumenü "Bojenfeld im See", "Muringbojen im See" auf Küsten ohne See | `gewaesserIm()`: "in der Förde", "im Priel", "hinter dem Haken" ... |
| K4 | Ziele der Bootsgeschichten in Stufe 1 und 2 ("ans andere Ende des Sees", "zur Insel im See") auch an offenen Küsten und an der Nordsee | eigene Liste `HAEFEN.kueste` mit gleich vielen Einträgen (gleiche Zufallszüge, Balancing unverändert) |
| K5 | An offenen Küsten standen ab Stufe 3 die beiden Kaimauern des Durchstichs als Mauerstücke frei im Wasser hinter den Molenköpfen | `terrain.js baueKaimauern`: nur bei engpassArt 'durchstich' |
| K6 | Langer Wellenbrecher West (bis 240 m): Der Molenkern war ein in die Länge gestreckter Kegelstumpf, dessen schräge Stirn mitwuchs; sein Fuß ragte 30 bis 40 m über das Ende hinaus und lag als graue Platte neben der Einfahrt (alle Küsten mit langem Wellenbrecher, gut sichtbar auf Küste 7 und 8). Die Steinschüttung am Durchstich hob an offenen Küsten flaches Wasser auf 1 m. | `terrain.js baueMolen`: Kasten mit quer eingezogener Krone, Länge genau wie das Teilstück; `gelaende.js` Steinschüttung nur bei 'durchstich' |
| K7 | Bekannter P84-Rest: Auf Küste 7 Seed 3 liegt nördlich des Kreuzfahrtplatzes Watt. Das 180-m-Schiff kam schräg von Nordosten und schwenkte beim Einlaufen über die eigene Pier und die XL-Wanne (45 Rumpfpunkte). | `gelaende.js ZUFAHRT6`: gebaggerte Rinne nördlich des Platzes, nur wenn dort Wasser oder flaches Watt unter 0,5 m liegt, sie gebraucht wird und im tiefen Wasser endet (`zufahrtFrei`). Küste 7 Seed 3 danach ohne Funde und Hinweise |
| K8 | Küste 9 Seed 2 und 3: auch dort kommt das Kreuzfahrtschiff schräg (Hinweis 4 bzw. 30 Rumpfpunkte, beim Verholen achteraus); nördlich liegt aber der Haken selbst (Land bis 7 m) | bleibt; eine Rinne durch den Haken würde die Küste zerschneiden. Weiter beim Großschiff-Thema. Behoben 29.11.: Die Schlepper ziehen es erst über Eck hinter die Pierspitze, dann dreht es (`tools/grossschiffe/pruefen.cjs --stufe 8`: 0 Funde auf allen 15 Küsten) |
| K9 | Ab Stufe 5/6 liegen Kai und Pierfläche als Insel ohne Landverbindung, die Nehrungsstraße endet über Wasser (auch Küste 7 bis 9) | Thread Karten 10 bis 12 (`gelaende.js` strasseNehrung, Stufe-6-Block) |
| K10 | Nordsee, offene Küste: Die geöffneten Schleusentore fahren in Torkammern östlich der Ostmole, die im Wasser stehen | so gelassen (Entscheidung P57: Kammer zwischen den Molen, Torkammer daneben) |
| K11 | Offene Küsten (vor allem Nordsee mit Seeschleuse): Die Wellenbrecher auf y 212 endeten frei im Wasser, Boote hätten Schleuse und Einfahrt umfahren können | behoben: `wellenbrecher()` in gelaende.js führt ein frei endendes Wallende weiter bis Land oder schwenkt mit einem Schenkel zum Ufer; findet es keins, schließt ein Anschluss weiter innen. Teilstücke hinter einer Landzunge, die den Wall berührt, bekommen keinen Schenkel (dort liegt eine Bucht außerhalb des Hafens, Seebrücke und Naturecke behalten ihren Platz). Ab Stufe 7 schwenkt der Ostwall erst östlich von x 370 (Becken Ost bleibt frei). Nachtrag 30.11.: Auch der Anschluss hält sich aus dem Becken heraus (lief vorher auf Küste 3 Seed 7, 7/8, 10/5 bei x 284 über Steg E; Test in gelaendeform.test.mjs); findet er östlich davon kein Ufer, bleibt der Wall vor dem Becken frei im Wasser. Durchlass-, Boot- und Landmessung (`tools/fahrwasser-pruefen.cjs`) ohne neue Treffer; Land-Treffer an FK01/FK02 (Kutter am Kai, Stufe 5) bestanden schon vorher; behoben 30.11.: ohne freies Wasser achteraus legen kleine Boote von der Seite an und drehen auf freiem Wasser (`drehStelleQuerab` in boat-anim.js) |

Geprüft und in Ordnung: Namen und Texte der Küsten (Watt mit Prielen und Halligen, Förde mit Hafen am inneren Ende, Haken mit Leuchtturm), Molen und Wellenbrecher statt Durchstich auf allen 3 x 3 Karten, Stege und Liegeplätze im Wasser, Bojen und Ankerplätze, Seezugänge, Großschiffpiers im tiefen Wasser, Großschiffe 0 Funde auf 7 bis 9 (Seeds 1 bis 3).

## Kartenprüfung 29.11.2026: Küste 10 bis 12

Thread "Karten 10 bis 12 mit Screenshots prüfen" (Jorven: alle Karten mit Screenshots prüfen, weil z. B. der Durchstich nicht überall gebraucht wird). Geprüft: Küste 10 Inselhafen, 11 Marstrand, 12 Punat, je Ostsee und Nordsee, Stufe 1 bis 7, Handy und PC (84 Bilder, `/mnt/project-files/kartenpruefung/kueste-10/` bis `kueste-12/`). Stufe 8 (Fährhafen, P71) ist noch nicht auf main und folgt mit P71.

| Prüfung | Werkzeug | Ergebnis |
|---|---|---|
| Kai und Pieranlagen über Land erreichbar | Flutfüllung über `punkt()` vom Hinterland (0, -60) zu Kai (76, 212), Pier P (-200, 196) und Damm (-376, 60), Küste 1 bis 15, Seeds 1 bis 3, Stufe 5 bis 7, beide Reviere | vorher auf 11 von 15 Küsten Insel (3, 5, 6, 7, 9 bis 15), jetzt 270 von 270 verbunden |
| Seeds tauglich | `node tools/seeds-pruefen.mjs 10 1 10,11,12` | 30 Seeds, 0 durchgefallen |
| Großschiffe ohne Land | `node tools/grossschiffe/pruefen.cjs --kuesten 10-12 --seeds 1,3` | 0 Funde (bekannter Hinweis P84: Kreuzfahrtschiff streift beim Verholen achteraus Pier P, Küste 11 und 12 Seed 3) |
| Bild gleich Rechnung | `node tools/zeitraffer/wasserbild.cjs --kuesten 10-12 --stufen 3-7` | stimmt bis auf den Rasterrand |
| Ausbau zu Stufe 3 | `engpassArt()` | auf 10, 11, 12 "Molen und Wellenbrecher", kein Durchstich (passt: dort ist keine Nehrung) |

**Fund K1, behoben: Kai und Pieranlagen als Insel.** Ab Stufe 5 trägt der Kai zwischen Hafenbecken und Außenhafen Seenotretter und Museumshafen, ab Stufe 6 hängen Kreuzfahrt-, Marine- und Yachtpier daran. Auf Küste 1 liegt das alles auf der Nehrung. Auf den meisten anderen Küsten stand es frei im Wasser: Die Nehrungsstraße war nur ab Plan-y 150 aufgeschüttet und lief davor durchs Wasser; Menschen (`people/netz.js` geht nur über Land) kamen nie hin. Jetzt (`gelaende.js`, Block nach den Anlagenflächen):

- Die Nehrungsstraße kommt schon mit Stufe 5 (vorher 6), weil der Kai ab Stufe 5 steht.
- Wo sie über Wasser läuft, ist sie ein Straßendamm (Höhe 0,6 bis 1,0 m). Am Stück nach Süden (x um -378) und am Anschluss an die Landstraße (x -330 bis -200, y -88) mit Steinböschung (`DAMM_BOESCHUNG`, 4 Einheiten); längs des Hafens (y 192) gerade Kante ohne Böschung, dort liegen die Gassen vor Steg C (Stegbild 11, Platz C23).
- Zur See hin reicht der Damm bis x 6 unter den Kai, damit an der Straßenspitze kein Wasserspalt bleibt (`tests/gelaendeform.test.mjs`).
- Auf Küste 1 Seed 5 lief die Straße ab Stufe 6 über Lagunenwasser zur Nehrung (Fund aus Thread Karten 1-3); das ist jetzt derselbe Damm.

Berührt: Thread Karten 1-3 baut `natur().landweg` (Damm zum Festland bei Insel-Hafenorten) direkt nach diesem Block; Thread Karten 13-15 ändert nur `wellenbrecher()`. Wer an der Nehrungsstraße etwas ändert: `node --test tests/fahrwasser.test.mjs tests/gelaendeform.test.mjs tests/menschen.test.mjs` mitlaufen lassen.

Bild vorher (Küste 11, Stufe 7): `/mnt/project-files/kartenpruefung/kueste-11/vorher-k11-stufe7-kai-als-insel.png`.

**Geprüft und in Ordnung:** Inselhafen (10) zeigt das Festland jenseits des Sunds im Südosten; Marstrand (11) hat Fels und die Insel im Nordwesten; Punat (12) die Klosterinsel in der Bucht. Stege, Gebäude, Wartebojen und Reede liegen auf allen drei Küsten in jeder Stufe im Wasser bzw. an Land, wo sie hingehören. Wellenbrecher in Stufe 3 und 4 stehen frei im Wasser vor dem Hafen; das ist gewollt (offene Küste, Schutz nach Norden), die Länge prüft Thread Karten 7-9.

**Weitergegeben:** Stufennamen "Bootssteg am See"/"Dorfhafen am See" passen auf 10 bis 12 nicht (offenes Meer, Bucht, Sund), an Thread Karten 7-9 (`data/kuestennamen.js`).


## Boote und Hafenverkehr (Prüfwelle 29.11.2026)

Thread "Boote und Hafenverkehr prüfen", Prüfwelle nach Stufe 7 (P70). Geprüft auf main 1362183: alle 15 Küsten Stufe 4 und 7 (PC, Ostsee, Seed 11), Nordsee-Küsten 1, 3, 7, 9, 10 Stufe 4 und 7 (Handy, Seed 22), dazu Stufe 5 bis 7 Grundbild; Anlegen an jedem Platz einmal (Stufe 6).

Werkzeuge:

```bash
node tools/fahrwasser-pruefen.cjs --stufen 4,7 --gelaende 1-15 --sekunden 45 --geraet pc --extra 'seed=11'
node tools/fahrwasser-pruefen.cjs --stufen 4,7 --gelaende 1,3,7,9,10 --sekunden 45 --geraet handy --extra 'seed=22&revier=nordsee'
node tools/anlegen-pruefen.cjs --stufen 4-7 --seed 3 --sekunden 150
```

`--extra` hängt beliebige Adressparameter an (Revier, Seed). `tools/anlegen-pruefen.cjs` (neu) lässt jeden freien Platz einmal anfahren und prüft gegen die gezeichneten Stege (Strahl von oben wie der Zeitraffer, also auch Stegbild, Stegprojekte und Steg E).

| Nr | Fund | Wo | Ergebnis |
|---|---|---|---|
| V1 | Kleine und mittlere Boote an Stirnplätzen (Stegkopf) und am Kai lagen nach dem Anlegen 13 bis 23 Grad schief, Bug im Steg. Der Kurs blieb die Tangente der Anfahrkurve; nur beim Laden stand das Boot gerade. Das war die häufigste Ursache für "durch Steg" im Zeitraffer (C23/C24, B35/B36, B17/B18, D19, Y02, Stufe 7 E27/E28) | alle Küsten, beide Reviere | behoben: Weg endet parallel eine halbe Breite neben dem Platz, dann seitlich an den Steg mit Platzkurs (`render/boat-anim.js` approachPoints, StraightTask `ausrichten`). Gemessen 0 Grad statt 13 bis 23. Test `tests/specs/stirnplatz.spec.mjs` (schlug vorher mit 18,3 Grad fehl). Bilder `pruefwelle/boote-verkehr/stirnplatz-*` |
| V2 | Die zwei kurzen Stege am Travellift (Plan x 149 und 163, bis y 24) ragten in die Gasse vor D06/D07; ein L-Boot streifte sie mit dem Heck beim Einparken | Grundbild und Stegbilder mit Boxen am Fuß von Steg D | behoben: Stege enden bei y 16 (`hafen_von_oben.py`, `harbor.js`). `node tools/liegeplaetze/pruefen.mjs` 0 Funde |
| V3 | Nordsee: Fahrwasserkarte und Seewege nahmen die Tiefe beim Pegel des Augenblicks. Ein bei Flut geplanter Weg führte bei Ebbe über trockenes Watt (Land-Funde vor allem weit draußen und auf dem Weg zu CS01/CS03/C22) | Nordsee, alle Küsten | behoben: `game.landscape.tiefeNiedrig` (tiefster Pegel), genutzt von Karte, Seewegen, Ankerplätzen, Vorbeifahrern, Großschiffwegen und Tagestörn-Runden. Land-Funde Stufe 4: Küste 1 4 auf 0, Küste 3 5 auf 0, Küste 9 4 auf 0 |
| V4 | Ablegen längsseits: ein L-Boot ging nur 0,6 Breiten seitlich frei und drehte dann auf der Stelle, Bug oder Heck schwenkten über den Kopf von Steg E | Stufe 7, E27/E28 | behoben: seitlich so weit frei, wie für das Drehen nötig (halbe Länge), nur so weit Wasser frei ist |
| V5 | Im Testmodus `?stufe=6/7` planten die ersten Vorbeifahrer auf der Karte der Stufe 1 (Spielstand noch nicht da) und fuhren durch Marine- und Kreuzfahrtpier. Im echten Spiel tritt das nicht auf (beide Seiten rechnen vor dem Spielstand mit Stufe 1 und bauen danach neu), aber Zeitraffer und Prüfwerkzeuge zählten es mit | Testmodus ab Stufe 6 | behoben: `boat-view.js` nimmt vor dem Spielstand `?stufe=` wie `verkehr.js` |

Überschneidungen mit dem offenen Thread "Staus an Bojen und Ankerfeld auflösen": V3 ändert die Lage der Ankerplätze an der Nordsee leicht (Ankerplatz nur, wo bei Niedrigwasser genug Wasser ist). Staus, Pulks und "fest" wurden hier nicht neu bearbeitet.

Offen (klein, nicht behoben):

- Nordsee Küste 9 und 10 Stufe 7: ein L-Boot streift beim Anlegen an Y01 (Wurzel des Yachtstegs) bei Niedrigwasser den Grund.
- Fahrende ineinander ("boot") bleiben auf Küste 14 und Nordsee Küste 3 Stufe 7 am höchsten (7 bis 20 Paare in 45 s Testtempo); siehe Abfahrtsgrenze (PR 461) und den offenen Stau-Thread.
