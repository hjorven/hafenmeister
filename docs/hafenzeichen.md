# Versteckte Regeln sichtbar machen (Paket P55)

Stand: 14.11.2026. Status: gemergt (PR 269, L2 in PR 275). Roadmap-Punkte A4, B1, C7, L2, Bed P1 (Rest), Bed P3, Bed P10 (für wartende Boote).

Drei Regeln hat das Spiel schon lange gerechnet, aber nie gezeigt: wie lange ein Boot an der Boje wartet, wie viele Boote eine Dusche am Tag versorgt, und dass draußen vor dem Bild Boote warten. Jetzt sieht man alle drei im Hafen selbst, ohne neue Tafel.

## 1. Geduldsring über dem wartenden Boot (A4)

- Ganz links in der Reihe der Wunschsymbole über jedem wartenden Boot steht ein kleiner Pixel-Ring (24 px, aus der Ferne 12 px). Er läuft wie eine Uhr rückwärts ab, oben beginnend, im Uhrzeigersinn.
- Farbe nach Dritteln der Geduld (`ECONOMY.warten.geduld`, heute 30 s): grün, gelb, rot. Im letzten Drittel blinkt das Feld hinter dem Ring (bei "Weniger Bewegung" steht es rosa statt zu blinken).
- Beim Wechsel ins letzte Drittel tutet das Boot einmal kurz (Schiffshorn nach Bootsgröße), höchstens ein Tuten alle 6 s, nicht bei Pause.
- Die Geduld ruht abends und nach einer Nacht an der Boje bis zum Ende der Abreisen am Vormittag. Dann steht der Ring grau-blau und blinkt nicht. Vorher zeigte `game.sim.geduld()` abends eine ablaufende Zahl, obwohl niemand wegfuhr; das ist in `sim.patienceLeft` behoben (Abends gilt der Stand bei Tagesende).
- Auf der Anfahrt zur Boje ist der Ring voll und grün: Die Geduld zählt erst an der Boje.
- Auch Boote ohne Wünsche haben jetzt eine Reihe (nur mit dem Ring).

Dateien: `web/js/ui/geduldsring.js` (Rechnung und Bild), `web/js/ui/vorschau.js` (Reihe über dem Boot).

## 2. Auslastung an den Versorgungsgebäuden (B1, C7)

- Über Toilette bzw. Sanitärgebäude, Dusche, Kiosk bzw. Restaurant und Tankstelle steht ein Schild mit Wunschsymbol und "versorgt/höchstens" für heute, darunter ein Balken. Es gibt immer nur ein Schild je Versorgung, am höchsten gebauten Gebäude.
- Knapp (höchstens ein Fünftel übrig, mindestens ein Platz): Schild orange, blinkt beim Wechsel sechsmal. Voll: Schild rot. Am Morgen zählt es neu (`state.served`).
- Normale Schilder nur aus der Nähe (Bildbreite bis 420 m, ab 160 m klein), knappe und volle auch aus der Ferne.
- Liegt ein Schild unter einem Knopf oder einer Tafel, bleibt es weg.
- Beim ersten Vollwerden einer Versorgung im Spielstand erklärt ein Tipp das Schild (Hinweis `versorgung` im Einstieg, über die Meldungs-Ordnung).
- Strom ist ein Platz-Wunsch ohne Tageskapazität und hat kein Schild.

Schnittstelle: `game.sim.auslastung()` liefert `{ wc: { versorgt, kapazitaet }, ... }` für gebaute Versorgung (`sim.facilityLoad`).

## 3. Zeiger am Bildrand (Bed P3, Bed P10)

