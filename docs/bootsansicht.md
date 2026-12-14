# Bootsansicht: Aufbau von render/boat-view.js

Stand: 14.12.2026. Status: gepflegt.

`web/js/render/boat-view.js` ist die Brücke zwischen den Spielregeln und den 3D-Booten (Ereignisse und Schnittstellen in [schiffsanimationen.md](schiffsanimationen.md)). Bis Dezember 2026 war die Datei eine einzige Funktion `init` mit rund 2.200 Zeilen. Jetzt ist sie in Teile unter `web/js/render/bootsansicht/` geschnitten. Das Verhalten ist dabei gleich geblieben (Prüfung unten).

## Teile

| Datei | Inhalt |
|---|---|
| `boat-view.js` | `init(game)`: legt das gemeinsame Objekt `v` an, ruft die Teile in fester Reihenfolge auf, stellt `game.boatView` bereit |
| `bootsansicht/wartebojen.js` | Wartebojen zeichnen und schaukeln, `bojenPos`, `baueBojen`, `welt()` |
| `bootsansicht/liegeplaetze.js` | `warteplatz` (Boje, Ausweichboje, Anker), `platzBerth` (Box, Kai, Bojenfeld, Päckchen), `platzFrei` |
| `bootsansicht/boote.js` | Modelle bauen (`erzeuge`), `entferne`, Abreisende aus dem Bild nehmen, verwaiste Boote |
| `bootsansicht/bootszeichen.js` | Ankerlicht bei Nacht, Bezahlt-Wimpel am Bug |
| `bootsansicht/fahrwasser-karte.js` | Fahrwasserkarte (`karteJetzt`), Flächen und Randpunkte je Bootsgröße, Router für boat-anim, `game.fahrwasser` |
| `bootsansicht/seewege.js` | `seeWeg`, `vorbeiWeg`, `rundePunkt` (Tagestörn), `naeherStart` |
| `bootsansicht/grosse-schiffe.js` | Grobes Raster über den Außenring und Wege großer Schiffe (P84) |
| `bootsansicht/seezugaenge.js` | Seezugänge, Bahnen auf See, gemeinsamer Ablegetakt, Abfahrtsgrenze |
| `bootsansicht/fahrten.js` | `boot-kommt`, `boot-zugewiesen`, `boot:boje`, `boot-faehrt`, Tankhalt |
| `bootsansicht/muenzen.js` | Münzen über liegenden Booten, Betrag beim Einstreichen |
| `bootsansicht/festmachen.js` | `boat:moored` (Box blitzt, Antippen frei, `boot:an-boje`), `boat:clear`, `boat:im-revier` |
| `bootsansicht/toerns.js` | Dauerlieger auf Tagestörn oder mehrtägigem Törn, Regatta |
| `bootsansicht/abgleich.js` | Boote aus dem Spielstand an ihre Plätze legen (Start, Laden, Stufe, Winter) |

## Regeln für Änderungen

- Jeder Teil exportiert eine Funktion `teil(v)`. Sie liest aus `v` (`game`, `boats`, `stufe`, `windFrom` und Funktionen anderer Teile) und legt ihre eigenen Funktionen mit `Object.assign(v, { ... })` dort ab.
- Funktionen anderer Teile werden erst beim Aufruf nachgeschlagen (`const karteJetzt = (...a) => v.karteJetzt(...a);` oben im Teil). So spielt es keine Rolle, welcher Teil zuerst angelegt wird.
- Die Reihenfolge der Aufrufe in `boat-view.js` nicht umstellen. Sie ist die Reihenfolge, in der Ereignis-Handler und Bild-Takte angemeldet werden. Mehrere Teile hören auf dieselben Ereignisse (`boat:moored`: Münze, Blitz, Boje; `sim:change`: Wimpel, erstes Boot, Abgleich; `stufe`: Karte, Abgleich), und die Folge war schon vorher so.
- Die Teile sind keine eigenen Module in `MODULES` (main.js). Sie teilen sich private Zustände (`boats`, die Karte), und eigene `MODULES`-Zeilen hätten die Reihenfolge gegenüber anderen Modulen verändert.
- Neue Arbeit gehört in den passenden Teil. Ein neuer Teil bekommt eine Zeile in `boat-view.js` und eine Zeile in der Tabelle oben.

## Prüfen, dass ein Umbau nichts ändert

`tools/bootsansicht/spur.mjs` lässt die Bootsansicht ohne Browser mit festen Zufallszahlen und fester Uhr durch einen langen Ablauf laufen (Ankünfte, Flottille, Zuweisen, Münzen, Kassieren, Stufenaufstieg, Abfahrten, Dauerlieger-Törns, Laden, Winter) und schreibt Lage und Zustand aller Boote, alle Ereignisse und die Szene als Spur. Gleiche Fassung, gleiche Spur. Für einen Umbau beide Fassungen laufen lassen:

```bash
git worktree add /tmp/hm-main origin/main
for m in 1 2; do
  MODE=$m node tools/bootsansicht/spur.mjs /tmp/hm-main/web/js/render/boat-view.js /tmp/spur-alt-$m.json
  MODE=$m node tools/bootsansicht/spur.mjs "$PWD/web/js/render/boat-view.js" /tmp/spur-neu-$m.json
  cmp /tmp/spur-alt-$m.json /tmp/spur-neu-$m.json && echo "MODE $m gleich"
done
git worktree remove /tmp/hm-main
```

Beim Zerlegen im Dezember 2026 waren beide Spuren Byte für Byte gleich. Kleine Änderungen an Zahlen in den durchlaufenen Wegen (Bahnabstand, Ablegetakt, Ankerraster, Münzhöhe, Abreise-Takt, Wege großer Schiffe) ändern die Spur, das Werkzeug merkt also echte Unterschiede. Nicht abgedeckt sind die Regatta-Fahrt selbst und Zweige, die das nachgebaute Spiel nicht erreicht. Dafür laufen die Browser-Tests (`bash tests/pruefen.sh`).
