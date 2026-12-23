# Große Ankünfte (P47, F31)

Stand: 23.12.2026 (W2-12 Mitfahren). Status: gebaut. Code: `web/js/features/grosse-ankunft.js`, Tests `tests/grosse-ankunft.test.mjs`
und `tests/specs/grosse-ankunft.spec.mjs`.

Wenn ein großes Schiff einläuft, wird das ein kleines Ereignis: Das Schiff tutet, eine kurze Meldung sagt, wer
kommt, und die Kamera fährt kurz hin und wieder zurück. Mit "Mitfahren" in der Meldung bleibt sie beim Schiff, bis
es festgemacht hat. Die Kamera stört dabei nie: Von selbst fährt sie nur, wenn der Spieler gerade nichts tut, und
jede Berührung beendet die Fahrt.

## Welche Schiffe

| Schiff | Woher | Horn |
|---|---|---|
| Kreuzfahrtschiff | Kreuzfahrtterminal (Besuch, `render/services-besuch.js`) | XXL, ein langer Ton |
| Flottenbesuch (Korvette, Minenjagdboot) | Marineanleger | XXL, zwei kurze |
| Windjammer (drei Traditionssegler) | Museumshafen | XL, zwei kurze |
| Weltumsegler, Museumsdampfer, Forschungskutter, Königsyacht | Seltene Besucher (P40, `boat.besucher`) | M bis XL je Schiff |

Ein Besuch mit mehreren Schiffen (Flotte, Windjammer) zählt als eine Ankunft: Das erste Schiff führt.
Nicht dabei: das tägliche Ausflugsschiff (kommt jeden Tag, wäre bald lästig) und Gastboote der Größe XL (zu häufig
in Stufe 5 und 6). Entschieden in diesem Paket, weil Jorven nicht gefragt werden soll.

## Wann

- Dienste-Besuche: sobald das Schiff in den Spielbereich (`game.gelaende.spielRect()`) einläuft. Im Seehafen sind
  das beim Kreuzfahrtschiff rund 20 Sekunden bei normalem Tempo, bevor es fest ist. Beim Vorspulen (3x, 8x) schon,
  sobald es draußen losfährt (`vorlaufMeter`): Das ganze Einlaufen dauert 0,12 Tag, bei 8x also rund 4 s, sonst läge
  die Flotte schon, wenn die Kamera ankommt.
