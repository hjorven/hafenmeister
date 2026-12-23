# Prüfleiste `?pruefen=an`

Kleine Leiste oben rechts mit Messwerten, für Bau- und Prüf-Threads und für Messungen am echten iPhone (Welle 2, W2-06; Welle 1 `code` I3, `leistung` I1). Ohne den Schalter lädt das Modul nichts in die Seite.

Aufruf: `https://hjorven.github.io/hafenmeister/?pruefen=an` (lässt sich mit allen anderen Schaltern kombinieren, zum Beispiel `?stufe=9&revier=nordsee&pruefen=an`).

## Was sie zeigt

| Zeile | Bedeutung |
|---|---|
| `B/s` und `ms` | Bilder je Sekunde, Bildzeit Median und 95 % der letzten 120 Bilder |
| Aufrufe, Dreiecke | Zeichenaufrufe und Dreiecke des letzten Bilds (`renderer.info.render`) |
| Geo, Tex, Prog | Geometrien und Texturen im Grafikspeicher, Shader-Programme. Steigt Geo bei gleicher Bootszahl immer weiter, ist das ein Leck. |
| Takte/Bild | Spielschritte je gezeichnetem Bild (bei langsamen Geräten oder `?testtempo=` mehr als 1) |
| Boote, n/m/f | Boote im Bild, davon nah / mittel / fern (Detailstufen, [leistung-boote.md](leistung-boote.md)) |
| Sammelnetze, leer | belegte und leere Sammelnetze der Detailstufen; leer fällt nach 4 s auf 0 |
| Dichte, Grenze, JS | Pixeldichte des Renderers, Bildgrenze (Akku sparen), JS-Speicher (nur Chrome) |
| Fehler, min | Zahl der Fehler in der Konsole seit dem Laden, Laufzeit der Sitzung |
| `·` Zeilen | die letzten fünf Ereignisse (`game.emit`), gleiche hintereinander mit `x` gezählt |

Antippen klappt die Leiste auf eine Zeile zusammen und wieder auf. **Kopieren** legt alle Werte als eine JSON-Zeile in die Zwischenablage, zum Beispiel nach 15 Minuten Spiel am iPhone.

## Für Skripte

`hafenmeister.pruefleiste.werte()` liefert dieselben Zahlen als Objekt. Gemessen wird nur über vorhandene Haken (`game.nachBild`, `game.onTick`, ein Mantel um `game.emit`): keine eigene Bildschleife, kein Intervall. Datei: `web/js/ui/pruefleiste.js`.
