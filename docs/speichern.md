# Spielstand und Web-App

Stand: 23.12.2026. Status: gebaut, mit Speicherplätzen und Neuem Spiel (Paket P09), seit W2-33 mit Speichertakt, Fenstersperre, schlankerem Stand und "Hafen mitnehmen".

## Warum

Safari auf iPhone und iPad löscht alles, was eine Seite im Browser gespeichert hat, wenn sie 7 Tage nicht besucht wurde. Ein Spielstand nur in `localStorage` wäre nach einer Woche Pause weg. Zwei Wege dagegen:

1. **Als App installieren** (Home-Bildschirm). Für installierte Web-Apps gilt die 7-Tage-Regel nicht. Dazu braucht das Spiel ein Manifest und einen Service Worker. Nebenbei startet es dann auch ohne Netz. Achtung: Auf iPhone und iPad hat die App vom Home-Bildschirm einen **eigenen Speicher** (WebKit Bug 181849), der Hafen aus Safari ist dort nicht. Darum sagen die Texte das ehrlich und bieten "Hafen mitnehmen" (Text in die Zwischenablage) und in der App "Hafen einfügen" an; beim ersten Start der App mit leerem Hafen fragt eine kleine Karte "Kommst du aus Safari?".
2. **Spielstand als Datei sichern** (Export und Import). Hilft auch beim Umzug auf ein anderes Gerät, bis es einen Online-Spielstand gibt.

## Dateien

| Datei | Aufgabe |
|---|---|
| `web/manifest.webmanifest` | Name, Farben, Icons, `start_url` und `scope` relativ (`./`) |
| `web/sw.js` | Service Worker: eigene Dateien zuerst aus dem Netz, ohne Netz aus dem Cache. Nach jedem Start legt er alle Dateien aus `offline-liste.json` (entsteht beim Deploy, `tools/offline-liste.mjs`) in den Cache, damit das Spiel danach ohne Netz startet; nur bei neuem Stand. Fehlt die Liste (lokaler Server ohne `tools/build-pages.sh`), sichert er alles, was die Seite geladen hat. Supabase und Ähnliches wird nicht angefasst. |
| `web/icons/` | `icon.svg` (Vorlage), PNG in 192 und 512, `icon-maskable-512.png` für Android, `apple-touch-icon.png` (180) für iOS |
| `web/js/save/storage.js` | Speichern, Laden, Sicherung des vorigen Stands, Export und Import, Versionsnummer und Umbau alter Stände |
| `web/js/save/pwa.js` | Service Worker anmelden, Update melden, Installation anbieten, Erkennung iOS und App-Modus |
| `web/js/save/index.js` | Einstieg für den Modul-Lader, `game.spielstand`, Speichertakt, Warnschild |
| `web/js/save/plaetze.js` | Speicherplätze, Papierkorb, Fenstersperre (`hafenmeister.tab`) |
| `web/js/save/verdichten.js` | Schlanker Stand: Bootsfelder, die gleich dem Startwert oder aus Typ und Modell ableitbar sind, fallen beim Speichern weg |
| `web/js/save/mitnehmen.js` | "Hafen mitnehmen" (Text `HM2:` in die Zwischenablage), Frage beim ersten App-Start, Hinweis "In einem anderen Fenster offen", Warnschild |
| `web/js/save/save-panel.js` | Fenster "Spielstände" (Sichern, Laden, Mitnehmen, Einfügen, Installieren, Speicherbelegung) und Erinnerung für Safari |
| `tests/speichern.test.mjs` | Tests für `storage.js` |

## Ein Speicherweg

Gespeichert wird nur über `web/js/save/`. `state.js` legt Spielstände an und prüft sie (`createState`, `deserialize`), speichert aber nicht selbst. Der frühere zweite Weg (`hafenmeister.save` mit Kurztext `HM1:`) ist entfernt:

- Ein Stand unter `hafenmeister.save` wird beim ersten Start einmal übernommen (als aktiver Hafen, oder als eigener Platz "Älterer Hafen", wenn schon ein anderes Spiel läuft) und danach gelöscht. Er hat keine Version und wird wie Version 1 umgebaut (Geländeform 1, Stegbild 0), genau wie ein Kurztext `HM1:`.
- Ein alter Kurztext `HM1:...` (auch in einer Datei) lässt sich weiter über "Aus Datei laden" öffnen.

