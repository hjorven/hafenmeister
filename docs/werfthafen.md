# Stufe 9 Werfthafen (P72)

Stand: 30.11.2026. Status: gebaut. Paket P72 aus der [Roadmap](roadmap.md), Welle 6. Plan: [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md), Abschnitt 3 (Stufe 9). Vorbilder im Aufbau: [hafenstadt.md](hafenstadt.md) (P70), [faehrhafen.md](faehrhafen.md) (P71).

Aus dem Fährhafen wird der **Werfthafen**: Östlich des Yachthafens Ost entsteht ein Werftgelände mit Schiffslift. Traditionssegler und Großyachten laufen zur Überholung ein, der Lift hebt sie aus dem Wasser, und im Winter liegen große Schiffe auf Böcken an Land. Die Saisonziele des Endlosspiels laufen daneben wie bisher.

## So spielt es sich

- **Ausbau Werftgelände mit Schiffslift:** Im Fährhafen (Stufe 8) steht im Baumenü (Reiter Hafen) und im Ziel-Schild oben links „Nächster Ausbau: Werftgelände mit Schiffslift“. Ziel: 700 Gäste im Fährhafen, Ruf 4,5 und **40 Abfahrten der Inselfähre**. Die Abfahrten zählen ab dem Ausbau zum Fährhafen; das Ziel-Schild zeigt zum Beispiel „Fährabfahrten 12 von 40“, der Rat im Baumenü „Noch 28 Abfahrten der Inselfähre bis zum Werftgelände mit Schiffslift“. Preis 260.000 €, gebaut in drei Abschnitten (je über Nacht). Alle Liegeplätze der Stufe 8 bleiben, wo sie sind.
- **Werftgelände:** Aufgeschütteter Kai östlich von Becken Ost (überall gleich, auf allen 15 Küsten und in beiden Revieren). Darin ein Dock für den Schiffslift (rund 50 x 15 m, 4,6 m tief), an beiden Seiten fünf blaue Hubtürme mit Laufstegen, gelbe Kaikante und Poller, Werftbüro, Böcke in Reihen mit Schienen und eine Flagge.
- **Überholung:** Alle drei bis vier Tage läuft ein Traditionssegler oder eine Großyacht ein. Meldung „Werftkunde läuft ein“ mit Horn und Kamerafahrt (wie die anderen großen Ankünfte). Das Schiff fährt ins Dock, die Plattform hebt es in rund einem Zwanzigstel Tag auf Kaihöhe, ab der Lackierhalle steht ein Gerüst darum. Am letzten Tag senkt der Lift es wieder ab, es fährt rückwärts aus dem Dock und läuft unter Segeln aus. Bei Sturm bleibt ein gehobenes Schiff an Land.
- **Winterlager:** Im Winter liegen zwei große Schiffe auf Böcken an Land, mit dem großen Winterlager drei. Am ersten Saisontag des neuen Jahres läuft ein überholtes Schiff aus dem Lift aus (Frühjahrsabfahrt).
- **Ausbauten der Werft** (Reiter Services, Gruppe Handwerk), zusammen 135.000 € (rund 4 Tageseinnahmen der Stufe 9):
  - Schiffslift (geschenkt mit dem Ausbau): Überholungen alle 4 Tage, Ruf +0,05, etwas mehr XL-Gäste.
  - Großes Winterlager (35.000 €): Bogenhalle, dritte Reihe Böcke, ein drittes Schiff im Winter, mehr Einnahmen im Winter, Ruf +0,08.
  - Lackier- und Takelhalle (45.000 €, ab Ruf 4,6): rot-weiße Halle, Mastenkran, Gerüst um das gehobene Schiff, Überholungen alle 3 Tage, Ruf +0,12.
  - Refit für Großyachten (55.000 €, ab Ruf 4,7): Portalkran über dem Dock, gläsernes Refit-Büro, auch moderne Großyachten kommen, höhere Einnahmen je Überholung, mehr XL-Gäste, Ruf +0,16.
- **Mehr Gäste:** Etwa 38 Boote am Tag, mehr große (46 % L, 12 % XL).
- **Gästewunsch Werftblick** (Signalflagge X): Crews der Größen M bis XL wollen den großen Schiffen in der Werft zusehen. Erfüllt, sobald die Werft steht.
- **Hafenort wächst:** Im Hafenort sind neun von zehn Häusern dreigeschossig, im Dorf stehen noch mehr hohe Häuser.
- **Erfolg:** Messingschild „Werfthafen“ an der Ehrentafel.
- **Kreativmodus:** Startstufe 1 bis 9.
- **Stufe 9 ist die letzte Stufe**, bis P73 (Stufe 10) ein Ausbauziel einträgt. Danach laufen die Saisonziele.

## Zahlen

Alle in `web/js/data/economy.js`, Übersicht in [zahlen.md](zahlen.md): `stufen[7].ziel` (`faehrfahrten: 40`) und `stufen[7].ausbau` (werft), `stufen[8]` (Werfthafen), `services.werft` (`abStufe: 9`, `geschenkt: true`, `besuch.art: 'ueberholung'`, `winter` = Einnahmen je Wintertag), `angebotWunsch.wuensche.werftblick`, `angebotWunsch.anteil[9]`, `verschoenern.anstrich.kosten[8]`. Messung: [balancing.md](balancing.md), Abschnitt „Langzeitspiel: Stufe 9 Werfthafen“.

