# Herausforderungen mit Seed (P42, F21)

Stand: 28.11.2026. Status: gebaut. Sonderregeln für ein schwereres Spiel, beim Gründen gewählt, fest im Hafen, als Hafen-Code teilbar.

## So spielt es sich

- **Wählen:** Menü, Spielstände, Neues Spiel, Spielart Hafenmeister. Unter **Herausforderung** stehen drei Schalter, beliebig kombinierbar. Ohne Schalter ist es ein normaler Hafen. Im Kreativmodus gibt es keine Herausforderung.
- **Fest:** Die Regeln gelten für diesen Hafen bis zum Schluss, es gibt keinen Schalter im Spiel.
- **Sichtbar:** In der Liste der Häfen steht vorne "Herausforderung (Nur Segler, Doppelt)". Im Logbuch, Reiter Erfolge, steht oben, welche Regeln gelten, und jeder Erfolg aus diesem Hafen trägt "Herausforderung: ...". Die Chronik schreibt es mit.
- **Teilen mit Seed:** Spielstände, Als Code teilen. Der Code (docs/hafencode.md) trägt Startwert, Welt und Regeln. Wer ihn unter Neues Spiel öffnet, spielt dieselbe Welt mit denselben Booten und denselben Regeln; die Schalter sind dann gesperrt ("Die Regeln kommen aus dem Code"). Als Kreativ-Ansicht geöffnet gelten die Regeln nicht.

## Die Regeln

| Regel | Wirkung | Wo im Code |
| --- | --- | --- |
| Nur Segler | Kein Gast mit Motor. Es kommen Segler, Jollen, Ruderer und Paddler; in Stufe 1 also Ruder- und Paddelboote. Auch Flottillen sind nur Segler. Fischer (feste Plätze), Linienbesuche großer Schiffe über Services, seltene Besucher und Havaristen bleiben, sie sind keine Gäste der Ankunft. | `modifiers().motorGuests = false`, `sim.eligibleTypes` |
| Ohne Hafenbüro | Das Hafenbüro lässt sich in keiner Stufe bauen (Baumenü: "Herausforderung: ohne Hafenbüro"). Damit gibt es keinen Funk-Vorschlag, kein "Alle kassieren", keinen Kassenautomaten, keine Leitstelle und keine Preistafel (P35 hängt am Büro). Ausbaustufen verlangen kein Büro und gehen normal. | `sim.upgradeOffice` gibt `reason: 'herausforderung'` |
| Doppelte Ankünfte | Doppelt so viele Boote wollen herein (Ankunftsrate x 2). Die Obergrenze je Tag (dichtester Abstand im Ankunftsfenster) bleibt, damit kein Fließband entsteht. Wer keinen Platz findet, fährt weiter und drückt den Ruf. | `modifiers().arrivalFactor x 2` |

Die Regeln wirken in `sim.js` selbst (nicht über einen Browser-Hook), damit Zeitraffer, Bots und Node-Tests sie genauso sehen.

## Spielstand

- `state.modules.herausforderung = { regeln: ['segler', 'doppelt'] }`. Fehlt das Modul, ist es ein normaler Hafen.
- Kein neuer `SAVE_VERSION`: Das Modul ist neu, ältere Stände haben es nicht. Gelesen wird nur über `regelnVon(state)`, das unbekannte oder kaputte Einträge verwirft (präparierte Stände können nichts einschleusen).
- Erfolge: `modules.erfolge.erreicht[id].h = ['segler', ...]`, wenn der Erfolg in einem Hafen mit Regeln erreicht wurde.

## Entscheidungen (Thread P42, selbst getroffen)

- "Nur Segler" heißt "ohne Motor": In Stufe 1 gibt es noch keine Segelboote (erst die Jolle ab Stufe 2). Ein Hafen ohne einen einzigen Gast wäre kein Spiel. Ruder- und Paddelboote passen zur Idee (leise, ohne Motor).
- Drei Regeln statt vieler: lieber wenige, die wirklich etwas ändern. Weitere Regeln hinten an `REGELN` anhängen (ihre Stelle ist ihr Bit im Hafen-Code, höchstens 8).
- Keine Belohnung in Geld oder Ruf für Herausforderungen: Die Markierung an den Erfolgen und der Wochenhafen (P42 Teil 3) sind der Lohn. Eine Bestenliste kommt erst mit Online (P58).

## Berührungspunkte

- Hafenbüro-Automatik (P10, P15), Preisstufe (P35), Tagesziele "von Hand einweisen": ohne Büro bleiben sie in ihrem Anfangszustand. Die Versorgung "WLAN am Hafenbüro" ist eine normale Versorgung und lässt sich trotzdem bauen (das Hafenmeisterhaus steht immer).
- Balancing: Herausforderungs-Häfen sind bewusst schwerer; der Zeitraffer spielt ohne Regeln.
- Wochenhafen (P42 Teil 3) setzt eine Regel je Woche.

## Zum Ausprobieren

- Neues Spiel, Herausforderung wählen.
- Testansicht: `?stufe=3` und in der Konsole `hafenmeister.sim.state.modules.herausforderung = { regeln: ['ohneBuero'] }`.

## Dateien

- `web/js/data/herausforderungen.js`: Regeln, Prüfen, Modifikator, Bitmaske für den Code.
- `web/js/sim.js`: `motorGuests` in den Modifikatoren, `eligibleTypes`, `upgradeOffice`.
- `web/js/save/save-panel.js`, `save/index.js`, `save/plaetze.js`: Schalter, Gründen, Liste.
- `web/js/ui/bauen.js`, `ui/hud.js`: Hafenbüro gesperrt.
- `web/js/features/erfolge.js`, `erfolge-daten.js`: Markierung.
- Tests: `tests/herausforderungen.test.mjs`, `tests/specs/herausforderungen.spec.mjs`.
