# Kamera

Die Kamera umkreist einen Blickpunkt auf dem Wasser und lässt sich frei drehen, neigen und zoomen,
wie in üblichen Aufbauspielen am Handy und PC. Code: `web/js/core/camera.js` (Rig),
`web/js/core/input.js` (Finger und linke Maustaste), `web/js/ui/input-pc.js` (rechte Maustaste, Rad,
Tasten), `web/js/ui/kamera.js` (Kompass).

## Bedienung

| | Handy und Tablet | PC |
|---|---|---|
| Verschieben | ein Finger ziehen, mit Schwung loslassen | linke Maustaste ziehen, `W` `A` `S` `D`, Pfeiltasten |
| Zoomen | zwei Finger spreizen | Mausrad, `+` `-` |
| Drehen | zwei Finger drehen (ab etwa 10 Grad) | rechte oder mittlere Maustaste nach links/rechts ziehen, Umschalt + Rad, `Q` `E` (45 Grad) |
| Neigen | zwei Finger nebeneinander gemeinsam hoch (flacher) oder runter (steiler) | rechte oder mittlere Maustaste nach oben/unten ziehen, Alt + Rad, `R` `V`, `Bild auf` `Bild ab` |
| Zurück | Kompass antippen (Norden oben, 50 Grad), Übersicht | Kompass, Übersicht, `0` |

Bei zwei Fingern entscheiden die ersten 14 Pixel, ob geneigt oder gezoomt/gedreht wird, damit
sich beides nicht vermischt. Schleppleine und Münzstrich fängt `ui/gesten.js` vorher ab, sie
starten nur auf einem wartenden Boot oder einer Münze.

## Grenzen

- Neigung von 86 Grad (fast senkrecht) bis knapp über das Wasser. Je weiter herausgezoomt, desto
  steiler muss der Blick sein: ganz nah 9 Grad, ganz fern 32 Grad. So bleibt der Rand der
  Landschaft außer Sicht, und weit hinten stehen nicht tausende Bäume im Bild.
- Die Sichtlinie zur Kamera bleibt über dem Gelände (`rig.boden` aus `game.landschaft.hoeheBei`),
  sonst wird sie steiler.
- Bauten (W2-14): Nah (Kamera näher als 160 m) zählen auch Häuser, Mühle, Dienste und Hafensignal.
  Die Kamera steht nie in einem Bau und schaut nicht durch eine Wand: liegt ein Bau auf der kameraseitigen
  Hälfte der Sichtlinie, wird der Blick steiler; ein Haus am Blickpunkt selbst darf man von der Seite
  ansehen. Gelesen werden die Gruppen `gebaeude`, `services`, `services-besuche`, `services-wirkung`,
  `hafensignal`, `hafenglocke`, `stufe0` je Netz (höher als 2,5 m, Grundriss unter 60 m) und die
  gebackenen Dorfhäuser der Landschaft (`dorf-waende`, `dorf-daecher`, `dorf-spitzen` mit
  `userData.liste`) plus `muehle-fluegel`, alle 1,5 s neu (rund 1 ms). Neue Bau-Gruppen in
  `BAU_GRUPPEN` eintragen.
- Dunst zum Horizont (`scene.fog` in `core/game.js`, Farbe folgt dem Himmel): erst weit hinter dem
  Blickpunkt, von oben nicht zu sehen. Das Wasser rechnet ihn im Shader mit.
- Der Blickpunkt bleibt im Spielbereich (`rig.bounds`, `WORLD` in `js/main.js`). `weltAnForm` setzt
  ihn aus `game.gelaende.spielRect()`: Hafen, Einfahrt, Leuchttürme und nahe Inseln.
- Weiteste Zoomstufe `rig.maxWidth` = Breite von `spielRect()`, 800 bis 1000 m. Ganz herausgezoomt
  ist der Küstentyp zu erkennen; die Bildzeit am Handy ist dabei wie bei 420 m.
- `rig.rand` = `game.gelaende.aussenRect()`: Der Blickpunkt hält seitlich mindestens 0,55
  Ausschnittbreiten Abstand zum Rand der Landschaft, so kommt deren Kante nie ins Bild.

## Startansicht

Die Startansicht (`rig.reset()`, Rechteck aus `startRect` in `main.js`, W2-13) zeigt den Hafen groß
und mittig im freien Bereich:

- **Kern** sind die Liegeplätze, die wirklich stehen (`game.stege.gebaut()`, mit dem Stegbild des
  Spiels). Solange die Stege einer neuen Stufe noch nicht gebaut sind, die Plätze der Stufe aus
  `harbor.js`; sobald `'stege'` die neue Stufe meldet, passt die Kamera noch einmal ein (nur wenn der
  Spieler sie seither nicht bewegt hat). Ausreißer am Rand (Gruppen hinter mehr als 40 m Lücke mit
  zusammen höchstens 15 % der Plätze) bleiben draußen.
