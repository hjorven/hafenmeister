# Wochenhafen (P42, F42)

Stand: 28.11.2026. Status: gebaut. Jede Kalenderwoche ein fester Hafen für alle, 30 Spieltage, danach eine Ergebniskarte als Bild. Offline; eine Bestenliste kommt erst mit Online (P58).

## So spielt es sich

- **Anlegen:** Menü, Spielstände, Neues Spiel, Spielart **Wochenhafen**. Der Kasten zeigt die Woche ("Wochenhafen KW 48 · 2026"), Küste, Stegbild und die Regel der Woche. Revier, Küste, Stegbild und Herausforderung sind festgelegt; Name und Flagge wählt man selbst. Die Einführung ist im Wochenhafen immer aus (`wochenhafenSetzen`, seit W2-34): sie hält die ersten Boote an, bis man sie einweist, und verschöbe so den Ablauf gegenüber allen anderen.
- **Gleich für alle:** Startwert, Küste mit Seed, Stegbild und Regel folgen nur aus Jahr und Woche (`wochenWelt`). Wer in derselben Woche gründet, bekommt auf jedem Gerät denselben Hafen mit denselben Booten, solange er gleich spielt. Gegründet ist gegründet: Ein Wochenhafen aus KW 48 bleibt KW 48, auch wenn man ihn in KW 49 weiterspielt.
- **Regel der Woche:** reihum nach Wochennummer: ohne Sonderregel, Nur Segler, Doppelte Ankünfte, Ohne Hafenbüro (docs/herausforderungen.md).
- **Chip links:** "KW 48 · Tag 12/30" mit dem Symbol `abschluss` (Balken), damit er nicht wie der Tagesziele-Chip darunter aussieht. Antippen zeigt den Zwischenstand als Karte.
- **Ende:** Nach dem Abend von Tag 30 wird das Ergebnis festgeschrieben, das Spiel hält an (nach dem Tagesabschluss) und die **Ergebniskarte** erscheint: oben ein Bild des Hafens (wie im Fotomodus aufgenommen), darunter Flagge, Hafenname, Woche, Regel und sechs Kennzahlen (Einnahmen, Gäste, Ruf, Ausbaustufe, bester Tag, weitergeschickt). **Bild sichern** teilt sie auf Handy und Tablet über das Teilen-Menü (landet in den Fotos) und lädt sie am PC als PNG herunter (1080 x 1350, passt in Nachrichten). Die Chronik notiert das Ergebnis.
- **Danach:** "Weiterspielen" lässt den Hafen frei weiterlaufen. Das Ergebnis ändert sich nicht mehr, der Chip zeigt "KW 48 · Ergebnis" und öffnet die Karte wieder.

## Regeln

- Spielstand: `state.modules.wochenhafen = { jahr, woche, ergebnis: null | { tag, einnahmen, gaeste, ruf, stufe, abgewiesen, besterTag } }`, dazu die Regel in `modules.herausforderung`. Kein neuer `SAVE_VERSION`. Präparierte Werte werden beim Lesen begrenzt (`wochenhafenVon`).
- Abschluss: `wocheAbschliessen(state, tagVorbei, ruf)` beim Ereignis `sim:dayEnd` mit `day >= 30`, nur einmal.
- Immer an der Ostsee: Die Nordsee muss im normalen Spiel erst frei sein.
- Erfolge zählen wie in jedem Hafen (mit Regel als Herausforderung markiert).
- Ein Wochenhafen lässt sich als Hafen-Code teilen; der Code trägt Welt und Regel, aber nicht die Woche (er öffnet als normale Herausforderung).

## Entscheidungen (Thread P42, selbst getroffen)

- Bild statt Text: Die Karte ist zum Herzeigen gedacht, darum ein PNG mit dem echten Hafen statt einer Textzeile. Gezeichnet auf Canvas in Pixelify Sans, nur feste Texte und der geprüfte Hafenname.
- Keine Strafe nach Tag 30 und kein Löschen: Der Hafen gehört dem Spieler, nur das Ergebnis ist fest.
- Kennzahlen statt einer Punktzahl: Eine Wertung für eine Bestenliste gehört zu P58; die Zahlen dafür stehen schon fest im Spielstand.

## Zum Ausprobieren

- Neues Spiel, Spielart Wochenhafen.
- Schnell zum Ende: in der Konsole `for (let i = 0; i < 400 && hafenmeister.sim.state.day <= 30; i++) hafenmeister.sim.fastForward(10000)`.
- Karte jederzeit: `hafenmeister.wochenhafen.karte()`.

## Dateien

- `web/js/data/wochenhafen.js`: Kalenderwoche, Welt der Woche, Abschluss, Kennzahlen (ohne DOM).
- `web/js/features/wochenhafen.js`: Chip, Ergebniskarte, Bild sichern.
- `web/js/save/save-panel.js`, `save/index.js`, `save/plaetze.js`: Spielart, Gründen, Liste ("Wochenhafen KW 48").
- Tests: `tests/wochenhafen.test.mjs` (Kalenderwochen an Jahresgrenzen, gleiche Woche gleicher Hafen, 30 Tage durchgespielt), `tests/specs/wochenhafen.spec.mjs`.

## Berührungspunkte

- Tagesabschluss (P15): Die Karte wartet, bis dessen Karte zu ist (`tagesabschluss:fertig`).
- Fotomodus: gleiche Aufnahme des 3D-Bilds, ohne Leisten.
- Online (P58): Bestenliste je Woche aus `modules.wochenhafen.ergebnis`.
