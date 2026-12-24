# Hafen als Code (P42, F41)

Stand: 28.11.2026. Status: gebaut. Ein Hafen wird zu einem kurzen Text, den man weitergeben kann. Wer ihn eingibt, bekommt dieselbe Welt als neuen Hafen oder sieht den Ausbau als Ansicht im Kreativmodus.

## So spielt es sich

- **Teilen:** Menü, Spielstände, beim laufenden Hafen **Als Code teilen**. Darunter steht der Code (zum Beispiel `HM-2080-96EW-000C-1S22-0SRG-GS9G`), dazu **Kopieren**, **Link kopieren** und auf Geräten mit Teilen-Menü **Teilen**. Ein Kreativ-Hafen mit frei gesetzter Deko bietet zusätzlich "Mit Deko" an; der Code wird dann länger (etwa 7 Zeichen je Stück).
- **Öffnen:** Menü, Spielstände, Neues Spiel, **Hafen aus Code**, Code einfügen, **Öffnen**. Oder den Link öffnen (`?code=...`): Das Fenster Neues Spiel kommt dann von selbst mit dem Code.
  - Spielart **Hafenmeister**: dieselbe Küste (mit ihrem Seed), dasselbe Stegbild, derselbe Startwert für Boote und Wetter, dieselbe Flagge. Der Hafen beginnt wie immer auf Stufe 1.
  - Spielart **Kreativ**: Ansicht des geteilten Hafens. Er steht auf der Stufe des Codes mit genau dessen Stegen, Bojenfeld, Versorgung, Hafenbüro und Services (und Deko, wenn sie im Code ist). Alles kostenlos, weiterbauen geht.
  - Küste, Stegbild, Revier und Startstufe sind mit Code festgelegt und darum ausgeblendet. Name und Flagge (vorbelegt aus dem Code) lassen sich ändern. "Ohne Code gründen" geht zurück zur normalen Auswahl.
  - Ein Nordsee-Hafen öffnet sich im normalen Spiel erst, wenn die Nordsee frei ist (wie bei jedem neuen Hafen); als Kreativ-Ansicht sofort.
- **Fehler:** Tippfehler, abgeschnittene Codes, Codes aus neueren Versionen und präparierte Codes werden mit einem Satz abgewiesen, der sagt, was nicht stimmt. Groß- und Kleinschreibung, Leerzeichen, Bindestriche sind egal, O gilt als 0, I und L als 1. Ein ganzer Link wird auch angenommen.

## Was im Code steht und was nicht

| Im Code | Nicht im Code |
| --- | --- |
| Startwert (`state.seed`), Revier, Küste und Küsten-Seed, Stegbild, Flagge, Ausbaustufe | Boote, Gäste, Geld, Ruf, Tag, Name des Hafens |
| Stege (`RULES.jettyProjects`), Bojenfeld, Versorgung, Hafenbüro, Services | Ausbaggern, Doppelboxen (P59), Nachrüsten, automatische Deko (P60) |
| Frei gesetzte Deko des Kreativmodus (nur auf Wunsch) | Erfolge, Logbuch, Stammgäste |

Entschieden (Thread P42): Der Code beschreibt den **Ort**, nicht den Spielstand. Für einen ganzen Spielstand gibt es "Als Datei sichern". Doppelboxen hängen am Stegbild und Ausbaggern am Wasserstand, beides hätte den Code lang und brüchig gemacht; in der Ansicht fehlen sie, das fällt kaum auf. Der Hafenname bleibt draußen, weil er den Code verdoppeln würde und der Empfänger seinen Hafen selbst benennt.

## Format

