# Kreativmodus (P45, F24)

Stand: 23.12.2026 (W2-34). Status: gebaut. Freies Bauen und Gestalten ohne Geld- und Zeitdruck, als eigener Spielstand neben den normalen Häfen.

## So spielt es sich

- **Anlegen:** Menü, "Neues Spiel", Spielart **Kreativ** statt Hafenmeister. Dazu eine **Startstufe** von 1 (Badesteg) bis 9 (Werfthafen, `START_STUFEN`). Es steht, was ein Spieler bis dahin gebaut hätte: Stufenausbauten, Stege, Versorgung, Hafenbüro und alle Services, die schon in einer früheren Stufe baubar waren, dazu die geschenkten der Startstufe (Fähre ab 8, Werft ab 9). Auf einem Wahlplatz steht die erste Option (Café, Werfthalle, Markthalle, Autodeck, Refit, Kreuzfahrtterminal); umbauen geht im Baumenü kostenlos und ohne Wintersperre. Neu in der Startstufe ist noch nichts gebaut, das baut man selbst. Beide Reviere (Ostsee und Nordsee) sind sofort wählbar, ohne die Ostsee erst auszubauen. Die Einführung entfällt.
- **Kasse:** steht immer voll (`ECONOMY.kreativ.kasse`). Oben steht statt Geld "Kreativ". Alles im Baumenü kostet nichts ("frei", Knopf "Bauen", Zeile "Kostenlos im Kreativmodus").
- **Ausbau:** jede nächste Stufe ist frei, ohne Gäste- und Rufziel und ohne Bautage. Kein "Als Nächstes", kein Sparziel, kein Geschenk. Der Chip links zeigt "Ausbau frei", auf der höchsten Stufe "Kreativ frei".
- **Kein Zeitdruck:** keine Tagesziele (Tafel ausgeblendet), Erfolge zählen nicht (Logbuch-Reiter Erfolge sagt das). Boote, Gäste, Wetter, Tag und Nacht laufen weiter, damit der Hafen lebt; Tempo und Pause wie immer.
- **Gestalten:** Chip "Gestalten" links unter dem Ausbau-Chip öffnet eine kleine Tafel mit acht Stücken: Bank, Baum, Kübel, Laterne, Ring (Rettungsring), Anker, Kisten (Fischkisten), Tonne.
  - Beim Öffnen fährt die Kamera nah an das Land (rund 9 Pixel je Meter: 55 m breit am Handy hochkant bis 120 m am PC, Mitte der gesetzten Stücke, sonst das Hafenmeisterhaus, sonst die Deko-Plätze der Stufe). Beim Schließen fährt sie zurück, außer man hat inzwischen selbst geschoben oder gezoomt.
  - Am Handy quer ist die Tafel eine flache Leiste: acht Stücke und Drehen, Weg, Fertig als Symbole in einer Reihe, darunter die Zeile.
  - Stück wählen, aufs Land tippen: es steht dort. Bänke und Rettungsringe drehen sich selbst zum Wasser; Bänke ohne Wasser in 16 m schauen zum nächsten Weg (25 m), sonst wie das zuletzt gedrehte Stück.
  - Ein gesetztes Stück antippen wählt es aus (weißer Ring, auf dem Schirm mindestens 28 px breit). Dann "Drehen" (Achteldrehung), "Weg" oder woandershin tippen zum Verschieben.
  - Geht eine Stelle nicht, sagt die Zeile warum: im Wasser, am Hang, auf einem Gebäude, Bauplatz oder Weg, zu nah an einem anderen Stück, am Kartenrand.
  - Am PC zeigt ein grüner oder roter Schatten unter der Maus, ob die Stelle passt. Tasten: R dreht, Entf/Rücktaste nimmt weg, Esc schließt.
  - Höchstens `ECONOMY.kreativ.maxStuecke` Stücke (Anzeige "n/150").
  - Solange die Tafel offen ist, reagieren Tipps nur noch auf Boote und Münzen, nicht auf Häuser, Mast oder Schilder. Der Dauerplatz-Hinweis ("Tippe auf eine freie Box") ruht so lange und kommt nach dem Schließen wieder.
  - "Drehen" ohne Auswahl dreht das zuletzt gesetzte Stück. Nimmt ein Ausbau Stücke weg oder schließt man die Tafel, vergisst sie es (sonst träfe Drehen ein anderes Stück).
