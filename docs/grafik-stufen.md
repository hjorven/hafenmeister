# Grafik-Stufen und Akku sparen (P103)

Stand: 14.12.2026. Status: gepflegt. Punkte V16 bis V19 aus [verbesserungen.md](verbesserungen.md).

## Was der Spieler sieht

In den Einstellungen (Menü, "Einstellungen") steht unten die Wahl **Grafik** mit drei Stufen. Ohne eigene Wahl wählt das Spiel nach dem Gerät vor, und die Tafel sagt das ("Vom Spiel nach deinem Gerät gewählt."). Darunter steht laufend, wie viele Bilder je Sekunde das Gerät gerade zeichnet.

| Stufe | Bilder je Sekunde | Bildpunkte je CSS-Pixel | Gelände | Sonnenschatten | Vorgewählt auf |
|---|---|---|---|---|---|
| Akku sparen | höchstens 30 | 1 | niedrig | nein | nie (nur eigene Wahl) |
| Ausgewogen | wie der Bildschirm | höchstens 1,5 | Handy niedrig, sonst mittel | nein | Handy, Tablet, PCs mit bis 4 Kernen oder 4 GB |
| Schön | wie der Bildschirm | höchstens 2 | hoch | ja | starke PCs |

"Ausgewogen" ist genau der Stand vor P103: wer nichts wählt, sieht am Handy nichts Neues.

- **Hafen schauen** (P15) zeichnet immer höchstens 30 Bilder je Sekunde, in jeder Stufe. Danach gilt wieder die Stufe.
- **Drosselung (V18):** Hat der Spieler nichts gewählt, misst das Spiel die Bildzeit. Grundlinie ist der Median aus Sekunde 5 bis 15, danach wird alle 5 Sekunden der Median verglichen. Liegt er mehr als 20 % (und mehr als 2 ms) darüber, geht das Spiel für diese Sitzung auf 30 Bilder. Nach 60 Sekunden endet die Messung. Die Einstellungen sagen dann "Das Gerät wurde warm". Eine eigene Wahl hebt das sofort auf.
- Die Wahl wirkt sofort: Bildpunkte und Bildgrenze im nächsten Bild, das Gelände baut sich einmal neu (wie bei einem Ausbau). Sie gilt je Gerät (localStorage), nicht je Spielstand.
- Spielregeln ändern sich nie: Bei 30 Bildern läuft die Spielzeit in größeren Schritten weiter, Boote und Uhr bleiben gleich schnell.

## Technik

- `web/js/render/grafik-stufen.js`: Stufen, Vorwahl (`autoGrafik`, `autoQualitaet`), Drossel-Messer, ohne Three.js (Node-Tests).
- `web/js/render/grafik.js`: Modul (`init(game)`), wendet die Stufe an, misst. `game.grafik = { stufe, gewaehlt, gedrosselt, bildGrenze, bildrate(), setzeGedrosselt(an) }`, Ereignis `'grafik'`.
- `web/js/core/game.js`: `game.bildGrenze` (0 = frei) lässt Bilder aus; `game.nachJedemBild(fn)` nach jedem gezeichneten Bild.
- `web/js/render/landschaft/index.js`: `land.setzeQualitaet(q)` baut das Gelände neu und schaltet die Sonnenschatten (`licht.setzeSchatten`).
- `web/js/ui/einstellungen.js`: Wahl `grafik`; `einst.wert('grafik')` liefert ohne eigene Wahl die vorgewählte Stufe.
- Adresse: `?grafik=akku|ausgewogen|schoen` nur für die Ansicht (wird nicht gespeichert). `?qualitaet=` setzt weiter nur das Gelände und hat Vorrang. In automatischen Tests misst die Drosselung nur mit `?drossel=an`.

## Messung im Container (Software-Grafik, iPhone-13-Größe, Dichte 3, Stufe 6)

Software-Grafik rechnet alles auf der CPU (100 % Last), darum zählen nur die Verhältnisse:

| Stufe | Bilder je Sekunde |
|---|---|
| Akku sparen | 22 |
| Ausgewogen | 16 |
| Schön | 7 |

## V19: 15 Minuten am echten iPhone

Das geht nur am echten Gerät. So misst man:

1. Spiel über die Pages-Seite öffnen, Grafik auf "Ausgewogen" lassen.
2. 15 Minuten normal spielen (Tempo 1x und 3x gemischt).
3. Menü, Einstellungen: die Zeile "Gerade N Bilder je Sekunde" ablesen, dazu, ob "Das Gerät wurde warm" dasteht.
4. Dasselbe mit "Akku sparen".

Ergebnis hier und in [leistung-boote.md](leistung-boote.md) eintragen:

| Datum | Gerät | Stufe | Bilder nach 1 min | Bilder nach 15 min | gedrosselt |
|---|---|---|---|---|---|
| offen | iPhone | Ausgewogen | | | |

## Prüfen

```bash
node --test tests/grafik-stufen.test.mjs
cd tests && npx playwright test specs/grafik.spec.mjs --project=handy --project=pc --trace off
```

## Kollisionen

- P102 Nahbild: neue Details nur in "Schön" oder in der nahen Detailstufe; teure Effekte bei `game.grafik.stufe === 'akku'` weglassen.
- Wer Bildschirmdichte braucht, liest `renderer.getPixelRatio()` jedes Mal neu (boot-lod.js, effects.js tun das), nie einmal beim Start.
- Fotomodus und Kamerafahrten laufen bei Akku sparen mit 30 Bildern, das ist gewollt.