## Speicherplätze

Bis zu 8 Häfen liegen nebeneinander im Browser (`web/js/save/plaetze.js`, Fenster `save-panel.js`).

| Schlüssel im localStorage | Inhalt |
|---|---|
| `hafenmeister.plaetze` | Verzeichnis: `{ format, aktiv, naechste, plaetze: [...], papierkorb: [...] }` |
| `hafenmeister.reviere` | Bester Stand an der Ostsee `{ ostsee: { stufe, ruf } }` für die Nordsee (P57 Teil 5, `save/reviere.js`); nur besser, nie schlechter |
| `hafenmeister.spielstand` | Stand des aktiven Hafens (Umschlag wie unten). `data/stegbild.js` und `render/landschaft/formen.js` lesen hier schon vor dem Start. |
| `hafenmeister.spielstand.vorher` | Sicherung vor dem letzten Speichern des aktiven Hafens |
| `hafenmeister.platz.<id>` | Stand jedes anderen Hafens und der Häfen im Papierkorb |
| `hafenmeister.bild.<id>` | Vorschaubild (kleines JPEG), wird abends, beim Wechsel und beim Verlassen erneuert |
| `hafenmeister.kaputt` | Text eines Stands, der sich nicht laden ließ: `{ zeit, name, text }`, bis der Spieler ihn als Datei sichert oder wegwirft |

Eintrag im Verzeichnis: `{ id, name, erstellt, gespielt, info: { stufe, tag, geld, region }, probeVon? }`. Der Name steht zusätzlich im Spielstand als `harborName`, damit er in einer Datei mitreist.

Abläufe:

| Aktion | Was passiert |
|---|---|
| Wechseln, Neues Spiel, Probe-Kopie, Probe verwerfen | laufenden Stand speichern, auf seinen Platz kopieren, Ziel nach `hafenmeister.spielstand` kopieren, Verzeichnis umstellen, erst dann aufräumen; die Seite lädt neu (ohne Testzusätze in der Adresse) |
| Kopieren, Umbenennen, Als Datei sichern | ohne Neuladen |
| Überschreiben | der bisherige Stand des Ziels kommt in den Papierkorb |
| Löschen | in den Papierkorb (die letzten 5), dort zurückholen oder endgültig löschen; ist der Speicher voll, wird zuerst der älteste Eintrag im Papierkorb geopfert, nie ein Hafen |
| Probe übernehmen | die Probe ersetzt ihr Original (Name und Platz des Originals), ohne Neuladen |
| Alle als Datei sichern | eine Datei mit allen Häfen (Format `hafenmeister-sammlung`); "Aus Datei laden" legt jeden als eigenen Platz an |

Schutz: Ein Tab merkt sich beim Start seinen Platz. Hat ein anderer Tab inzwischen gewechselt, speichert er nicht mehr. Zusätzlich gilt die Fenstersperre: Jeder Tab meldet sich beim Start unter `hafenmeister.tab` (`{ id, zeit }`) an, der neueste gewinnt. Ein älterer Tab speichert danach nicht mehr, zeigt ein Schild und das Fenster "In einem anderen Fenster offen" mit "Hier weiterspielen" (holt die Sperre zurück und lädt neu) oder "Schließen". Testseiten (`?stufe=1` und höher) melden sich nicht an. Ist das Verzeichnis beschädigt, werden die Plätze aus den `hafenmeister.platz.*`-Schlüsseln wiedergefunden.

Neues Spiel: Name (Vorschlag), Stegbild (Zufall oder 1 bis 12), Küste (Zufall oder eine der 10 Geländeformen), Einführung ja oder nein. „Einführung zeigen“ ist vorbelegt, solange kein normaler Hafen Tag 3 oder Stufe 2 erreicht hat; Kreativ-Häfen zählen dabei nicht (wer zuerst den Kreativmodus ausprobiert, hat das Einweisen noch nie gesehen). Spielart Hafenmeister, Kreativ oder Wochenhafen ([kreativ.md](kreativ.md), [wochenhafen.md](wochenhafen.md)): Kreativ fragt eine Startstufe 1 bis 7, gibt beide Reviere frei, lässt die Einführung weg und legt `modules.kreativ` an. Die Auswahl steht in `modules.stegbild.nr`, `modules.gelaende.nr` und `modules.einstieg` des neuen Stands. Das Landbild (Felder, Wald, Dorf) folgt aus dem `seed`. Einstellungen (zum Beispiel "Boote fahren selbst ein") gelten je Gerät und bleiben nach einem neuen Spiel erhalten.

