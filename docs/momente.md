# Momente feiern und teilen

Stand: 15.12.2026, Paket P104 (V63 bis V67, V80 aus [verbesserungen.md](verbesserungen.md)). Status: erledigt.

## Was der Spieler sieht und hört

### Momente (V63, V64)

Das Spiel erkennt Momente, die ein echter Hafenmeister am Abend erzählen würde. Sobald das Boot sichtbar fest ist (kurz nach dem "Passt!" aus P96), steht über ihm ein Pixel-Band mit Stern, ein paar Sterne springen heraus, und ein eigener Klang (Glockenspiel im Dur-Bogen) spielt. Danach steht der Moment als Satz in der Chronik des Logbuchs.

| Moment | Wann | Wie oft |
|---|---|---|
| Voll bis zur letzten Box | Nach einem Anlegen ist keine Gastbox mehr frei (mindestens 3 Gastplätze; Bojen, Ankerfeld und fest vergebene Plätze zählen nicht) | Beim ersten Mal je Stufe immer, danach höchstens alle 3 Tage |
| Stirnplatz frei gehalten | Der Spieler legt selbst ein großes Schiff (L, XL, XXL oder einen seltenen Besucher) an einen Stirnplatz oder an den Kai, während der übrige Hafen schon zu mindestens 80 % belegt ist | einmal am Tag |
| Regatta im Päckchen | Am Regattatag liegen mindestens 2 Boote außen im Päckchen | einmal am Tag |
| 6, 9, 12 ... passgenau in Folge | Der zweite (dritte ...) Serien-Akkord aus P46 hintereinander, ohne eigenen Griff dazwischen, der nicht passgenau war | jede längere Kette |

Bei der Serie klingt schon der Akkord aus P46; das Band kommt danach mit leisem Klang. Mehrere Momente zugleich stehen nacheinander, nie zwei Bänder übereinander. Liegt das Boot außerhalb des Bildes, steht das Band oben in der Mitte. "Weniger Bewegung": keine springenden Sterne, das Band steigt nicht.

### Vorher-Nachher beim Aufstieg (V67)

Am ersten Spieltag (bei alten Spielständen beim ersten Laden am Tag) merkt sich das Spiel ein kleines Bild (240 x 160, JPEG, rund 8 KB im Spielstand) aus einer festen Sicht: alle Plätze der Stufe mit etwas Ufer, von Süden, normale Neigung. Die Aufstiegsfeier zeigt dasselbe Bild neben einem Bild von heute aus genau derselben Sicht: "Tag 1" und "Heute". Mit Stufe 0 (P98) wird das der Poller am Strand.

### Clip und Tages-Zeitraffer (V65, V66)

Im Fotomodus gibt es zwei neue Knöpfe:

- **Clip:** nimmt die nächsten 15 Sekunden als Video auf, ohne Leisten, mit Hafennamen unten rechts. Der Knopf zählt herunter ("Stopp 12 s"), ein zweites Tippen beendet früher. Früh beendet wird erst, wenn mindestens 24 Bilder im Video sind (`CLIP_MIN_BILDER`); bis dahin steht "Speichert …" auf dem Knopf. Auf einem ausgelasteten Gerät kam sonst nach ein bis zwei Sekunden noch kein Bild beim Recorder an und das Video blieb leer. Die Spuren der Leinwand schließen erst, wenn der Recorder fertig ist. Rundflug und Hafen schauen laufen dabei weiter.
- **Tag:** nimmt einen ganzen Spieltag aus der Sicht auf, die gerade eingestellt ist, und macht daraus ein Video von 20 Sekunden (240 Bilder, 12 je Sekunde). Wer mittags drückt, bekommt den nächsten ganzen Tag ("Zeitraffer ab morgen"). Man spielt dabei normal weiter; ein kleines Schild oben rechts zeigt den Stand, das Kreuz bricht ab.

Fertige Videos: am PC direkt als Datei (mp4, wo der Browser es kann, sonst webm), am Handy über "Teilen" im Schild (das braucht ein eigenes Tippen, so verlangen es die Browser). Ein neues Video ersetzt ein noch nicht geteiltes.

