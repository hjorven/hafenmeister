# Schneller Start und Gelände ohne Hänger (W2-36)

Stand: 23.12.2026. Funde: Welle 1 `leistung` B5, B6, I5, N1, N4, N5 und `code` C10.

## Laden

- **Startdateien gleichzeitig:** `tools/startmodule.mjs` sucht beim Bau der Seite alle Dateien, die das Spiel
  beim Start braucht (`js/main.js`, die Liste `MODULES` und alles, was davon statisch importiert wird, samt
  Three.js über die Importmap), und schreibt für jede ein `<link rel="modulepreload">` vor das Hauptskript in
  `_site/index.html`. Aufgerufen von `tools/offline-liste.mjs` (vor dem Fingerabdruck). Ohne die Links
  entdeckt der Browser die Module Stufe für Stufe (Kette 15 Stufen tief).
  Liste ansehen: `node tools/startmodule.mjs web`.
- **Ladebild:** `#boot` in `index.html` mit Titel, Vorschaubild des aktiven Speicherplatzes
  (`hafenmeister.bild.<id>`, Name, Stufe und Tag aus `hafenmeister.plaetze`) und einem Balken mit
  Pixel-Segelboot. `js/ladebild.js` ist ein klassisches Skript ohne Importe und zählt die geladenen
  Startdateien (PerformanceObserver gegen die modulepreload-Links): 0 bis 85 % Laden, dann "Hafen wird
  gebaut" bis 98 %, bei `#boot.done` 100 %. Stil in `css/ladebild.css`, Schaukeln und Kielwasser sind
  reine CSS-Animation (ohne bei "Bewegung reduzieren").
- **Karten der echten Küsten** (`data/kuesten-vorbilder.js`, 277 KB) lädt `natur.js` erst über
  `ladeVorbilder()`; das Startmodul `render/landschaft/vorbilder-laden.js` (MODULES) wartet darauf, wenn die
  gewählte Küste 11 bis 15 ist (`brauchtVorbild()` in `formen.js`). In Node lädt `natur.js` die Karten beim
  ersten Bedarf synchron über `createRequire` (Tests und Werkzeuge unverändert). Kein Top-Level-`await` und kein
  `import.meta` in `natur.js`/`formen.js`: Playwright übersetzt Spieldateien, die Specs importieren, nach CommonJS. Ohne Karten wirft `karteVon` einen klaren Fehler;
  `neuerSeed` prüft echte Küsten ohne geladene Karten nicht (der Seed ändert dort nur Kleinigkeiten).
- **`data/stegbilder.js` bleibt fest geladen** (Entscheidung): `data/stegbild.js` braucht beim Start
  synchron die Variante des Spielstands, die Datei ist gepackt 18 KB, Parsen unter 10 ms. Teilen hieße
  Generator und vier fremde Module umbauen für fast nichts.

## Gelände-Neubau

- `render/landschaft/index.js` baut bei anderer Stufe, Region oder Grafik **verteilt**: Höhen, Wege,
  Wartebojen und `beiNeubau` gelten sofort (wie vorher), das Bild (Geländenetze, Bewuchs, beide
  Tiefenkarten des Wassers) entsteht als Generator (`terrain.js` `gelaendeSchritte`, `bewuchs.js`
  `bewuchsSchritte`, `wasser.js` `tiefentexturSchritte`, Helfer `schritte.js`). Das alte Gelände bleibt
  sichtbar und wird in einem Bild getauscht.
- Arbeit: je Bild ein Stück aus `aktualisiere` plus ein kurzer `setTimeout`-Takt nur während des Neubaus
  (in der Pause zeichnet das Spiel seltener). Rechenzeit je Stück `budgetMs` (8 ms, unter dem Nebel 24 ms),
  nach einer Sekunde wachsend um 8 ms je Sekunde.
- Start (`'start'`) und anderes Geländebild (`'bild'`) bauen wie vorher auf einmal (unter dem Ladebild).
  Bei anderer Grafik meldet `beiNeubau` erst nach dem Tausch (Naturecke nimmt dann das Schilf vom neuen Netz).
- Schnittstellen: `land.neubau` (läuft?), `land.fertig()` (Zusage), `land.fertigBauen()` (sofort zu Ende,
  Tests), `land.beimNeubauStart(f)`, `land.beiTausch(f)`, `land.vorbereiten` (vor dem Tausch, z. B. Shader),
  `land.letzterNeubau` `{ grund, arbeitMs, stuecke, groessterMs, dauerMs }`, `land.verteilt` (in Node aus).
- `render/gelaende-wechsel.js`: Seenebel bei Stufe und Region (über Bild und Schildern, unter Statuszeile,
  mindestens 0,6 s, lichtet sich nach dem Tausch), Wischer bei anderer Grafik (letztes altes Bild wird von
  links weggewischt, nicht bei `game.ruhig()`), Shader vorab mit `renderer.compileAsync` (höchstens 400 ms).
- Aufstiegsfeier: `momente.js` macht das Bild "Heute" erst nach `landscape.fertig()`.

## Messung (Container, Software-Grafik, Werte nur im Verhältnis)

| | vorher | nachher |
|---|---|---|
| Laden bis spielbar, 4G, HTTP/2 mit gzip wie Pages | 7,3 s | 6,3 s |
| Grafik niedrig / hoch / mittel, Spiel steht am Stück | 1,25 / 3,1 / 2,1 s | längstes Stück 30 / 74 / 59 ms |
| Stufe 8 und 9 (nur Gelände) | rund 1 bis 1,5 s | längstes Stück 73 / 109 ms |

Skripte: `/mnt/project-files/welle1/leistung-skripte/` (`ladezeit.cjs`, `umschalten.cjs`). Der Testserver
spricht nur HTTP/1.1 ohne Packen (6 Verbindungen), dort hilft modulepreload kaum; gemessen wurde darum mit
einem kleinen HTTP/2-Server mit gzip.

## Offen

- Three.js minifiziert ausliefern (gepackt 420 statt rund 170 KB): npm liefert seit r16x keine `.min.js`
  mehr, dafür bräuchte `tools/three-holen.sh` einen Minifizierer als neue Abhängigkeit.
- Nach dem Tausch hängt das erste Bild mit dem neuen Gelände noch kurz (Hochladen der Netze, Zuhörer von
  `beiNeubau`); in Software-Grafik rund eine Bildlänge extra.