- **Hochformat:** zusätzlich ohne die äußersten 10 % je Richtung; ab 200 m Hafenbreite das schmalste
  Stück mit drei Vierteln der Plätze. Kam mit der Stufe ein neuer Steg (Stufe 7: Steg E), das
  schmalste Stück mit ihm und mindestens der Hälfte der Plätze. **Handy quer:** nur von Nord nach Süd
  ohne die äußersten 10 %.
- **Extras** (Wartebojen, sichtbare Bauplätze, Landmarken der Geländeform) kommen nacheinander dazu,
  die nächsten zuerst, solange die Ansicht höchstens 1,5-mal so breit wird wie für den Kern
  (mindestens 60 m). Wartebojen am PC und auf dem Tablet quer bis zum 2,5-Fachen (Stufe 3 Nehrung:
  Bojen am Seegatt); am Handy zeigen die Randzeiger auf Boote außerhalb.
- **Ufer** (`game.gelaende.startRect`): Stufe 1 zeigt Küste zur Seite bis zur 3,2-fachen Breite
  (Handy 2,2-fach), Stufe 2 1,6-fach, ab Stufe 3 nur ein Fünftel der Hafenbreite je Seite. Küste 10
  (Inselhafen) zeigt in Stufe 1 und 2 das Wasser hinter dem Ort, soweit es in die Grenze passt.
- **Stufe 0** (`game.anfang.aktiv()`): Poller, Bollerwagen, Ruderboote und Stegende eng
  (`game.anfang.lage()`), am Handy hochkant rund 18 m breit. Die Kamerafahrt zur Begrüßung macht
  `features/anfang.js` selbst.
- **Freier Bereich:** oben und unten die Leisten (`hudInsets` in `core/game.js`), im Hochformat
  zählt die Zielzeile unter der Statuszeile (`#hm-seite`) zur oberen Leiste. Die linke
  Schilderspalte (`#hm-seite`, `#hm-zeit`) zählt im Querformat nur, wenn sie zusammen mindestens 40 %
  der freien Höhe deckt (Handy quer ja, PC und Tablet quer nein: dort nahm das Zielbrett vorher 324 px
  Breite weg).
- **Tiefe:** Übrige Tiefe kommt je zur Hälfte nach Norden und Süden (Hafen mittig, nicht mehr am
  unteren Rand unter Meldung und Zeitleiste), am Handy quer zu 88 % nach Norden.

Messen je Gerät, Stufe und Küste: `node tools/startansicht/messen.cjs <ordner> [geräte] [stufen]
[küsten] [--boot] [--bilder]` (Server wie bei `tools/verdeckung/`). Tests:
`startansicht.spec.mjs` und `kamera.spec.mjs` "Handy quer: Startansicht zeigt den Hafen gross und mittig".

Gemessen 23.12.2026, Küste 1, Seed 7, Breite der Startansicht in Metern (vorher auf main `a298ad7`):

| Gerät | Stufe 2 | Stufe 3 | Stufe 5 | Stufe 7 | Stufe 9 |
|---|---|---|---|---|---|
| iPhone 13 hochkant | 328 → 158 | 393 → 195 | 519 → 258 | 619 → 357 | 619 → 302 |
| iPhone 13 quer | 347 → 172 | 411 → 210 | 518 → 337 | 801 → 530 | 801 → 564 |
| iPad mini hochkant | 331 → 159 | 396 → 197 | 524 → 260 | 624 → 360 | 624 → 305 |
| iPad quer | 456 → 216 | 546 → 380 | 722 → 468 | 861 → 540 | 861 → 574 |
| PC 1440 × 900 | 406 → 216 | 487 → 380 | 643 → 468 | 767 → 540 | 767 → 574 |

Die Mitte des Hafens liegt im Hochformat jetzt bei 44 bis 55 % der Höhe (vorher 57 bis 62 %).

## Gewähltes Boot

Wird ein Boot gewählt (`'sim:select'`, `ui/input-touch.js`), prüft die Kamera nach dem Erscheinen der
Bootskarte, ob es frei liegt. Handy und Tablet hochkant schieben wie bisher um die halbe Kartenhöhe
nach oben, damit die Stege über der Karte frei sind. Danach gilt auf allen Geräten: Liegt das Boot
unter Bootskarte, Statuszeile, Zielbrett, Zeitleiste, Menü, Meldung oder außerhalb des Bildes, gleitet
die Ansicht (`flyTo`) zur nächsten Stelle mit mindestens 70 px Abstand zu allem (auf kleinen Bildern
60 % des größten Abstands). Beim Abwählen gleitet sie zurück, wenn der Spieler die Kamera seither
nicht bewegt hat. Während einer Schleppleine bleibt die Ansicht stehen.

Gemessen (`messen.cjs --boot`, 11 Geräte, Stufe 1 bis 9): Boot frei vorher 67 von 99, jetzt 99 von 99.

## Gesten und Kamerafahrten (W2-14)

