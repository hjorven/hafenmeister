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
| 40 | Andere Dauerplatz-Meldungen | `features/dauerlieger.js` |
| 24 | Post von einem Stammgast (`#hm-post-meldung`), antippen öffnet die Pinnwand im Gästebuch | `ui/gaestepost.js` |
| 21 | Neu im Hafenwissen (`#hm-hw-meldung`): Signalflagge, Seezeichen, Licht oder Knoten, antippen öffnet den Eintrag | `features/hafenwissen.js` |
| 20 | Bewertung eines Boots außerhalb des Bildes (`#hm-gb-meldungen`, die Blasen über Booten im Bild zählen nicht) | `ui/gaestebuch.js` |

Bei gleichem Vorrang bleibt, wer zuerst da war.

## Atempause für kleine Neuigkeiten

Stand: 29.11.2026 (Prüfwelle Überladung). Neu im Logbuch, Neu im Hafenwissen, Post eines Stammgasts und Bewertungen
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
