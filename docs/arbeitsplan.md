# Arbeitsplan

Stand: 23.12.2026, 01:30 UTC: Welle 2 der Großschleife geschnitten (Abschnitt W, ganze Aufträge in [welle2-pakete.md](welle2-pakete.md)). Davor 14.12.2026, 16:30 UTC, abgeglichen mit `main` bei `12262c3` (PR 532); Spielidee vom 14.12.2026 übernommen (Abschnitte 1, 3, 4, 5E, 5G). Davor 29.11.2026 bei `1fcd091` (PR 502). Gepflegt vom Thread "Nächste Schritte laufend planen"; nach jedem größeren Merge nachgeführt.

**Wozu diese Datei:** [roadmap.md](roadmap.md) sagt, *was* insgesamt noch fehlt (Pakete P01 bis P107). Dieser Arbeitsplan sagt, *was jetzt gerade* läuft, welche Fehler zuerst weg müssen und welche Pakete als Nächstes starten. [plan.md](plan.md) bleibt der gültige Plan für Vision und Regeln; [spielidee.md](spielidee.md) (14.12.2026, von Jorven freigegeben) begründet die Leitregeln und die Reihenfolge ab Abschnitt 3.

**Regeln (Jorven):**

- Fertig heißt spielbar ([abnahme.md](abnahme.md)): Handy und PC, im laufenden Spiel geprüft, mit Randfällen.
- Erst Grundprobleme fixen, dann aufbauen. Neue Features werden mit den alten zusammen geprüft.
- Nichts wartet auf Jorvens Entscheidungen: Threads entscheiden selbst und schreiben die Entscheidung in ihren PR.
- Ein Paket je Thread, ein Branch je Thread, bis zu 20 Threads gleichzeitig. Threads mergen selbst, wenn `bash tests/pruefen.sh --schnell` mit "Alles grün." endet und der PR-Check grün ist.

---

## W. Großschleife: Welle 2 baut (ab 23.12.2026)

Jorven, 22.12.2026: Welle 1 prüft mit 40 Threads, Welle 2 baut mit 40 Threads, Welle 3 testet mit 40 Threads, dann Welle 2 und 3 im Wechsel. Welle 1 ist fertig (36 Berichte unter `/mnt/project-files/welle1/`, Stand `efa38fb`; Abschnitt 4 der Zeitraffer-Serie folgt noch). Daraus sind 40 Bau-Pakete W2-01 bis W2-40 geschnitten: Prio A zuerst, Doppelfunde zusammengefasst, jedes Paket hält eigene Dateien. Ganze Aufträge, Dateilisten und Fund-Nummern: [welle2-pakete.md](welle2-pakete.md). In [roadmap.md](roadmap.md) stehen die Pakete als Welle 9 mit den Nummern P108 bis P147 (P108 = W2-01, P147 = W2-40), damit die Roadmap-Seite Status und Bilder zeigen kann.

**Reihenfolge:**

1. **Phase 0:** W2-01 allein (Andockstellen, `economy.js` in `data/zahlen/`, `ui/bauen.js` und `css/oberflaeche.css` geteilt). Kein anderer Bau-Thread startet vorher.
2. **Phase 1, nach W2-01, parallel (7):** W2-02, W2-03, W2-04, W2-05, W2-06, W2-07, W2-35.
3. **Phase 2, sobald W2-02 und W2-03 gemergt sind:** alle übrigen, jedes Paket startet, wenn seine Spalte "Startet nach" erfüllt ist. Sofort frei (14): W2-08 (wenn W2-05 fertig), W2-09 (wenn W2-04 fertig), W2-10, W2-13, W2-15, W2-17, W2-19, W2-21, W2-22, W2-24, W2-25, W2-30, W2-33, W2-34.
4. **Schluss:** W2-40 allein, wenn alle anderen gemergt sind. Danach Welle 3 (Testwelle).

Faustregel: Zwei Pakete laufen gleichzeitig nur, wenn sich ihre Dateien höchstens im MODULES-Block "Welle 2" und in verschiedenen Teildateien `data/zahlen/` treffen. `roadmap.md` und dieser Arbeitsplan werden nur vom Planungs-Thread geändert.

