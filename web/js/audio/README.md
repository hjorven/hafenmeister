# Ton und Musik

Alles in diesem Ordner gehört zum Ton-Modul. Alle Klänge werden zur Laufzeit mit der Web Audio API im Browser erzeugt. Es gibt **keine Audiodateien**, also keine Lizenzfragen, nichts zu laden und fast keine Dateigröße.

| Datei | Inhalt |
|---|---|
| `audio.js` | Modul: Atmosphäre, Musik, Effekte, Lautstärke, Stummschalten |
| `audio.css` | Aussehen von Knopf und Regler-Feld (UI-Threads dürfen überschreiben) |
| `test.html` | Tonprobe: jeden Klang einzeln anhören, Tageszeit und Wetter umschalten |

Tonprobe lokal:

```bash
python3 -m http.server 8000 --directory web
```

Danach `http://localhost:8000/js/audio/test.html` öffnen. Nach dem Deploy liegt sie unter `https://hjorven.github.io/hafenmeister/js/audio/test.html`.

## Was man hört

- **Hafen (Atmosphäre):** Wellen, Plätschern an Stegen, Wind, Möwen (tagsüber, abends seltener, nachts keine), klappernde Fallen an den Masten (mehr Boote = öfter), ab Stufe 4 ein fernes Schiffshorn, ab Stufe 5 die Glockentonne an der Ansteuerung, bei Sturm Regen und ferner Donner.
- **Musik:** ruhige, immer neu erzeugte Melodie im 6/8-Takt (Seemannslied-Stimmung) mit Flöte, gezupfter Begleitung, Fläche und Bass. Abends langsamer, nachts sparsam, bei Sturm in Moll. Nach 8 Takten Melodie folgen 8 Takte nur Begleitung, damit sie nicht nervt.
- **Effekte:** siehe Liste unten.

## Einbindung

`main.js` lädt `js/audio/audio.js` und ruft `init(game)` auf. Danach gibt es `game.audio`. Module ohne Import können auch Ereignisse senden.

```js
game.audio.sfx('muenze', { combo: 3, pan: -0.4 });   // gleich wie game.audio.play(...)
game.audio.horn('XL');                               // 'S', 'M', 'L', 'XL', 'XXL'
game.emit('sound', 'bauen');
game.emit('sound', { name: 'bewertung', anker: 4 });
game.emit('horn', { groesse: 'L', stoesse: 2 });
game.emit('weather', 'sturm');                       // 'ruhig', 'wind', 'sturm'
game.emit('harbor', { stufe: 3, boote: 14 });         // wie belebt es klingt
```

Optionen für jeden Effekt: `pan` (-1 links bis 1 rechts), `volume` (0 bis 1,5), `delay` (Sekunden).

**Darauf hört das Modul von selbst**

| Ereignis | Reaktion |
|---|---|
| `phase` (`'tag'`, `'abend'`, `'nacht'`) | Musik und Hafen wechseln die Stimmung, beim Wechsel Tag zu Abend schlägt die Schiffsglocke. `body[data-phase]` wird ebenfalls gelesen. |
| `stufe` | Hafen klingt größer, beim Aufstieg die Fanfare `stufe` (nicht beim Laden) |
| `pause` | Musik und Hafen werden leiser, Effekte bleiben |
| `ui:mute` | ohne Daten umschalten, mit `true`/`false` oder `{ stumm }` gezielt |
| `ui:collect` mit `{ horn: true }` | Hafenhorn (gesendet von `ui/hafengesten.js`, wenn das Hafenmeisterhaus gedrückt gehalten wird) |
| `ui:tow`, `ui:tow-end` | nichts, die Gesten-Module rufen ihre Klänge selbst auf |
| `event:announce` (Sturm) | Sturmwarnung |
| `services:einsatz` und `havarie:helfer` mit Seenotrettern | `seenot`, höchstens alle 20 s |
| `boat:horn` `{ reason: 'leave' }` | großes Schiff (XL, XXL) legt ab: ein langer Ton, nur im Bild, höchstens alle 6 s |
| `boat:cast-off` (S bis L) | `ablegen` (Außenborder), nur nah im Bild, höchstens alle 2,5 s |
| `licht` (`{ nacht }`, aus `render/landscape.js`) | Ab etwa 21 Uhr schweigen die Möwen und der Hafen wird leiser. Die Phase kennt nur Tag und Abend, darum kommt die Nacht aus dem Licht. Die Musik bleibt bei der Abendmusik. |
| `sim:change`, `sim:berthState` | zählt die liegenden Boote (höchstens einmal je Sekunde): mehr Boote, mehr klappernde Fallen |

**Knopf:** `init` legt einen Knopf „Ton“ (`#btn-sound`) in `#hud-top`, der Stummschalter und Regler öffnet. Wer den Knopf selbst bauen will, ruft `init(game, { button: false })` auf und nutzt `game.audio.createPanel()` oder `game.audio.toggleMute()`.

