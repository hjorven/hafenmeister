# Automatische Tests

## Vor jedem Merge: ein Befehl

Im Hauptordner des Repos:

```bash
bash tests/pruefen.sh --schnell
```

Er prüft nacheinander die Pfade für GitHub Pages, den Linter (`bash tools/lint.sh`, [lint.md](lint.md)), die Tests ohne Browser ohne die langen Simulationen (`tests/node-tests.sh --ohne-langsame`) und Browser-Tests auf dem Handy hochkant: den Kern (`start.spec.mjs`, `spielschleife.spec.mjs`) und die Specs, die zu den geänderten Dateien gegenüber `origin/main` passen (`tests/schnell-auswahl.mjs`: geänderte Specs, Specs mit dem Namen des geänderten Moduls oder seines Ordners, Specs, die das Modul über `window.hafenmeister.<name>` ansprechen; die Zeile `Specs:` im Lauf zeigt die Auswahl). Am Ende steht `Alles grün.`, sonst bricht er mit dem Fehler ab. Beim ersten Lauf installiert er die Abhängigkeiten in `tests/` selbst. Dauer 3 bis 6 Minuten (gemessen 23.12.2026: 3 min 16 s mit 10 Specs). Alle Specs auf fünf Geräten und die langen Simulationen prüft danach der PR-Check auf GitHub parallel; beides zusammen ist seit 14.11.2026 die Regel vor dem Merge. Alle Specs am Handy wie vor dem 23.12.2026: `HM_SCHNELL_ALLE=1 bash tests/pruefen.sh --schnell`.

Alles lokal (rund eine Stunde im Agent-Container, geschätzt aus rund 15 Minuten für das Handy allein; z. B. wenn GitHub Actions nicht läuft):

```bash
bash tests/pruefen.sh
```

Nur die Prüfungen ohne Browser (rund 6,5 Minuten, davon allein `tests/fahrwasser.test.mjs` rund 5,5 Minuten):

```bash
bash tests/pruefen.sh --ohne-browser
```

Nur die Tests ohne Browser und ohne die langen Simulationen (rund 35 Sekunden, Liste `LANGSAM` in `tests/node-tests.sh`):

```bash
bash tests/node-tests.sh --ohne-langsame
```

Nur ein Gerät (alles nach dem Befehl geht an Playwright):

```bash
bash tests/pruefen.sh --project=pc
```

Reine Doku-Änderungen: Hat der Branch gegenüber `origin/main` nur Dateien in `docs/`, `*.md` im Hauptordner, `.github/dependabot.yml` oder `.gitleaksignore` geändert (und nichts ist uncommittet), überspringt `bash tests/pruefen.sh` die Browser-Tests und die langen Simulationen von selbst. Trotzdem alles prüfen: `bash tests/pruefen.sh --alles`. Was als Doku gilt, entscheidet `tools/ci-bereiche.sh`:

```bash
git fetch origin main && bash tools/ci-bereiche.sh origin/main HEAD
```

## Auf GitHub (Workflow Tests)

Stand: 23.12.2026. Der Workflow **Tests** (`.github/workflows/tests.yml`) läuft bei jedem Pull Request, jede Nacht um 02:41 UTC auf `main` und per Hand (Run workflow). Nach dem Merge läuft er nicht noch einmal auf `main`: Der PR war schon grün, und die Doppelläufe haben anderen PRs die Runner weggenommen. Er öffnet das Spiel in einem echten Browser (Chromium mit Software-WebGL) in fünf Gerätegrößen und prüft, ob es lädt und sich bedienen lässt.