- Seltene Besucher: Gastboote reisen lange über See an. Angesagt wird an der Einfahrt ins Revier (`boat:im-revier`)
  oder sobald es im Bild ist, aber erst nach seiner Funk-Anmeldung (`features/besucher.js`, Meldung "meldet sich
  an"): Steht sie noch aus oder gerade im Meldeplatz, wartet "läuft ein" (höchstens 45 s, `FUNK_WARTEN_S`).
- Text: "Die Königsyacht „Nordstern“ läuft ein". Der Satz nennt den per Funk frei gehaltenen Platz, als
  "Ehrenplatz K02" (Stegkopf, Kai) oder "Box C12"; er wird erst bei der Ansage gebildet, weil der Platz oft erst nach
  der Antwort auf den Funk feststeht. Ohne Platz steht der Satz des Besuchers ("Die königliche Familie ...").
- Liegt das Schiff schon, wenn die Meldung steht (8x), heißt sie "... hat festgemacht" (Großsegler: "liegen vor
  der Pier").
- Nach dem Laden: Ein Schiff, das schon fast am Platz ist, tutet nicht mehr. Jede Ankunft tutet je Tag einmal.

## Kamerafahrt

- Weich hin (1,8 s), 5 s mitfahren, weich zurück (1,6 s) an die alte Stelle und den alten Zoom. Drehung und
  Neigung bleiben. Die Breite zeigt das Schiff mit Wasser drumherum (dreifache Länge, mindestens 110 m; Windjammer 220 m, damit mehr als ein Segler im Bild ist).
  Am Handy quer (Bildhöhe unter 500 px) weiter weg, damit das Schiff ganz in die flache freie Fläche passt.
- Freie Fläche: Das Schiff steht in der Bildmitte, wenn dort genug Platz ist; sonst an der nächsten Stelle mit
  Abstand zur Ankunft-Meldung, den Leisten, der Zeitsteuerung und dem Bildrand (`freieStelle`, gemessen alle 0,3 s
  an denselben Rechtecken wie das gewählte Boot in `ui/input-touch.js`). Am Handy quer liegt die Meldung oben über
  der Mitte, das Schiff kommt darunter.
- Rückfahrt: Läge das Schiff an seinem Liegeplatz in der alten Ansicht unter einer Leiste oder am Rand (Handy
  hochkant: Kreuzfahrtschiff an P01 oben unter der Statusleiste), rückt die alte Ansicht so wenig wie nötig. Die
  Ankunft-Meldung zählt dabei nicht, sie geht gleich. Liegt das Schiff weit außerhalb der alten Ansicht, bleibt sie.
- Von selbst nur, wenn: Einstellung "Mit Kamera", Seite sichtbar, nicht angehalten, kein Finger auf dem
  Bildschirm, 4 s keine Eingabe, nicht im Bauen, keine Karte offen, nicht im Fotomodus (außer "Hafen schauen"),
  kein Schritt des Einstiegs, kein Boot gewählt, keine andere Kamerafahrt, höchstens eine je Minute und keine
  wichtige Meldung (Vorrang ab 60, z. B. Notruf, Tagesabschluss, Feier). Sonst steht nur die Meldung mit "Ansehen".
- Jede Berührung, jedes Mausrad und jede Taste beenden die Fahrt sofort; die Kamera bleibt dann, wo sie ist. Ebenso
  jede Kamerabewegung, die ein anderes Modul als Eingriff meldet (`rig.eingriffSeit`, W2-14). Berührungen in der
  Meldung selbst zählen nicht.
- "Zurück" in der Meldung bringt die Kamera an die alte Stelle, auch nach "Mitfahren".
- "Weniger Bewegung" (`game.ruhig()`): keine Fahrt von selbst, wie "Nur Horn" (Grund `ruhig`). Der Knopf heißt dann
  "Zeigen" und springt einmal zum Schiff (in die freie Fläche), ohne Fahrt und ohne Folgen.

## Mitfahren (W2-12)

- Knopf "Mitfahren" in der Meldung (auch während der kurzen Fahrt von selbst, dann neben "Zurück"; ein Tipp auf den
  Titel tut dasselbe). Die Kamera fährt hin und folgt dem Schiff, bis es fest ist (`amPlatz()` bzw. an Boje oder Box
  fest), und noch 3 s (`MITFAHREN_NACH_S`). Dann bleibt sie beim Schiff stehen, ohne Rückfahrt.
- Spätestens nach 240 s laufender Zeit endet das Mitfahren (`MITFAHREN_MAX_S`); die Königsyacht braucht bei 1x
  rund einen halben Tag (gut 2 min) bis zum Platz.
- Jede Eingabe bricht ab wie bei der kurzen Fahrt; auch Bauen, eine Karte, ein gewähltes Boot.
- Liegt das Schiff schon, heißt der Knopf "Ansehen" (kurz hin, Kamera bleibt dort).
- "Hafen schauen": Der Rundflug ruht während der Fahrt und läuft danach weiter (`features/hafen-schauen.js`).
- Das Tempo ändert sich nie von selbst.

## Meldung

`#hm-ankunft` im Meldeplatz, Vorrang `ankunft` 53 (unter Ankündigungen 55, über dem Einstieg 50), während der
Kamerafahrt 59. Steht 9 s sichtbare Zeit; während der Kamerafahrt (auch beim Mitfahren) läuft die Zeit nicht. Wartet sie hinter einer anderen Meldung, bis das
Schiff längst liegt, entfällt sie.

## Einstellung

Einstellungen, "Große Ankünfte": Mit Kamera (Standard), Nur Horn, Aus. Gilt je Gerät
(`game.einstellungen.wert('ankuenfte')`). Mit "Aus" gibt es weder Horn noch Kamerafahrt, die Meldung bleibt.
Mitfahren geht bei allen drei Wahlen auf Wunsch. "Weniger Bewegung" wirkt wie "Nur Horn" (siehe oben); die
Einstellungs-Tafel (`ui/einstellungen.js`, nicht in diesem Paket) sagt das noch nicht.

## Schnittstellen

- `render/services-besuch.js` sendet `'besuch:einlaufen' { id, art, modell, laenge, gruppe, amPlatz() }`, wenn ein
  Besuchsschiff draußen mit dem Einlaufen beginnt.
- `game.ankunft = { laeuft, modus, ansehen(key?), mitfahren(key?), zurueck(), aktuelle(), meldung(), lage(),
  rueckZiel, letzterGrund, probe(art) }`. `modus`: `'kurz'`, `'mit'`, `'zurueck'` oder `null`.
- Ereignisse: `'ankunft:angesagt' { key, titel, kamera }`, `'ankunft:kamera' { key, an, auto, modus }` (`modus`
  `'zeigen'` bei Weniger Bewegung: an und gleich wieder aus). P43
  (Fotoaufträge) kann darauf aufbauen, z. B. "Fotografiere das einlaufende Kreuzfahrtschiff".
- Horn über `game.emit('horn', { groesse, stoesse, kurz, pan })` (Audio-Modul, links/rechts nach Lage im Bild).

## Ausprobieren

- `?stufe=6&services=alle&ankunft=kreuzfahrt` (auch `flottenbesuch`, `windjammer`): Besuch heute, Ankunft nach
  rund 20 s.
- `?stufe=5&besucher=koenigsyacht`: Königsyacht kommt heute.
- Tempo in der Konsole: `hafenmeister.speed = 8`. Mitfahren per Konsole: `hafenmeister.ankunft.mitfahren()`.

## Kollisionen mit anderen Teilen

- Andere Kamerafahrten (Meldungen mit "Zeigen", Einstieg, Besucher-Foto): Läuft schon eine (`camera._fly`), fährt
  die Ankunft nicht von selbst. Startet eine andere während der Fahrt, gewinnt die zuletzt gesetzte; die Ankunft
  kehrt danach nicht mehr zurück, wenn eine Eingabe dazwischen war.
- P40 Besucher: eigene Meldung am Morgen (Funk) und am Ehrenplatz; diese Ankunft-Meldung kommt dazwischen beim
  Einlaufen. Beide im Meldeplatz, nie gleichzeitig.
- P43 Fotoaufträge: soll die Ereignisse oben nutzen und keine zweite Kamerafahrt bauen.
- P46 Ruhiger Abend: Horn kommt über das Audio-Modul und folgt dessen Lautstärke und Stummschaltung.
- Kamera-Test `kamera.spec.mjs` lädt Stufe 1 ohne Besuche, dort fährt nichts.
