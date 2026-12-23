# Code-Gesundheit

Stand: 23.12.2026 (W2-01). Status: gilt ab Welle 2. Prüfung: `node --test tests/code-gesundheit.test.mjs` (läuft in `tests/node-tests.sh` und damit in `bash tests/pruefen.sh`).

Bis Welle 1 lief die Arbeit mit bis zu 20 Threads; ab Welle 2 sind es 40. Damit die Pakete nicht in denselben Dateien zusammenstoßen und der Code nicht langsam verwässert, prüft der Test diese Regeln. Die Grenzen sind der Stand vom 23.12.2026 und dürfen nur sinken. Wer eine Zahl senkt, darf sie im Test mit senken.

| Regel | Warum | Grenze im Test |
|---|---|---|
| Keine neue Datei über 60 KB in `web/js` und `web/css` (Daten in `web/js/data/` ausgenommen) | Große Dateien sind Engpässe für parallele Pakete und schwer zu prüfen | `GROSSE_DATEIEN`: 7 bestehende (sim.js seit W2-02 in `web/js/regeln/` geteilt) |
| Keine neue eigene Bildschleife (`requestAnimationFrame`, die sich selbst wieder einplant) außerhalb von `web/js/core/` und `web/js/render/` | Jede Schleife läuft auch in Pause und kostet Akku; `game.onTick` (Spielzeit) und `game.uiTakt` (Oberfläche) sind die Takte für alle | `SCHLEIFEN`: 8 bestehende kurze Animationen (W2-03 hat 8 umgestellt, [ui-takt.md](ui-takt.md)) |
| Kein Dauer-Intervall (`setInterval`, dessen Rückgabe niemand behält) | Läuft für immer, auch in Pause und Akku-Modus; `game.uiTakt` ist der gemeinsame Takt | `DAUER_INTERVALLE`: nur `save/pwa.js` |
| `z-index` nur über Ebenen (`var(--ebene-...)`, [ui/ebenen.md](ui/ebenen.md)); feste Zahlen 0 bis 2 bleiben für Stapel innerhalb eines Elements | Ohne Ebenen muss jeder alle anderen Zahlen kennen | `Z_GRENZE`: 80 Stellen |
| Neue Module nur im Block `// Welle 2` von `MODULES`, alphabetisch | Keine Zusammenstöße in derselben Zeile von `main.js` | Reihenfolge |
| Kein Ereignis `spielstand-geladen` | Laden startet die Seite neu ([grundgeruest.md](grundgeruest.md#laden-startet-die-seite-neu)) | 0 |
| `data/economy.js` setzt nur zusammen | Zahlen stehen in `data/zahlen/<abschnitt>.js`, ein Paket ändert nur seine Teildatei | nur Importe und Schlüssel |

Weitere Sammelstellen, die W2-01 entschärft hat:

- Bau-Einträge: `game.bauen.anbieten` ([bauen.md](bauen.md)).
- Meldungsarten: `game.meldungen.art({ id, rang, budget })` ([meldungen.md](meldungen.md)).
- Oberfläche: `web/css/oberflaeche/*.css` nach Bereichen ([ui/oberflaeche.md](ui/oberflaeche.md)).
- Was ist neu: `docs/aenderungen/neu/<thema>.md` je PR ([aenderungen/neu/LIESMICH.md](aenderungen/neu/LIESMICH.md)).
- Speicherformat: nur W2-33 erhöht `SAVE_VERSION` in `save/storage.js` ([speichern.md](speichern.md)); die Kernversion in `state.js` heißt `STAND_VERSION`.