| Job | Was | Dauer (gemessen) |
|---|---|---|
| Was hat sich geändert | `tools/ci-bereiche.sh`: nur Doku? | wenige Sekunden |
| Pfade, Linter und Tests ohne Browser | `tools/check-pages.sh web`, `tools/lint.sh`, `tests/node-tests.sh` (bei reiner Doku `--ohne-langsame`) | 6,5 bis 9 Minuten, Doku rund 1 Minute |
| Spiel testen (Gerät Teil/Teile) | Playwright je Gerät, `pc` in sechs, alle anderen in zwei Teilen (`--shard`; seit 23.12.2026, W2-35); bei reiner Doku übersprungen | Ziel unter 20 Minuten je Job, Grenze 30 |
| Spiel testen (Handy, Tablet, PC) | Sammel-Check, grün wenn alles grün ist oder die Browser-Tests bei reiner Doku übersprungen wurden | Sekunden |

Vorher (bis 14.11.2026) dauerte ein PR-Lauf 8 bis 15 Minuten, weil `pc` am Stück rund 11 Minuten brauchte, und nach jedem Merge lief derselbe Satz noch einmal auf `main`. Bis 23.12.2026 lagen die Jobs bei 14 bis 24 Minuten (`pc 3/4` mit der ganzen Küstenreihe aus `leinen.spec.mjs` und `menschen-stege.spec.mjs`).

### Testdauern (gemessen 23.12.2026)

| Was | Dauer | Wo |
|---|---|---|
| `bash tests/pruefen.sh --schnell` | 3 bis 6 min (3 min 16 s mit 10 Specs) | Container, 4 Kerne |
| `bash tests/node-tests.sh --ohne-langsame` | rund 35 s | Container |
| `bash tests/node-tests.sh` (alle) | rund 6,5 min, davon `fahrwasser` rund 5,5 min | Container |
| Lange Simulationen einzeln | `fahrwasser` 330 s, `zonen` und `gelaendeform` je 80 s, `balance` 65 s, `kuesten-sperre` 58 s, `naturecke` 50 s, `yachtsteg` und `besucher` je 43 s, `stegbilder` und `liegeplaetze` je 38 s, `landweg` 26 s, `besuchswege` und `gelaende-vielfalt` je 24 s, `kuestennamen-stufe12` und `menschen` je 22 s, `bojenfeld` 17 s | Container, vier Dateien parallel |
| Browser-Tests, Summe der Testzeiten je Gerät | pc 8.900 s, handy 2.800 s, handy-quer 1.900 s, tablet 1.850 s, tablet-quer 1.600 s (vor W2-35, mit ganzer Küstenreihe) | GitHub, 2 Worker je Job |
| Längste Specs auf GitHub | `leinen` 1.300 s (15 Küsten am PC, im PR jetzt 6), `menschen-stege` 940 s, `spaetankoemmling` 630 s, `steuerung` 620 s, `start` 600 s, `einstieg` 520 s | Summe über alle Geräte |
| Ganzes Spiel im Zeitraffer | rund 2,5 bis 3 Stunden je Lauf bis Stufe 8 | GitHub, `zeitraffer.yml` |

Eine Spec, die am PC länger als rund 2 Minuten braucht, gehört in eine lange Reihe (`auswahl()`, unten) oder bekommt eine kürzere Variante für den PR.

### Fester Zufall, lange Reihen, kein stilles Überspringen (seit W2-35)

**Fester Zufall:** Die Fixture in `tests/helpers.mjs` ersetzt in jeder Seite `Math.random` durch einen Zufall mit festem Startwert aus dem Testnamen (auf allen Geräten derselbe). Damit spielt ein Test bei jedem Lauf denselben Spielstand-Seed, dieselben Ankünfte und dasselbe Stegbild; nur die Bildrate der Maschine bleibt Zufall. Scheitert ein Test, steht im Protokoll `Fester Zufall dieses Tests: HM_ZUFALL=<zahl>` mit dem Befehl zum Wiederholen:

```bash
cd tests && HM_ZUFALL=2654066624 npx playwright test specs/festmacher.spec.mjs:107 --project=pc; cd ..
```

