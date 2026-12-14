#!/usr/bin/env bash
# Verkleinert ein Bild für die Roadmap-Seite (web/roadmap/bilder/) auf das feste Maß:
# JPEG, längste Seite höchstens 800 px, Qualität 72, ohne Metadaten.
# tests/roadmap.test.mjs prüft das Maß (Seite, Dateigröße, Bilder je Paket, Ordner gesamt).
#
# Aufruf im Hauptordner:
#   bash tools/roadmap-bild.sh QUELLE.png web/roadmap/bilder/pNN-prNNN-name.jpg
#   bash tools/roadmap-bild.sh --alle     alle Bilder im Ordner neu verkleinern
# Braucht ImageMagick (convert).
set -euo pipefail

verkleinern() {
  convert "$1" -auto-orient -resize '800x800>' -strip -sampling-factor 4:2:0 \
    -quality 72 -interlace JPEG "jpeg:$2"
}

if [ "${1:-}" = "--alle" ]; then
  ordner="$(dirname "$0")/../web/roadmap/bilder"
  for f in "$ordner"/*.jpg; do
    tmp="$(mktemp)"
    verkleinern "$f" "$tmp"
    # Nur ersetzen, wenn das Ergebnis kleiner ist (schon verkleinerte Bilder bleiben gleich).
    if [ "$(stat -c %s "$tmp")" -lt "$(stat -c %s "$f")" ]; then chmod 644 "$tmp"; mv "$tmp" "$f"; else rm -f "$tmp"; fi
  done
  du -sh "$ordner"
  exit 0
fi

if [ $# -ne 2 ]; then
  echo "Aufruf: bash tools/roadmap-bild.sh QUELLE ZIEL.jpg  oder  bash tools/roadmap-bild.sh --alle" >&2
  exit 2
fi
verkleinern "$1" "$2"
ls -l "$2"
