# Meldungs-Ordnung

Im Bild steht höchstens **eine** schwebende Meldung zugleich. Wichtigere Meldungen gehen vor. Die anderen
warten ausgeblendet, ihre Zeit läuft solange nicht ab, und sie kommen danach. Die Regeln stehen in
`web/js/ui/meldungen.js`, die Prüfungen in `tests/meldungen.test.mjs` und `tests/specs/meldungen.spec.mjs`.

## Vorrang (höher geht vor)

| Vorrang | Meldung | Modul |
|---|---|---|
| 100 | Feier beim Aufstieg (`#hm-feier`) | `features/aufstieg.js`, zählt von selbst, solange sichtbar |
| 90 | Kartenwahl der Tagesziele (`.tz-wahl`) | `features/tagesziele.js`, zählt von selbst |
| 80 | Karte des Tagesabschlusses (`#hm-tagesabschluss`) | `ui/tagesabschluss.js`, zählt von selbst |
| 75 | Winterpause am ersten Wintertag und Gruß zum Saisonbeginn (`#hm-winter`) | `features/winter.js` |
| 70 | Morgen-Zettel (`#hm-ta-zettel`) | `ui/tagesabschluss.js` |
| 65 | Dauerlieger früher zurück (hat eine Frist bis zum Abend): 20 s sichtbar, dann ruht der Hinweis; ein knappes Drittel Spieltag später erinnert er einmal, ein weiterer wartender Dauerlieger zeigt ihn sofort | `features/dauerlieger.js` |
| 62 | Notruf: Havarist treibt vor der Einfahrt, Box geben? (`#hm-havarie`, Frist 45 s) | `ui/havarie-meldung.js` |
| 57 | Anmeldung per Funk: Box freihalten? (`#hm-funk-anmeldung`) | `ui/funk-anmeldung.js` |
| 56 | Preistafel: Preise festlegen (`#hm-preis-karte`), beim Freischalten, im Winter und nach einem Ausbau | `features/preisstufe.js` |
| 60 | Sturm und Regatta vorbereiten (`#ev-vorbereiten`), Ergebnis am Abend des letzten Ereignistags | `events/vorbereiten-ui.js` |
| 58 | Jugendtraining: Box fürs Trainerboot, Auslaufen, Zurück (`#hm-jugend`) | `ui/jugend-meldung.js` |
| 53 | Großes Schiff läuft ein (`#hm-ankunft`), während der Kamerafahrt 59 | `features/grosse-ankunft.js` |
| 52 | Spätankömmling läuft im Dunkeln ein (`#hm-spaet`) | `features/spaetankoemmling.js` |
| 50 | Schritte des Einstiegs | `features/einstieg.js` |
| 45 | Tipps beim ersten Mal | `features/einstieg.js` |
| 40 | Andere Dauerplatz-Meldungen: erste Anfragen beim Freischalten, „Das ging nicht“ (der Rest steht seit P94 in der Abendzeile) | `features/dauerlieger.js` |
| 21 | Neu im Hafenwissen (`#hm-hw-meldung`): Signalflagge, Seezeichen, Licht oder Knoten, antippen öffnet den Eintrag | `features/hafenwissen.js` |
| 20 | Bewertung eines Boots außerhalb des Bildes (`#hm-gb-meldungen`, die Blasen über Booten im Bild zählen nicht) | `ui/gaestebuch.js` |

Bei gleichem Vorrang bleibt, wer zuerst da war.

## Meldungsbudget und Abendzeile (P94)

Stand: 14.12.2026 ([spielidee.md](spielidee.md) Abschnitt 6). Zwei Regeln:

1. **Keine neue Meldungsart ohne eine, die geht.** Höchstens 28 Arten (`BUDGET_ARTEN` in `web/js/ui/meldungen.js`;
   die frei gewordene Art `post` hat das Hafensignal aus P91 bekommen). Seit Welle 2 (W2-01) meldet jedes Modul seine
   Art in `init` selbst an: `game.meldungen.art({ id, rang, budget })` mit Grund-Vorrang `rang` (wie `VORRANG`) und
   `budget` (Plätze im Budget, Standard 1); `wunsch(id)` ohne Vorrang nimmt dann `rang`. Eine Liste in
   `meldungen.js` muss dafür niemand mehr ändern. Gezählt wird zweimal: `tests/meldungen.test.mjs` sucht im ganzen
   `web/js` jede id in `game.meldungen.wunsch(id, ...)`, `game.meldungen.anmelden(sel, id)` und `game.meldungen.art({ id })`
   und wird rot, wenn eine genutzte id keine Art hat, eine Art nicht genutzt wird oder es mehr als das Budget sind;
   `tests/specs/meldungsbudget.spec.mjs` zählt im laufenden Spiel `game.meldungen.arten()` und meldet Wünsche ohne Art
   (`game.meldungen.unbekannt()`, dazu eine Warnung in der Konsole). Wer eine neue Meldung braucht, hängt sie an
   eine vorhandene Art (zum Beispiel einen Tipp beim ersten Mal unter `einstieg`) oder legt dafür eine alte zusammen.