### Seltene Boote (V80)

Ab Ruf 4,5 kommen die seltenen Modelle (Liebhaberstücke wie die Klassische Motoryacht) doppelt so oft wie ein gewöhnliches Modell derselben Bootsart (`ECONOMY.ruf.lockt.seltenGewicht`). Unter 4,5 ändert sich nichts, auch nicht der Zufall.

## Entscheidungen (Thread, Jorven muss nichts entscheiden)

- **Keine neue Meldungsart** (Meldungsbudget P94): Momente stehen als Band am Boot wie "Passt!" und in der Chronik, nie im Meldeplatz. `tests/momente.test.mjs` prüft das.
- **Kein Geld, kein Ruf** für Momente: sie sind Stimmung, keine weitere Pflicht. Die Zeitraffer-Rechnung bleibt gleich.
- **Clip nach vorn statt "die letzten 15 Sekunden"** (Abweichung von V65): Rückwärts aufnehmen hieße, ständig ein Video im Hintergrund mitzuschreiben. Das kostet am Handy Akku und Wärme (P103) für einen Knopf, den man selten drückt.
- **Voll nicht jeden Tag:** Ab Stufe 5 ist der Hafen oft voll; ein Moment, der jeden Tag kommt, ist keiner mehr.
- **Feste Sicht für Vorher-Nachher:** Nur so sieht man, was aus derselben Stelle geworden ist.

## Technik

| Datei | Inhalt |
|---|---|
| `web/js/features/momente-regeln.js` | Regeln ohne Browser: Belegung, Voll, Stirnplatz, Päckchen, Serie, Spielstand `state.modules.momente` |
| `web/js/features/momente.js` | Erkennen, Band, Klang, Chronik, Startbild, `vorherNachher()` für `features/aufstieg.js` |
| `web/js/ui/clip.js` | Clip und Tages-Zeitraffer (MediaRecorder, `canvas.captureStream`) |
| `web/js/core/game.js` | neu `game.nachBild(fn)`: läuft direkt nach dem Zeichnen jedes Bilds (für den Clip, ohne `preserveDrawingBuffer`) |
| `web/js/audio/audio.js` | Klang `moment` |
| `web/js/sim.js` | `pickModel` (V80) |

Schnittstellen: `game.momente = { feiere(art, daten, boatId), liste(), vorherNachher(), bildJetzt(), startBild() }`, Ereignis `'moment'` `{ art, tag, titel, text, boatId }`; `game.clip = { geht, typ, clip(), zeitraffer(), stand(), abbrechen() }`, Ereignisse `'clip:start'`, `'clip:fertig'`.

Spielstand: `state.modules.momente = { tag, heute, vollTag, vollStufen, kette, liste (höchstens 60), anzahl, bild: { tag, stufe, url, rahmen } }`. Kein Sprung der `SAVE_VERSION`; fehlende Felder legt `momenteState` an.

## Prüfen

```bash
node --test tests/momente.test.mjs
cd tests && npx playwright test specs/momente.spec.mjs --trace off
```

Vorschaubilder: Projektordner `momente-p104/`.

## Kollisionen

- **P46 Serie:** zählt weiter selbst; P104 hört nur auf `'stimmung:akkord'` und setzt die Kette bei einem eigenen Griff ohne Passgenauigkeit zurück (P46 meldet das Zurücksetzen nicht).
- **P96 Passt!:** steht zuerst; das Band kommt 1,1 s nach dem Festmachen.
- **P40 Besucher:** der Besucher hat am Ehrenplatz weiter seine eigene Meldung; das Band "Stirnplatz frei gehalten" kommt zusätzlich, wenn der Hafen dabei voll war.
- **P98 Stufe 0:** das Startbild entsteht am ersten Tag automatisch, auch für die neue Stufe 0.
- **P101 Musik / P100 Ton:** nur ein neuer Klang `moment` in `audio.js`.