| Nr | Paket | Prio | Startet nach | Hält (Kern) |
|---|---|---|---|---|
| W2-01 | Andockstellen schaffen, Sammeldateien teilen | A | sofort, allein | alles |
| W2-02 | `sim.js` in `regeln/` zerlegen | A | W2-01 | `sim.js`, `bridge.js`, `regeln/*` |
| W2-03 | Ein Takt für alles, Ruhe in der Pause, Taste M | A | W2-01 | `core/game.js`, Eingabe, Takt-Stellen |
| W2-04 | Segeln wie echt | A | W2-01 | `boat-anim.js` (Segel), `boats/s.js` |
| W2-05 | Dämme, Straßen, Kaiflächen an Land | A | W2-01 | `landschaft/gelaende.js`, `natur.js` |
| W2-06 | Boot-Detailstufen ohne Speicherleck, Prüfleiste | A | W2-01 | `boot-lod.js`, `liegelage.js` |
| W2-07 | Menschen kommen an Land | A | W2-01 | `people/*`, `render/people.js` |
| W2-35 | Tests verlässlich | A | W2-01 (Seed-Teil nach W2-02, W2-33) | `tests/**`, `tools/zeitraffer/*`, Workflows |
| W2-08 | Hafensignal, Reede, Warteplätze | A | W2-02, W2-03, W2-05 | `hafensignal*.js`, `fahrten.js`, `regeln/hafengeld.js` |
| W2-09 | Engstellen ohne Verkeilen | A | W2-04, W2-02, W2-03 | `boat-anim.js` (Vorfahrt), Wartebojen |
| W2-10 | Wege nie über Land | A | W2-02, W2-03 (K02-Teil nach W2-09) | `toerns.js`, `seewege.js`, `kuesten-sperre.js` |
| W2-11 | Großschiffe und Besucher kommen richtig an | A | W2-10 | `besucher*.js`, `services-besuch.js` |
| W2-12 | Große Ankünfte zum Mitfahren | B | W2-11, W2-14 | `grosse-ankunft.js` |
| W2-13 | Startansicht und gewähltes Boot im Bild | A | W2-02, W2-03 | `core/camera.js`, `startRect`, `input-touch.js` |
| W2-14 | Kamera-Gesten und Kamerafahrten | B | W2-13 | `core/camera.js`, `core/input.js`, `anlegen-gefuehl.js` |
| W2-15 | Baumenü auf Handy und Tablet lesbar | A | W2-02, W2-03 | `ui/bauen/liste.js`, Baukarte-CSS |
| W2-16 | Bauen zeigt, was entsteht | A | W2-15 | `ui/bauen/vorschau.js`, `render/services.js`, `sammler.js` |
| W2-17 | Anlegen, Zuweisen und Kassieren | B | W2-02, W2-03 | `ui/gesten.js`, `regeln/zuweisen.js`, `render/kasse.js` |
| W2-18 | Hafenbüro, Leitstelle, Belegungsplan | B | W2-08 | `belegungsplan*.js`, `dauerlieger.js` |
| W2-19 | Stufe 0: Begrüßung und Strand | A | W2-02, W2-03 | `features/anfang*.js` |
| W2-20 | Einstieg erklärt Anlegen und Liegegeld | A | W2-19 | `einstieg.js`, `hilfe.js`, `leinen.js` |
| W2-21 | Bootskarte und Statuszeile am Handy | B | W2-02, W2-03 | `ui/hud.js`, `ui-phone.css` |
| W2-22 | Tafeln passen quer und auf dem Tablet | B | W2-02, W2-03 | Tafel-CSS, `tagesabschluss`, `logbuch.css` |
| W2-23 | Einstellungen, Lesbarkeit, Barrierefreiheit | B | W2-25 | `einstellungen.js`, `fenster.js`, `oberflaeche.js` |
| W2-24 | Schilder im Hafen lesbar | B | W2-02, W2-03 | `stegschilder.js`, `hafenzeichen.js`, `vorschau.js` |
| W2-25 | Endlosspiel mit Sinn, Saisonziele sichtbar | A | W2-02, W2-03 | `aufstieg.js` (Saison), `zielbrett.js`, `balance.mjs` |
| W2-26 | Zielbrett und Tagesziele | B | W2-25 | `tagesziele.js`, `zielbrett.js` |
| W2-27 | Aufstiegsfeier zeigt das Neue | B | W2-25 | `aufstieg.js` (Feier), `momente.js` |
| W2-28 | Fotomodus und Clip sauber | B | W2-14, W2-16, W2-27 | `fotomodus.js`, `clip.js` |
| W2-29 | PC mit Maus und Tastatur | B | W2-20, W2-22 | `input-pc.js`, `core/geraet.js` |
| W2-30 | Ton und Musik | B | W2-02, W2-03 | `audio/*`, `stimmung.js` |
| W2-31 | Sturm, Winter und Wetterberichte | A | W2-19, W2-25 | `regeln/ankuenfte.js`, `events/banner.js`, `winter.js` |
| W2-32 | Licht, Wasser und Wetter im Bild | B | W2-06, W2-30 | `landschaft/zeit.js`, `wasser.js`, `effects.js` |
| W2-33 | Spielstand sicher | A | W2-02, W2-03 | `save/*`, `state.js`, `bridge.js` |
| W2-34 | Kreativmodus und Spielarten | B | W2-02, W2-03 | `kreativ*.js`, `wochenhafen.js` |
| W2-36 | Schneller Start, Gelände ohne Hänger | B | W2-05, W2-22, W2-32 | `index.html`, `landschaft/index.js` |
| W2-37 | Kreuzen gegen den Wind | Idee | W2-09, W2-10 | `boat-anim.js`, `toerns.js`, `fahrwasser.js` |
| W2-38 | Abrechnung als Belohnung | Idee | W2-22, W2-30 | `ui/tagesabschluss.js` |
| W2-39 | Ungehörte Ereignisse anschließen | C | W2-14, W2-29, W2-30 | `erfolge*.js`, Zuhörer |
| W2-40 | Aufräumen am Schluss | C | alle anderen | alles |

Ketten, die die Dauer bestimmen: `boat-anim.js` (W2-04, W2-09, W2-37), `core/camera.js` (W2-13, W2-14, dann W2-12, W2-28), `ui/bauen` (W2-15, W2-16), `features/aufstieg.js` (W2-25, dann W2-26, W2-27, W2-23, W2-31), Stufe 0 (W2-19, W2-20, W2-29). Diese Pakete zuerst besetzen.

Abnahme der Welle: nach den Verkehrspaketen W2-08 bis W2-11 eine ganze Zeitraffer-Serie (Ostsee und Nordsee bis Stufe 9, `zeitraffer.yml`); Welle 3 prüft danach dieselben 36 Bereiche wie Welle 1.

---

## 0. Welle 0 bis 2 sind fertig und abgenommen (21.11.2026)

Jorvens Auftrag vom 15.11. ("erst Welle 0 bis 2 fertig, das Grundgerüst") ist erfüllt. Die Abnahme-Serie auf `ae9e34f` (15 Küsten, PC Seed 11 und Handy Seed 22, 30 Läufe; Bericht `zeitraffer/2026-11-21-ae9e34f/abnahme.md` im Projektordner):

- Alle 30 Läufe erreichen das Ziel von Stufe 6, an Tag 102 bis 115, im Mittel Tag 108 (Rechnung 105).
- 0 Konsolenfehler, Speichern ohne Abweichung in 351 Prüfungen.
- Kein Boot fährt dauerhaft über Land oder durch einen Steg (jede Stelle höchstens 3 Prüfungen).
- Ineinander fest in Stufe 1 bis 4 fast überall 0; in Stufe 5 und 6 in 23 von 30 Läufen höchstens 8, kein Paar länger als 5 Prüfungen. Summe am PC Stufe 5 und 6: fest 203 statt 1081 vor P66, hängt 72 statt 1471.

Reste (kurz, nicht dauerhaft) gehen in das neue Paket **P88 Engstellen nach ihrer Länge regeln** (Prio B): Küste 14, 15, 3 vor der Einfahrt, Küste 4 im Seegatt, Großschiff-Vortritt.

Die Sperre für neue Pakete aus Welle 3 und später ist aufgehoben. Die Reihenfolge steht in Abschnitt 3.

---

## 1. Was gerade überarbeitet wird

Stand 14.12.2026, 16:30 UTC. Seit dem 29.11. gemergt: Nordsee-Boote nicht mehr über Land (PR 511), Nordsee an die Ostsee angeglichen (PR 510, nachgemessen PR 516), Abnahme vor Stufe 9 mit Zeitraffer auf GitHub und Härtetest bis Stufe 8 (PR 518), Meldungen beim Vorspulen kürzer (PR 520), Nordsee-Ereignis übersteht Speichern (PR 523), Linter (PR 529), Sicherheits-Header (PR 531), `boat-view.js` in 13 Teilen (PR 532), Spiel unter https://hafenmeister.jorven.de/ (Cloudflare).