- Wartet ein Boot an der Boje außerhalb des Bildes, steht am Rand ein Zeiger: sein Geduldsring mit einem Pfeil in die Richtung des Boots. Nah beieinander liegende Zeiger werden einer mit Zahl, der Ring zeigt dann das eiligste Boot.
- Antippen fährt die Kamera zu diesem Boot (wählt es nicht aus, damit es weiter selbst einfahren kann).
- Zeiger rutschen am Rand entlang, bis sie keinen Knopf und keine Tafel verdecken. Steht eine große Meldung (Winter, Tagesabschluss, Kartenwahl, Feier), im Fotomodus, beim Bauen und beim Überblicksflug gibt es keine Zeiger.
- Boote auf der Anfahrt bekommen keinen Zeiger, erst an der Boje.

Datei: `web/js/ui/hafenzeichen.js` (Schilder, Zeiger, Tuten). Schnittstelle `game.hafenzeichen = { zeiger(), schilder(), ring(id), aktualisieren() }`.

## 3a. Rundgang über die Zeiger (P69)

- Nach dem Antippen bleibt der angetippte Zeiger 6 Sekunden an seiner Stelle stehen (goldener Rand, Zahl wie "3/6") und zeigt zum nächsten wartenden Boot. Ein zweites Tippen fährt dorthin, jedes weitere zum übernächsten. Jedes Tippen verlängert die 6 Sekunden.
- Reihenfolge: wartende Boote an der Boje, eiligstes zuerst (wenigste Geduld), gleich eilige in Ankunftsreihenfolge (`rundgangReihe`). Hat das zuletzt angefahrene Boot inzwischen angelegt, geht es mit dem eiligsten weiter, das noch nicht dran war (`naechstesImRundgang`).
- Der stehende Zeiger zeigt auch zu Booten im Bild; die übrigen Zeiger bleiben wie bisher.
- Am PC wechselt Tab weiter durch die wartenden Boote (ui/input-pc.js, wählt sie aus).
- Schnittstelle: `game.hafenzeichen.rundgang()` liefert `{ aktuell, besucht, restMs }` oder `null`; Ereignis `hafenzeichen:rundgang` `{ boot, weiter }`.

## 3b. Stegschilder (P69)

- Ab zwei gebauten Stegen steht am Landende jedes Stegs ein Pixel-Schild auf einem kurzen Stiel: Kürzel (A, B, C, CS, D, F, Kai, P, Y, ...) und die Zahl freier Plätze nach `game.sim.platzZustand` (grünes Kästchen, rot bei 0). Fest vergebene Plätze zählen nicht; Stege ganz ohne Gastplätze und der Winter zeigen nur das Kürzel.
- Einmal antippen: Die Kamera fährt zum Steg und zoomt heran (50 m Bildbreite, im Querformat bis 90 m; nie heraus).
- Noch einmal antippen (innerhalb von 12 s, solange die Kamera noch dort steht): Die Kamera zeigt den ganzen Steg mit allen Plätzen, im freien Bereich zwischen den Leisten oben und unten. Über jedem freien Platz blinkt 8 s lang ein grüner Punkt. Ein drittes Tippen fährt wieder heran.
- Stehen Schilder dicht (herausgezoomt), rückt ein Schild eine Reihe höher oder ein Stück zur Seite, der Stiel bleibt am Steg; höchstens drei Reihen. Liegt ein Knopf oder eine Tafel über einem Schild, fehlt es. Keine Schilder im Baumodus, Fotomodus, Überblicksflug und bei großen Meldungen.
- Verdeckt: Stufe 3 Handy 1,7 %, Handy quer 0,9 %, Tablet 0,6 %, PC 0,2 % der Fläche; Stufe 6 (11 Stege) Handy 2,3 %, PC 0,5 %.
- Kamera: `camera.flyTo(x, z, breite)` zieht den Zoom in derselben weichen Fahrt mit (abgesprochen mit P68). Schieben oder Zoomen zum Finger bricht die Fahrt ab.
- Datei `web/js/ui/stegschilder.js`, Schnittstelle `game.stegschilder = { liste(), antippen(steg), punkte(), aktualisieren() }`, Ereignis `stegschild` `{ steg, art: 'hin' | 'ganz' }`. Tests `tests/stegschilder.test.mjs`.

