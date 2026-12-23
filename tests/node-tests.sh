#!/usr/bin/env bash
# Tests ohne Browser (node --test). Im Hauptordner des Repos:
#
#   bash tests/node-tests.sh                 # alle tests/*.test.mjs
#   bash tests/node-tests.sh --ohne-langsame # ohne die langen Simulationen (für reine Doku-Änderungen)
#
# Die langen Simulationen prüfen nur Spielcode in web/, keine Doku. Liste nach Messung je Datei
# (23.12.2026, 4 Kerne, vier Dateien parallel): alles ab rund 15 s. fahrwasser.test.mjs allein rund 5,5 min,
# zonen und gelaendeform je rund 80 s, balance rund 65 s, kuesten-sperre rund 60 s, die übrigen 15 bis 50 s.
# Ohne sie dauert der Rest rund 40 s. Neue lange Simulation (über 15 s)? Hier eintragen, docs/tests.md nennt die Zeiten.
set -euo pipefail
cd "$(dirname "$0")/.."

LANGSAM="fahrwasser zonen gelaendeform gelaende-vielfalt besuchswege balance kuesten-sperre naturecke yachtsteg
besucher stegbilder liegeplaetze landweg kuestennamen-stufe12 menschen bojenfeld"
LANGSAM=$(echo $LANGSAM)

shopt -s nullglob
dateien=(tests/*.test.mjs)
if [ "${1:-}" = "--ohne-langsame" ]; then
  auswahl=()
  for d in "${dateien[@]}"; do
    name=$(basename "$d" .test.mjs)
    case " $LANGSAM " in *" $name "*) ;; *) auswahl+=("$d") ;; esac
  done
  dateien=("${auswahl[@]}")
  echo "Ohne die langen Simulationen ($LANGSAM)."
fi
if [ ${#dateien[@]} -eq 0 ]; then echo "Keine tests/*.test.mjs vorhanden."; exit 0; fi
node --test "${dateien[@]}"