Ein Test, der echten Zufall braucht (zwei neue Spiele sollen sich unterscheiden): `test.use({ festerZufall: false })`. `?seed=` in der Adresse legt den Zufall der Spielregeln fest (Ankünfte, Wünsche, Wetter), mit `?gelaende=` auch das Gelände (Tabelle unten). Ohne `?gelaende=` bleibt das Gelände wie bisher (im Test Küste 1, Seed 1).

**Lange Reihen:** `auswahl(liste, n)` aus `tests/helpers.mjs` nimmt im PR-Check `n` gleichmäßig verteilte Einträge, nachts und per Run workflow alle (`HM_ALLES=1`, gesetzt in `tests.yml`). Lokal alle: `HM_ALLES=1 npx playwright test ...`. Heute so: die Küstenreihe in `leinen.spec.mjs` (6 von 15).

**Kein stilles Überspringen:** `test.skip` nur für Geräte (über die Fixture `projekt`, siehe "Neue Tests schreiben"), nie, weil im Spiel etwas fehlt. Fehlt das, was geprüft werden soll (ein wartendes Boot, die Leisten, der Überblicksflug), ist der Test rot. Die früheren Fälle in `kamera.spec.mjs`, `layout.spec.mjs`, `stimmung.spec.mjs` und `momente.spec.mjs` prüfen seit W2-35 mit `expect`.

**Klicks bei niedriger Bildrate:** `locator.click()` wartet auf ein ruhiges Element und kann bei 1 bis 2 Bildern je Sekunde bis zum Zeitlimit hängen. Für Vorbereitung (nicht für die geprüfte Bedienung) gibt es `drueckeDirekt(page, selector)` in `tests/helpers.mjs`, siehe [zeitraffer.md](zeitraffer.md) "Klicks bei niedriger Bildrate".

## Was geprüft wird

| Gerät (Projekt) | Größe | Eingabe |
|---|---|---|
| `handy` | Pixel 7, 412 x 839 | Touch |
| `handy-quer` | Pixel 7 quer, 863 x 360 | Touch |
| `tablet` | Galaxy Tab S4, 712 x 1138 | Touch |
| `tablet-quer` | Galaxy Tab S4 quer, 1138 x 712 | Touch |
| `pc` | 1440 x 900 | Maus |

| Datei | Test |
|---|---|
| `tests/specs/start.spec.mjs` | Spiel startet ohne Skriptfehler, Konsolenfehler oder fehlende Dateien. Jedes Modul aus `MODULES` in `main.js`, das es als Datei gibt, lädt fehlerfrei. Die Spielfläche ist nicht leer oder schwarz. Bildschirmfotos (Startansicht und ganz herausgezoomt). |
| `tests/specs/steuerung.spec.mjs` | Pause hält die Spielzeit an, Karte verschieben (Finger oder Maus), Zoomen (zwei Finger oder Mausrad), Übersicht setzt die Kamera zurück, Antippen löst `tap` aus. |
| `tests/specs/spielschleife.spec.mjs` | Rauchtest der Spielschleife: Boot kommt an die Boje, wird in 3D angetippt (oder in der Warteliste, falls `game.boatsVisible` fehlt), die Karte geht auf, „Automatisch einfahren“ legt es an, abends erscheint „Kassieren“, danach steigt das Geld oben. Zeit wird mit `game.sim.fastForward` vorgespult, Seed 42. |
| `tests/specs/bauen.spec.mjs` | Bauen mit Vorschau (docs/bauen.md): Baumodus öffnet die Bauliste mit vier Reitern, die Vorschau kostet nichts, erst „Bauen für 80 €“ bezahlt, danach steht die Toilette im Hafen und der Hinweis „Als Nächstes“ erscheint. |
| `tests/specs/layout.spec.mjs` | Seite scrollt nicht, Spielfläche füllt den Bildschirm, Knöpfe `#btn-pause`, `#btn-overview`, `#btn-build` sind sichtbar, im Bild und auf Touch-Geräten mindestens 40 x 40 Pixel groß (Handy quer 36), die Leisten überlappen nicht, die Media Queries treffen das richtige Gerät. |
| `tests/specs/leinen.spec.mjs` | Festmacherleinen nur an echten Booten: ein Boot, das zugewiesen wird, während es noch unsichtbar auf seine Einfahrt wartet, wird sichtbar und liegt fest; dazu auf allen 15 Küsten (im PR-Check 6, nachts alle; Stufe 3 und 6 im Wechsel, `?testtempo=300`, mindestens vier Spieltage) keine Leinen an unsichtbaren, verwaisten oder den Spielregeln unbekannten Booten, und keine Box mit dem Zustand „frei“, in der noch ein sichtbares Boot liegt. Nur PC. |

