# Neue Einträge für "Was ist neu im Spiel"

Jeder PR, der etwas im Spiel sichtbar oder hörbar ändert, legt hier eine eigene Datei an, zum Beispiel
`docs/aenderungen/neu/reede-tafel.md`. Name frei, klein, mit Bindestrichen; nie eine fremde Datei ändern.

```
---
datum: 23.12.2026
---
- Eine Zeile pro Änderung, in Spielersprache, ohne Dateinamen.
- Eine zweite Zeile, wenn der PR zwei Dinge ändert.
```

- Prüfen: `node tools/aenderungen.mjs --pruefen` (läuft auch in `tests/node-tests.sh` über `tests/aenderungen.test.mjs`).
- Ganze Liste ansehen: `node tools/aenderungen.mjs`
- Beim Deploy schreibt `tools/build-pages.sh` die ganze Liste nach `_site/aenderungen.md`.
- Fest nach `docs/aenderungen.md` übernehmen und die Dateien hier löschen: `node tools/aenderungen.mjs --schreiben`
  (nur ein Aufräum-Paket, zum Beispiel W2-40, nicht jeder PR).

Diese Datei (`LIESMICH.md`) liest das Werkzeug nicht mit.
