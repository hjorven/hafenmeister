# Aufstieg feiern und Endlosspiel

Stand: 13.11.2026. Paket P16 der [Roadmap](roadmap.md) (Ü23, D10, I8, I9). Code: `web/js/features/aufstieg.js`, Aussehen: `web/css/aufstieg.css`, Zahlen: `ECONOMY.endlos` in `web/js/data/economy.js`, Tests: `tests/aufstieg.test.mjs`.

## Was der Spieler sieht

| Anlass | Was passiert |
|---|---|
| Aufstieg zur nächsten Stufe | Das Spiel pausiert, die Kamera fährt auf den ganzen Hafen und kreist langsam. Eine Karte zeigt die neue Stufe, die Zahlen der alten Stufe (Tage, Gäste, Einnahmen, bester Tag, Ruf), "Neu im Hafen" und das nächste Ziel. "Weiter" (oder Enter, Escape) schließt, die Kamera fährt zurück, das Spiel läuft im alten Tempo weiter. |
| Region fertig ausgebaut (`sim:regionDone`) | Größere Feier mit Wimpeln und Feuerwerk, Titel "Hafenmeister der Ostsee", Zahlen der ganzen Region, Chronik aller Stufen, Knopf "Weiterspielen". |
| Endlosspiel | Das Ziel-Schild links zeigt "Saison n" mit vier Saisonzielen, Rang und Sternen. |
| Saisonende im Endlosspiel | Saisonbilanz: jedes Ziel mit Haken oder Kreuz, Belohnung, Sterne, neuer Rang. |

"Hafen ansehen" macht die Karte klein, damit man die Kamerafahrt sieht. Greift der Spieler selbst zur Kamera (Ziehen, Mausrad), endet die Fahrt und er behält seine Ansicht. Bei "Bewegung reduzieren" springt die Kamera ohne Fahrt.

"Neu im Hafen" kommt nur aus den Spielzahlen: Plätze des Ausbaus, Stegprojekte der neuen Stufe, neue Bootsgrößen im Ankunftsmix, Bauwerke, Services und Hafenbüro mit `abStufe` gleich der neuen Stufe. Nichts wird versprochen, was es nicht gibt.

## Saisonziele

Nach dem Abschluss der Region bekommt jede Saison vier Ziele:

| Ziel | Wert in Saison 1 | je weitere Saison | höchstens |
|---|---|---|---|
| Gäste in dieser Saison | 450 | +30 | 600 |
| Ruf am Saisonende | 4,5 | +0,05 | 4,8 |
| Besuche großer Schiffe | 5 | +1 | 8 |
| Einnahmen (ungerade Saisons) | 300.000 € | +10.000 € | 360.000 € |
| Gäste der Größe XL (gerade Saisons, auf 5 gerundet) | 15 (also 20) | +1 | 25 |

Stand 29.11.2026, gemessen mit `node tools/balance.mjs --langzeit 5` ([balancing.md](balancing.md#langzeitspiel-stufe-7-und-saisonziele-29112026)): In Stufe 6 und 7 kommen in einer Saison 500 bis 650 Gäste, 9 bis 11 große Schiffe, 15 bis 28 XL-Gäste und 300.000 bis 400.000 €. Ein geschickter Spieler schafft jedes Ziel in zwei Dritteln bis allen Saisons, ein gemütlicher das Einnahmen-Ziel nur in jeder fünften. Beginnt das Endlosspiel mitten in der Saison, gelten die Zählziele anteilig; bei weniger als 4 Resttagen (`endlos.mindestTage`) beginnen die Ziele mit der nächsten Saison. Gewertet wird in der Nacht des letzten Saisontags, die nächste Saison beginnt nach dem Winter.

Belohnung: 7.000 € je erreichtem Ziel, 14.000 € dazu, wenn alle vier erreicht sind (`endlos.belohnung`). Jedes erreichte Ziel gibt einen Stern. Ränge: Hafenmeister (0), Leitender Hafenmeister (4), Hafenkapitän (10), Hafendirektor (18), Ehrenhafenmeister (28 Sterne).

## Schnittstellen

- Hooks: `night` (XL-Gäste zählen, besten Tag merken, Saison werten und beginnen), `stageUp` (Zahlen der alten Stufe festhalten).
- Ereignisse: `sim:seasonEnd` `{ jahr, saison, ziele, erreicht, sterne, belohnung, rang, neuerRang }`, `sim:seasonStart` `{ jahr, saison, ziele }`, `feier:auf` und `feier:zu` `{ art: 'stufe' | 'region' | 'saison' }`.
- `game.aufstieg`: `zielDaten()` (für das Ziel-Schild in `ui/oberflaeche.js`), `saisonStand()`, `offen`, zum Ausprobieren `zeigeStufe(n)` und `zeigeRegion()` (ohne Wirkung auf den Spielstand).
- Spielstand: `state.modules.aufstieg` = `{ chronik, stufen, xl, endlos }`, übersteht Speichern und Laden. Ein alter Stand ohne Chronik zählt die laufende Stufe ab dem Laden.
- Spielstandwechsel: Über das Spielstand-Menü lädt die Seite neu, eine offene Feier verschwindet damit. Ein neues Spiel ohne Neuladen (`game.sim.newGame`, meldet `sim:change` mit `reason: 'load'`) schließt eine offene Feier und leert die Warteschlange (Browsertest `tests/specs/aufstieg.spec.mjs`).
- Kamerafahrt: setzt `target`, `viewWidth`, `yaw`, `pitch` des Kamera-Rigs und ruft `_apply()`, wie `ui/bauen.js`. Die Startansicht kommt aus `rig.reset()`.

## Entscheidungen (P16-Thread, 13.11.2026, Jorven schlief)

- Keine Nordsee-Taste in der Abschlussfeier: Die Nordsee ist noch nicht spielbar (P57), nur "Weiterspielen".
- Das Spiel pausiert während jeder Feier, damit nichts verpasst wird.
- Am Handy sitzt die Karte im unteren Teil (höchstens 54 % der Höhe), quer rechts; Kopf und Knöpfe bleiben immer sichtbar, nur die Zahlen dazwischen scrollen.
