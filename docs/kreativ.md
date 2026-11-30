# Kreativmodus (P45, F24)

Stand: 28.11.2026. Status: gebaut. Freies Bauen und Gestalten ohne Geld- und Zeitdruck, als eigener Spielstand neben den normalen Häfen.

## So spielt es sich

- **Anlegen:** Menü, "Neues Spiel", Spielart **Kreativ** statt Hafenmeister. Dazu eine **Startstufe** von 1 (Badesteg) bis 7 (Hafenstadt); alle Ausbauten bis dahin stehen schon. Beide Reviere (Ostsee und Nordsee) sind sofort wählbar, ohne die Ostsee erst auszubauen. Die Einführung entfällt.
- **Kasse:** steht immer voll (`ECONOMY.kreativ.kasse`). Oben steht statt Geld "Kreativ". Alles im Baumenü kostet nichts ("frei", Knopf "Bauen", Zeile "Kostenlos im Kreativmodus").
- **Ausbau:** jede nächste Stufe ist frei, ohne Gäste- und Rufziel und ohne Bautage. Kein "Als Nächstes", kein Sparziel, kein Geschenk. Der Chip links zeigt "Ausbau frei", auf der höchsten Stufe "Kreativ frei".
- **Kein Zeitdruck:** keine Tagesziele (Tafel ausgeblendet), Erfolge zählen nicht (Logbuch-Reiter Erfolge sagt das). Boote, Gäste, Wetter, Tag und Nacht laufen weiter, damit der Hafen lebt; Tempo und Pause wie immer.
- **Gestalten:** Chip "Gestalten" links unter dem Ausbau-Chip öffnet eine kleine Tafel mit acht Stücken: Bank, Baum, Kübel, Laterne, Ring (Rettungsring), Anker, Kisten (Fischkisten), Tonne.
  - Stück wählen, aufs Land tippen: es steht dort. Bänke und Rettungsringe drehen sich selbst zum Wasser.
  - Ein gesetztes Stück antippen wählt es aus (weißer Ring). Dann "Drehen" (Achteldrehung), "Weg" oder woandershin tippen zum Verschieben.
  - Geht eine Stelle nicht, sagt die Zeile warum: im Wasser, am Hang, auf einem Gebäude, Bauplatz oder Weg, zu nah an einem anderen Stück, am Kartenrand.
  - Am PC zeigt ein grüner oder roter Schatten unter der Maus, ob die Stelle passt. Tasten: R dreht, Entf/Rücktaste nimmt weg, Esc schließt.
  - Höchstens `ECONOMY.kreativ.maxStuecke` Stücke (Anzeige "n/150").
  - Solange die Tafel offen ist, reagieren Tipps nur noch auf Boote und Münzen, nicht auf Häuser, Mast oder Schilder.
- **Speichern:** wie jeder Hafen automatisch; in der Liste der Häfen steht "Kreativ · Stufe n" ohne Geld.

## Regeln

- Kennzeichen: `state.modules.kreativ = { an: true, startStufe, deko: [{ a, x, z, d }] }` (Weltmeter, Winkel im Bogenmaß). Kein neuer `SAVE_VERSION`: ältere Stände haben das Modul nicht und sind normale Häfen; kaputte Einträge fallen beim Laden weg (`kreativState`).
- Kasse: `kasseAuffuellen` setzt das Geld jeden Takt zurück auf die Kreativ-Kasse. So bleiben alle Preisprüfungen im Spiel unverändert.
- Ausbau: `sim.canAdvanceStage` lässt im Kreativ-Hafen Gäste- und Rufziel weg; Höchststufe ist die höchste Stufe der Regeln (seit P70 Stufe 7).
- Ein Kreativ-Hafen schaltet die Nordsee im normalen Spiel **nicht** frei (`save/reviere.js`), sonst wäre der Aufstieg geschenkt.
- Nach einem Ausbau werden Stücke entfernt, wo jetzt ein neues Gebäude oder ein Weg liegt; eine Meldung sagt, wie viele.
- Stücke stehen in der Szenengruppe `kreativ-deko` unter `verschoenern`. Leute laufen um sie herum, freie Bänke sind Ziele für Spaziergänger, die automatische Deko aus "Verschönern" (P60) hält Abstand. Freie Stücke heben die Bewertung nicht (es gibt ohnehin kein Ziel).

## Zum Ausprobieren

- Echt: Menü, "Neues Spiel", Spielart Kreativ, Startstufe wählen.
- Schnell ohne Speichern: `?kreativ=1` zusammen mit einer Teststufe, zum Beispiel https://hjorven.github.io/hafenmeister/?stufe=4&kreativ=1

## Entscheidungen (Thread P45, selbst getroffen)

- Freie Stücke statt freier Gebäude: Gebäude haben feste Bauplätze und Wirkung auf die Regeln (Wege, Menschen, Services). Frei versetzbare Gebäude hätten Wegnetz und Services aufgebrochen. Frei gesetzt wird darum Deko, Gebäude und Stege laufen über das normale Baumenü (kostenlos).
- Boote und Gäste laufen weiter: ein leerer Hafen wäre zum Gestalten langweilig; Geld spielt keine Rolle.
- Nordsee-Stimmung (K7): seit P57 gibt es die echte Nordsee, im Kreativmodus ist sie ohne Freischalten wählbar. Ein eigenes Farbthema ist damit überflüssig.

## Zusammenspiel

- Hafen als Code (P42, [hafencode.md](hafencode.md)): Ein Code öffnet sich als Kreativ-Ansicht mit Stufe, Ausbau und auf Wunsch der Deko aus `modules.kreativ.deko`. Neue Deko-Arten auch hinten an `DEKO_V1` (data/hafencode.js) hängen.
- `game.pick` wird bei offener Tafel umhüllt; neue Klick-Ziele (Mast, Schilder, Tiere) bleiben dann still. Wer `game.pick` selbst ersetzt, muss das beachten.
- Neue Deko-Arten aus P60 gehören auch in `STUECKE` (features/kreativ.js), wenn sie frei setzbar sein sollen.

## Dateien und Zahlen

- `web/js/features/kreativ.js`: Regeln, Kasse, API `game.kreativ`.
- `web/js/ui/kreativ-gestalten.js`: Chip und Tafel "Gestalten".
- `web/js/render/verschoenern-bild.js`: Modelle, `platzFrei`, `aufbauenFrei`.
- `web/js/save/save-panel.js`, `save/index.js`: Spielart und Startstufe im Fenster "Neues Spiel".
- Zahlen: `ECONOMY.kreativ.kasse` (1.000.000), `ECONOMY.kreativ.maxStuecke` (150).
- Tests: `tests/kreativ.test.mjs`, `tests/specs/kreativ.spec.mjs` (PC und Handy).