## 4. Schlange vor der Versorgung (L2)

- Ist eine Versorgung heute knapp oder voll, gehen Gäste, die zu Toilette, Sanitärgebäude, Dusche, Kiosk oder Restaurant laufen, nicht gleich hinein: Sie stellen sich an. Die Erste steht an der Tür, die anderen reihen sich an der Hauswand entlang auf und rücken nach.
- Anstehen dauert bei knapp 6 bis 14 s, bei voll 14 bis 26 s Spielzeit, dann geht es wie sonst weiter. Höchstens sechs stehen an, abends niemand.
- Reine Anzeige: Die Schlange ändert keine Regel und kein Geld.

Datei: `web/js/render/people.js` (Zustand `schlange`, `schlangenOrdnen`).

## 6. Schilder lesbar (W2-24, Welle 2)

Aus den Welle-1-Funden (handy-hochkant B4, C4, C9; barrierefreiheit C1, C6; kuesten-1-5 B3, B4; kuesten-6-bis-10 C1, C2; stufe-2-und-3 B3, C4, C6; anlegen-zuweisen C3; zeitraffer C3; leistung-akku C2; stufe0-und-1 F5).

- **Größere Schrift** (`body.hm-gross`, `--hm-gross` 1,2) wirkt auf Stegschilder, Auslastungsschilder und die Zahl an den Zeigern; nie unter 12 px. Die Grün-Rot-Platzschilder (3D) werden dann um `GROSS_FAKTOR` 1,2 größer (`features/platzschilder.js`).
- **Schilder mit Form** (`body.hm-formen`): Ein voller Steg zeigt ein rotes Pixel-Kreuz statt des Kästchens; der Geduldsring ist im letzten Drittel gestrichelt (`ringZustand(..., formen).gestrichelt`, `STRICHE` 6); knappe und volle Auslastungsschilder tragen ein "!". Dazu wie bisher der weiße Balken an roten Platzschildern und der Stern am empfohlenen Bau-Schild.
- **Fischersteg**: Fest vergebene Plätze (`FESTE_ARTEN`, heute `fischer`) zählen nie als Gastplatz. Ein Steg nur mit solchen Plätzen zeigt einen Fisch statt "F 0".
- **Stegschilder entzerren** (`platzSuchen`): Reihe für Reihe höher (bis 5 Reihen), dann ein Stück seitlich. Zwischen zwei Schildern bleibt `LUECKE` (Touch: `TIPP_RAND` 4 px). Die unsichtbare Tippfläche ragt je Seite bis zur halben Lücke zum Nachbarn (`tippRaender`, höchstens `TIPP_MAX`): Wer ein Schild sieht und tippt, trifft nie den Nachbarn. Landet beim Kneifen der zweite Finger auf einem anderen Schild, geht er ebenfalls an die Karte. Erst ohne Kreuzungen (Stiel durch ein anderes Schild, Schild über einem fremden Stiel), erst danach darf ein Stiel hinter anderen Schildern laufen. Schilder liegen nie unter Bedienelementen (Zeit, Bauen, Statuszeile, Tafeln) und rücken am linken und rechten Rand ganz ins Bild; der Stiel bleibt unter dem Schild.
- **Auslastungsschilder** rücken am Rand ganz ins Bild, weichen den Stegschildern samt Stiel aus (`game.stegschilder.rechtecke()`) und bleiben unter Bedienelementen weg.
- **Zeiger am Rand** bleiben samt Pfeil und Zahl im sichtbaren Teil der Leinwand (`sichtbarerBereich`, `ZEIGER_RAND`).
- **Zeiger zu Orten**: `game.hafenzeichen.ziel(key, { x, z, label, beiTipp })` zeigt einen Ort in der Welt am Rand (Pfeil mit Ortsmarke), Antippen fährt hin; `ziel(key, null)` nimmt ihn weg; `game.hafenzeichen.orte()` liefert die sichtbaren. Gedacht für Stufe 0 (Steg-Schild, Gast, Münzen), eingebaut vom Halter von `features/anfang.js`.
- **Wunschreihen** (`reiheImBild`): rechts und links ganz im Bild, oben nie über der Statuszeile (`.hm-status`); hat das Boot eine offene Münze (zwischen `sim:feeReady` und `sim:collected`), steht die Reihe über der Münze (`ueberMuenze`).
- **Funk** ist während der Aufstiegsfeier aus (`body.hm-feier-an`).
- **Zähler am Meldeplatz** ("+1") liegt über der Meldung und ganz im Bild (`css/oberflaeche/meldeplatz.css`).
- **Bedienflächen** (`ui/bedienflaechen.js`): Ob an einem Bildpunkt ein Bedienelement liegt, merkt sich ein gemeinsamer Speicher je 8-px-Feld. Neu gefragt wird nach Fenstergröße, geänderten `hidden`/`class`/`open` außerhalb der Schilder-Ebenen (gleicher Wert zählt nicht) und spätestens nach 1,5 s; höchstens 40 neue Abfragen je Bild. Gemessen (Stufe 6, Startansicht, 6 s bei 3x): PC 670 statt 3.325 Aufrufe von `elementFromPoint`, Handy 600 statt 3.470. `features/leinen.js` und `features/momente.js` fragen noch selbst und können `belegt`/`rechteckBelegt` übernehmen.
- Prüfung: `node --test tests/schilder-lesbar.test.mjs`.