Jorven hat am 14.12.2026 die überarbeitete [Spielidee](spielidee.md) freigegeben ("Ja, hört sich gut an"). Ihre Pakete laufen je als eigener Thread oder zusammen; jedes Feature muss einzeln laufen und ins Bestehende eingearbeitet werden.

Letzte Zeitraffer-Abnahme `b56c868` (30.11., 40 Läufe bis Stufe 8, Bericht `zeitraffer/2026-11-30-b56c868/abnahme.md` im Projektordner): Pulks bis 70 hängende Boote (Ostsee Handy Küste 10, Stufe 5-6), über Land Küste 9 am PC und Küste 1 in Stufe 1-4, an der Nordsee durch Stege in fast jeder Stufengruppe, Speichern an der Nordsee in 4 bis 9 von 16 oder 17 Prüfungen abweichend (Ursache mit PR 523 behoben, noch nicht nachgemessen). Diese Zahlen sind der Ausgangspunkt für P90 und P91.

| Thema | Paket | Stand |
|---|---|---|
| Verkehrsabnahme nachmessen | P90 | läuft seit 14.12. |
| Zielbrett mit drei Plätzen | P92 | läuft seit 14.12. |
| Spielidee in die Pläne übernehmen | Paket 6 der Spielidee | dieser PR |
| Stufe 9 Werfthafen | P72 | PR 517 offen, Merge nach P90 |

---

## 2. Bekannte Fehler und Grundprobleme

Priorität A = stört jedes Spiel, vor allem anderen. B = stört sichtbar, vor neuen Features. C = klein oder nur in Randfällen.

| Prio | Fehler | Beleg | Paket / Thread |
|---|---|---|---|
| erledigt | ~~Flottillen ohne Spieler getrennt~~: Serie `f7e42f9` nur noch 12 von 458 getrennt, 231 fahren als Ganzes weiter (Entscheidung in flottillen.md) | Zeitraffer 28.11. | P32-Rest (PR 414) |
| B | Handy Küste 3 Stau vor der Molenöffnung Tag 64 bis 67 (fast alle 61 Fest-Paare am Handy in Stufe 1-4), Handy Küste 14 Bahnen stehen Tag 70 (hängt 17/33) | Serie `f7e42f9` | Boote-Thread |
| C | PC Küste 14 Stufe 6: 243 Paare idle/idle überlappen kurz (Boote von See), ohne festzustecken | Serie `73f388f` | Boote-Thread bei Gelegenheit |
| B | Reste aus P66: Offene Bucht Stufe 5 und 6 noch 19 bis 61 feste Paare vor der Einfahrt (80/-240, 80/-200); Mole beim Wechsel auf Stufe 5 kurz unter fahrenden Booten; Vorbeifahrer dicht an Großschiffen; Großschiff-Vortritt fehlt | Boote-Thread nach PR 381 und 384, Abnahme-Serie b331ce2 | nach der Abnahme als eigenes kleines Paket, wenn die Serie es bestätigt |
| B | Raddampfer (XL) an K01 fährt beim Einlaufen über die Westmole und beim Auslaufen über die Kaikante (Handy, mehrere Küsten) | Härtetest 15.11. nach P87, Nahbilder `handy-alle-einfahren-nah-land-1.jpg`, `handy-alle-ablegen-nah-land-1.jpg` in `/mnt/project-files/extremtest/2026-11-15-5dce72f-p87/handy/bilder/` | P84, erledigt 20.11. |
| B | Gäste liegen ab Stufe 4 kaum sichtbar an einer Warteboje (nachgemessen nach PR 327 bis 332: Stufe 4 und 6 am PC 0 an der Boje). Ursache jetzt: `selfEnter` in `sim.js` zählt als Andrang (mehr als die Hälfte der Bojen vergeben) auch Boote, die noch Minuten draußen auf See anfahren; darum fahren die ersten im Revier direkt aus der Anfahrt ein. Vorschlag: Andrang nur aus Booten im Revier oder an der Boje zählen | Härtetest 15.11. nach P87 (`bojen-erreichbar`, misst jetzt an Boje / direkt bei Andrang / unterwegs getrennt), docs/extremtest.md | P66, "Staus an Bojen" |
| B | ~~`tools/stegbilder/erzeugen.mjs` findet seit den Doppelboxen keine Variante mehr~~ erledigt: Generator zählt Doppelboxen nicht mehr mit, prüft Stufe 6 mit Yachtsteg, die 12 Stegbilder bleiben | Hinweis in PR 329 | P83 erledigt |
| erledigt | Rechnung und Bild des Geländes wichen an drei Stellen um mehr als eine Rasterzelle ab (Riss Stufe 6 bei Plan-y 196, Sandbank Küste 3, Landpunkt Küste 10). Behoben in der Geländeformel, dazu zwei weitere Stellen (Keil neben der Kaifläche Küste 5, Pfütze hinter der Nehrungsstraße Küste 1). Das Werkzeug meldet über 15 Küsten und Stufe 3 bis 6 keine Abweichung mehr; Entscheidung in docs/landschaft.md "Rechnung und Bild stimmen überein" | `node tools/zeitraffer/wasserbild.cjs --kuesten 1-15 --stufen 3-6` | Gelände-Thread |
| C | ~~Winter: Jahreszeiten steuern nur Ereignisse (G5); Dauerlieger nutzen Kran und Segelmacher nicht (H5-Rest)~~ erledigt 15.11. | Code: `jahreszeiten` nur in `data/events.js` | P20-Rest |

Erledigt seit 14.11.: Großschiffe berühren auf keiner Küste mehr Land (P84), Menschen auf festen Koordinaten (PR 316), L-Boote ragen auf den Steg, XL-Raddampfer an K01, Korvette auf Küste 4 (alle PR 329), XXL-Logbuch nie erreicht (PR 323), Aufstieg weicht von der Rechnung ab (P17, PR 331: Rechnung Tag 103, Zeitraffer 99 bis 102), Box bleibt bei Abreise unterwegs belegt (PR 327), Kurzhalter legen vor dem Festmachen ab (PR 332). Früher erledigt: Fehler aus Jorvens Feature-Test (PR 290), C05, C06 (P61), C07, P02, P04, P12, P63, P65.

---

## 2a. Lücken aus der Prüfwelle (29.11.2026, Thread "Prüfen, was im Spiel fehlt")

Abgleich des laufenden Spiels (Stufe 1, 3, 6, 7, Ost- und Nordsee, PC und Handy, 33 Spieltage Stufe 6 mit gezählten Ereignissen) mit Jorvens Vision, [roadmap.md](roadmap.md) und [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md). Stufe 7 bis 20 sind vollständig geplant (P71 bis P82), sie stehen hier nicht noch einmal.