2. **Je Spieltag bei 1x nicht mehr Meldungen als am 14.12.2026.** Gemessen wird mit dem Überladungs-Werkzeug,
   verglichen mit `tools/pruefwelle/budget.cjs` (Fehlercode 1, wenn nachher im Mittel mehr als 10 % mehr Meldungen
   je ganzem Spieltag kommen):

```bash
node tools/pruefwelle/ueberladung.cjs --geraet handy --stufe 6 --seed 11 --tempo 1 --spieltempo 1 --minuten 25 --out /tmp/ul/nachher
node tools/pruefwelle/budget.cjs /tmp/ul/vorher/ergebnis.json /tmp/ul/nachher/ergebnis.json --toleranz 0.1
```

**Abendzeile.** Dauerlieger-, Stammgast- und Gästepost-Hinweise waren dieselbe Art Nachricht auf drei Wegen. Sie
brauchen keine Entscheidung sofort und stehen jetzt abends als eine Zeile im Tagesabschluss (`ui/abendzeile.js`,
gesammelt in `ui/tagesabschluss.js`): auf dem Zettel als zweite Zeile („2 Briefe, neuer Stammgast“), auf der Karte
als Kasten „Im Hafenbüro“ mit einer kurzen Zeile je Art. Antippen öffnet die Pinnwand. Weggefallen sind dafür:

| Früher | Jetzt |
|---|---|
| Meldung „Post von …“ (Art `post`, Vorrang 24) | Abendzeile; der Brief am Ruf bleibt |
| Tipp „Ein neuer Stammgast“ (einmal je Spielstand) | Abendzeile bei jedem neuen Stammgast |
| Dauerlieger: „Neue Anfrage für einen Dauerplatz“, „Dauerlieger verärgert“, „Saisonende“, „Umbau“ | Abendzeile |
| Dauerlieger: „Neue Saison: Pacht bezahlt“ | stand schon in den Einnahmen („Saisonpacht im Voraus“) |

Eine Meldung bleiben: Dauerlieger früher zurück (Frist bis zum Abend), die ersten Anfragen beim Freischalten der
Dauerplätze (erklären sie) und „Das ging nicht“ (Antwort auf eine Handlung). Die Einträge hängen als `bericht.abend`
am Tagesbericht und werden mit dem Verlauf gespeichert. Was am laufenden Tag gesammelt ist, geht beim Neuladen
verloren (Post und Stammgäste stehen weiter an der Pinnwand). Wird der Winter übersprungen, wartet die Zeile bis zum
nächsten gezeigten Abend.

Messung 14.12.2026 (Handy, Stufe 6, Seed 11, je ein Lauf vorher auf `main` eeb912b und nachher, ganze Spieltage):

| Lauf | Meldungen je Tag vorher | nachher |
|---|---|---|
| 3x, 14 min, 6 Tage | 10,2 | 10,0 |
| 1x, 25 min, 3 Tage | 14,7 | 15,0 |

Nach Art (1x): `dauer` 0,3 auf 0 und `einstieg` 0,7 auf 0 je Tag sind weg; dazu kamen nach Zufall Bewertungen
außerhalb des Bildes (+1,0), ein seltener Besuch und ein Ereignis. `budget.cjs` rechnet darum mit 10 % Toleranz
(`--toleranz`). Größter Posten bleibt „Neu im Logbuch“ mit gut 5 je Tag beim Start auf Stufe 6 (viele Bootsmodelle
zum ersten Mal); das ist der nächste Kandidat zum Zusammenlegen. Rohdaten der vier Läufe: Projektordner
`meldungsbudget-p94/messung/`.