- **Doppeltipp/Doppelklick** zoomt in 220 ms genau doppelt so nah zum Finger (`smoothZoom` in
  `ui/input-touch.js`). Die Zeit kommt aus `performance.now()` im Schritt, nicht aus dem
  rAF-Zeitstempel (der liegt vor dem Start, früher pumpte der Zoom erst ganz heraus).
- **Drehen mit zwei Fingern** schwingt nur bei einem echten Schubser nach (über 6 rad/s, also eine
  Vierteldrehung in unter 0,25 s), dann höchstens rund 8 Grad. Gezieltes Drehen bleibt genau dort
  stehen, wo man loslässt. Das Tempo misst `release()` über die letzten 100 ms, nicht je Ereignis.
  Neigen behält seinen Schwung.
- **Eingriff:** Jede Kamerabewegung des Spielers (Schieben, Drehen, Neigen, Zoomen zum Finger oder
  Mauszeiger, Tasten) ruft `rig.eingriff()` und beendet eine laufende `flyTo`-Fahrt. Kamerafahrten
  der Module enden bei jeder Eingabe, auch auf der Rückfahrt (Große Ankunft, Nah beim Anlegen); die
  Kamera bleibt dann, wo der Spieler sie hingezogen hat. Nur der Knopf "Zurück" in der Meldung
  startet eine Rückfahrt.
- **Weniger Bewegung** (`game.ruhig()`): `flyTo`, `fahreZu` und `ausrichten` springen sofort ans Ziel,
  Drehen und Neigen laufen ohne Schwung aus. Stegschilder, Randzeiger und "Hinsehen" springen damit.
- **Nah beim Anlegen** bleibt bis 1,6 s nach dem Festmachen; die Höchstdauer (10 s) zählt erst ab dem
  Kontakt mit dem Steg, vorher nur eine Sicherung nach 30 s (`nahZurueck` in `render/anlegen-gefuehl.js`).
- **Rundflug im Fotomodus** (und "Hafen schauen") kreist langsam um die Mitte der gebauten Plätze
  (eine Runde in 150 s, 40 Grad Neigung, Zoom-Welle ±8 %), so dass der ganze Hafen in jeder Drehung im
  Bild ist; bei "Hafen schauen" nachts 25 % näher an Stegen und Lichterketten. An- und Auslaufen in
  1,5 s. Beim Verlassen des Fotomodus fährt die Kamera zur Ansicht vor dem Rundflug zurück, wenn der
  Spieler sie seitdem nicht selbst bewegt hat.

Prüfung: `node --test tests/kamera-gesten.test.mjs`.

## Schnittstelle für Module

```js
const rig = game.camera;
rig.camera            // aktive Three.js-Kamera (Perspektive, in der Pixel-Fassung orthografisch)
rig.yaw, rig.pitch    // Bogenmaß; rig.yawGrad, rig.pitchGrad in Grad
rig.viewWidth         // sichtbare Breite in Metern am Blickpunkt (Zoom); rig.distance Abstand der Kamera
rig.rotateFree(rad)   // sofort drehen;  rig.rotateBy(rad) weich
rig.tiltFree(rad)     // sofort neigen (positiv = steiler); rig.tiltBy(rad), rig.setPitch(grad) weich
rig.release()         // Ziehen beendet: Drehen und Neigen laufen mit Schwung aus
rig.fling(vx, vy)     // Verschieben mit Schwung (Pixel pro Sekunde); rig.stop() hält an
rig.ausrichten()      // weich zu Norden oben und 50 Grad, Ort und Zoom bleiben
rig.reset()           // Startansicht der Stufe
rig.handyQuer         // Handy im Querformat (breiter als hoch, unter 500 px hoch)
rig.setProjektion('ortho' | 'perspektive')
rig.screenToWorld(x, y)   // Punkt auf dem Wasser, null über dem Horizont
rig.flyTo(x, z, breite?)  // weich hinfahren (bei Weniger Bewegung sofort)
rig.fahreZu({ x, z, w, yaw, pitch })   // weich zu einer ganzen Ansicht; rig.ansicht() liefert die aktuelle
rig.blick({ x, z, w, yaw, pitch })     // sofort setzen, zählt nicht als Eingriff (Rundflug)
rig.eingriff()        // Spieler bewegt die Kamera (rufen panBy, zoomAt zum Punkt, rotate*, tilt* selbst)
rig.eingriffSeit(t)   // hat der Spieler seit performance.now() t die Kamera bewegt? (Fahrten enden dann)
rig.stopFahrt()       // laufende flyTo-Fahrt anhalten
```

Eine Kamerafahrt, die jedes Bild `flyTo` aufruft, fragt `rig.eingriffSeit(start)` und endet dann,
statt den Spieler zurückzuziehen.

`rig.snapRotation()` gibt es noch, heißt jetzt aber nur "loslassen" (kein Einrasten mehr).
Wer `rig._apply` überschreibt, bricht die Neigung: Neigung immer über `rig.pitch` oder `rig.setPitch`.