**Selbst geschlossen** (PR dieses Threads):

- Drei fertige Klänge wurden nie abgespielt (Sturmwarnung, Seenotretter läuft aus, Motor beim Ablegen), und `boat:horn` großer Schiffe hatte keinen Zuhörer: Schiffe XL und XXL legten stumm ab. Jetzt in `audio/audio.js` angeschlossen, nur im Bild und gedrosselt.
- Fischkutter lagen die ganze Saison still (`planTrips` schloss fest vergebene Boote aus). Jetzt Fangfahrt: früh raus, mittags zurück (`ECONOMY.fangfahrt`), ohne Spielzufall, Balancing unverändert.
- Seenotretter-Station lebte nur am Sturmtag: jetzt an jedem vierten Saisontag eine Übungsfahrt gegen Mittag (nur Optik).

**Größere Lücken für den Plan:**

| Prio | Lücke | Beleg | Vorschlag |
|---|---|---|---|
| B | **Nordsee ohne eigenes Hafenleben.** Die Nordsee hat eigene Regeln (Tide, Schleuse, Watt) und eigenes Gelände, aber dieselben neun Ereignisse wie die Ostsee (auch Mittsommer, Heringstage, Hanse-Woche), dieselben Tiere (Schwäne), keine Krabbenkutter, keine eigene Musikfarbe | `data/events.js` und `events/scheduler.js` kennen kein Revier; `data/regions.js` verspricht für die Nordsee Sturmflut, Kutterkorso, Krabbenfest, Seehunde, Austernfischer, Schafe am Deich, Krabbenkorb, Kutternetz, Deichtor, Krabbenverkauf, Wattführung, Akkordeon; keins davon kommt außerhalb von `regions.js` vor | neues Paket **P89 Nordsee mit eigenem Hafenleben**: Ereignisse je Revier (an der Nordsee Sturmflut mit Siel zu, Kutterkorso, Krabbenfest statt Mittsommer, Heringstage, Hanse-Woche), Krabbenkutter mit Auslegern als Fischer, Seehunde auf der Sandbank bei Ebbe, Austernfischer, Schafe auf dem Deich, Krabbenverkauf am Kutter nach der Fangfahrt, Musik mit Akkordeon. Hält `economy.js` (Ereignisse) und `data/events.js`; berührt Fotoaufträge, Erfolge, Hafenfest Erledigt mit P89 (29.11.). |
| C | Fang ohne Folge: Die Kutter fahren jetzt raus, aber Fischhalle, Räucherei und "Kutter mit Fischverkauf" wissen nichts vom Fang; keine Möwen hinter dem einlaufenden Kutter, niemand wartet am Kai | `render/services.js`, `data/services.js` (fischhalle, raeucherei) | mit P89 oder als kleiner Nachtrag: mittags nach der Rückkehr Leute am Fischkutter, Möwenschwarm hinter dem Kutter (Gesten-Möwen gibt es schon) Erledigt mit P89 (29.11.). |
| C | `data/regions.js` ist ein Steckbrief aus der Planung und verspricht auch für die Ostsee Dinge, die es nicht gibt (Sommergewitter, Segelwoche, Eiderente, Strandkörbe, Mittsommerbaum, Instrumente). Spieler sehen es nicht, Threads könnten es aber für gebaut halten | Grep über `web/js` | mit P89 kürzen oder als "geplant" kennzeichnen Erledigt mit P89 (29.11.). |
| C | Rüttelrückmeldung (nur Android) hört in `ui/input-touch.js` auf `boat-docked`, `coin`, `built`, `no-berth`; diese Ereignisse sendet niemand | Grep über `web/js` | auf `boat:moored`, `sim:collected`, `build`, `sim:turnedAway` umhängen oder löschen |
| C | Logbuch beim Regionsabschluss: die seltene "Klassische Motoryacht" (XL2-4) fehlte in allen drei geprüften Läufen der Serie `f7e42f9`, Königsyacht und Ausflugsschiff in einzelnen. Sie kommen erst im Endlosspiel | `zeitraffer/2026-11-28-f7e42f9/roh/*/ergebnis-*.json`, `logbuch.ende.fehlt` | Balancing-Thread: seltene XL-Modelle etwas häufiger ab Ruf 4,5 |

## 3. Die nächsten Pakete, in dieser Reihenfolge

Stand 14.12.2026, nach [spielidee.md](spielidee.md) Abschnitt 11 (von Jorven freigegeben). Leitregel: **Verkehr vor Inhalt.** Keine neue Stufe, solange auf einer angebotenen Küste Boote dauerhaft über Land oder durch Stege fahren.

| Nr | Paket | Warum jetzt | Hängt ab von | Kann kollidieren mit |
|---|---|---|---|---|
| 1 | **P90 Verkehrsabnahme nachmessen** | Zeitraffer-Serie auf aktuellem `main` (nach PR 523) mit den Grenzen aus spielidee.md 7.2; Liste der Küsten über der Grenze, dauerhaft schlechte Küsten vorübergehend nicht für neue Spiele | - | Küstenauswahl im Fenster Neues Spiel, `zeitraffer.yml` |
| 2 | **P91 Hafensignal und Reede** | Pulks durch eine sichtbare Regel lösen; Voraussetzung für Stufe 10 und den Großschiff-Kalender | 1 | Wegsuche (`render/bootsansicht/`, `boat-anim.js`), Bahnen P88, Abfahrtsgrenze, Warteplätze, Geduld in `sim.js` |
| 3 | **P92 Zielbrett** | sechs Zielsysteme auf drei Plätze; Grundlage für das Meldungsbudget | - (parallel zu 2) | Tagesziele, Fotoaufträge, Aufstieg, Besucher, Ereignis-Vorbereitung, Einstieg-Hinweise, Erfolge "Gute Woche" |
| 4 | **P72 Stufe 9 mergen** | PR 517 nach der Abnahme | 1 | `harbor.js`, `economy.js`, Gelände, Winterlager |
| 5 | **P93 Belegungsplan ab Stufe 4, Entweder-oder in Stufe 7 bis 9** | Entscheidung bleibt mit der Leitstelle beim Spieler; Geld bleibt nach dem Regionsabschluss eine Wahl | 4 (hält `economy.js`) | Hafenbüro, Belegungsplan (P70), Bauen-Menü, Balancing |
| 6 | **P94 Meldungsbudget und Abendzeile** | Meldeplatz bei 3x zu 92 % belegt | 3 | Meldeplatz, Tagesabschluss, Dauerlieger, Stammgäste |
| 7 | **P73 Stufe 10 Zweiter Hafen** | erstes Paket des Kapitels "Neue Häfen", `SAVE_VERSION` 5 | 1, 2, 4 und dieser Plan | Speichern, Karte, Kamera, Hafenkarten |

