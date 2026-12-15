# Stufe 0 "Ein Poller am Strand" (Paket P98)

Stand: 15.12.2026. Status: gebaut (Welle 8, Punkte V21 bis V30, V81, V84, V90 aus [verbesserungen.md](verbesserungen.md)).

Ein neues Spiel an der Ostsee beginnt nicht mehr mit einem fertigen Steg, sondern ganz klein am Strand. Der alte Start (Steg A mit den Startboxen) ist jetzt das Ziel von Stufe 0 (V27, V81).

## Was der Spieler sieht und tut

| Was | Wie | Punkt |
|---|---|---|
| Start | 0 € Startgeld, ein Poller, ein Ruderboot am Strand, ein Bollerwagen mit Blechdose als Kasse und erstem Hafenbüro. Begrüßungskarte "Ein Poller am Strand", Kamera fährt an den Strand | V21, V26, V29 |
| Ruderboot-Verleih | Ein Gast wartet am Bollerwagen ("Rudern? 4 €"). Antippen: das Ruderboot dreht eine Runde auf dem Wasser, kommt zurück, über ihm liegt eine Münze zum Antippen. Der erste Euro kommt nach rund 30 Sekunden | V23, V29 |
| Kanus, Kajaks, Jollen | Landen von selbst am Poller an, bleiben eine Weile und lassen 2 € da | V22 |
| Steg | Schild am Stegende "Planke 2 €": jedes Tippen legt eine Planke (mit Klang). Nach zehn Planken kommt "Box 12 €", jede Box wird einzeln gekauft. Die Plankenzahl je weitere Box richtet sich nach dem Stegbild, damit jede Planke etwa gleich lang ist | V24, V25 |
| Erste Gastboote | Kommen erst, wenn eine Box steht, und nie mehr, als Boxen frei sind. Die Einstiegs-Hinweise beginnen mit der ersten Box; der Hinweis zum Bauen-Menü entfällt, weil der Plankenbau ihn ersetzt | V84 |
| Laden am Bollerwagen | "Kaufen": Rettungsring (Gäste kommen öfter zum Verleih), zweites Ruderboot, zweiter Poller, Laterne. So gibt es fast jeden Tag etwas Kleines zu kaufen | V28 |
| Ziel | Alle Startboxen gebaut und 14 Gäste abgereist. Dann "Stufe 1": ab hier läuft alles wie früher am Spielbeginn (Bauen-Menü, Bauplätze, Gästeziel der Stufe 1) | V27 |

Ausgeblendet in Stufe 0: Bauen-Knopf, "Als Nächstes", Bauplätze der Dienste. Das Zielbrett zeigt "Stufe 0" mit Planken, Boxen und Gästen und einem Knopf "Zum Steg".

## Wer Stufe 0 bekommt

- Neue Spiele an der Ostsee (erster Start ohne Spielstand und "Neues Spiel" mit dem Haken "Ganz klein am Strand anfangen", standardmäßig an).
- Nicht: Nordsee, Kreativmodus, Hafen-Code, Wochenhafen, Testmodus `?stufe=n`.
- Alte Spielstände bleiben, wie sie sind (V30): ohne `state.modules.anfang` greift keine Regel, kein `SAVE_VERSION`-Sprung. Ein Test vergleicht 1.500 Sekunden Spiel mit und ohne die neuen Regeln Byte für Byte.
- Automatische Tests und Werkzeuge (Playwright, Node) starten wie früher mit dem fertigen Steg, außer mit `?stufe0=an`. Mit `?stufe0=aus` startet auch ein Mensch wie früher.

## Technik

- Regeln ohne Browser: `web/js/features/anfang-regeln.js` (Hooks `tick`, `eveningTick`, `night`, in `bridge.js` vor dem ersten Tick eingehängt). Bild und Bedienung: `web/js/features/anfang.js` (eigene MODULES-Zeile).
- Zahlen: `ECONOMY.anfang` in `web/js/data/economy.js` (Planke, Box, Planken je Box, Ziel, Verleih, Strand, Laden).
- Technisch bleibt `state.stage` in Stufe 0 bei 1; Stufe 0 ist eine Schicht darüber. Die Startboxen fehlen über `state.buildings['anfang:<Platz>']` (`rules.berthWithout`, wie eine Doppelbox ihre Einzelboxen ausblendet). So gelten alle Regeln und Bilder der Stufe 1 weiter.
- Spielstand: `state.modules.anfang` (siehe Kopf von `anfang-regeln.js`), dazu `bedarf` (Planken je Box dieses Spiels).
- Schnittstelle `game.anfang`: `aktiv()`, `stegBis()` (für `render/stege.js`), `zielDaten()` (Zielbrett), `einstiegWartet()`, `kaufen()`, `verleihen()`, `muenze(nr)`, `ding(id)`, `naechsterKauf()`, `ziel()`, `lage()`.
- Ereignisse `sim:anfangPlanke`, `sim:anfangDing`, `sim:anfangMuenze`, `sim:anfangKanu`, … und `sim:stageUp` mit `anfang: true` beim Abschluss.
- Kasse (P97): Solange Stufe 0 läuft, setzt `anfang.js` über `game.kasse.setzeOrt` den Ort der Kasse auf den Bollerwagen (Art Blechdose, die eigene Dose am Wagen bleibt dann aus). Danach `setzeOrt(null)`: die Kasse sucht ihren Ort wieder selbst (Stegwurzel, Bude, Büro). Alte Spielstände sind davon nicht berührt.

## Balancing (V90)

`node tools/balance.mjs --stufe0` (20 Läufe je Spielertyp, Stand 15.12.2026):

| Spielertyp | erster Euro | erste Box | alle Boxen | Stufe 0 fertig (Median) | 90 % fertig bis | Tage ohne Kauf |
|---|---|---|---|---|---|---|
| geschickt | 31 s | 4 min | 9 min | 20 min | 25 min | 1 |
| gemütlich | 56 s | 7 min | 13 min | 25 min | 29 min | 1 |

Niemand wird weggeschickt; bei Stufe 1 hat man 90 bis 150 €. `node tools/balance.mjs --pruefen` prüft die Zahlen von `anfang`.

## Bewusst nicht (noch) gemacht

- V26 nur zum Teil: Der Bollerwagen ist das Hafenbüro der Stufe 0 und bleibt, bis die Bude des Hafenmeisters steht. Bude, Häuschen und Haus sind die bestehenden Stufen des Hafenbüros, ohne eigenes "Häuschen".
- Die Planken-Optik nutzt den Steg A der Stufe 1 (Stegbild des Spiels); eine eigene Strand-Kulisse ohne Stufe-1-Gelände gibt es nicht.
- Nordsee beginnt weiter mit dem alten Start (Ebbe und Flut würden Ruderboot und Kanus am Watt stranden lassen).

## Prüfen

- `node --test tests/anfang.test.mjs` (Regeln, alte Stände, Speichern, 5 Seeds bis Stufe 1).
- `tests/specs/anfang.spec.mjs` (Start, Verleih, Planke, Laden, Abschluss, Neuladen; Handy, Tablet, PC).
- Ausprobieren: neues Spiel an der Ostsee, oder `?stufe0=an`.