Die Zahl je Tag schwankt mit dem Zufall der Ereignisse (im 3x-Lauf nachher kamen ein Havarist, ein seltener Besuch
und ein Ereignis mehr). Post, Stammgäste und Anfragen kamen in beiden Läufen am Tag nur ein- bis zweimal; die
Abendzeile trug nachher 2 Anfragen und 5 neue Stammgäste, die vorher eine Meldung oder ein Tipp gewesen wären.

## Atempause für kleine Neuigkeiten

Stand: 29.11.2026 (Prüfwelle Überladung). Neu im Logbuch, Neu im Hafenwissen und Bewertungen
außerhalb des Bildes (Vorrang bis 24, `RUHE_BIS_VORRANG`) kamen im laufenden Spiel bis zu 15-mal an einem Spieltag
und lösten einander im Sekundentakt ab, jede mit Hinweiston. Hat eine von ihnen gestanden, ist jetzt 20 Sekunden
Atempause (`RUHE_MS`, echte Zeit); was in der Zeit dazukommt, wartet und wird im Modul zusammengezählt
(„3 neu im Logbuch“). Wichtigere Meldungen (Fotoauftrag, Erfolg, Funk, Karten) kommen sofort. Prüfung:
`tests/meldungen.test.mjs`. Gemessen mit `node tools/pruefwelle/ueberladung.cjs` ([zusammenspiel.md](zusammenspiel.md)).

## Anzeigezeit beim Vorspulen

Stand: 29.11.2026 (Prüfwelle Überladung, Folge-PR). Meldungen zählen ihre Anzeigezeit in echten Sekunden, ein Spieltag
dauert bei 3x aber nur rund 100 Sekunden. Beim Vorspulen läuft die Uhr der längeren Meldungen darum schneller: um die
Wurzel des Tempos (3x: 1,7-mal, 8x: 2,8-mal), aber nie unter 6 Sekunden Anzeige (`LESEN_S`). Meldungen bis 6 Sekunden
und alles bei 1x bleiben unverändert. Funk, Besucher und Entscheidungen bleiben im Meldeplatz, nur kürzer.

```js
aktuell.sichtbar += game.meldungen?.uhr?.(dt, GRENZE_S) ?? dt;   // Meldung mit eigener Uhr im Takt
setTimeout(weg, 1000 * (game.meldungen?.dauer?.(12) ?? 12));     // Meldung legt ihre Zeit beim Zeigen fest
```

Angeschlossen: Funk-Anmeldung, Besucher, Fotoauftrag, Tipps im Einstieg, Ereignisschild, Ereignis-Ergebnis,
Auszeichnung, Dauerlieger-Hinweis. Prüfung: `tests/meldungen.test.mjs`.

## Eine neue Meldung anschließen

```js
import { VORRANG } from '../ui/meldungen.js';
game.meldungen?.wunsch('meine-id', VORRANG.dauer);   // Meldung möchte stehen
game.meldungen?.darf('meine-id');                    // im eigenen Takt fragen: sichtbar oder zurück
game.meldungen?.fertig('meine-id');                  // Meldung ist weg
game.on('meldungen:wechsel', () => { /* sofort neu fragen */ });
```

Wo die Meldung steht, entscheidet ihr Modul selbst: nie über Knöpfen (Zeit, Kassieren, Bauen, oben rechts)
und nie über der linken Spalte (Wetter, Tagesziel, Ausbau). Ein neuer Vorrang kommt in `VORRANG` und in diese Tabelle.

Fenster aus `FENSTER` (Feier, Kartenwahl, Tagesabschluss) blendet die Ordnung selbst aus, solange ein
wichtigeres steht: `body` trägt dafür `data-hm-meldung` mit der stehenden Meldung, das CSS kommt aus
`ui/meldungen.js`. So wartet eine offene Kartenwahl unsichtbar hinter der Feier und kommt danach wieder.
Bewertungsblasen und Gästebuch-Meldungen (`ui/gaestebuch.js`) sind während der Feier aus, ihre Zeit steht.

Passt eine Meldung nirgends hin, ohne Knöpfe zu verdecken (Handy hochkant mit aufgeklappter
Tagesziel-Tafel), wartet sie ausgeblendet, bis Platz ist. Nur ein Schritt des Einstiegs und ein wartender
Dauerlieger mit Frist legen sich dann über die linke Spalte, nie über Zeit, Kassieren oder Bauen.