| 8 | **Welle 8, sofort parallel: P96 Anlegen, P100 Hafenton, P103 Grafik-Stufen, P97 Kasse** | Recherche 14.12.2026 ([verbesserungen.md](verbesserungen.md)): größte Wirkung je Aufwand, berühren kaum Gemeinsames | - | P96: Festmachen in `render/bootsansicht/` (P91 arbeitet an der Wegsuche); P97: `ui/hud.js` |
| 9 | **P95 Handy-Bild freiräumen** | Schilder oben links verdecken am Handy hochkant viel | 3 (P92) | Zielbrett, Einstieg |
| 10 | **P98 Ganz klein anfangen (Stufe 0)**, gebaut 15.12. ([stufe0.md](stufe0.md)) | Jorven 14.12.: als Hafenmeister ganz klein anfangen | 5 (P93 hält `economy.js`) | `economy.js`, `harbor.js`, Einstieg, Speichern, Balancing |
| 11 | **P99 Werkzeug-Bogen**, danach P101, P102, P104, P105, P106, P107 | siehe [verbesserungen.md](verbesserungen.md) Abschnitt 3 | 10; P101 nach P100, P102 nach P103, P104 nach P96 | wie dort |

**Vorrang (Jorven 14.12.2026, "alles nach Effektivität"):** Welle 8 vor neuen Stufen. P73 Stufe 10 startet erst, wenn P98 und P99 gemergt sind.

**Startregel:** 1 und 3 laufen (14.12.). 2 und 4 nach 1. 5 nach 4, weil beide `economy.js` brauchen. 6 nach 3. 7 nach 1, 2 und 4. Jede neue Stufe misst vor dem Merge die Verkehrsabnahme, am Handy das Leistungsbudget (Abschnitt 6.6 des Ausbauplans) und die Spieltage je Stufe mit `node tools/balance.mjs --langzeit 4`. Online (P58) bleibt zuletzt, vorher Audit C08.

Offen aus Abschnitt 2a: Rüttelrückmeldung (Prio C) und seltene XL-Modelle ab Ruf 4,5 (Spielidee Abschnitt 4: bleibt).

---

## 3a. Welle 0 abschließen und danach das Zusammenspiel prüfen

**Wann ist Welle 0 fertig?** P62, P63, P64 und P65 sind erledigt, PR 300 (fünf echte Küsten) ist gemergt, P66 hat PR 280, 327 und 332 gemergt. Offen sind (Stand 15.11., 09:30 UTC):

1. P66: Pulk und "ineinander fest" beim gleichzeitigen Ablegen.
2. ~~P84: Großschiffe kommen auf allen 15 Küsten ohne Uferberührung hinaus~~ erledigt 15.11. (PR 341) (15 Küsten x 5 Seeds, 0 Funde).
3. Abnahme laut Roadmap Abschnitt 14: Zeitraffer-Serie über alle 15 Küstentypen, PC und Handy, nach 1 und 2, mit den Werkzeugen aus P87. Grenze: kein Boot dauerhaft über Land oder durch Stege, keine Boote ineinander fest länger als ein paar Sekunden. Danach P66 und P84 in der Roadmap auf "erledigt".

Der Planungs-Thread meldet dem Koordinator, sobald alle drei Punkte erfüllt sind.

**Danach: Zusammenspiel-Prüfung (Jorven, 14.11. abends, Paket P85).** Drei Threads gleichzeitig, je Bereich einer. Ein einzelner Thread bräuchte für alles zu lange; drei getrennte Bereiche teilen kaum Dateien. Alle drei schreiben in eine gemeinsame Datei `docs/zusammenspiel.md` (je Bereich ein eigener Abschnitt, damit es keine Konflikte gibt). Grundlage sind die Ergebnisse der Threads "Spiel Schicht für Schicht von Grund auf testen" und "Ganzes Spiel im Zeitraffer durchtesten", damit nichts doppelt geprüft wird.

| Thread | Bereich | Was geprüft wird |
|---|---|---|
| Zusammenspiel 1: Kernschleife und Regeln | Ankunft, Warten, Zuweisen, Selbst-Einfahren, Funk-Anmeldung, Wünsche, Liegegeld, Kassieren, Ruf und Bewertung, Hafenbüro, Dauerlieger, Stammgäste, Tagesziele, Tagesabschluss, Aufstieg, Bauen, Winter, Speichern und Laden | Alle Punkte der Welle 1 (P01 bis P09, P54) und der Welle 2 (P10 bis P22) einzeln am laufenden Spiel nachweisen: Was die Roadmap als erledigt führt, muss im Spiel so passieren. Dazu: Stufe 1 bis 6 durchspielen und zählen, wie oft jede Regel greift. |
| Zusammenspiel 2: Oberfläche und Geräte | Handy hoch und quer, Tablet, PC; Meldeplatz, Einstieg, Hilfe, Einstellungen, Tempo, Bauen-Menü, Logbuch, Erfolge, Gästebuch, Fotomodus, Offline-Start | Jede Taste und jede Tafel auf jedem Gerät; nichts verdeckt etwas anderes; jeder Text stimmt mit dem, was passiert; nichts in Hilfe, Einstieg oder Doku, das es nicht gibt. |
| Zusammenspiel 3: Welt, Boote, Ereignisse | 10 Küstentypen, 12 Stegbilder, Bootswege, Großschiffe und Services-Besuche, Ereignisse (Sturm, Regatta, Hanse-Woche, Mittsommer, Heringstage), Wetter, Tag und Nacht, Leistung am Handy | Jede Kombination aus Küstentyp und Stegbild einmal; jedes Ereignis einmal ausgelöst und vorbereitet; Bildrate je Wetter. |

**Was jeder der drei Threads liefert:**

- **Alle Features noch da:** eine Liste aller Features aus `roadmap.md` (Abschnitte 7 bis 9, Status "erledigt"), `docs/aenderungen.md` und `plan.md`; je Feature: im Spiel gesehen ja oder nein, mit Bild.
- **Neue Features werden genutzt:** je Feature, ob es in einem normalen Spiel ohne Testadresse überhaupt vorkommt (zum Beispiel: Wie oft meldet sich ein Boot per Funk? Wird ein Erfolg in den ersten 30 Tagen erreicht? Kommt jedes Ereignis in einer Saison vor?). Ein Feature, das nie vorkommt, ist ein Fund.
- **Welle 1 wirklich gefixt:** je Punkt Ü1 bis Ü7, C01 bis C07 und T1 bis T13 ein Nachweis im Spiel.
- **Übersehen:** alles, was auffällt und in keiner Liste steht.
- Kleine Funde beheben die Threads selbst, je Fund ein PR. Größere Funde kommen mit Priorität in Abschnitt 2 dieses Plans.