Zusätzlich läuft `tools/check-pages.sh web` (absolute Pfade, fehlende Dateien), denn der Pages-Workflow prüft das erst nach dem Merge.

Die Tests verwenden nur die gemeinsamen Namen aus dem Grundgerüst (`window.hafenmeister`, `#stage`, `#hud-top`, `#hud-bottom`, die drei Knöpfe). Wer eines davon umbenennt, muss den Test im selben PR anpassen.

Three.js liegt im Spiel selbst (`web/vendor/three-<Version>/`, P61), Tests brauchen keine Umleitung mehr. Die Fixture in `tests/helpers.mjs` sperrt jedes CDN: lädt das Spiel doch etwas von jsDelivr, unpkg oder ähnlichem, wird der Test rot. `tests/specs/offline.spec.mjs` prüft auf Handy und PC, dass das Spiel nach dem ersten Besuch ohne Netz startet. Neue Three.js-Version: in `tests/package.json` eintragen, `npm install` im Ordner `tests/`, `bash tools/three-holen.sh`, Import-Maps nachziehen (`tests/offline.test.mjs` meldet, was fehlt).

## Regel für alle Threads

Vor dem Mergen eines PRs muss `bash tests/pruefen.sh --schnell` lokal grün sein, dazu der Check **Spiel testen (Handy, Tablet, PC)** im PR. Ist er rot, steht im Lauf unter **Annotations**, welcher Test auf welchem Gerät scheitert. Jedes Gerät läuft in mehreren Teilen als eigene, parallele Jobs (`Spiel testen (handy 1/2)`, `Spiel testen (pc 2/6)` usw.), der Sammel-Check `Spiel testen (Handy, Tablet, PC)` ist grün, wenn alle Geräte und die Tests ohne Browser grün sind. Unter **Artifacts** liegen je Gerät und Teil `bildschirmfotos-<gerät>-<teil>` und `testbericht-<gerät>-<teil>` (HTML-Bericht und Fotos der Fehlschläge).

Damit GitHub das auch erzwingt, kann Jorven es einmal in GitHub einstellen (freiwillig):

1. https://github.com/hjorven/hafenmeister/settings/branches öffnen, **Add classic branch protection rule** (oder unter **Rules**, **Rulesets** eine neue Regel für `main`).
2. Branch name pattern: `main`.
3. **Require status checks to pass before merging** anhaken, im Suchfeld `Spiel testen (Handy, Tablet, PC)` auswählen.
4. **Require branches to be up to date before merging** anhaken (dann muss jeder PR vor dem Merge auf den neuesten `main` gebracht werden und die Tests laufen erneut).
5. Speichern.

## Bekannte Fehler

Ein Fehler, der auf `main` schon steckt und von einem anderen Thread behoben wird, steht in `tests/specs/layout.spec.mjs` in der Liste `BEKANNT`. Der Test läuft weiter, muss aber scheitern. Wer den Fehler behebt, sieht den Test rot mit „expected to fail“ und löscht den Eintrag im selben PR.

Aktuell: keine.

## Einzelne Schritte von Hand

Einmalig (im Hauptordner des Repos):

```bash
cd tests && npm ci && npx playwright install --with-deps chromium && cd ..
```

Alle Tests auf allen Geräten:

```bash
cd tests && npx playwright test; cd ..
```

Nur ein Gerät, z. B. Handy (hochkant und quer), Tablet oder PC:

