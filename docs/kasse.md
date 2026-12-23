# Kasse zum Anfassen (Paket P97)

Stand: 14.12.2026. Status: gebaut (Welle 8, Punkte V12 bis V15 aus [verbesserungen.md](verbesserungen.md)).

Geld ist jetzt ein Ding im Hafen und nicht nur eine Zahl oben links. Die Kasse steht sichtbar am Ufer, Münzen fliegen hinein und beim Bauen wieder hinaus, und vor der Kasse stehen die Gäste des Tages.

## Im Spiel

- **Die Kasse (V13):** In Stufe 1 eine Blechdose auf einer Holzkiste an der Wurzel der Stege, dort, wo auch der Rundgang des Hafenmeisters beginnt. Steht die Bude des Hafenmeisters, wird daraus eine grüne Geldkassette auf einem Tisch neben der Bude; mit dem Hafenbüro ein Tresor mit offener Tür. Die neue Kasse wächst beim Wechsel aus dem Boden. Sie steht an der vorderen Ecke des Gebäudes, nicht vor der Tür (dort gehen die Leute hinein) und nicht dahinter (vom Land her zu sehen). Die offene Seite zeigt landeinwärts. Kasse und Schlange halten 1,6 m Abstand zu jedem Weg der Landschaft (W2-17: der Tresor stand sonst mitten auf dem Zugang zwischen Hafenbüro und Mast); geht das an keiner Ecke, steht sie an der Hauswand oder wie früher.
- **Sichtbar voller:** Münzstapel in der Kasse wachsen mit dem Geld. Die Dose fasst 1.500 €, die Kassette 20.000 €, der Tresor 250.000 €. Die Füllung wächst mit der Wurzel, damit auch wenig Geld schon zu sehen ist (ein Viertel des Fassungsvermögens zeigt die halbe Kasse). Ist mehr drin, läuft sie über: Münzen liegen davor. Ist ein Sparziel angeheftet (P18), ist die Kasse genau dann voll, wenn das Sparziel bezahlbar ist, wie der Balken am Geld. Im Kreativmodus ist sie immer voll.
- **Münzen fliegen in die Kasse (V12):** Wird Liegegeld kassiert (Münzstrich, Antippen, Kassenautomat, Rundgang, Leitstelle), fliegen ein bis sechs Münzen im Bogen vom Boot in die Kasse, mehr Geld gibt mehr Münzen. Kommt die erste an, wackelt die Kasse, die Geldanzeige oben hüpft kurz und es klimpert leise (nur wenn die Kasse im Bild ist, höchstens viermal je Sekunde). Nachts kassierte Münzen sieht niemand, sie fliegen nicht. Andere Einnahmen ohne Boot (Dienste, Tagesziele, Trinkgeld) fallen als Münze von oben in die Kasse, höchstens eine alle 0,6 s.
- **Münzen fliegen zur Baustelle (V14):** Beim Bauen springen drei bis neun Münzen aus der Kasse und fliegen zum Bauplatz. Das läuft in echter Zeit, also auch im Baumodus, in dem die Spielzeit steht.
- **Gäste von heute (V15):** Vor der Kasse steht eine kleine Schlange bunter Figuren, eine je fünf Gäste, die heute angelegt haben (Dauerlieger zählen nicht), höchstens 16. Keine Zahl (Jorven 12.11.: keine Zahl für Tagesgäste). Neue Figuren hüpfen dazu. Nachts gehen sie heim, am nächsten Morgen beginnt die Schlange von vorn.
- **Antippen:** Die Kasse klimpert, wackelt und zeigt kurz „1.234 € in der Kasse“.
- **Weniger Bewegung (W2-17):** Mit `game.ruhig()` wackelt die Kasse nicht, sie leuchtet in drei Stufen kurz auf; die Geldanzeige leuchtet statt zu hüpfen.
- **Münzsymbol der Geldanzeige (W2-17):** Die Klimper-Regel setzt kein `display` mehr (das Symbol `#money::before` braucht das `flex` der Statuszeile) und ihre Klasse geht nach der Bewegung wieder weg. Vorher fehlte das Symbol nach der ersten Einnahme bis zum Neuladen.