## Technik

- **Stufenziel Fährabfahrten:** `data/rules.js` `stageGoals[n].ferries` aus `ziel.faehrfahrten`; `sim.addStageFerries(state, ctx, n)` zählt `state.stageFerries` (zurückgesetzt bei jedem Ausbau und in `applyTestStage`), `canAdvanceStage` meldet `missing: 'ferries'` (nicht im Kreativmodus). `bridge.js` zählt bei `services:besuch` mit `art: 'faehre'` die `fahrten`; `tools/balance.mjs` tut dasselbe.
- **Gelände:** `render/landschaft/gelaende.js` `WERFT9` (Kai ab Stufe 9), `LIFT9` (Dock, 4,6 m), `HAFENFLAECHE_WERFT9`; Wall und Buhnen enden ab Stufe 9 erst hinter dem Gelände, die Promenade Ost endet davor. `natur.js` hält die Fläche frei, `karte.js` meldet sie als Baufläche, `naturecke-lage.js` rechnet die Naturecke für Stufe 9 mit (`lageStufeVon`, Schlüssel `|9`); liegt die Naturecke der Stufe 7 nicht im neuen Gelände, bleibt sie, wo sie war.
- **Plan und Daten:** `skripte/konzeptbilder/hafen_von_oben.py` zeichnet Stufe 9 (Kai, Dock, Beschriftung), `python3 skripte/liegeplaetze_export.py` schreibt `web/js/data/harbor.js`. Stufe 9 hat dieselben Plätze wie Stufe 8; Stufe 1 bis 8 sind unverändert (165 Plätze, 0 Unterschiede).
- **Modelle:** `render/services-models.js` `werft(stufe)` (Kai, Hubtürme, Böcke, Halle, Kräne, Büro); `WERFT_LIFT` und `WERFT_REIHEN` nennen Dock und Bockreihen. Der Turmdrehkran dreht sich und trägt `userData.nichtSammeln`.
- **Überholung:** `data/besuchswege.js` `AUFTRITTE.werft` (`art: 'ueberholung'`, `raus: 'rueckwaerts'`, `werft: true`), `werftModell(tag, stufe)` wählt das Schiff (ab Refit auch Großyachten). `render/services-besuch.js`: `werftHub` hebt und senkt das Schiff, `werftBauen` baut Plattform und Gerüst, `werftWinter` legt die Winterschiffe auf die Böcke, `werftTick` bewegt alles; `besucheHeute` setzt am ersten Saisontag die Frühjahrsabfahrt. Keine Vorabend-Ankündigung, aber die Ankunftsmeldung aus `features/grosse-ankunft.js` (`DIENST_ARTEN.ueberholung`).
- **Hafencode:** `werft` hinten an `SERVICES_V1` angehängt; alte Codes bleiben gültig.
- **Prüfwerkzeuge:** `tools/seeds-pruefen.mjs` prüft Stufe 9 und die Tiefe des Werftdocks auf allen Küsten; `tools/grossschiffe/pruefen.cjs --stufe 9` fährt das Werftschiff mit.

## Geprüft

- Alle Tests ohne Browser, erweitert auf Stufe 9: `stufe7` (letzte Stufe 9, Ziel der Stufe 8), `economy-sim` (Ausbau 8 nach 9 mit vollem Hafen), `erfolge` (Schild Werfthafen), `services` (Werft ab Stufe 9, geschenkt), `gaestewuensche` (Werftblick), `signalflaggen` (Flagge X), `grosse-ankunft`, `kreativ`, `yachtsteg`, `besuchswege` (Werftschiff im Dock und auf dem Weg nach See, alle Stegbilder und Küsten), `zahlen`.
- `node tools/seeds-pruefen.mjs 8 1` (Stufe 1 bis 9, neu mit Tiefe des Werftdocks): 120 Seeds, 0 durchgefallen. `node tools/liegeplaetze/pruefen.mjs`: 0 Funde. `node tools/stegbilder/erzeugen.mjs --pruefen`: alle 12 Varianten bestehen Stufe 1 bis 9.
- `node tools/grossschiffe/pruefen.cjs --stufe 9 --kuesten 1-15 --seeds 1,3`: 0 Funde; das Werftschiff berührt auf keiner Küste Land, Steg, Pier, Platz oder eine fremde Liegewanne.
- Draufsichten aller 15 Küsten in Ostsee und Nordsee mit `node tools/kuesten/karte-bild.mjs <ordner> 1-15 3 9 ostsee|nordsee`: Werftgelände und Dock liegen überall gleich am Becken Ost, das Dock ist überall offen zum Becken.
- Im Spiel an Handy (Pixel 7) und PC: `?stufe=9&services=alle&seed=3`, Einlaufen mit Meldung und Horn, Lift hebt das Schiff auf Kaihöhe, Gerüst, Winterlager mit drei Schiffen, Frühjahrsabfahrt unter Segeln; Nordsee Watt (`&region=nordsee&gelaende=7`). Keine Fehler in der Konsole. Bilder in `/mnt/project-files/ausbau-p72/`.