```bash
cd tests && npm run test:handy; cd ..
cd tests && npm run test:tablet; cd ..
cd tests && npm run test:pc; cd ..
```

Mit sichtbarem Browserfenster, um zuzusehen:

```bash
cd tests && npx playwright test --project=pc --headed; cd ..
```

Bericht mit Bildschirmfotos im Browser öffnen:

```bash
cd tests && npm run bericht; cd ..
```

Die Fotos liegen danach auch in `tests/bildschirmfotos/` (z. B. `handy-start.png`, `pc-weit.png`). Der Testserver baut vorher mit `tools/build-pages.sh` die Seite und liefert sie unter `http://localhost:<Port>/hafenmeister/` aus, genau wie GitHub Pages im Unterordner. `bash tests/pruefen.sh` nimmt jedes Mal einen freien Port und startet den Server neu, damit nie ein alter Server mit altem Stand geprüft wird. Direkt mit `npx playwright test` ist der Port 4173; ist er belegt, bricht Playwright mit einer Meldung ab (dann `pkill -f server.mjs`).

## Testmodus und Adresszusätze

Alle Zusätze, die das Spiel versteht, an einer Stelle. Sie hängen an die Adresse, z. B. `https://hafenmeister.jorven.de/?stufe=6&services=alle` oder lokal `http://localhost:8000/?stufe=3&uhrzeit=20`. Mehrere werden mit `&` verbunden. Für Spieler sind sie nicht gedacht; ein Zusatz, den es nicht gibt, wird still übergangen.

**Hauptspiel** (`web/index.html`)

Die Tabelle prüft `tests/testschalter.test.mjs`: Jeder Zusatz, den `web/js/` aus der Adresse liest, muss hier stehen, und jeder Zusatz hier muss noch gelesen werden (Stand 23.12.2026: 40 Zusätze). Eine Zeile beginnt mit dem Zusatz in Backticks, Zweitnamen stehen in derselben Zelle.