Start: Gibt es mehrere Häfen, fragt eine kleine Karte "Weiter" (pausiert bis dahin), "Anderer Hafen" oder "Neues Spiel". Mit nur einem Hafen startet das Spiel direkt.

Gesichert wird außerdem nach jedem Kauf, jedem Bau und jedem Stufenaufstieg, beim Verlassen der Seite und abends. Dazu kommt ein Speichertakt: alle 30 Sekunden Spielzeit, höchstens alle 10 Sekunden echte Zeit und nur, wenn sich seit dem letzten Speichern etwas geändert hat (`sim:change`). Ein Absturz kostet so höchstens wenige Minuten.

Beim Laden: Boote, die gerade auf den Hafen zufahren, fahren weiter (sie kommen nicht an die Boje gesprungen); Boote an der Boje bleiben dort. Uhr, Nachthalt und Gebäudestufen werden geprüft und begrenzt, ein unlesbarer Modul-Eintrag wird leer angelegt. Hat die Prüfung Gäste umgelegt oder abreisen lassen, sagt ein kleines Band "Spielstand geprüft". Die Regeln-Module hängen sich über das Ereignis `sim:bereit` (aus `bridge.js`) ein, bevor der erste Spieltakt läuft; vorher konnten an der Nordsee Boote, die auf die Flut warten, beim Laden sofort abreisen.

Gleicher Hafen: Lädt "Aus Datei laden" oder "Hafen einfügen" einen Hafen, der schon als Platz liegt (gleicher Seed, Revier und Gelände), fragt das Fenster "Ersetzen", "Als Kopie" oder "Abbrechen".

Speicherbelegung: Das Fenster zeigt "X von rund 5 MB" und warnt ab 75 %. Ein schlanker Stand ist rund ein Drittel kleiner als vorher (Stufe 5 rund 36 statt 54 KB, Stufe 9 rund 44 statt 66 KB), damit 8 Häfen mit Sicherung und Papierkorb auch im iPhone-Speicher Platz haben.

Beschädigter Stand: Geladen wird mit derselben strengen Prüfung wie `state.js` (`deserialize`). Lässt sich der Stand nicht laden, kommt die Sicherung `hafenmeister.spielstand.vorher` dran, sonst startet ein neues Spiel. In beiden Fällen wird der beschädigte Text unter `hafenmeister.kaputt` aufgehoben (das nächste Speichern überschreibt ihn nicht) und nach dem Start erscheint ein kleines Fenster mit "Als Datei sichern" und "Später". Es liegt über allem, auch über der Einführung, und hält das Spiel an, bis es geschlossen ist. Stammt der Stand aus einer neueren Version des Spiels (Version höher als `SAVE_VERSION`), sagt das Fenster das, und dieser Tab speichert bis zum Neuladen nichts, damit der neuere Stand erhalten bleibt. Im Fenster "Spielstände" bleibt er oben stehen, bis er gesichert und weggeworfen ist. Ist der Speicher voll, weicht diese Kopie als Letztes nach Papierkorb und Vorschaubildern.

Ohne Speicher (privates Fenster, gesperrt): Lässt der Browser nichts speichern, sagt ein Fenster (wie oben, Spiel angehalten), dass beim Schließen der Hafen weg ist, mit "Als Datei sichern". Das Fenster "Spielstände" zeigt dann statt "Alles wird automatisch gespeichert" denselben Hinweis.

Speicher voll: eigener Text ("Der Speicher im Browser ist voll", mit "Spielstände öffnen" zum Aufräumen und "Als Datei sichern"). Vorher opfert das Speichern die Sicherung `hafenmeister.spielstand.vorher`, damit der aktuelle Stand noch passt. Solange Speichern scheitert, steht oben ein kleines Schild; Antippen öffnet die Spielstände. `storage.speicherFehler()` gibt `'voll'`, `'gesperrt'`, `'kein-speicher'` oder `null`.