## 4. Berührungspunkte, auf die alle achten

- `web/js/data/economy.js`: frei (P29, P36, P35, P31, P34, P17, P19, P20, P23, 252 und A10 sind gemergt). Immer nur einer zur Zeit, danach `node tools/zahlen.mjs --schreiben` und `docs/zahlen.md` mitcommitten.
- `web/js/sim.js`: kleine, getrennte Änderungen, vorher auf `main` rebasen, neue Regel mit eigenem Test.
- Meldungs-Ordnung (höchstens eine schwebende Meldung, Tipps nie über Zeit und Bauen): P55, P22, P24 melden sich dort an, statt eigene Ebenen zu bauen.
- `web/index.html`, `web/js/main.js`: nur eine `MODULES`-Zeile je neuem Modul; P61 ändert die Importmap und stimmt das im PR ab.
- Speichern: neue Felder mit `SAVE_VERSION` und Migration; P21 hat Version 3 genommen (Logbuch), P44 Version 4 (Hafenflagge), P73 plant Version 5 für den Verbund.
- Meldungen: seit 14.12.2026 gilt das Meldungsbudget; ein Paket, das eine neue Meldungsart braucht, legt dafür eine alte zusammen. Ziele kommen nur noch auf das Zielbrett (P92).
- Hafeneinfahrt: P91 (Hafensignal) besitzt die Regel, wer gerade in die Einfahrt darf; Stufenpakete mit großen Schiffen melden sich dort an.
- Liegeplätze: neue Plätze bekommen eine Lage in `data/liegelage.js` und müssen `node tools/liegeplaetze/pruefen.mjs` ohne Fund bestehen.
- Nach großen Änderungen den Härtetest laufen lassen ([extremtest.md](extremtest.md)).
- Nach jedem Merge, der Boote oder Gelände berührt: Zeitraffer-Serie und Messlatte erneut.

---

## 5. Alles Weitere bis zum Ende

Hier stehen alle Vorschläge Jorvens, die noch offen sind, in der Reihenfolge, in der sie drankommen. Einzelheiten zu jedem Paket stehen in der [Roadmap](roadmap.md), Stufe 7 bis 20 in [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md). Ein Abschnitt startet, sobald Plätze frei sind; er muss nicht warten, bis der vorige ganz fertig ist. Grundprobleme, die unterwegs auftauchen, gehen immer vor.

### Abschnitt A: Kernschleife fertig (Welle 2, Rest)

| Paket | Inhalt | Vorschläge |
|---|---|---|
| P20-Rest | erledigt (G5, H5) | F14, F15, G5, H5 erledigt |
| P55, P21 | erledigt (PR 269, 275, 274) | F36 Hafenchronik |
| P22 | Erfolge, erledigt (PR 295) | - |

### Abschnitt B: Tiefe und Hafenleben (Welle 3)

Reihenfolge nach Wirkung auf die Kernschleife: erst was jede Ankunft und jedes Zuweisen spannender macht, dann Anlagen, dann seltene Höhepunkte.

| Reihenfolge | Paket | Inhalt | Vorschläge |
|---|---|---|---|
| 1 | P24 | erledigt (PR 281, 299) | F17 |
| 2 | P23 | erledigt (Services mit eigener Wirkung) | F2, F3, F5, F7, F9 |
| 3 | P28 | erledigt (PR 288) | F2 |
| 4 | P27 | erledigt (PR 330) | F1 |
| 5 | P33 | erledigt (PR 314) | F4 |
| 6 | P34 | erledigt (PR 392, [wind.md](wind.md)) | F5, F35 |
| 7 | P31 | erledigt (PR 406, [gaestewuensche.md](gaestewuensche.md)) | F9 |
| 8 | P30 | erledigt (PR 297; Wasser kommt mit P31) | F8 |
| 9 | P35 | erledigt (Preisstufe, [preisstufe.md](preisstufe.md)) | F6 |
| 10 | P32 | erledigt (Flottillen, [flottillen.md](flottillen.md)) | F3 |
| 11 | P25 | erledigt (PR 394, 397) | F37 |
| 12 | P29 | erledigt (Baggern, [baggern.md](baggern.md)) | F7 |
| 13 | P36 | erledigt (Bojenfeld im See, [bojenfeld.md](bojenfeld.md)) | F10 |
| 14 | P59 | erledigt (Doppelboxen PR 321, Yachtsteg PR 326) | - |
| 15 | P26 | erledigt (PR 322) | - |
| 15a | P86 | erledigt (PR 342) | - |
| 16 | P37 | erledigt (PR 408) | F11 |
| 17 | P38 | erledigt (PR 405) | F12 |
| 18 | P39 | erledigt (PR 412) | F13 |
| 19 | P40 | erledigt (PR 416) | F16 |

### Abschnitt C: Langzeit, Spielgefühl, Welt (Welle 4)

| Paket | Inhalt | Vorschläge |
|---|---|---|
| P41 | erledigt (PR 315) | F19, F20 |
| P44 | erledigt (PR 429) | F23, F27 |
| P50 | erledigt (Einstellungen im Menü) | F25 |
| P47 | erledigt (PR 428) | F31 |
| P48 | erledigt (PR 430) | F32 |
| P46 | erledigt (PR 427) | F29, F30 |
| P43 | erledigt (PR 436) | F22 |
| P49 | erledigt (PR 433) | F33, F34 |
| P51, P52, P53 | erledigt (PR 435, 440, 439) | F38, F39, F40 |
| P60 | Hafen verschönern (erledigt, [verschoenern.md](verschoenern.md)) | D8 |
| P45 | erledigt (PR 464) | F24 |
| P42 | erledigt (PR 468, 471) | F21, F41, F42 |

### Abschnitt D: Nordsee (Welle 5)

| Paket | Inhalt |
|---|---|
| P57 | erledigt (PR 448 bis 455): Gezeiten, Schleuse, Trockenfallplätze, eigene Küsten |

### Abschnitt E: Ausbau Stufe 7 bis 20 (Welle 6)

Plan: [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md), am 14.12.2026 nach der Spielidee neu geordnet (höchstens drei Häfen, ruhende Häfen mit festem Ertrag, Kanalhafen nach 1.0). Nichts davon erscheint im Spiel, bevor die Stufe spielbar ist.