## Technik

- Bild: `web/js/render/kasse.js` (eigene `MODULES`-Zeile), Regeln ohne Three.js: `web/js/render/kasse-regeln.js` (Zahlen in `KASSE`). Ändert kein Geld und keine Spielregel, darum keine Zahl in `data/economy.js` und kein `SAVE_VERSION`.
- Schnittstelle: `game.kasse = { ort(), einwurf(), art, fuellung, figuren, fluege, setzeOrt(fn), klimpern() }`. `setzeOrt(fn)` legt die Kasse woandershin (`fn()` liefert `{ x, y, z, gebaeude }` oder `null`); gedacht für Stufe 0 aus P98 (Blechdose am Poller). Sendet `kasse:tipp { geld }`.
- Hört auf: `sim:collected` (Liegegeld mit `boatId`, Start an `game.boatView.boot(id)`), `bauen:gebaut` (seit P97 mit `ort { x, y, z }`, ohne Ort fliegen die Münzen zur Bildmitte), `sim:change` mit `load` oder `kreativ` (Geld neu zählen, nichts fliegt), `ready`, `build`, `stufe`, `region`.
- Was nicht als Liegegeld mit Boot kam, erkennt das Modul am Unterschied von `state.money` zwischen zwei Bildern. Ausgaben ohne `bauen:gebaut` (zum Beispiel Hafenfest) zeigen nur eine leerere Kasse.
- Lage: Hafenbüro vor Hafenmeister, an der vorderen Ecke (`Box3` des Gebäudes), nie im Wasser und mindestens 1,5 m neben anderen Gebäuden. Ohne Bude: Knoten des Wegenetzes nahe `netz.zentrum` (wie `bueroKnoten` in `render/people.js`), 2,4 m daneben auf trockenem Boden. Alle 1,5 s neu geprüft.
- Leistung: alles als `InstancedMesh` (Stapel, liegende Münzen, Figuren, 48 fliegende Münzen); rund 40 kleine Meshes für die drei Kassen, davon eine sichtbar.
- Klang: vorhandener Klang `muenze` aus `audio/audio.js`, leiser und tiefer (P100 besitzt den Ton; kein neuer Klang).

## Prüfen

- Ohne Browser: `node --test tests/kasse.test.mjs` (Art, Füllung, Münzen, Figuren, Flugbahn).
- Im Browser: `tests/specs/kasse.spec.mjs` (Handy und PC): Dose in Stufe 1 nicht im Wasser, Münzen fliegen vom Boot hinein und kommen an, nachts keine, Einnahme ohne Boot, Bau-Münzen in der Pause, Füllung bei 0, 375 und 3.000 €, Figuren bei 4, 12 und 500 Gästen, Antippen; Kassette in Stufe 2 und Tresor in Stufe 4 nicht im Wasser und in keinem Gebäude.
- Zum Ansehen: `?stufe=1`, `?stufe=2`, `?stufe=4`, dann in der Konsole `hafenmeister.kasse.klimpern()`.

## Kann kollidieren mit

- **P95 Handy-Bild:** die Geldanzeige `#money` bekommt beim Ankommen kurz die Klasse `kasse-klimper` (Hüpfen, bei „Weniger Bewegung“ aus). Wer `#money` umbaut, behält die Id.
- **P98 Stufe 0:** setzt die Blechdose mit `game.kasse.setzeOrt` an den Poller.
- **P99 Werkzeug-Bogen:** neue Kassierwege melden weiter `sim:collected` mit `boatId`, dann fliegen die Münzen von selbst.
- **P100 Hafenton:** kann `muenze` für die Kasse durch einen eigenen Klang (Münze in Blech, in Holz, in Stahl) ersetzen; die Stelle ist `angekommen()` in `render/kasse.js`.