Prüfung beim Laden: `sim.repairBerths` legt Gäste um, die in einer Box liegen, die es in der aktuellen Stufe nicht gibt oder die zu flach, zu kurz oder zu schmal ist (alte Stände). Ohne freie passende Box reisen sie ohne Rechnung ab.

## Was andere Threads am Spielstandformat beachten müssen

1. Neues Feld in `game.state` oder in `state.modules.<name>`: Startwert in `createState` (oder das Modul setzt ihn beim Laden), alte Stände ohne Feld müssen weiter laden.
2. Ändert sich die Bedeutung eines Felds: `SAVE_VERSION` in `web/js/save/storage.js` erhöhen und in `MIGRATIONS` den Umbau eintragen, mit Test in `tests/speicherplaetze.test.mjs`. In Welle 2 erhöht nur das Paket W2-33 diese Version; andere Pakete legen neue Felder so an, dass ein fehlendes Feld beim Laden leer angelegt wird (Regel 1), oder sprechen sich mit W2-33 ab. `STAND_VERSION` in `web/js/state.js` (bis W2-01 ebenfalls `SAVE_VERSION` genannt) ist die Kernversion von `deserialize` und bleibt 1.
3. Nichts im Spielstand, was sich nicht mit `JSON.stringify` speichern lässt; keine Zufallsquelle außerhalb von `seed`/`rng`.
4. Die Schlüssel `hafenmeister.spielstand` und `hafenmeister.plaetze` nicht umbenennen. Wer vor dem Start etwas aus dem Stand braucht (wie Stegbild und Geländeform), liest `hafenmeister.spielstand` und bekommt dort den aktiven Hafen.
5. Zustand je Gerät (Einstellungen) gehört nicht in den Spielstand, Zustand je Hafen schon.

## Versionen

| Version | Änderung |
|---|---|
| 1 | erster Stand |
| 2 | `modules.gelaende.nr` (Geländeform, alt: 1) und `modules.stegbild.nr` (Stegbild, alt: 0) stehen immer im Stand |
| 3 | `modules.logbuch` (Logbuch und Chronik, P21): altes Logbuch bleibt ohne Tag, die letzten Tage aus `stats.verlauf` kommen in die Chronik ([logbuch.md](logbuch.md)) |
| 4 | `flagge` (eigene Hafenflagge, P44): ältere Häfen bekommen die Flagge zu ihrem Seed ([hafenflagge.md](hafenflagge.md)) |
| 5 | Schlanker Stand (W2-33): Boote in `boats` und `upcoming` tragen `_v: 1` und nur Felder, die vom Startwert abweichen (`_f` nennt Felder, die im Original fehlten). Beim Laden füllt `verdichten.js` sie wieder auf, alte Stände v2 bis v4 laden unverändert. Version 6 ist für den Hafenverbund (P73) vorgesehen. |

## Einbindung (für das Grundgerüst)

`web/js/save/index.js` ist ein Modul für den Modul-Lader. In `web/js/main.js` kommt in die Liste `MODULES` eine Zeile:

```js
  './save/index.js',
```

Das reicht. `init(game)` meldet den Service Worker an, ergänzt fehlende Manifest- und Icon-Links im `<head>` und hängt `game.spielstand` an:

| Aufruf | Ergebnis |
|---|---|
| `game.spielstand.speichern(zustand)` | speichert, ohne Argument `game.state`; `true` oder `false` |
| `game.spielstand.laden()` | `{ game, savedAt, ausSicherung }` oder `null` |
| `game.spielstand.vorhanden()` | `true`, wenn ein Stand im Browser liegt |
| `game.spielstand.oeffnen()` | Fenster "Spielstände" (Menüknopf, Taste L) |
| `game.spielstand.neuesSpiel()` | Fenster direkt bei "Neues Spiel" |
| `game.spielstand.probeKopie()` | Probe-Kopie anlegen und dorthin wechseln (zum Beispiel vor einem teuren Ausbau) |
| `game.spielstand.platz()` | `{ id, name, probeVon? }` des laufenden Hafens |
| `game.spielstand.plaetze()` | Verzeichnis aller Plätze |

