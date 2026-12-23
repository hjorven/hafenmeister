# Aufstieg feiern und Endlosspiel

Stand: 13.11.2026. Paket P16 der [Roadmap](roadmap.md) (Ü23, D10, I8, I9). Code: `web/js/features/aufstieg.js`, Aussehen: `web/css/aufstieg.css`, Zahlen: `ECONOMY.endlos` in `web/js/data/economy.js`, Tests: `tests/aufstieg.test.mjs`.

## Was der Spieler sieht

| Anlass | Was passiert |
|---|---|
| Aufstieg zur nächsten Stufe | Das Spiel pausiert, die Kamera fährt auf den ganzen Hafen und kreist langsam. Eine Karte zeigt die neue Stufe, die Zahlen der alten Stufe (Tage, Gäste, Einnahmen, bester Tag, Ruf), "Neu im Hafen" und das nächste Ziel. "Weiter" (oder Enter, Escape) schließt, die Kamera fährt zurück, das Spiel läuft im alten Tempo weiter. |
| Region fertig ausgebaut (`sim:regionDone`) | Größere Feier mit Wimpeln und Feuerwerk, Titel "Hafenmeister der Ostsee", Zahlen der ganzen Region, Chronik aller Stufen, Knopf "Weiterspielen". |
| Endlosspiel | Sobald kein Ausbau mehr wartet (Ostsee: Stufe 9), zeigt das Ziel-Schild links "Saison n" mit zwei festen Zielen und einer Saisonkarte, Rang und Sternen. Im Winter steht dort die Bilanz und eine Vorschau der nächsten Saison. |
| Saisonende im Endlosspiel | Saisonbilanz: jedes Ziel mit Haken oder Kreuz und echtem Wert (Übererfüllung sichtbar), Karte der Saison, Belohnung, Sterne, Bestwert, neuer Rang. |

"Hafen ansehen" macht die Karte klein, damit man die Kamerafahrt sieht. Greift der Spieler selbst zur Kamera (Ziehen, Mausrad), endet die Fahrt und er behält seine Ansicht. Bei "Bewegung reduzieren" springt die Kamera ohne Fahrt.

"Neu im Hafen" kommt nur aus den Spielzahlen: Plätze des Ausbaus, Stegprojekte der neuen Stufe, neue Bootsgrößen im Ankunftsmix, Bauwerke, Services und Hafenbüro mit `abStufe` gleich der neuen Stufe. Nichts wird versprochen, was es nicht gibt.

## Saisonziele