## Nicht in diesem Paket

- Zeiger für andere Aufgaben am Rand (liegen gebliebene Münzen, Dauerlieger): bewusst nicht, damit der Rand ruhig bleibt. Münzen holt abends der Rundgang.

## Geprüft

- `node --test tests/hafenzeichen.test.mjs`: Ring (Drittel, nie leer, ruht), Ringbild, Auslastung (frei, knapp, voll), Randpunkte und Weg am Rand, Bündeln über die Ecke, Geduld ruht abends, nach der Nacht und auf der Anfahrt, Auslastung aus den Regeln.
- Browser-Eigenprüfung über Stufen 1 bis 6 auf Handy, Handy quer, Tablet, Tablet quer und PC: je Lauf 60 s bei 8x und 25 s voller Hafen, alle 300 ms geprüft (Zeiger nur zu wartenden Booten außerhalb des Bildes, nie über Knöpfen, Schildtext gleich der Regel, abends graue Ringe und niemand fährt aus Ungeduld weg), dazu Antippen, Fotomodus, Bauen, Laden.

## Wo es mit anderen Paketen zusammenstößt

- `ui/vorschau.js` (P11): Die Reihe über dem Boot hat den Ring als erstes Feld. Wer die Reihe ändert, lässt `.hm-geduld` vorne.
- Meldungs-Ordnung (`ui/meldungen.js`): Zeiger verschwinden ab Vorrang `winter` (75). Neue große Fenster bitte in `FENSTER` eintragen, dann gilt das auch für sie.
- P66 und Stegbilder: Zeiger und Ringe hängen an `game.boatView.boot(id).model`, nicht an festen Bojenlagen.
- P23 (Services mit eigener Wirkung) und Balancing (P17): Ändern sich Kapazitäten oder kommen neue Versorgungen dazu, erscheinen sie von selbst, sobald `rules.facilities` sie kennt. Ein neues Gebäude braucht einen Eintrag in `KAUF` (`render/buildings.js`) oder ein Objekt mit Namen, sonst hat es kein Schild.
- P69 (große Häfen, Welle 6): Rundgang über die Zeiger und Stegschilder (Abschnitt 3a, 3b). Neue Stege ab Stufe 7 (P70) brauchen nur ein Kürzel in `HAFEN.stege`, dann haben sie ein Schild. Der Belegungsplan (P70) kann die Stegschilder mitnutzen.
