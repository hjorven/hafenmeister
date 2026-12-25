# Klemmbrett fliegt vom Büro zum Boot

Stand: 23.12.2026 (W2-38, Welle-1-Idee `buero` A3). Status: erledigt.

## Was der Spieler sieht

- "Vorschlag annehmen" (Knopf in der Bootskarte, Doppelklick oder Taste auf ein wartendes Boot mit Vorschlag): Ein lila Klemmbrett fliegt im Bogen vom Hafenbüro zum Boot, landet mit kleinem Wackeln und blendet aus. Das Boot fährt derweil schon los. Beim Landen ein leiser Klang.
- Leitstelle nach Belegungsplan (P93, `boat.leitstelleStatt`): Das Klemmbrett-Zeichen in der Ergebnisreihe über dem Boot fliegt vom Büro herein und rastet ein, statt plötzlich zu erscheinen.
- Keine Meldung (Meldungsbudget P94 bleibt), keine Regel ändert sich.

## Wann kein Flug

- "Weniger Bewegung", Vorspulen schneller als 3x, Fotomodus, Baumodus.
- Ziel außerhalb des Bildes (Boot an einer fernen Boje) oder Reihe gerade verdeckt.
- Mehr als 4 Flüge zugleich: das Zeichen steht sofort.
- Büro außerhalb des Bildes: das Brett kommt vom oberen Rand über dem Ziel.

## Technik

- `web/js/ui/klemmbrett.js`: `initKlemmbrett(game, { ebene })`, aufgerufen von `ui/vorschau.js` mit der Ebene der Wunschreihen (`#hm-wunsch-ebene`, ausgeblendet im Foto- und Baumodus). Kein eigener MODULES-Eintrag.
- Schnittstelle `game.klemmbrett = { zumZeichen(el), vorschlagFlug(bootId), fluege(), alleWeg() }`.
- Ereignis `ui:vorschlag-annehmen { boot }`: sendet `ui/hud.js` vor `sim.autoEnter`. Doppelklick und Taste laufen über `ui:auto-einfahren`; der Zuhörer hat Rang 10 und hört vor `bridge.js`, solange der Vorschlag noch gilt.
- Startpunkt: Dach des Hafenbüros, sonst Bude des Hafenmeisters, sonst die Kasse (`game.kasse.ort()`). Zahlen in `KLEMMBRETT` (Dauer 0,55 bis 1,1 s nach Strecke, Bogen 36 bis 150 px).
- Läuft im UI-Takt (`game.uiTakt`), nur solange ein Flug unterwegs ist.
- Test: `tests/abrechnung.test.mjs` (Flugbahn, Dauer), `tests/specs/abrechnung.spec.mjs` (Flug zum Zeichen, Weniger Bewegung).

## Offen

- Antippen des Klemmbretts zeigt den besseren Platz mit kurzem Leuchten (zweiter Teil von `buero` A3): nicht gebaut, die Wunschreihe nimmt keine Zeiger-Ereignisse an. Kandidat für die nächste Bau-Welle.