Stand 23.12.2026 (W2-25). Regeln: `web/js/features/saisonziele-regeln.js`, Zahlen: `ECONOMY.endlos` in `web/js/data/zahlen/endlos.js`, Messung in [balancing.md](balancing.md#endlosspiel-mit-sinn-w2-25-23122026).

**Wann:** Saisonziele beginnen erst, wenn die Region abgeschlossen ist und kein Ausbau mehr wartet (`ausbauWartet`). Solange ein Ausbau wartet, zeigt das Ziel-Schild den Ausbau. Ein laufendes Endlosspiel aus einem alten Spielstand ruht dann (`geparkt`, Sterne und Rang bleiben). Beginnt das Endlosspiel mitten in der Saison, gelten die Zählziele anteilig; bei weniger als 4 Resttagen (`mindestTage`) beginnen sie mit der nächsten Saison.

**Was:** Zwei feste Ziele und eine Saisonkarte. Bis Saisontag 3 (`wahlBisTag`) wählt der Spieler eine von drei Karten im Ziel-Schild; sonst nimmt das Hafenbüro die erste. Die Karte der Vorsaison wird nicht wieder angeboten.

| Ziel | Soll |
|---|---|
| Gäste in dieser Saison | größer von Hafenwert (Gastplätze x Saisontage x 0,24) und Ergebnis der Vorsaison |
| Ruf am Saisonende | Ruf der Vorsaison, mindestens 4,50, höchstens 5,00 (zwei Nachkommastellen, abgerundet wie angezeigt) |
| Karte Traditionssegler-Sommer | Gäste der Größe XL: XL-Plätze x Saisontage x 0,18 oder Vorsaison |
| Karte Gute Kasse | Einnahmen: 13 Tageswerte oder Vorsaison |
| Karte Große Pötte | Kreuzfahrt- und Flottenbesuche: mindestens 8, sonst Vorsaison + 1 |
| Karte Niemand bleibt draußen | Tage ohne abgewiesenen Gast: mindestens 4, sonst Vorsaison |

Die Vorsaison zählt nur, wenn sie zu mindestens drei Vierteln gespielt wurde. Übererfüllung zeigt das Brett mit dem echten Wert ("4,62 von 4,50").

**Belohnung** in Tageswerten der Stufe (`tageswert`, Stufe 9: 32.000 €): je erreichtes Ziel ein halber Tageswert, für alle drei ein ganzer dazu. Jedes erreichte Ziel gibt einen Stern. Ränge: Hafenmeister (0), Leitender Hafenmeister (4), Hafenkapitän (10), Hafendirektor (18), Ehrenhafenmeister (28 Sterne).

**Preise:** Läuft das Endlosspiel, rät die Faustregel der Preisstufe (`klugeWahl`) zu "normal", weil "gehoben" Ankünfte und damit das Gäste-Ziel kostet; die Preistafel sagt es in einem Satz.

**Geld danach:** Hafenprojekte im Baumenü, Reiter Hafen ([hafenprojekte.md](hafenprojekte.md)).

## Schnittstellen

- Hooks: `night` (XL-Gäste zählen, besten Tag merken, Saison werten und beginnen), `stageUp` (Zahlen der alten Stufe festhalten).
- Ereignisse: `sim:seasonEnd` `{ jahr, saison, ziele, erreicht, sterne, belohnung, rang, neuerRang, karte, neueBeste }`, `sim:seasonStart` `{ jahr, saison, ziele, karten }`, `sim:seasonCard` `{ saison, karte, auto }`, `feier:auf` und `feier:zu` `{ art: 'stufe' | 'region' | 'saison' }`.
- `game.aufstieg`: `zielDaten()` (für das Ziel-Schild in `ui/oberflaeche.js`), `saisonStand()`, `waehleKarte(id)`, `sollKarte(id)`, `offen`, zum Ausprobieren `zeigeStufe(n)` und `zeigeRegion()` (ohne Wirkung auf den Spielstand).
- Spielstand: `state.modules.aufstieg` = `{ chronik, stufen, xl, endlos }`, übersteht Speichern und Laden. Ein alter Stand ohne Chronik zählt die laufende Stufe ab dem Laden.
- Spielstandwechsel: Über das Spielstand-Menü lädt die Seite neu, eine offene Feier verschwindet damit. Ein neues Spiel ohne Neuladen (`game.sim.newGame`, meldet `sim:change` mit `reason: 'load'`) schließt eine offene Feier und leert die Warteschlange (Browsertest `tests/specs/aufstieg.spec.mjs`).
- Kamerafahrt: setzt `target`, `viewWidth`, `yaw`, `pitch` des Kamera-Rigs und ruft `_apply()`, wie `ui/bauen/`. Die Startansicht kommt aus `rig.reset()`.

## Entscheidungen (P16-Thread, 13.11.2026, Jorven schlief)

- Keine Nordsee-Taste in der Abschlussfeier: Die Nordsee ist noch nicht spielbar (P57), nur "Weiterspielen".
- Das Spiel pausiert während jeder Feier, damit nichts verpasst wird.
- Am Handy sitzt die Karte im unteren Teil (höchstens 54 % der Höhe), quer rechts; Kopf und Knöpfe bleiben immer sichtbar, nur die Zahlen dazwischen scrollen.