Ein Ereignis `spielstand-geladen` gibt es nicht mehr (seit W2-01 auch keine Zuhörer): ein geladener Hafen kommt als eigener Platz, ein Wechsel lädt die Seite neu. Entscheidung und Folgen für Module: [grundgeruest.md](grundgeruest.md#laden-startet-die-seite-neu).

Automatisch gespeichert wird `game.state` im Speichertakt, nach Käufen und Aufstiegen, abends und wenn die Seite verlassen oder das Handy gesperrt wird. Gespeichert wird immer über `game.spielstand` (gerufen von `bridge.js` und `save/index.js`), `state.js` speichert nicht selbst.

Empfohlen in `web/index.html` im `<head>`, damit iOS die Angaben schon beim ersten Laden sieht (sonst ergänzt `index.js` sie):

```html
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<meta name="apple-mobile-web-app-title" content="Hafenmeister">
```

## Regeln für den Spielzustand

- `saveGame(state)` erwartet ein einfaches Objekt, das sich mit `JSON.stringify` speichern lässt (keine Klassen, keine `Map`, keine Verweise auf Three.js).
- Ändert sich das Format von `state.js` so, dass alte Stände nicht mehr passen, `SAVE_VERSION` in `storage.js` erhöhen und in `MIGRATIONS` eintragen, wie ein alter Stand umgebaut wird. Dann gehen weder gespeicherte noch exportierte Stände verloren.
- Stände aus einer neueren Spielversion werden abgelehnt (`SaveError` mit `code: 'zu-neu'`), statt sie falsch zu lesen.

## Format der Datei

```json
{
  "format": "hafenmeister-spielstand",
  "version": 2,
  "gespeichert": "2026-11-11T20:00:00.000Z",
  "spiel": { }
}
```

Hafen als Text (zum Mitnehmen zwischen Safari und App oder per Nachricht): `HM2:g` plus Base64 des gzip-gepackten Umschlags, ohne `CompressionStream` `HM2:j` plus Base64 des JSON. "Hafen einfügen" nimmt diesen Text, eine ganze Datei als Text oder einen alten `HM1:`-Text.

Dateiname: `hafenmeister-<hafenname>-JJJJ-MM-TT.json`, alle Häfen zusammen `hafenmeister-alle-haefen-JJJJ-MM-TT.json`. Auf Handy und Tablet öffnet "Sichern" das Teilen-Menü (In Dateien sichern, per Nachricht schicken), am PC wird die Datei heruntergeladen.

## Service Worker und Updates

- Bei jeder Änderung an `web/sw.js` die Zeile `const VERSION = 'v1';` hochzählen. Für Spielcode ist das nicht nötig: Eigene Dateien kommen immer zuerst frisch aus dem Netz.
- Beim ersten Besuch wird der Service Worker sofort aktiv. Spätere Versionen warten, bis das Spiel `apply()` aufruft, damit kein laufendes Spiel mitten im Abend neu lädt.
- Neue Bibliotheken nicht vom CDN laden, sondern nach `web/vendor/` legen (wie Three.js, siehe `tools/three-holen.sh`). Dateien in `css/`, `fonts/`, `icons/`, `js/` und `vendor/` landen automatisch im Offline-Vorrat; was woanders liegt, in `tools/offline-liste.mjs` ergänzen.

## Testen

Tests für das Speichermodul (Node 22 oder neuer, im Repo-Ordner):

```bash
node --test tests/speichern.test.mjs tests/speicherplaetze.test.mjs tests/spielstand-sicher.test.mjs
```

Im Browser unter dem Unterpfad wie auf GitHub Pages (Anleitung in `docs/veroeffentlichen.md`, sobald der Pages-Branch gemergt ist):

```bash
rm -rf /tmp/pages-test && mkdir -p /tmp/pages-test && cp -R web /tmp/pages-test/hafenmeister
python3 -m http.server 8000 --directory /tmp/pages-test
```

Dann `http://localhost:8000/hafenmeister/` öffnen. In den Entwicklertools unter **Application** zeigen **Manifest** und **Service workers**, ob alles erkannt wird. Ein Service Worker läuft nur über `https://` oder `localhost`, nicht über eine IP-Adresse im WLAN. Auf dem Handy lässt sich die Installation darum erst auf GitHub Pages testen.
