# Anlegen, das sich gut anfühlt (P96)

Stand: 14.12.2026. Status: gebaut (Paket P96 aus [verbesserungen.md](verbesserungen.md), Punkte V05 bis V11, V20, V85).

Ziel: Der Moment, in dem ein Boot festmacht, ist die häufigste Handlung im Spiel. Er soll man sehen, hören und (am Android-Handy) spüren. Nichts davon ändert Spielregeln, Geld oder Tempo.

## Ablauf eines Anlegers

| Schritt | Was man sieht und hört | Wo |
|---|---|---|
| Abbremsen vor dem Platz | Gischt am Bug, je stärker gebremst wird, desto mehr; große Schiffe mehr, Ruderboote kaum (V07) | `render/anlegen-gefuehl.js` |
| Kontakt mit dem Steg | Bug taucht ein, Boot federt vom Fender zurück (Box nach achtern, längsseits vom Steg weg) und schwingt aus; Fender drücken sich ein; Wasser schwappt (heller Ring, Tropfen); dumpfer Fenderstoß `anlegen` (V05) | `boat-anim.js` (`bump`, Ereignis `boat:kontakt`), `render/anlegen-gefuehl.js` |
| Leinen | Leine fliegt mit sichtbarem Wurfknoten im hohen Bogen, liegt kurz lose (auch im Wasser), wird dichtgeholt und federt nach; kommt sie aus dem Wasser, tropft sie (V09, V07) | `boat-anim.js` (`applyLines`, `straff`, Ereignis `boat:leine-straff`) |
| Kurze Ruhe | 0,1 s Stillstand nach der letzten Leine (V06) | `boat-anim.js` (`RuheTask`) |
| Fest | Box blitzt auf, Münze springt mit leisem Klang auf | `bootsansicht/festmachen.js`, `bootsansicht/muenzen.js` |
| Passt! | Hat der Spieler das Boot selbst in eine Box gelegt, in die es mit höchstens 50 cm Luft passt (beide Seiten zusammen): Schild "Passt! 20 cm je Seite" und eigener Klang `passt`; in der letzten freien Box "Passt! Letzte Box" (V10) | `render/anlegen-gefuehl.js` |
| Kielwasser | Hinter jedem fahrenden Boot bleibt 16 s (Spielzeit, am Handy 12 s) eine breiter werdende, helle Spur. Von oben sieht man, wer wohin fuhr (V08) | `render/kielwasser.js` |

Den Holzklopfer beim Zuweisen (Ziehen, "Einfahren") spielt jetzt `platz`; der Fenderstoß `anlegen` kommt erst, wenn das Boot wirklich am Steg ist.

## Nah beim Anlegen (V11)

Einstellung **Nah beim Anlegen**: Schiffe (nur große Schiffe XL und XXL, Grundwert), Alle, Aus. Legt ein passendes Boot im Bild an und ist es nur noch kurz vor seinem Platz, fährt die Kamera weich heran (Boot und Platz im Bild), bleibt bis 1,6 s nach dem Festmachen und fährt an die alte Stelle zurück. Die Höchstdauer (10 s) zählt erst ab dem Kontakt mit dem Steg, so sieht man auch bei langsamen L- und XL-Booten das Festmachen (W2-14). Jede Eingabe beendet die Fahrt, auch die Rückfahrt.

Nur wenn: Tempo 1x, keine Pause, 4 s nichts angefasst, kein Boot gewählt, nichts offen (Bauen, Karte, Foto, Einstieg, Hafen schauen), keine andere Kamerafahrt (P47), nicht "Weniger Bewegung", höchstens eine Fahrt je 40 s. Jede Berührung, jedes Mausrad und jede Taste beenden die Fahrt sofort; die Kamera bleibt dann, wo der Spieler sie hinschiebt.

## Vibration (V20, V85)

iPhone-Safari kann im Browser nicht vibrieren. Darum gilt: Vibration ist nur Zusatz.

- `navigator.vibrate` steht nur in `ui/touch-view.js` (`haptic`), alle anderen Module importieren `haptic`.
- Jede Stelle mit `haptic()` gibt dieselbe Rückmeldung als Klang oder Bild. `tests/vibration.test.mjs` prüft beides.
- Entfernt: Vibrationen auf `boat-docked`, `coin`, `built`, `no-berth` (diese Ereignisse sendet niemand).

## Grenzen

- Alle Effekte nur für Boote im Bild. Teilchen laufen in echter Zeit und stehen in der Pause. Bei "Weniger Bewegung" weniger Teilchen und keine Kamerafahrt.
- Die Ruhe gibt es nur mit Kamera, bei 1x bis 3x und nicht im Zeitraffer (`?testtempo=`), damit Werkzeuge ohne Bild und lange Läufe nicht warten.
- Fenderstoß höchstens alle 0,6 s, nicht bei 8x; Münzklang beim Festmachen nicht bei 8x.
- Laden eines Spielstands (`moorAt`) legt Leinen sofort straff, ohne Effekte.
- Kielwasser: höchstens 48 Spuren (Handy 28), ein Zeichenaufruf; Sprünge (Boot fährt außerhalb des Bilds im Zeitraffer) beginnen eine neue Spur. Nachts dunkler.

## Kollisionen

- P91 (Wegsuche): P96 ändert nur das Festmachen (`dock()` nach dem letzten Wegstück). Wer `dock()` umbaut, behält die Reihenfolge Kontakt, Leinen, Ruhe, `boat:moored` (`tests/anlegen-gefuehl.test.mjs`).
- P48 Leinen annehmen: Die Crew wartet weiter vor der ersten Leine (`leinenHalten`); der Festmacher-Akkord bleibt.
- P100 Hafenton: neuer Klang `passt` in `audio/audio.js`; `anlegen` hat jetzt die Bedeutung "Boot am Steg".
- P104 Momente: kann auf `anlegen:passt` { boot, platz, cm, letzte } aufbauen.
- boot-lod.js sammelt ein Boot erst, wenn alle Leinen straff sind.

## Prüfen

```bash
node --test tests/anlegen-gefuehl.test.mjs tests/vibration.test.mjs
npx playwright test specs/anlegen-gefuehl.spec.mjs --project=pc --project=handy --trace off
```

Schnittstelle für Tests: `game.anlegenGefuehl = { passt(id), nah: { laeuft, lage(), zurueck() }, teilchen() }`, `game.kielwasser = { spuren, leben }`.
Ereignisse: `boat:kontakt` { berth, art, heading, side }, `boat:leine-straff` { lx, ly, lz }, `anlegen:passt` { boot, platz, cm, letzte }, `anlegen:nah` { boot, an }.
