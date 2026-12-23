#!/usr/bin/env bash
# Stellt die Pages-Seite in _site/ zusammen.
# Liegt das Spiel in web/, wird web/ unverändert kopiert.
# Fehlt web/index.html noch, entsteht eine Platzhalterseite.
set -euo pipefail
cd "$(dirname "$0")/.."

rm -rf _site
mkdir -p _site

if [ -f web/index.html ]; then
  cp -R web/. _site/
else
  echo "web/index.html fehlt, es wird eine Platzhalterseite veröffentlicht."
  cat > _site/index.html <<'HTML'
<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Hafenmeister</title>
  <style>
    html, body { margin: 0; height: 100%; }
    body { display: grid; place-items: center; background: #dcebf2; color: #16324a;
           font: 18px/1.5 system-ui, sans-serif; text-align: center; padding: 16px; box-sizing: border-box; }
    h1 { margin: 0 0 8px; }
  </style>
</head>
<body>
  <main>
    <h1>Hafenmeister</h1>
    <p>Das Spiel ist im Bau. Bald legen hier die ersten Boote an.</p>
  </main>
</body>
</html>
HTML
fi

# Roadmap-Seite (/roadmap/) immer frisch aus docs/roadmap.md, auch wenn daten.json
# im Repo noch nicht nachgezogen ist. Ohne Node bleibt die eingecheckte Fassung.
if [ -f tools/roadmap.mjs ] && [ -d _site/roadmap ] && command -v node >/dev/null 2>&1; then
  node tools/roadmap.mjs --json > _site/roadmap/daten.json
fi

# "Was ist neu im Spiel" (W2-01): docs/aenderungen.md plus alle Einzeldateien aus
# docs/aenderungen/neu/ zu einer Liste zusammensetzen (/aenderungen.md). Kaputte Dateien halten den Bau an.
if [ -f tools/aenderungen.mjs ] && [ -f _site/index.html ] && command -v node >/dev/null 2>&1; then
  node tools/aenderungen.mjs --seite _site/aenderungen.md
fi

# Liste aller Spieldateien für den Offline-Start (Service Worker lädt sie vorab, P61)
if [ -f _site/index.html ] && [ -d _site/js ] && command -v node >/dev/null 2>&1; then
  node tools/offline-liste.mjs _site
fi

# Sicherheits-Header (CSP mit Hash je Inline-Skript) für hafenmeister.jorven.de (Cloudflare liest
# _headers) und den Testserver. Nach der Offline-Liste, damit _headers nicht darin landet.
if [ -f _site/index.html ] && command -v node >/dev/null 2>&1; then
  node tools/sicherheits-header.mjs _site
fi

# Kein Jekyll: Dateien und Ordner mit Unterstrich bleiben erhalten.
touch _site/.nojekyll

# Stand der Veröffentlichung, hilfreich zum Prüfen im Browser (version.txt).
{
  echo "commit: $(git rev-parse --short HEAD 2>/dev/null || echo unbekannt)"
  echo "zeit: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
} > _site/version.txt

echo "Fertig: $(find _site -type f | wc -l) Dateien in _site/"