| Zusatz | Werte | Wirkung | Modul |
|---|---|---|---|
| `?stufe=n` | 1 bis 9 | Testmodus: frischer Spielstand dieser Stufe, alles bis dahin gebaut, Stege, Landschaft und Gebäude dieser Stufe. Die Adresse setzt nur die Startstufe: Nach einem Ausbau folgen Stege, Gelände, Services, Menschen und Verkehr der neuen Stufe. Der gespeicherte Spielstand wird weder geladen noch überschrieben. Services: Bauen kostet nichts, der Ruf zählt als 5. Das Hafenbüro steht auf 0, seine Gebäude (Hafenmeister, Kassenautomat, Hafenbüro mit Tresor, Leitstelle) erst nach dem Kauf oder mit `?buero=`; Erste-Mal-Hinweise früherer Stufen gelten als gesehen (W2-18) | `bridge.js`, `render/landscape.js`, `render/stege.js`, `render/services.js`, `render/buildings.js`, `render/people.js`, `render/boats/verkehr.js` |
| `?stufe0=an` | `an`, `aus` | neues Ostsee-Spiel mit oder ohne Stufe 0 "Ein Poller am Strand". Ohne Zusatz: Spieler mit, automatische Tests (`navigator.webdriver`) ohne Stufe 0 | `features/anfang-regeln.js` |
| `?stufe0gruss=aus` | `aus` | Begrüßungskarte der Stufe 0 nicht zeigen (Zeitraffer-Bot) | `features/anfang.js` |
| `?testtempo=n` | 0 bis 2000 | Spielzeit läuft n-mal so schnell (nur Tests und Zeitraffer, `docs/zeitraffer.md`); `0.001` hält fast an | `core/game.js` |
| `?buero=k` | 1 bis 4 | nur mit `?stufe=n`: Hafenbüro-Stufe k (1 Hafenmeister, 2 Kassenautomat, 3 Hafenbüro, 4 Leitstelle), höchstens so weit, wie Stufe n sie erlaubt (W2-18) | `bridge.js`, `regeln/ausbau.js` |
| `?services=alle` | `alle` | alle Services in ihrer höchsten Ausbaustufe gebaut (sinnvoll mit `?stufe=6`) | `render/services.js` |
| `?wahl=2` | `2` | mit `?services=alle`: auf Wahlplätzen die zweite Option bauen (Modelle ansehen) | `render/services.js` |
| `?stegbild=n` | 0 bis 12 | festes Stegbild (0 = Grundbild, das auch die Tests nutzen), siehe [stegbilder.md](stegbilder.md) | `data/stegbild.js` |
| `?gelaende=n` | 1 bis 15 | feste Küste (1 bis 10 frei gebaut, 11 bis 15 echte Orte), sonst aus dem Spielstand; nur Ansicht, wird nicht gespeichert | `render/landschaft/formen.js` |
| `?seed=s` | Zahl | Startwert des Zufalls der Spielregeln (Ankünfte, Wünsche, Wetter) für neue Spiele und Teststände (`?stufe=`), zusammen mit `?gelaende=` auch Seed des Geländes. Gleiche Adresse, gleiches Spiel | `bridge.js`, `render/landschaft/formen.js` |
| `?landbild=n` | Zahl | festes Landbild (Felder, Wald, Dorf), sonst aus dem Seed des Spielstands; nur Ansicht | `render/landscape.js`, `render/landschaft/vielfalt.js` |
| `?revier=nordsee` | `ostsee`, `nordsee` (statt `?revier=` geht auch `?region=`) | startet im Revier, im Testmodus auch mit den Regeln der Nordsee (Ebbe und Flut), siehe [regionen.md](regionen.md) | `bridge.js`, `world/region.js`, `render/landscape.js`, `render/buildings.js` |
| `?uhrzeit=h` | Stunden, z. B. `6.5`, `19`, `22` | Licht und Himmel fest auf diese Uhrzeit, die Spielzeit läuft weiter | `render/landscape.js` |
| `?qualitaet=` | `hoch`, `mittel`, `niedrig` (auch `?quality=`) | Feinheit der Landschaft statt der Wahl nach Grafik-Stufe | `render/landscape.js`, `render/grafik.js` |
| `?grafik=akku` | `akku`, `ausgewogen`, `schoen` | Grafik-Stufe nur für diese Ansicht, ohne die Einstellung zu speichern ([grafik-stufen.md](grafik-stufen.md)) | `render/grafik-stufen.js` |
| `?drossel=an` | `an` | Drosselung auf 30 Bilder auch in automatischen Tests messen (sonst dort aus) | `render/grafik.js` |
| `?nahbild=an` | `an`, `aus` | Gras, Blumen und Steine beim Hineinzoomen: `aus` schaltet ab, `an` zeichnet auch in automatischen Tests | `render/landscape.js` |
| `?lod=aus` | `aus` | Detailstufen der Boote aus (Vergleich) | `render/boot-lod.js` |
| `?sammeln=aus` | `aus` | Sammelzeichnen fester Teile aus (Vergleich) | `render/sammler.js` |
| `?pruefen=an` | `an` | Prüfleiste oben rechts: Bilder je Sekunde, Bildzeit, Aufrufe, Dreiecke, Geometrien, Takte, Boote, Detailstufen, letzte Ereignisse, Knopf "Kopieren" ([pruefleiste.md](pruefleiste.md)) | `ui/pruefleiste.js` |
| `?hafenprojekte=alle` | `alle`, `1` bis `4` | im Testmodus nach dem Regionsabschluss (etwa `?stufe=9`) alle oder n Abschnitte je Hafenprojekt gebaut ([hafenprojekte.md](hafenprojekte.md)) | `features/hafenprojekte.js` |
| `?projektbau=leuchtturm` | `pavillon`, `museum`, `leuchtturm`, `museumsschiff` | zusammen mit `?hafenprojekte=`: dieses Projekt steht im Gerüst | `features/hafenprojekte.js` |
| `?ueberblick=1` | `1`, `0` | Überblicksflug über die Küste beim Laden auch in Tests und in der Pixel-Fassung erzwingen (`1`) oder abschalten (`0`) | `main.js` |
| `?ueberblickhalten=s` | Sekunden | mit `?ueberblick=1`: so lange über der Küste bleiben (Tests der Unterbrechung) | `main.js` |
| `?einstieg=1` | `1` | Einstieg für neue Spieler beginnt von vorn ([einstieg.md](einstieg.md)) | `features/einstieg.js` |
| `?kreativ=1` | `1` | nur mit `?stufe=n`: Testhafen als Kreativ-Hafen (volle Kasse, freier Ausbau, [kreativ.md](kreativ.md)) | `features/kreativ.js` |
| `?code=` | Hafen-Code | geteilter Hafen: nach dem Start gleich "Neues Spiel" mit diesem Code (P42) | `save/index.js` |
| `?schiff=` | Schiffspass `HL-…` | Schiff aus Helling: nach dem Start einreichen, Pinnwand mit der Antwort zeigen (P149, docs/schiffspass.md) | `features/schiffspass.js` |
| `?demo=boote` | `boote`, `boote-s` | Vorführung der Schiffsanimationen (Einlaufen, Anlegen, Ablegen); `boote-s` alle S-Boote an den Plätzen der Stufe 1 | `render/boat-anim.js`, `render/boats/s.js` |
| `?leute=voll` | `voll` | jede Box der Stufe mit einer Crew belegen (Menschen-Test) | `render/people.js` |
| `?bojenfeld=n` | `1`, `2` | nur im Testmodus: so viele Abschnitte des Bojenfelds gleich bauen, soweit Stufe und Gelände es erlauben ([bojenfeld.md](bojenfeld.md)) | `features/bojenfeld.js` |
| `?verschoenern=alle` | `alle`, `1` | nur im Testmodus: alle Deko der Stufe bauen (`1`: je Art den ersten Abschnitt) | `features/verschoenern.js` |
| `?anstrich=` | Farbe | mit `?verschoenern=`: gleich in dieser Farbe streichen | `features/verschoenern.js` |
| `?naturecke=zeigen` | `zeigen`, `schutz`, `bebaut` | Kamera zur Naturecke, oder sofort schützen bzw. bebauen ([naturecke.md](naturecke.md)) | `features/naturecke.js` |
| `?abend=jetzt` | `jetzt` | bis kurz vor den Abend vorspulen (Ruhiger Abend, P46) | `features/stimmung.js` |
| `?spaet=jetzt` | `jetzt` | heute einen Spätankömmling planen und bis kurz vor den Abend vorspulen (P53) | `features/spaetankoemmling.js` |
| `?havarie=jetzt` | `jetzt` | sofort einen Havaristen schicken (P37) | `features/havarie.js` |
| `?jugend=jetzt` | `jetzt` | heute ein Jugendtraining ansetzen, Beginn in wenigen Sekunden (P39) | `features/jugendtraining.js` |
| `?niedrigwasser=jetzt` | `jetzt` | heute ein Tag mit starkem Westwind-Niedrigwasser (P29) | `features/baggern.js` |
| `?besucher=koenigsyacht` | `weltumsegler`, `museumsschiff`, `forschungsschiff`, `koenigsyacht`, `schwaene`, `schweinswal` | seltenen Besucher gleich schicken (P40) | `features/besucher.js` |
| `?ankunft=kreuzfahrt` | `kreuzfahrt`, `flottenbesuch`, `windjammer` | große Ankunft gleich zeigen (mit `?stufe=6&services=alle`, P47) | `features/grosse-ankunft.js` |
| `?fotoauftrag=abendrot` | Art des Auftrags (`abendrot`, `morgen`, `anlegen`, `voller-steg`, `ganzer-hafen`, ...) | diesen Fotoauftrag gleich stellen (P43) | `features/fotoauftraege.js` |
| `?hafentiere=katze` | `katze`, `hund`, `reiher` | Kamera nah an das Tier (P51) | `render/hafentiere.js` |