- **Speichern:** wie jeder Hafen automatisch; in der Liste der Häfen steht "Kreativ · Stufe n" ohne Geld.

## Regeln

- Kennzeichen: `state.modules.kreativ = { an: true, startStufe, deko: [{ a, x, z, d }] }` (Weltmeter, Winkel im Bogenmaß). Kein neuer `SAVE_VERSION`: ältere Stände haben das Modul nicht und sind normale Häfen; kaputte Einträge fallen beim Laden weg (`kreativState`).
- Start: `kreativStart(state, rules, n)` nutzt `sim.applyTestStage` (Stufen, Stege, Versorgung) und `kreativAusbau` (Büro-Stufen mit `office.fromStage < n`, Services über `services/rules.js` mit Kontext Stufe n - 1, Ruf 5, `immer`; Wahlplatz-Konflikte werden nicht umgebaut, die erste gebaute Option bleibt; dann `geschenke` der Stufe n).
- Kasse: `kasseAuffuellen` setzt das Geld jeden Takt zurück auf die Kreativ-Kasse. So bleiben alle Preisprüfungen im Spiel unverändert.
- Ausbau: `sim.canAdvanceStage` lässt im Kreativ-Hafen Gäste- und Rufziel weg; Höchststufe ist die höchste Stufe der Regeln (seit P72 Stufe 9).
- Ein Kreativ-Hafen schaltet die Nordsee im normalen Spiel **nicht** frei (`save/reviere.js`), sonst wäre der Aufstieg geschenkt.
- Nach einem Ausbau werden Stücke entfernt, wo jetzt ein neues Gebäude oder ein Weg liegt; eine Meldung sagt, wie viele.
- Stücke stehen in der Szenengruppe `kreativ-deko` unter `verschoenern`. Leute laufen um sie herum, freie Bänke sind Ziele für Spaziergänger, die automatische Deko aus "Verschönern" (P60) hält Abstand. Freie Stücke heben die Bewertung nicht (es gibt ohnehin kein Ziel).

## Zum Ausprobieren

- Echt: Menü, "Neues Spiel", Spielart Kreativ, Startstufe wählen.
- Schnell ohne Speichern: `?kreativ=1` zusammen mit einer Teststufe, zum Beispiel https://hafenmeister.jorven.de/?stufe=4&kreativ=1 . Allein wirkt `?kreativ=1` nicht (er würde sonst den echten Spielstand umbauen); die Konsole sagt das dann.

## Entscheidungen (Thread P45, selbst getroffen)

- Freie Stücke statt freier Gebäude: Gebäude haben feste Bauplätze und Wirkung auf die Regeln (Wege, Menschen, Services). Frei versetzbare Gebäude hätten Wegnetz und Services aufgebrochen. Frei gesetzt wird darum Deko, Gebäude und Stege laufen über das normale Baumenü (kostenlos).
- Boote und Gäste laufen weiter: ein leerer Hafen wäre zum Gestalten langweilig; Geld spielt keine Rolle.
- Nordsee-Stimmung (K7): seit P57 gibt es die echte Nordsee, im Kreativmodus ist sie ohne Freischalten wählbar. Ein eigenes Farbthema ist damit überflüssig.

## Entscheidungen W2-34 (23.12.2026, selbst getroffen)

- Kreativ-Start baut Büro und Services wirklich (Vorschlag a aus Welle 1), statt den Text ehrlich zu machen: Das Fenster verspricht "Alles bis zu dieser Stufe steht schon", und ein leerer Stufe-9-Hafen ist zum Gestalten langweilig. Wahlplätze bekommen die erste Option, weil Umbauen im Kreativmodus nichts kostet.
- Nur was in früheren Stufen baubar war, wie bei Versorgung und Stufenprojekten (`applyTestStage`): Die Neuheiten der Startstufe bleiben zum Selberbauen.
- Dauerplatz-Hinweis bei offener Tafel ausblenden statt Box-Tipps durchzulassen: Boxen liegen dicht am Ufer, ein Tipp zum Setzen am Kai träfe sonst oft eine Box.
- Stufennamen der Startstufen im Fenster (Welle 1 C4) und der Einführungs-Haken beim Wochenhafen liegen in `save/save-panel.js` (W2-33); dorthin übergeben.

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
