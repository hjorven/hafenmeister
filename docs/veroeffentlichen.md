# Veröffentlichen

Stand: 14.12.2026.

**Hauptadresse: https://hafenmeister.jorven.de/** (Stand: https://hafenmeister.jorven.de/version.txt). Diese Adresse steht in beiden READMEs und in allen Dokumenten.

Ein Cloudflare Worker liefert die Seite aus ([`wrangler.jsonc`](../wrangler.jsonc)): Bei jedem Push auf `main` baut Workers Builds mit `bash tools/build-pages.sh` den Ordner `_site/` und lädt ihn hoch.

## Spiegel auf GitHub Pages

Der ältere Weg über GitHub Pages läuft weiter und veröffentlicht denselben Ordner als Spiegel unter https://hjorven.github.io/hafenmeister/ (Stand: https://hjorven.github.io/hafenmeister/version.txt). `tools/pages-geaendert.sh` vergleicht mit dieser version.txt. Der Rest dieses Dokuments beschreibt den Spiegel.

Das Spiel liegt im Ordner `web/` und wird gebündelt veröffentlicht, nicht nach jedem Merge: Nach einem Merge, der die Seite betrifft, wartet der Workflow 10 Minuten. Kommt in der Zeit ein weiterer Merge, beginnt die Pause neu. Viele Merges hintereinander ergeben so einen Bau, rund 11 Minuten nach dem letzten. Zusätzlich schaut ein Zeitplan alle 30 Minuten nach, falls ständig gemergt wird (GitHub startet Zeitpläne nur nach Kräften, am 14.11. kam der erste erst nach knapp 4 Stunden). Gebaut wird nur, wenn sich seit der veröffentlichten Fassung wirklich etwas an der Seite geändert hat.

## Einmalig in GitHub einstellen

1. Im Repo auf **Settings** gehen, links **Pages** wählen.
2. Unter **Build and deployment** bei **Source** den Eintrag **GitHub Actions** auswählen (nicht "Deploy from a branch").
3. Fertig. Der nächste Lauf nach Zeitplan veröffentlicht die Seite.

## Sofort veröffentlichen

Unter https://github.com/hjorven/hafenmeister/actions/workflows/pages.yml auf **Run workflow** klicken (Branch `main`). Von Hand gestartet baut der Workflow immer, ohne Pause und auch ohne Änderung. Dauer rund eine Minute.

Direkter Link: https://github.com/hjorven/hafenmeister/settings/pages

Den Stand der veröffentlichten Seite zeigt `https://hjorven.github.io/hafenmeister/version.txt` (Commit und Zeit).

## Regeln für den Spielcode

Die Seite liegt in einem Unterordner (`/hafenmeister/`), nicht im Hauptverzeichnis der Domain. Deshalb:

| Richtig | Falsch | Warum |
|---|---|---|
| `src="js/main.js"` | `src="/js/main.js"` | `/` zeigt auf `hjorven.github.io/`, nicht auf das Spiel |
| `fetch("./data/boote.json")` | `fetch("/data/boote.json")` | wie oben |
| `"start_url": "./"`, `"scope": "./"` im Manifest | `"start_url": "/"` | sonst startet die installierte App ins Leere |
| Dateinamen genau so schreiben, wie sie heißen | `Main.js` statt `main.js` | Pages unterscheidet Groß- und Kleinschreibung, Windows nicht |

Bibliotheken liegen im Spiel selbst, nicht auf einem CDN (P61): Three.js steht in `web/vendor/three-<Version>/` und wird über die Import-Map mit `./vendor/...` eingebunden (Ziele in der Import-Map müssen mit `./` oder `../` beginnen). Aktualisieren: Version in `tests/package.json` ändern, `npm install` im Ordner `tests/`, dann `bash tools/three-holen.sh` und die Import-Maps nachziehen. `tests/offline.test.mjs` prüft das. Ein Build-Schritt für das Spiel ist nicht nötig; `tools/build-pages.sh` schreibt nur zusätzlich `offline-liste.json` (alle Spieldateien für den Offline-Start).

Der Workflow prüft das vor jeder Veröffentlichung mit `tools/check-pages.sh` und bricht bei Fehlern ab.

## Lokal testen

Prüfen, ob die Pfade stimmen:

```bash
bash tools/check-pages.sh web
```

Die Seite so starten, wie sie später auf GitHub Pages liegt (im Unterordner `/hafenmeister/`):

```bash
bash tools/build-pages.sh
rm -rf /tmp/pages-test && mkdir -p /tmp/pages-test && cp -R _site /tmp/pages-test/hafenmeister
python3 -m http.server 8000 --directory /tmp/pages-test
```

Danach im Browser `http://localhost:8000/hafenmeister/` öffnen. Beenden mit Strg+C.

Auf Handy oder Tablet im selben WLAN testen: statt `localhost` die IP-Adresse des Rechners eingeben, z.B. `http://192.168.178.20:8000/hafenmeister/`. Die IP zeigt unter Linux und macOS `hostname -I` bzw. `ipconfig getifaddr en0`, unter Windows `ipconfig`.

## Wie es funktioniert

- `.github/workflows/pages.yml`: läuft nach Merges mit 10 Minuten Sammelpause, alle 30 Minuten nach Zeitplan oder per Hand. `tools/pages-geaendert.sh` liest den Commit aus der veröffentlichten `version.txt` und vergleicht mit `main` nur die Dateien, aus denen die Seite entsteht (`web/`, `docs/roadmap.md`, `docs/roadmap-bilder.json`, die Bau-Skripte in `tools/`, der Workflow). Keine Änderung: der Lauf endet nach wenigen Sekunden ohne Bau. Ist `version.txt` nicht erreichbar, wird sicherheitshalber gebaut. Nach dem Bau prüft der Workflow, dass `offline-liste.json` (P61) in der Seite steckt. Nur der Deploy-Job darf auf Pages schreiben; Regeln für Rechte und gepinnte Actions in [sicherheit.md](sicherheit.md).
- `tools/build-pages.sh`: kopiert `web/` nach `_site/` (oder legt die Platzhalterseite an), ergänzt `.nojekyll` und `version.txt`.
- `tools/check-pages.sh`: sucht absolute Pfade und Verweise auf Dateien, die es nicht gibt.

Nur `web/` wird veröffentlicht. Konzepte (`docs/`) und Skripte (`skripte/`) bleiben im Repo, landen aber nicht auf der Seite.

## Wenn nichts veröffentlicht wird

- **Läufe stehen ewig auf "Queued", Jobs starten nicht:** Meist liegt es an der Abrechnung des Accounts, nicht am Repo. Unter https://github.com/settings/billing/budgets prüfen, ob ein Actions-Budget von 0 Dollar alles stoppt, und unter https://github.com/settings/billing/usage nachsehen, welches (private) Repo den Actions-Speicher füllt. Dort alte Artefakte und Caches löschen.
- **"pages build and deployment" bricht mit startup_failure ab:** Die Pages-Quelle steht noch auf "Deploy from a branch". Auf **GitHub Actions** umstellen (siehe oben).
- Der Workflow baut nur, wenn sich seit der veröffentlichten Fassung etwas an der Seite geändert hat (siehe oben). Im Log des Schritts "Hat sich seit der letzten Veröffentlichung etwas geändert?" steht, gegen welchen Commit verglichen wurde. Selbst prüfen, ob gebaut würde:

  ```bash
  git fetch origin main && bash tools/pages-geaendert.sh schedule origin/main
  ```