**Pixel-Fassung** (`web/pixel/`, siehe [pixel-art.md](pixel-art.md))

| Zusatz | Seite | Wirkung |
|---|---|---|
| `?hoehe=` | `pixel/index.html` | Neigung der Kamera beim Start in Grad (heute 30, 50 oder 70; mit PR 137 frei von 20 bis 86) |
| `?px=` | `pixel/index.html` | Pixelgröße, Standard `auto` |
| `?umriss=0` | `pixel/index.html` | ohne Umrisslinien |
| `?stil=filter`, `?schiffe=filter` | `pixel/index.html` | alter Filter-Weg zum Vergleich |
| `?groesse=`, `?hoehe=`, `?richtung=`, `?segel=` | `pixel/boote.html` | Auswahl der Testseite vorbelegen |
| `?modell=`, `?groesse=`, `?wasser=0`, `?richtungen=`, `?stil=`, `?lupe=` | `pixel/werkstatt.html` | Auswahl der Werkstatt vorbelegen |

Die Pixel-Fassung versteht zusätzlich alle Zusätze des Hauptspiels.

**In der Konsole des Browsers** (Hilfen für Tests, Spielobjekt `window.hafenmeister`)

| Aufruf | Wirkung |
|---|---|
| `hafenmeister.sim.fastForward(sekunden)` | Spielzeit vorspulen |
| `hafenmeister.camera.reset()` | Startansicht |
| `hafenmeister.bauen.vorschau(key)` | Bauvorschau öffnen ([bauen.md](bauen.md)) |
| `hafenmeister.einstieg.start()` | Einstieg starten |