**Regler:** `setVolume(bus, 0..1)` mit `bus` = `'master'`, `'musik'`, `'atmo'` (Hafen), `'effekte'`. Musik und Effekte sind getrennt regelbar. Einstellungen bleiben im Browser gespeichert (`localStorage`, Schlüssel `hafenmeister.audio.v1`).

## Effekte

| Name | Wofür | Optionen |
|---|---|---|
| `klick` | Antippen allgemein | |
| `auswahl` | Boot ausgewählt | |
| `abbrechen` | Auswahl aufgehoben | |
| `platz` | Platz zugewiesen | |
| `leine-greifen` | Boot an der Leine greifen | |
| `leine-einrasten` | Finger über einem passenden Platz | |
| `anlegen` | Boot liegt fest (Fender, Wasser, Leine) | |
| `ablegen` | Boot fährt los (Außenborder) | |
| `platsch` | etwas fällt ins Wasser | |
| `muenze` | eine Münze | `combo`: Nummer im Strich, Ton steigt |
| `strich-ende` | Münzstrich beendet | `anzahl`: Münzen im Strich |
| `kasse` | alles auf einmal kassiert | |
| `hafenhorn` | Signalhorn des Hafenbüros (Kassieren) | `lang` |
| `bauen` | Hämmern | |
| `fertig` | Bau fertig | |
| `stufe` | neue Ausbaustufe | |
| `bewertung` | Gast bewertet | `anker`: 1 bis 5 |
| `abgelehnt` | Boot fährt weiter | |
| `fehler` | geht nicht | |
| `hinweis` | Tutorial-Hinweis | |
| `glocke` | Schiffsglocke | `schlaege`: 1 bis 8 |
| `horn` | Schiffshorn | `groesse`, `stoesse`, `kurz` |
| `vorspulen-start`, `vorspulen-ende` | Zeit vorspulen über die Tempo-Knöpfe (3x, 8x) oder Taste F | |
| `sturmwarnung` | Sturm angekündigt | |
| `regatta` | Startschuss | |
| `seenot` | Seenotretter läuft aus | |
| `glockenschlag` | Hafenglocke am Hafenmeisterhaus angetippt | `staerke`: 0 bis 1 |
| `moewen` | Möwen fliegen auf (Flügelschlag und Rufe) | `anzahl` |
| `plaetschern` | Wellenring auf dem Wasser | `staerke` |
| `fernglas` | Fernglas an (Klicken, Scharfstellen) | |
| `serie` | Serie passgenauer Zuweisungen (P46): Grundton, Terz, Akkord passend zur Musik | `stufe`: 1 bis 3 |
| `abendruhe` | Ruhiger Abend, Lichterketten gehen an (P46) | |
| `stammgast` | Neuer Stammgast (P46, L1) | |
| `stufenziel` | Ziel der Ausbaustufe erreicht (P46, L1) | |
| `miau` | Hafenkatze angetippt (P51) | `hoehe` |
| `wuff` | Hafenhund angetippt (P51) | `anzahl`: 1 bis 3 |
| `reiher` | Graureiher fliegt auf (P51) | |
| `rohrsaenger`, `froesche` | Naturecke: Schilf im Bild, Frühling und Sommer | |
| `eintrag` | Neu im Logbuch oder Hafenwissen: leises Umblättern, höchstens alle 12 s | |
| `feuerwerk` | Rakete beim Hafenfest (events/effects.js) | |
| `donner` | Donner zum Blitz bei Sturm (events/effects.js), danach setzt der ferne Donner der Atmosphäre aus | |

**Wie oft (Prüfwelle 29.11.):** Leinenklick nur für Boote im Bild und bei 3x/8x nur die letzte Leine (`render/boat-anim.js`); Bewertungston im Bild höchstens alle 1,5 s, sonst leise und höchstens alle 6 s (`ui/gaestebuch.js`). Gemessen mit Stufe 6 bei 8x: vorher rund 127 Leinenklicks und 13 Bewertungstöne je Minute.

**Ruhiger Abend (P46):** `audio.setRuhig(true)` spielt abends und nachts eine wärmere Musik (Septakkorde, langsamer, weichere Fläche). Tagsüber bleibt die Tagesmusik, Fest und Sturm gehen vor. `features/stimmung.js` schaltet sie ein und am Morgen aus ([docs/stimmung.md](../../../docs/stimmung.md)).

## Handy und Tablet

- Browser spielen Ton erst nach einer Berührung. Das Modul hört dafür auf die erste Berührung oder Taste. Effekte, die im selben Moment ausgelöst werden, werden kurz gemerkt und nachgeholt.
- Geht die Seite in den Hintergrund (App-Wechsel, Bildschirmsperre), hält der Ton an und spart Akku. Danach läuft er weiter, auf iOS spätestens nach der nächsten Berührung.
- Auf dem iPhone respektiert der Ton den Lautlos-Schalter und lässt eigene Musik (z.B. Spotify) weiterlaufen.
- Tiefe Töne (Bass, große Hörner) sind auf Handy-Lautsprechern leise, mit Kopfhörern voll.
