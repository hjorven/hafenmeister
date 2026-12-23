# Ein Takt für alles (W2-03)

Stand: 23.12.2026. Status: gilt. Prüfung: `node --test tests/code-gesundheit.test.mjs tests/spiel-ereignisse.test.mjs tests/grafik-stufen.test.mjs`, Browser `tests/specs/ui-takt.spec.mjs`.

Bis Welle 1 liefen neben der Hauptschleife 5 eigene Bildschleifen (`requestAnimationFrame`) und 19 Dauer-Intervalle (`setInterval`, 200 ms bis 1,5 s), auch in der Pause und am Handy im Akku-Modus (Welle 1 `code` B1). Jetzt gibt es eine Bildschleife (`core/game.js`); alle Oberflächen-Takte hängen an ihr.

## Welcher Takt wofür

| Takt | Wann | Läuft in der Pause | Tab versteckt |
|---|---|---|---|
| `game.onTick(fn)` | Spielzeit (Boote, Regeln, Animationen der Welt), `fn(dt)` mit Spiel-Sekunden mal Tempo | nein (dt = 0) | ruht |
| `game.uiTakt(fn, { alle })` | Oberfläche: Meldungen platzieren, Fristen zählen, Schilder nachführen | ja | ruht |
| `game.nachBild(fn)` | direkt nach dem Zeichnen (Clip, Bildrate) | ja | ruht |

```js
// höchstens alle 0,25 s echter Zeit; dt = echte Sekunden seit dem letzten Aufruf (höchstens 1)
const aus = game.uiTakt((dt) => { lege(); }, { alle: 0.25 });
// jedes gezeichnete Bild (flüssig nachführen), nur solange nötig
let laeuft = null;
function starte() { if (!laeuft) laeuft = game.uiTakt(() => { if (!fertig()) return schritt(); laeuft(); laeuft = null; }); }
```

Regeln:

- Kein neues `setInterval`, dessen Rückgabe niemand behält, und keine Funktion, die sich selbst mit `requestAnimationFrame` wieder einplant (außerhalb von `core/` und `render/`). Der Test `code-gesundheit` zählt beides.
- Kurze Wartezeiten mit `clearInterval` (zum Beispiel bis `game.sim` da ist) und einzelne `requestAnimationFrame` für "im nächsten Bild neu legen" bleiben erlaubt.
- Ausnahmen mit Grund: der Ton-Takt in `audio/audio.js` (50 ms, muss auch bei gesperrtem Bildschirm in "Hafen schauen" weiterlaufen) und die stündliche Prüfung auf eine neue Fassung in `save/pwa.js`.
- Ein Takt, der eine Frist zählt, nimmt `dt` (echte Zeit) und, wenn die Meldung beim Vorspulen kürzer stehen soll, `game.meldungen.uhr(dt, grenze)`.
- Ein Fehler in einem Takt hält die anderen nicht auf (Konsole: "Fehler im UI-Takt").

## Ruhe in der Pause (Welle 1 `leistung` B4)

In der Pause und solange ein großes Fenster offen ist (Logbuch, Statistik, Gästebuch, Einstellungen, Tastenhilfe) setzt `render/grafik.js` `game.ruheBilder = 30`: höchstens 30 Bilder je Sekunde statt 60. Jede Eingabe (Finger, Maus mit echtem Weg, Rad, Taste) gibt für 2 s die volle Bildrate frei; die eigenen pointermove ohne Weg, die Chrome nach Bildänderungen unter einer ruhenden Maus schickt, zählen nicht. `game.grafik.ruheGrund()` sagt, warum die Ruhe gilt oder nicht. Ausgenommen: Fotomodus (Clip braucht flüssige Bilder), Aufstiegsfeier, Pause während des Überblicksflugs beim Laden (ein offenes Fenster hält den Flug ohnehin an, dann gilt die Ruhe). `game.bildGrenze` (gewählte Grafik-Stufe, Hafen schauen, Drosselung) bleibt davon getrennt; die Hauptschleife nimmt die strengere der beiden Grenzen (`wirksameGrenze` in `core/game.js`). Zahlen: `RUHE` in `render/grafik-stufen.js`.

## Warmes Gerät (Welle 1 `leistung` C1)

Die Drosselung (P103, V18) misst nach der ersten Minute alle 2 Minuten ein weiteres 5-s-Fenster (120 bis 125 s, 240 bis 245 s, ...) gegen dieselbe Grundlinie. Liegt es mehr als 20 % (und 2 ms) darüber, geht das Spiel wie bisher auf 30 Bilder. `DROSSEL.wiederholen` in `render/grafik-stufen.js`; 0 heißt nur die erste Minute.

## Antippen mit Rang (Welle 1 `code` B4)

`game.on(name, fn, { rang })`: höherer Rang hört zuerst, gleicher Rang in der Reihenfolge des Anmeldens; ohne Rang 0 wie bisher. Jedes `tap` hat `erledigt: false`.

- Wer einen Tipp für sich nimmt (ein Ding im Bild, das auf Antippen etwas tut), meldet sich mit Rang an und setzt `e.erledigt = true`.
- Zuhörer, die sonst zusätzlich etwas auslösen würden (Dinge, die nach Bildschirmabstand statt nach `pick` entscheiden), fragen `if (e.erledigt) return`.
- Zuhörer, die bei jedem Tipp etwas schließen (Tafeln, Menüs), übergehen `erledigt`.

| Rang | Wer |
|---|---|
| 10 | Hafenglocke und Möwen (`ui/hafengesten.js`) |
| 0 | alle übrigen; Kasse (`render/kasse.js`) fragt `erledigt` und setzt es beim Klimpern |

Offen für spätere Pakete: Boot wählen/kassieren in `bridge.js` (W2-02 hält die Datei) und Hafentiere (`render/hafentiere.js`, W2-07) sollten `erledigt` setzen beziehungsweise fragen.

## Einblenden (Welle 1 `code` N1)

`core/einblenden.js`: `zeige(el, { von, dauer })` und `verstecke(el, { weich })`. Drei Pixel-Stufen statt weichem Gleiten, mit "Weniger Bewegung" ohne Bewegung. Genutzt von den Meldungen "Neu im Logbuch", "Neu im Hafenwissen" und Erfolge; neue Meldungskarten nehmen es statt eigener Klassen.

## Weniger Bewegung

`game.ruhig()` liest die Einstellung "Weniger Bewegung" (Vorwahl aus dem System) und gibt `true` zurück, wenn Kamerafahrten, Wackeln und Hüpfer entfallen sollen. Für W2-14, W2-17, W2-27.

## Ton: ein Stumm-Zustand (Welle 1 `ton` A1)

`ui/gesten.js` hat keinen eigenen Stumm-Merker mehr, wenn das Ton-Modul da ist: Taste M (`ui:mute`) und das Ton-Feld schalten beide `game.audio`, und `game.gesten.sound.muted` liest von dort.

## Messung

`node /mnt/project-files/welle1/code-zustand/quellen.cjs` (iPhone 13, Stufe 3, 3 s gezählt):

| | vorher (efa38fb) | nachher |
|---|---|---|
| Bildschleifen | Hauptschleife + 5 (`hafenwissen`, `logbuch`, `input-pc`, `tagesabschluss`, `einstieg`) | nur die Hauptschleife |
| Dauer-Intervalle | 19 (plus kurze Wartezeiten) | 0 (nur stündliche Fassungs-Prüfung und kurze Wartezeiten bis `game.sim`) |
