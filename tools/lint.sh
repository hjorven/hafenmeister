#!/usr/bin/env bash
# Linter (ESLint) für Spielcode, Werkzeuge und Tests. Im Hauptordner des Repos:
#
#   bash tools/lint.sh                   # ganzes Repo (rund 10 s)
#   bash tools/lint.sh web/js/sim.js     # nur bestimmte Dateien oder Ordner
#   bash tools/lint.sh --fix             # Einfaches selbst beheben lassen (danach Diff ansehen)
#
# Regeln: eslint.config.mjs, Doku: docs/lint.md. ESLint liegt in tests/node_modules.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -x tests/node_modules/.bin/eslint ] || [ tests/package-lock.json -nt tests/node_modules/.package-lock.json ]; then
  (cd tests && npm ci --no-audit --no-fund)
fi

if [ $# -eq 0 ]; then set -- .; fi
tests/node_modules/.bin/eslint --max-warnings 0 "$@"
echo "Linter: keine Funde."
