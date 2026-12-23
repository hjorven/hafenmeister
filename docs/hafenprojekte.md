# Hafenprojekte

Stand 23.12.2026, Paket W2-25. Regeln: `web/js/features/hafenprojekte-regeln.js`, Anbindung: `web/js/features/hafenprojekte.js`, Modelle: `web/js/render/hafenprojekte-bild.js`, Zahlen: `ECONOMY.hafenprojekte` in `web/js/data/zahlen/hafenprojekte.js`, Tests: `tests/hafenprojekte.test.mjs`.

## Wozu

Nach dem Regionsabschluss hatte Geld keine Aufgabe mehr (Welle 1, Langzeit: 4,3 Mio. € nach 10 Saisons, 144 von 160 Tagen ohne Kauf). Hafenprojekte sind große, sichtbare Bauwerke in Abschnitten, die mit dem Hafen teurer werden und den Ruf ein wenig heben.

## Was der Spieler sieht

- Ab dem Regionsabschluss (nicht im Kreativmodus) stehen im Baumenü, Reiter Hafen, vier Projekte mit je vier Abschnitten: Musikpavillon im Hafenpark, Hafenmuseum in der Fischerkate, Hafenleuchtturm, Museumsschiff an Land.
- Es gibt einen Bautrupp: Während ein Abschnitt gebaut wird, sind die anderen Projekte gesperrt. Ein Abschnitt dauert einen Tag (`bautage`).
- Beim Hafenmeisterhaus steht ein Gerüst mit Kran, danach wächst das Modell Abschnitt für Abschnitt. Der Leuchtturm blinkt nachts.
- Fertige Abschnitte stehen im Logbuch. Die Regionsfeier nennt die Projekte in einem Satz.

## Zahlen

| Projekt | Abschnitt 1 bis 4 in Tageswerten |
|---|---|
| Musikpavillon | 1,5 / 2 / 2 / 2,5 |
| Hafenmuseum | 2 / 2 / 3 / 3 |
| Hafenleuchtturm | 2 / 3 / 3 / 4 |
| Museumsschiff | 3 / 3 / 4 / 4 |

Preis = Tageswert der aktuellen Stufe (`ECONOMY.endlos.tageswert`) x Faktor, auf 1.000 € gerundet, mindestens 1.000 €. In Stufe 9 (32.000 €) kostet alles zusammen rund 1,4 Mio. €. Jeder fertige Abschnitt gibt 0,02 Anker (`anker`), über den Hook `schoen` wie Verschönern, alle 16 zusammen 0,32.

## Schnittstellen

- `game.hafenprojekte = { angebote(), kaufen(id), stand(), bonus(), feierText() }`
- Einträge über `game.bauen.anbieten` (Art `hafen`, Rang `RANG.neu`).
- Ereignisse: `hafenprojekt:beauftragt` `{ id, nr, kosten }`, `sim:projektFertig` und `hafenprojekt:fertig` `{ id, nr, fertig }`.
- Spielstand: `state.modules.hafenprojekte = { gebaut: { id: n }, bau: { id, nr, bisTag } | null }`.
- `game.hafenprojekteBild.ort(id)` gibt `{ x, z, breite }` für die Kamera.
- Zum Ausprobieren: `?stufe=9&hafenprojekte=alle` (oder `=2`), dazu `&projektbau=leuchtturm` für ein Gerüst.
- `tools/balance.mjs` kauft Projekte nur, wenn die nächste Stufe trotzdem bezahlbar bleibt.

## Offen

- Die Modelle suchen ihren Platz über `game.zielDeko.zusatz` nahe dem Hafenmeisterhaus. Auf manchen Küsten stehen sie hinter größeren Häusern und sind aus der Startansicht schlecht zu sehen.
- Nach 16 Abschnitten ist Schluss; weitere Geldsenken plant P73 (Stufe 10).