| Reihenfolge | Paket | Inhalt |
|---|---|---|
| 1 | P67 | erledigt (PR 463, 467) |
| 2 | P68, P69 | erledigt (PR 473, 478, 479, 470) |
| 3 | P70, P71, P72 | Stufe 7 (PR 477) und 8 (PR 497) erledigt, 9 Werfthafen in PR 517 |
| 4 | P73 | Stufe 10 Zweiter Hafen mit Hafenkarten, `SAVE_VERSION` 5, ruhende Häfen |
| 5 | P74, P75, P76, P77 | Stufe 11 Hafenprofil und Törngäste, 12 Zweiter Hafen wächst, 13 Großes Fest, 14 Dritter Hafen am anderen Meer |
| 6 | P78, P79 | Stufe 15 Offshore-Basis mit Großschiff-Kalender, 16 Kreuzfahrt-Wechselhafen |
| 7 | P80, P81, P82 | Stufe 17 und 18 Marinestützpunkt und Großseglertreffen, 19 Revierzentrale, 20 Hafenimperium |

Der Kanalhafen (früher Stufe 19) kommt erst nach 1.0, vielleicht.

### Abschnitt F: Online (zuletzt)

| Paket | Inhalt |
|---|---|
| P58 | Online mit Supabase (Hafenname, Bestenliste, Gastboote), vorher Sicherheitsreview (Audit C08) |

Alle Vorschläge Jorvens F1 bis F42 sind erledigt (P42 zuletzt, 28.11.2026).

### Abschnitt G: Spielidee vom 14.12.2026 (Welle 7)

| Paket | Inhalt |
|---|---|
| P90 | Verkehrsabnahme nachmessen, Grenzen einziehen (läuft) |
| P91 | Hafensignal und Reede ab Stufe 5 |
| P92 | Zielbrett mit drei Plätzen (läuft) |
| P93 | Belegungsplan ab Stufe 4, Entweder-oder-Ausbauten in Stufe 7 bis 9 |
| P94 | Meldungsbudget, Abendzeile im Tagesabschluss (erledigt, PR 551) |

**Ruhen** (bleibt im Spiel, kein Ausbau, keine neuen Meldungen): Wochenziel als eigenes Ziel (geht in P92 auf), weitere Gästewünsche, Pixel-Fassung. P58 Online nur mit Hafenname und Bestenliste für den Wochenhafen.

### Abschnitt H: Ganz klein anfangen und Spielgefühl (Welle 8)

| Paket | Inhalt |
|---|---|
| P95 | Handy-Bild freiräumen |
| P96 | Anlegen, das sich gut anfühlt |
| P97 | Kasse zum Anfassen |
| P98 | Ganz klein anfangen (Stufe 0 "Ein Poller am Strand") |
| P99 | Werkzeug-Bogen des Hafenmeisters |
| P100 | Echter Hafenton |
| P101 | Musik mit Themen |
| P102 | Nahbild und Details |
| P103 | Grafik-Stufen und Akku |
| P104 | Momente feiern und teilen |
| P105 | Echtes Hafenleben |
| P106 | Englisch |
| P107 | Hafen besuchen und Abweichen belohnen |

Die 90 Einzelpunkte V01 bis V90 stehen in [verbesserungen.md](verbesserungen.md).

---

## 6. Verlauf

