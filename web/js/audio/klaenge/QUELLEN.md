# Herkunft der Aufnahmen

Alle Aufnahmen in diesem Ordner stehen unter **CC0 1.0** (gemeinfrei, https://creativecommons.org/publicdomain/zero/1.0/). Namensnennung ist nicht nötig, steht hier aber trotzdem, damit jede Datei nachvollziehbar bleibt. Eingebaut mit P100 "Echter Hafenton" am 14.12.2026.

| Datei | Was | Urheber | Quelle | Geprüfte Lizenz |
|---|---|---|---|---|
| `wellen.mp3` | Wellen am Ufer der Weichsel, 26 s Ausschnitt ab 1:00 | RandomMind | https://opengameart.org/content/sea-and-river-wave-sounds | CC0 (OpenGameArt-Seite) |
| `steg.mp3` | vier einzelne Wellenschläge | transitking (eingereicht von qubodup) | https://opengameart.org/content/water-waves, aus https://freesound.org/people/transitking/sounds/11505/ | CC0 |
| `brandung.mp3` | vier Brandungswellen am Strand (Alki Beach) | jasinski (eingereicht von qubodup) | https://opengameart.org/content/beach-ocean-waves, aus https://freesound.org/people/jasinski/sounds/18363/ | CC0 |
| `moewen.mp3` | sechs einzelne Möwenrufe ("Seagull Ambient 1, 3, 5, 6, 7, 2") | Rango Mango | https://opengameart.org/content/solo-seagull-sound-effects | CC0 |
| `wind.mp3` | Brise in Kiefern, 22 s Ausschnitt ab 0:02 | keweldog | https://freesound.org/people/keweldog/sounds/181801/ | CC0 (Freesound-Seite) |
| `regen.mp3` | sanfter Regen im Garten, 16 s Ausschnitt ab 0:05 | barkenov | https://freesound.org/people/barkenov/sounds/640655/ | CC0 (Freesound-Seite) |
| `diesel.mp3` | Fahrgeräusch eines Kriegsschiffs aus gemeinfreien US-Militäraufnahmen, 9 s, Tiefpass 1,8 kHz | Iwan Gabovitch (qubodup) | https://opengameart.org/content/tiny-naval-battle-sounds-set (Datei BattleShipMovementAmbient.wav) | CC0 (README im Paket) |

Bezogen über die Spiegel auf GitHub: https://github.com/zuujis-cc0 (OpenGameArt, CC0-Bereich) und https://github.com/Leminno-org/ambient-sounds-library (Freesound, CC0; Dateien `rain-soft.wav`, `wind-breeze.wav` aus den Releases von DNAABR/ambient-sounds-library, SHA-256 wie dort im `manifest.json`).

## Bearbeitung

Mit `ffmpeg`: Mono, 32 kHz, MP3 48 kbit/s, Lautheit angeglichen (`loudnorm`, Schleifen -20 LUFS, Einzelklänge -18 LUFS), Hochpass gegen Rumpeln (Möwen 500 Hz, sonst 50 bis 200 Hz). Einzelklänge sind mit 0,4 s Stille hintereinandergehängt; `audio.js` findet sie beim Laden selbst (`_teile`). Schleifen macht `audio.js` beim Laden nahtlos (`_nahtlos`, 1,5 s Überblendung).

Zusammen 665 KB (Grenze laut P100: 1 MB).

## Nicht als Aufnahme

Für diese Klänge gab es keine Aufnahme mit sicher freier Lizenz, die über die freigegebenen Adressen erreichbar war. Sie bleiben erzeugt: Nebelhorn (tiefes Horn hinter Tiefpass), knarrende Festmacher, klappernde Fallen, Watt-Gluckern, Austernfischer, Donner, Glockentonne. Bewusst nicht genommen: "Storm Arwen 2022" (OpenGameArt-Seite nennt CC-BY 4.0, nicht CC0), "Rain (loopable)" und "Steamboat Engine Sound" (keine Lizenz auf der Seite angegeben).

## Neue Aufnahme hinzufügen

1. Nur CC0 oder selbst aufgenommen. Lizenz auf der Originalseite prüfen, nicht nur auf einem Spiegel.
2. Gleich bearbeiten wie oben, Datei hier ablegen, Zeile in der Tabelle ergänzen.
3. Eintrag in `AUFNAHMEN` in `audio.js` (`loop` oder `teile`).
4. Alle Dateien zusammen unter 1 MB halten: `du -cb web/js/audio/klaenge/*.mp3 | tail -1`
