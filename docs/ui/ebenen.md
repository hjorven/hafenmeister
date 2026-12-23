# Ebenen der Oberfläche (z-index)

Stand: 23.12.2026 (W2-01). Status: gilt für alle Pakete ab Welle 2.

Bis Welle 1 hatte jede Datei ihre eigenen z-index-Zahlen (rund 90 Stellen, Werte von 1 bis 1000). Wer
etwas Neues obenauf legen wollte, musste alle anderen kennen. Seit W2-01 gibt es feste Ebenen als
CSS-Variablen in `web/css/base.css`:

| Variable          | Wert | Was liegt dort |
|-------------------|-----:|----------------|
| `--ebene-welt`    |    5 | Ebenen direkt über dem 3D-Bild: Wunschblasen, Auslastung, Flugtexte, Gesten |
| `--ebene-schild`  |    7 | Schilder an Booten und Stegen, Leinen, Stufe-0-Ebene |
| `--ebene-leiste`  |   20 | Statuszeile, Zeitsteuerung, Knöpfe am Rand |
| `--ebene-meldung` |   25 | Meldeplatz: Ankunft, Funk, Havarie, Hafensignal, Ereignisse |
| `--ebene-karte`   |   30 | Bootskarte, Baukarte, Einstieg-Ring |
| `--ebene-fenster` |   40 | Tafeln und Fenster über dem Spiel: Menü, Hilfe, Blitz im Fotomodus |
| `--ebene-feier`   |   60 | Aufstiegsfeier, Logbuch und Gästebuch |
| `--ebene-fehler`  | 1000 | Fehler- und Speichertafeln |

Die Werte sind die, die das Spiel schon vorher am häufigsten nutzte; W2-01 hat sie nur angelegt und keine
bestehende Regel umgestellt (Verhalten bleibt gleich).

## Regel

1. Neuer CSS- oder JS-Code setzt `z-index` nur über eine Ebene:
   `z-index: var(--ebene-meldung);` oder mit kleinem Aufschlag `z-index: calc(var(--ebene-meldung) + 1);`.
   Innerhalb eines eigenen Stapelkontexts (ein Kind über seinem Geschwister, zum Beispiel ein Abzeichen
   auf einer Kachel) sind `z-index: 0`, `1` und `2` erlaubt.
2. Wer eine bestehende Regel anfasst, stellt ihren z-index auf die passende Ebene um, wenn das Bild gleich
   bleibt (Verdeckung prüfen: `node tools/verdeckung/messen.cjs`).
3. `tests/code-gesundheit.test.mjs` zählt die z-index-Stellen ohne Variable (Werte über 2). Die Zahl darf nur
   sinken; wer sie senkt, trägt den neuen Wert im Test ein.
4. Eine neue Ebene kommt nur mit Grund in diese Tabelle und nach `web/css/base.css`.