| Datum | Änderung |
|---|---|
| 23.12.2026, 01:30 Uhr | Welle 2 der Großschleife geschnitten: 40 Bau-Pakete W2-01 bis W2-40 aus den 36 Welle-1-Berichten (Abschnitt W, [welle2-pakete.md](welle2-pakete.md)). Start: W2-01 allein, dann Phase 1 (7 Pakete), dann Phase 2 nach Dateibesitz. |
| 14.12.2026, 20:30 Uhr | Recherche "Was dem Spiel fehlt": 90 Punkte V01 bis V90, Welle 8 (P95 bis P107) mit Vorrang vor neuen Stufen. Sofort: P96, P97, P100, P103; nach P92: P95; nach P93: P98. |
| 14.12.2026, 16:30 Uhr | Spielidee übernommen: neue Pakete P90 bis P94 (Welle 7), Welle 6 ab Stufe 10 neu zugeschnitten, Kanalhafen nach 1.0, `SAVE_VERSION` 5 für den Verbund. Laufen: P90, P92; P72 (PR 517) nach P90. |
| 29.11.2026, 15:30 Uhr | Prüfwelle, Geldrahmen, P71 und P89 gemergt; Abnahme `0ae327e8` (40 Läufe am Ziel). Nordsee über Land (Prio A) und Nordsee-Tempo laufen; danach P72. |
| 29.11.2026, 09:40 Uhr | Neu vor P71: Geldrahmen ab Stufe 7 (Einkommen 16.000 bis 23.000 € am Tag nach dem Regionsabschluss, PR 489). |
| 29.11.2026, 09:30 Uhr | P68 Teil 2, P70 Stufe 7 gemergt; Prüfwelle läuft. Neu P89 Eigenes Hafenleben Nordsee. Danach P71 und P89 parallel. |
| 29.11.2026, 09:30 Uhr | Prüfwelle "Lücken": Abschnitt 2a neu (Klänge, Fangfahrt, Übungsfahrt selbst geschlossen; P89 Nordsee mit eigenem Hafenleben vorgeschlagen). |
| 29.11.2026 | P89 Eigenes Hafenleben Nordsee gebaut: Feste je Revier, Krabbenkutter, Seehunde, Austernfischer, Musikfarbe, Fang mit Folge, `regions.js` gekürzt. Schafe auf dem Deich bewusst weggelassen (Deich je Küste anders). |
| 29.11.2026, 00:40 Uhr | P42, P67, P68, P69 fertig; alle F1 bis F42 erledigt. Starten: ganze Serie, P68 Teil 2 (Gebäude und Anlagen), P70 Stufe 7 Hafenstadt. |
| 28.11.2026, 22:25 Uhr | P45 gemergt (PR 464). Starten: P42 in drei Teilen, P67 Teil 2. |
| 28.11.2026, 22:15 Uhr | P67 Teil 1 gemergt (PR 463). Starten: P68 Leistung, P69 Bedienung großer Häfen. |
| 28.11.2026, 21:10 Uhr | P43, P25 H9, P57 Nordsee gemergt, Abfahrtsgrenze nur bei einem Weg nach draußen (PR 461). Starten: ganze Serie, P45, P67 (Beginn Welle 6). |
| 28.11.2026, 12:45 Uhr | Abfahrtsgrenze 11 statt 8 (PR 459). |
| 28.11.2026, 10:50 Uhr | Stau Handy Küste 3/14 erledigt (PR 456). |
| 28.11.2026, 06:40 Uhr | Welle 4 bis auf P43, P45, P42 gebaut; Serie `f7e42f9` sauber (Mittel Tag 111), Flottillen-Rest erledigt. Starten: Stau Handy Küste 3/14, P43, P25 H9, P57 Nordsee. |
| 22.11.2026, 14:50 Uhr | Welle 3 gebaut (bis P25 H9), Serie `73f388f` sauber (Mittel Tag 109,4). Welle 4 startet mit P48, P47, P46, P44. Ganze Serie auf aktuellem `main`. |
| 22.11.2026, 05:05 Uhr | P31 (PR 406) und P38 (PR 405) gemergt. Starten: Flottillen-Rest, P35, P37, P39. Ganze Zeitraffer-Serie auf `73f388f`. |
| 22.11.2026, 05:00 Uhr | P88 erledigt (PR 407). Abnahme mit der ganzen Zeitraffer-Serie nach P31. |
| 22.11.2026, 03:50 Uhr | P88 Teil 2 gemergt (PR 400). Großschiff-Vortritt aus P88 gestrichen (drei Fassungen ohne Wirkung). |
| 22.11.2026, 03:40 Uhr | P34, P32, P25 Teil 1 und 2, P88 Teil 1 gemergt; P31 läuft. Flottillen-Quote als Prio B. Neu starten: P37, P38. Ganze Serie nach P31. |
| 21.11.2026, 23:30 Uhr | P88 Teil 1 gemergt (PR 390): getrennte Bahnen vor der Einfahrt, 14 von 15 Küsten gleich oder besser. Rest bleibt beim Boote-Thread. |
| 21.11.2026, 23:00 Uhr | Welle 0 bis 2 abgenommen (Serie `ae9e34f`, 30 Läufe). Reste als P88. Sperre aufgehoben, Welle 3 startet mit P34, P32, P25, P88. |
| 21.11.2026, 15:30 Uhr | P66 und P85 erledigt, Welle 0 bis 2 gebaut; nur die Abnahme-Serie läuft noch. P66-Reste als Prio B. |
| 21.11.2026, 01:45 Uhr | P84, P20-Rest, P85 Teil 1 und 2 erledigt; offen nur P66 Pulk beim Ablegen, P85 Teil 3 und die Welle-0-Abnahme. |
| 20.11.2026, 20:10 Uhr | Abgleich nach fünf Tagen Stillstand: P87 erledigt; P84 (PR 341), P20-Rest (PR 347) und Logbuch (PR 346) fertig, aber offen; P66 Pulk und P85 ohne Stand. Startliste: Threads wieder aufnehmen, P85 Teil 1 und 2 neu. |
| 15.11.2026, 11:00 Uhr | Jorven: erst Welle 0 bis 2 fertig. Neuer Abschnitt 0 mit den fünf offenen Paketen (P66, P84, P87, P85, P20-Rest); keine neuen Pakete aus Welle 3 und später; Zusammenspiel 1 und 2 starten sofort. |
| 15.11.2026, 09:30 Uhr | Ganzer Plan am Code abgeglichen (Thread "Roadmap, Plan und README nachziehen"): Abschnitte 1 bis 3 neu; P17, P27, P24 und viele andere erledigt; neue Pakete P83 Stegbild-Generator, P84 Großschiffwege, P85 Zusammenspiel, P86 Bootsgeschichten-Rest, P87 Prüfwerkzeuge; Startliste 2, 3, 4, 5, 7. |
| 15.11.2026 | P59 Teil 1 Doppelboxen gemergt (PR 321); Teil 2 Yachtsteg in Stufe 6 (D9) im PR. |
| 15.11.2026 | P59 übernommen vom Thread "Bauen mit Vorschau und Tiefe ausbauen": Teil 1 Doppelboxen (D5, D6), Teil 2 neue Gastplätze Stufe 6 (D9) danach. |
| 15.11.2026, 04:30 Uhr | "Längere Tage und Bootsgeschichten": Teil 1 bis 3 in PR 319 (lange Tage, Kurzhalt, 65 Geschichten, Regatta draußen). Stau in der Ausfahrt bei vielen gleichzeitigen Ausfahrten an "Staus an Bojen" gemeldet. |
| 15.11.2026, 02:30 Uhr | Neu: "Längere Tage und Bootsgeschichten einbauen" (Plan docs/bootsgeschichten.md): Tag 270 s, Kurzhalt ohne Nacht, Anlässe je Boot, echte Regatta; Zahlen mit P17. |
| 15.11.2026, 02:10 Uhr | Zwischenserie nach PR 280 (Typ 1, 2): Pulk bleibt Prio A, Welle 0 noch nicht abnahmefähig; Fund XXL-Logbucheinträge nie erreicht. |
| 14.11.2026, 22:10 Uhr | PR 280 gemergt, P62 und P64 erledigt; Welle-0-Abnahme über 15 Küsten nach Ankerfeld-Fix und PR 300; Menschen auf festen Koordinaten als Fund B. |
| 14.11.2026, 22:00 Uhr | P28, P24 Teil 2, ruhige Oberfläche gemergt; Abschnitt 3a: wann Welle 0 fertig ist und Zusammenspiel-Prüfung in drei Threads danach. |
| 14.11.2026, 21:15 Uhr | A10, Feature-Test-Fehler und P22 gemergt; P17 startet jetzt (Schlussmessung nach PR 280); neu: P41, P26; P28 wieder aufnehmen. |
| 14.11.2026, 11:45 Uhr | PR 252 und P24 Teil 1 gemergt; A10, P24 Teil 2, P28 und Schicht-Test laufen; P17 startet nach PR 280 und A10 und übernimmt Ü16. |
| 14.11.2026, 11:30 Uhr | P19, P55, P21, P61, C07 erledigt; P24 Teil 1, P22, ruhige Handy-Oberfläche und Feature-Test-Fehler laufen; Bewertungsbefund gestrichen (seit P14 behoben); neue Nr. 9 und 10: P28, P27. |
| 14.11.2026, 10:15 Uhr | PR 244 (P19 Teil 1) gemergt; P19 Teil 2 läuft; Befund Stufe 2 dauert 50 statt 38 Tage ins Balancing-Paket. |
| 14.11.2026, 10 Uhr | Abschnitt 5: alle offenen Vorschläge (F1 bis F42) und Stufe 7 bis 20 in Reihenfolge. |
| 14.11.2026 | Erste Fassung. Roadmap-Status P02, P04, P12, P63, P65 auf "erledigt" nachgetragen. |
