# Linter (ESLint)

Seit 14.12.2026 prüft ESLint den ganzen JavaScript-Code im Repo: Spiel (`web/`), Werkzeuge (`tools/`, `skripte/`) und Tests (`tests/`). Three.js in `web/vendor/` bleibt außen vor. Ein Lauf dauert rund 10 Sekunden.

```bash
bash tools/lint.sh
```

Nur bestimmte Dateien oder Ordner:

```bash
bash tools/lint.sh web/js/sim.js web/js/ui
```

Der Linter läuft automatisch in `bash tests/pruefen.sh` (auch mit `--schnell`) und im PR-Check (Job „Pfade, Linter und Tests ohne Browser“). Ein Fund macht beides rot.

## Wo was liegt

| Was | Wo |
|---|---|
| Regeln | `eslint.config.mjs` im Hauptordner (flat config) |
| ESLint, `@eslint/js`, `globals` | `tests/package.json`, feste Versionen, installiert in `tests/node_modules` |
| Aufruf | `tools/lint.sh` (installiert fehlende Pakete selbst mit `npm ci`) |

## Regeln

Grundlage ist `js.configs.recommended`: Regeln, die echte Fehler finden. Stilregeln (Einrückung, Anführungszeichen, Semikolons) gibt es bewusst nicht, der Code wurde von vielen Threads geschrieben und soll nicht umformatiert werden.

| Regel | Einstellung | Warum |
|---|---|---|
| `no-undef` | Fehler | Tippfehler und vergessene Importe. Spiel kennt Browser-Namen, Werkzeuge und Tests zusätzlich Node-Namen (sie schicken Funktionen per `page.evaluate` in den Browser), `web/sw.js` die Service-Worker-Namen. |
| `no-unused-vars` | Fehler, Parameter und `catch`-Variablen frei | Tote Importe und Reste. Ungenutzte Parameter sind erlaubt, weil Schnittstellen wie `init(game)` sie vorgeben. Absichtlich ungenutzt: Name mit `_` beginnen. |
| `no-empty` | Fehler, leeres `catch` erlaubt | `try { localStorage... } catch {}` ist gewollt. |
| `no-irregular-whitespace` | Fehler, außer in Texten, Mustern und Kommentaren | Schmales Leerzeichen vor „€“ ist gewollt. |
| `no-control-regex` | aus | Muster, die Steuerzeichen aus Texten oder Konsolenausgaben entfernen, sind gewollt. |
| `no-useless-assignment` | aus | Das Spiel schützt sich überall mit `let x = null; try { x = ... } catch { x = null; }`. Die Regel meldet dort den Startwert (41 Stellen, kein Fehler). |

Eine einzelne Stelle bewusst ausnehmen, immer mit Begründung:

```js
// eslint-disable-next-line no-empty-pattern -- Playwright verlangt hier die Objekt-Schreibweise
```

## Funde bei der Einführung (14.12.2026)

103 Funde, alle behoben oder über die Regeln oben begründet abgeschaltet.

| Fund | Datei | Folge |
|---|---|---|
| `fehlTipps` nicht deklariert | `tests/specs/boot-lod.spec.mjs` | Schlug der Antipp-Test fehl, kam ein ReferenceError statt der Liste der verfehlten Boote. Jetzt deklariert und in der Fehlermeldung. |
| Schlüssel `weight` doppelt | `web/js/sim.js` (Bootstypen) | Der erste Wert wurde immer überschrieben. Entfernt, Verhalten gleich. |
| Setter gibt Wert zurück | `web/js/bridge.js` | Ohne Wirkung, jetzt sauber. |
| `if (!nordsee \|\| true)` | `web/js/render/landschaft/bewuchs.js` | Bedingung war immer wahr (Windmühle in beiden Revieren). Jetzt ein schlichter Block, Verhalten gleich. |
| Fehlerursache ging verloren | `web/js/save/index.js` | Beim Laden eines kaputten Stands hängt der ursprüngliche Fehler jetzt als `cause` an. |
| `imKurs` berechnet, nie benutzt | `web/js/render/jugend-bild.js` | Der Kommentar sagte „nicht im Kurs warten“, der Code wartet aber überall (begrenzt durch `WARTEN_MAX`). Verhalten bleibt, der Kommentar sagt jetzt, was der Code tut. |
| 46 ungenutzte Importe, Variablen und Hilfsfunktionen | 33 Dateien | Entfernt. Aufrufe mit Nebenwirkung (z. B. `cabin(...)`, `haus(...)`) bleiben als Aufruf stehen. |