- `HM` und danach Crockford-Base32 (`0-9`, `A-Z` ohne I, L, O, U), in Vierergruppen mit Bindestrich.
- Bits: Version (4), Teile-Maske (4: Ausbau, Deko), Revier (2), Küste (4), Küsten-Seed (20), Stegbild (4), Startwert (32), Flagge (26), Stufe (5); Teil Ausbau: drei Listen mit eigener Länge (Stege und Bojenfeld je 1 Bit, Versorgung und Services je 3 Bit) plus Hafenbüro (3); Teil Deko: Anzahl (8), je Stück Art (4), x und z in halben Metern (je 13), Drehung in Sechzehnteln (4); am Ende CRC-15.
- Helling (Issue 610) liest diese Codes: Der Kopf der Version 1 (Version bis Stufe), die CRC-15 am Ende und die Reihenfolgen von `FLAGGEN_MUSTER`, `FLAGGEN_FARBEN` und `FLAGGEN_ZEICHEN` in `data/hafenflagge.js` bleiben fest. Neues nur hinten anhängen. Gleiche Bits, Base32 und CRC-15 nutzt der Schiffspass (`data/helling-pass.js`, docs/schiffspass.md).
- Länge: neuer Hafen 32 Zeichen, voll ausgebauter Seehafen mit allen Services etwa 64.
- Die Reihenfolgen stehen fest in `data/hafencode.js` (`BAUTEN_V1`, `VERSORGUNG_V1`, `SERVICES_V1`, `DEKO_V1`). **Neue Stege, Versorgung, Services oder Deko-Arten hinten anhängen**, nie umsortieren; `tests/hafencode.test.mjs` schlägt fehl, wenn eine Regel-ID fehlt. Weil jede Liste ihre Länge mitträgt, bleiben alte Codes gültig.
- Neue Teile (Herausforderung, Wochenhafen) bekommen ein Bit der Teile-Maske. Ein Code mit unbekanntem Bit gilt als "aus neuerer Version".

## Sicherheit (wie Audit C05)

- Ein Code ist fremde Eingabe. `codeLesen` sieht höchstens `CODE_MAX` Zeichen an, prüft jedes Zeichen, die Prüfsumme und danach jeden Wert gegen die Regeln: Küste im Revier, Stegbild, Stufe bis `RULES.maxStage`, Ausbau nur, was es in dieser Stufe geben kann, Voraussetzungen der Services, Wahlplätze nur einmal belegt, Deko-Arten und Anzahl.
- Auch beim Gründen liest `save/index.js` den Code noch einmal streng, bevor ein Spielstand entsteht; der Stand geht danach durch dieselbe Prüfung wie jeder geladene Stand.
- Der Text eines Codes erscheint nur über `textContent`, nie als HTML. Der Link-Parameter `?code=` wird nach dem Start aus der Adresse genommen, damit ein Neuladen nicht wieder fragt.

## Zum Ausprobieren

- Echt: Spielstände, Als Code teilen; in einem anderen Browser Neues Spiel, Hafen aus Code.
- Link: `https://hafenmeister.jorven.de/?code=HM-...`
- Im Code: `game.spielstand.ausCode('HM-...')` öffnet das Fenster mit dem Code.

## Dateien

- `web/js/data/hafencode.js`: Format, Lesen, Prüfen, `weltSetzen`, `ausbauSetzen` (ohne DOM).
- `web/js/save/save-panel.js`: Knopf und Kasten "Als Code teilen", Teil "Hafen aus Code" in Neues Spiel.
- `web/js/save/index.js`: `neuesSpielAnlegen({ code })`, `?code=`, `game.spielstand.ausCode`.
- Tests: `tests/hafencode.test.mjs` (jeder einzelne Tippfehler und Dreher wird erkannt, präparierte Codes, fremde Eingaben), `tests/specs/hafencode.spec.mjs` (PC und Handy).

## Berührungspunkte

- Kreativmodus (P45): Ansicht nutzt `kreativStart` und danach `ausbauSetzen`. Deko in `modules.kreativ.deko`.
- Nordsee (P57): Freischaltung gilt auch für Codes, Kreativ-Ansicht ist immer frei.
- Ausbau über Stufe 6 (P67 bis P82): Stufe hat 5 Bit (bis 31). Neue Stege und Services der Stufen 7 bis 20 hinten an die Listen hängen.
- Herausforderungen und Wochenhafen (P42 Teil 2 und 3) hängen ihre Regeln als weiteren Teil an den Code.