Wer einen neuen Zusatz einbaut, trägt ihn im selben PR hier ein.

## Neue Tests schreiben

Eine neue Datei `tests/specs/<thema>.spec.mjs` anlegen, so beginnen:

```js
import { test, expect } from '../helpers.mjs';

test('Boot legt am Steg an', async ({ game }, testInfo) => {
  const { page } = game;   // Spiel ist geladen, window.hafenmeister bereit
  // ...
});
```

Die Fixture `game` öffnet das Spiel und wartet, bis alles geladen ist. Am Ende jedes Tests schlägt er fehl, wenn es Skriptfehler, Konsolenfehler oder fehlende Dateien gab. Hilfen in `tests/helpers.mjs`: `cameraState`, `stageCenter`, `touchGesture`, `lerpFrames`, `imageStats`, `isTouchProject`.

Test nur auf bestimmten Geräten: nicht im Test mit `test.skip(testInfo.project.name ...)` überspringen, denn dann hat `game` das Spiel schon geladen (am Tablet rund 10 s umsonst). Besser vor dem Laden, auf Ebene von Datei oder `describe`, über die Fixture `projekt`:

```js
test.describe('nur Handy und PC', () => {
  test.skip(({ projekt }) => !['handy', 'pc'].includes(projekt), 'Grund');
  test('...', async ({ game }) => { /* ... */ });
});
```

Pixeldichte: Alle Tests laufen mit Dichte 1 (`deviceScaleFactor: 1` in `tests/playwright.config.mjs`). Software-Grafik rechnet jeden Bildpunkt auf der CPU; am Tablet hochkant mit echter Dichte 2,25 dauert ein Bild rund 330 ms, mit Dichte 1 rund 60 ms. Layout und Größen in CSS-Pixeln ändern sich dadurch nicht. Nur der Test `Bildschirmfotos` nutzt die echte Dichte des Geräts (Option `echteDichte`), damit die Vorschaubilder scharf bleiben.

Keine Vergleiche mit gespeicherten Bildschirmfotos: Bei vielen parallelen Grafik-Änderungen wären die ständig rot. Die Fotos sind zum Anschauen gedacht.
