# Schiffsanimationen und Boote im Spiel

Stand: 12.11.2026. Status: gebaut; offen sind C4 bis C6 aus [echter-hafen.md](echter-hafen.md) und P54. Zwei Dateien:

| Datei | Aufgabe |
|---|---|
| `web/js/render/boat-anim.js` | gemeinsame Bewegung für alle Größen: Schaukeln, Kurs fahren, Segel bergen und setzen, Fender, Leinen werfen, Ablegen, Kielwasser, Warten an der Boje |
| `web/js/render/boat-view.js` | Brücke zu den Spielregeln: baut die Boote aus `game.boatTypes`, zeigt die Wartebojen, lässt die Boote einlaufen, anlegen und abfahren, zeigt abends die Münzen (Teile unter `render/bootsansicht/`, Aufbau in [bootsansicht.md](bootsansicht.md)) |
| `web/js/render/boat-anim-demo.js` | Vorführung mit `index.html?demo=boote`, wird nur dann geladen |

## Was man im Spiel sieht

1. Ein Boot kommt über den See und macht an einer gelben **Warteboje** fest (Bug zur Boje, liegt im Wind und schwojt langsam). Segelboote bergen die Segel vor der Boje.
2. Wird es zugewiesen (Schleppleine, Antippen oder „Automatisch einfahren“), wirft es die Leine los, fährt in die Gasse, dreht in die Box, Fender gehen raus, vier Leinen fliegen nacheinander an Steg und Heckpfähle.
3. Abends schwebt über jedem Boot mit offenem Hafengeld eine Münze (`userData.pick = { type: 'coin', id: bootId }`), die sich mit dem Kassierstrich einstreichen lässt.
4. Bei der Abreise holt das Boot die Leinen ein, setzt rückwärts aus der Box, dreht und fährt unter Motor aus dem Hafen; ein Segelboot setzt die Segel erst draußen und nie hoch am Wind (Regeln in [segeln.md](segeln.md)).

Sobald ein Boot an der Boje fest ist, sendet `boat-view.js` `boot:an-boje` `{ id, boje }`; ab dann zählen die Spielregeln seine Geduld.

Jedes Boot trägt `userData.pick = { type: 'boat', id }` mit der Boot-id aus `game.sim.boote`. `game.boatsVisible = true` blendet die Leiste der Wartenden im HUD aus.

## Ausprobieren

```bash
python3 -m http.server 8000 --directory web
```

Dann `http://localhost:8000` öffnen. Nach einigen Sekunden kommt das erste Boot an die Boje. Boot antippen oder mit dem Finger zu Steg A ziehen, es legt an. Mit den Tempo-Knöpfen unten links (3x, 8x) vorspulen bis zum Abend, Münzen einstreichen. Die Vorführung aller Größen: `http://localhost:8000/?demo=boote`.

## Schnittstelle für Bootsmodelle

- Modell = `THREE.Group`, Ursprung Mitte Boot auf der Wasserlinie, Bug nach lokal +x, Steuerbord = +z. `rotation.y` = `richtung` aus `harbor.js` in Bogenmaß.
- `group.userData.boat = { size, length, beam, draft, kind }` mit `kind` = `motor`, `sail`, `row`, `pedal` oder `ship`. Fehlt es, misst das Modul die Bounding Box.
- Benannte Teile (Präfix reicht, alle freiwillig):

| Name | Bewegung |
|---|---|
| `sail...` | beim Bergen auf lokal y gestaucht (Ursprung am Fuß), `userData.furl = 'x'` für Rollfock |
| `boom...` | Gruppe mit Drehpunkt am Mast, schwenkt nach Lee |
| `cover...` | Persenning, sichtbar am Liegeplatz mit geborgenen Segeln; `cover-jib` immer, wenn die Segel unten sind |
| `fender...` | nur beim Anlegen und Liegen sichtbar, bei Längsseitsplätzen nur auf der Stegseite |
| `flag...`, `radar...`, `smoke...` | flattert, dreht sich, nur bei Fahrt sichtbar |
| `prop...`, `paddle...`, `oar-port`, `oar-stbd` | drehen sich oder rudern, falls das Modell kein eigenes `animateBoat` hat |
| `cleat-bow`, `cleat-stern` (`-port`, `-stbd`, `cleat-mid`) | leere Punkte, an denen die Festmacher beginnen |
| `wake` | das Modell hat eigenes Kielwasser, dann zeichnet das Modul keins |

Liefert ein Schiffs-Modul `animateBoat(group, time, { speed, moored, sway })` und `setSails(group, on)`, ruft `boat-view.js` beide auf.

## `boat-anim.js` direkt benutzen

```js
import { addBoat, berthFromPlatz } from './render/boat-anim.js';
import { HAFEN } from './data/harbor.js';

const a = addBoat(game, gruppe, { id: 17 });
a.place(x, z, heading);                                    // sofort setzen
await a.sailTo([{ x: 10, z: -40 }, { x: -20, z: -30 }]);   // Kurs abfahren
await a.dock({ x, z, heading, kind: 'buoy' });              // an eine Boje
await a.dock(berthFromPlatz(platz, stufe, HAFEN));          // in eine Box oder längsseits
await a.undock([{ x: 0, z: -60 }], { sails: true, remove: true });
a.moorAt(berth);                                            // beim Laden sofort fest
```

Platzarten: `box`, `finger` (Bug zum Steg, rückwärts raus), `stirn`, `kai`, `fischer` (längsseits, `side` = +1 Steg an Steuerbord, -1 an Backbord, `berthFromPlatz` ermittelt das aus den Steglinien), `buoy`.

Seegang und Wind für Ereignisse: `game.boatAnim.setSea(0 bis 1)`, `game.boatAnim.setWind(ausGrad, stärke)`, geschützte Bereiche über `game.boatAnim.setShelter((x, z) => 0 bis 1)`. Hat die Landschaft `game.water.heightAt(x, z, t)`, schaukeln die Boote mit diesen Wellen.

**Ereignisse** (für Ton und Figuren): `boat:line` `{ on }`, `boat:sails` `{ up }`, `boat:moored` `{ berth }`, `boat:cast-off`, `boat:left`, `boat:horn` (XL, XXL; Ablegen mit Horn spielt `audio.js`), `boat:hold`, `boat:clear` `{ berth }` (Boot ist aus seinem Platz heraus; `boat-view.js` meldet es den Spielregeln als `boot:aus-box` `{ id }`). Alle mit `{ id, size, kind, x, z }`. Vor dem Loswerfen wartet das Boot auf `game.people.anBord(id)`, höchstens 20 s.

## Verkehr und Warteplätze

- **Abstand halten:** Wer hinter einem anderen Boot in dieselbe Richtung fährt, bremst und hält Abstand. Liegt etwas im Weg (entgegenkommend, querend, an der Boje), weicht das Boot seitlich aus, entgegenkommende Boote beide nach Steuerbord. Stehen sich zwei Boote gegenseitig im Weg, hat wie im echten Hafen das auslaufende Vorrang, sonst das, das näher am Ziel ist (`priorityOver`). Kurz vor dem Liegeplatz wird nicht mehr ausgewichen, nur gewartet. Bei echter gegenseitiger Blockade (A wartet auf B wartet auf A) setzt nach 12 s Stillstand ein einlaufendes Boot der Kette ein bis anderthalb Bootslängen zurück (nur über freies Wasser, an keinem Boot vorbei), wartet kurz und plant seinen Weg neu (`zuruecksetzen()`); dasselbe Boot höchstens alle 25 s. Auslaufende setzen nie zurück. Nur wenn keiner zurücksetzen kann, fährt ein Boot kurz ohne Regeln weiter (Durchlass); wer nur in einer Schlange steht, wartet (`traffic()` und `festgefahren()` in `boat-anim.js`). Liegen zwei Rümpfe nach einem Durchlass noch ineinander, darf das Boot weiter, das sich dabei vom anderen entfernt. **Kurswächter Ufer:** Läge beim Fahren eine Rumpfecke an Land (Bug und Heck schwenken in Kurven und beim seitlichen Ausweichen über die Bahn hinaus, geprüft mit dem Kurs, den der Rumpf wirklich hat, genau am Gelände über `mgr.wasser`), rückt das Boot seitlich ins freie Wasser, sonst zurück auf die Bahnmitte; ist die Bahnmitte von einem Boot belegt, wartet es (`rumpfAnLand` in `boat-anim.js`). Längsseits am Kai rückt die Liegeposition entlang oder quer ins Wasser, wenn ein langes Schiff sonst auf Kaimauer oder Molenende läge (`finalPose`).
- **Start:** Neue Boote beginnen außerhalb des Bildes am Rand des befahrbaren Wassers, verteilt auf mehrere Richtungen (siehe Fahrwasser), an einer Stelle, an der gerade kein anderes Boot ist (`freierStart`). Danach rückt der Start auf dem Weg vor bis kurz vor den Bildrand (`naeherStart`, höchstens bis 40 m vor die Boje): Was niemand sieht, fährt das Boot nicht, die Anfahrt dauert bei jeder Kamera etwa gleich lang. Kommen mehrere zugleich, laufen sie im Abstand von 3 bis 9 s los; bis dahin ist das Boot unsichtbar und taucht erst auf, wenn am Startpunkt kein anderes Boot ist (`dock` mit `einfahrt`, `EinfahrtWarten`). Alle Boote, die von einem Platz losfahren (Gäste abends, Dauerlieger und Tagesausflüge morgens, Wartende von Boje und Anker zur Box), haben einen gemeinsamen Ablegetakt: Unmittelbar vor dem Leinenloswerfen fragt jedes Boot, ob es an der Reihe ist, 6 bis 9 s Spielzeit Abstand; warten mehr als zehn, rückt der Takt auf 4 s (`undock`/`dock` mit `takt`, `ablegeTakt` in `boat-view.js`). So fahren auch bei 8x und "Alle einweisen" nie mehrere zugleich in die Einfahrt. An Boje und Ankerplatz kommt das Boot gegen den Wind, liegt der Anlauf dann über Land, aus der nächsten freien Richtung (`bojenKurs`).
- **Eine Boje, ein Boot:** Ist die Boje der Spielregeln noch belegt, nimmt das Boot die nächste freie; sind alle belegt, ankert es luvseitig vor der Bojenreihe (`warteplatz`). Boote liegen quer zur Bojenreihe nebeneinander und schwojen nur so weit, wie Platz zur Nachbarboje ist.
- **Box frei:** Ein zugewiesenes Boot bleibt an der Boje, bis das vorige Boot die Box verlassen hat (`dock(berth, { waitFor })`).
- **Anlegen:** Kleine Boote brauchen von der Boje zur Box etwa 8 s, beschleunigen zügig und bremsen kräftig ab. Beim Ankommen taucht der Bug kurz ein, jede Leine klickt (`sound` `leine-einrasten`), die Box blitzt einmal hell auf (0,9 s in echter Zeit, damit man ihn auch bei 3x und 8x sieht).
- **Zuweisen:** Passende Plätze leuchten in der Form der Box selbst (`game.stege.highlight`), der eingerastete Platz sonnengelb. Boote lassen sich erst antippen und ziehen, wenn sie an der Boje fest sind.

## Von See und wieder hinaus

- **Seezugänge:** Neue Boote beginnen weit draußen auf See, außerhalb jeder Zoomstufe, an einem der Seezugänge des Geländes (`game.gelaende.seezugaenge(stufe, { tiefeM })`, 2 m für kleine, 4 m für große Boote; Zugänge mit `umweg` werden nicht genommen). Die Richtung folgt der Herkunft aus den Spielregeln (Zugänge nach Himmelsrichtung geordnet), nie zweimal hintereinander derselbe Zugang. Das Boot fährt den groben Seeweg des Zugangs bis vor die Einfahrt (`dock(..., { see })`, Wege halten mindestens 12 m Abstand zu Land), ab dort sucht die feine Karte den Weg zur Boje. Abreisende Gäste und mehrtägige Törns fahren denselben Weg rückwärts hinaus (`undock(..., { see })`) und verschwinden am Zugang. Ohne Seezugänge (ältere Gelände, Tests) gilt der alte Start am Kartenrand (`freierStart`, `naeherStart`).
- Abfahrende Boote verschwinden erst am Seezugang; wer beim Ablegen gar nicht zu sehen ist, ist sofort fort.
- Zeitraffer: Außerhalb des Bildes fahren Boote auf freier Strecke viermal so schnell, auf dem Seeweg 24-mal (`boat.zeitraffer`); große Schritte werden geteilt (höchstens 1,2 s je Teilschritt), damit kein Boot eine Kurve abschneidet. Wer ganz herausgezoomt zusieht, sieht die Boote in echtem Tempo von weit draußen kommen.

## Wartebojen und Ankerfeld (Stufe 1 und 2)

- Die Wartebojen liegen als kompakter Block (1 x 3, 2 x 2 oder 2 x 3) seitlich neben dem Stegfeld, nahe am Ufer, nie weiter hinaus als die Stegfront. Das Ankerfeld liegt außen daneben. Beide halten Abstand zum Korridor von der Stegfront zur Durchfahrt (`natur().route`), so bleibt der Weg zwischen Einfahrt und Boxen frei (Jorven, 14.11.).
- Lage je Gelände und Seed: `warteplaetze(stufe, region)` in `landschaft/gelaende.js` sucht die Seite und Lage, an der der Block am nächsten am Stegfeld in tiefem Wasser liegt (Schwoikreis mindestens 2 m), und ein Ankerfeld mit mindestens 8 Plätzen (lieber kleiner als im Weg). Der Uferstreifen des Paddlers und die Seerunde (`data/verkehr.js`) bleiben frei. Passt nichts, gelten die alten Lagen vor den Stegen. Gemessen über 10 Küstenformen x 20 Seeds (Ostsee): Bojen seitlich in 97 % (Stufe 1) und 95 % (Stufe 2), Ankerfeld neu in 87 % und 86 %.
- Im Fahrwasser kosten Bojen (14 m, Kosten 8) und Ankerplätze (Schwoikreis plus 4 m, Kosten 6) deutlich mehr als freies Wasser: Durchfahrende meiden sie.
- Molenköpfe samt Steinschüttung (terrain.js, Steine bis 0,95 Breiten um den Kopf) und die Molen selbst sind hart in der Karte.

## Nacht und Abreise

- Nachts brennt an Booten an Boje oder Anker ein weißes Ankerlicht oben am Mast (`game.landscape.licht.zustand.nacht` über 0,35).
- Nachts abgerechnete Gäste (`sim:departed`) bleiben sichtbar in der Box, bis am Vormittag `boot-faehrt` kommt. Nach dem Laden eines Spielstands sind sie weg.

## Leistung

Ein einziger `onTick` für alle Boote, keine Speicheranforderungen pro Bild. Leinen liegender Boote werden auf Touch-Geräten nur jedes zweite Bild nachgeführt. Kielwasser und Schaum teilen sich Geometrie und Material.

Ruhig liegende Boote zeichnet `render/boot-lod.js` je nach Entfernung gesammelt (ein Netz je Boot oder ein Block für alle fernen) und lässt sie im Shader mit derselben Formel schaukeln; dann rechnet `apply()` für sie nichts (`BoatAnim.lodRuht`, `lodRuhig()`). Wer das Schaukeln hier ändert, zieht `SCHAUKEL_GLSL` dort mit. Siehe [leistung-boote.md](leistung-boote.md).

## Fahrwasser: Wege aus der Karte des Geländes

Seit dem Gelände-Umbau (Thread "Boote ums Gelände herum führen") gibt es keine festen Wegpunkte mehr. Jede Fahrt wird beim Losfahren aus einer Karte berechnet (`web/js/world/fahrwasser.js`, reine Rechnung ohne Three.js):

- **Karte:** Raster mit 1,5 m Zellen über x -430,5..320, z -361..140 (Weltmeter, damit jede Seebrücke drinliegt). Je Zelle Wassertiefe aus `game.landscape.tiefeBei` und Abstand zum nächsten Hindernis. Hindernisse sind Land, Strand, Molen, Inseln und Felsen der Geländeform (aus der Tiefe), alle Steglinien der Stufe mit Breite und Pfählen, alle Liegeplätze als Rechtecke (aus `HAFEN`, also mit Stegbild), die Seebrücke dort, wo das Gelände sie hinlegt (`seebrueckeStrecke` aus `landschaft/strand.js`, gedreht oder gar nicht), und ab Stufe 6 die Liegewannen der Großschiffe (`GROSSE_GAESTE` in `data/verkehr.js`). Wartebojen und Ankerplätze sind weiche Zonen, die Wege nach Möglichkeit meiden. Außerhalb des Rasters gilt offenes Wasser.
- **Neu bauen:** bei `stufe`, `stege` (Steg gekauft), `stegbild`, `landschaft:geaendert` und anderer Geländeform, sofort. Laufende Fahrten planen dann ab ihrer Position neu.
- **Weg:** A* für das jeweilige Boot. Abstand `r` = halbe Breite + Rand + 15 % der Länge (Bug und Heck schwenken in Kurven aus), Tiefe = Tiefgang + 0,3 m. Nur am Anfang und Ende (Gasse vor der Box, beim Ablegen) darf es bis auf Rumpf + 0,35 m eng werden, das kostet viel. Danach geglättet (jede Gerade prüft jede Zelle, die sie berührt) und, wo Platz ist, bis 3 m nach Steuerbord versetzt. Gibt es keinen Weg mit vollem Tiefgang, fährt das Boot lieber flach als über Land (`flach: true`).
- **Anlegen:** Der Drehpunkt vor der Box (`approachPoints`) wird nur auf freiem, tiefem Wasser gewählt (`game.boatAnim.setFrei`), von dem die Gerade bis vor die Box frei ist (`setSicht`), weit draußen und seitlich, sonst näher an der Box.
- **Bojenwechsel:** `boot:boje` { id, boje } (Stufenausbau mit weniger Bojen) lässt das Boot per Wegsuche an die neue Boje verholen.
- **Engstellen:** Wo zwei Boote nicht aneinander vorbeipassen, erkennt die Karte eine Engstelle mit Achse. Davor fragt das Boot eine Einbahn-Freigabe an (`boat-channel.js`, aus Jorvens Engpass-Patch): bis drei Boote gleicher Richtung als Konvoi, Gegenverkehr wartet in Reihenfolge davor. Auslaufende haben Vorrang: Ist die Engstelle frei, bekommt die Richtung des ältesten wartenden Auslaufenden die Freigabe, und Einlaufende warten vor der Engstelle, solange in Gegenrichtung ein Auslaufender wartet. Die Freigabe gilt nur in der Engstelle; gewartet wird eine Bootslänge plus 6 m davor, damit der Gegenverkehr herauskommt. Wer nicht mehr fragt, fällt nach 20 Bildern aus der Schlange; nach 120 s Warten fährt das Boot trotzdem. Hält ein Boot die Engstelle und wartet sein Hindernis genau davor, gilt das als Blockade (`festgefahren`). Ein Boot gibt seine Engstellen frei, sobald es festgemacht hat.
- **Ohne Verkeilen (W2-09, 23.12.2026):** Wer vor einer Engstelle wartet, hält Abstand nach seinem Platz in der Schlange (`wartePlatz` in `boat-channel.js`): je Wartendem davor in derselben Richtung 9 m weiter draußen vor der Hafeneinfahrt (höchstens 60 m), 4 m vor inneren Engstellen (höchstens 30 m). So warten Einlaufende aus verschiedenen Richtungen gestaffelt auf ihren eigenen Wegen statt als Traube vor den Molen. Steckt ein Auslaufender hinter einem Einlaufenden, der auf Freigabe wartet, ist das eine Blockade über die Freigabe (`festgefahren`): nach 4 s setzt der Einlaufende zurück (Auslaufende haben Vorrang). Der Notfall-Durchlass dauert so lange, dass das Boot aus dem Stand eine Länge weit kommt (4 bis 12 s). Harte Regel: Ein einlaufendes Boot, das ein anderes schon berührt, darf sich draußen vor der Einfahrt und auf See davon entfernen, aber nie tiefer hinein. Im Becken gilt das nicht: Dort verkeilten sich sonst zwei Anleger, die sich vor benachbarten Plätzen streiften. Auslaufende lösen sich wie bisher (streng gerechnet steckten zwei Auslaufende an der Übergabe zum Seeweg fest). Gemessen und verworfen: Auslaufende zurücksetzen lassen, wenn sie sich zu zweit, zu dritt oder im Kreis sperren (Küste 4 Stufe 6 doppelt so viel Stehzeit).
- **Rinnen auf See (W2-09):** Draußen auf dem Seeweg kennt die Karte keine Engstellen. `render/see-engen.js` tastet jeden Seeweg beim Losfahren ab: Wo das tiefe Wasser (ab 2,5 m) quer zur Fahrt schmaler als 26 m ist, liegt eine Rinne. Die Mitte der Rinne bestimmt ihre Nummer (`see:<zelle>`), so finden Ein- und Auslaufende auf ihren versetzten Bahnen dieselbe Engstelle. Freigabe wie in der Karte, Konvoi bis 6 Boote, nach 300 s fährt ein Wartender trotzdem. Prüfung `tests/engstellen.test.mjs`.
- **Große Gäste (W2-09):** XL und XXL fahren beim Anlegen bis vor die Mole Marschfahrt und gehen erst ab gut einer Länge plus 20 m vor der Einfahrt auf Hafenfahrt (ohne Molen: in den letzten 120 m).
- **Wartebojen (W2-09):** Eine Boje gilt nur als belegt, solange ein Boot dort liegt, sie ansteuert oder noch daneben steht. Die Vergabe (`reserviert`) gilt für die ganze Anfahrt, bis das Boot an einem anderen Platz liegt oder einen anderen ansteuert. Prüfung `tests/specs/engstellen.spec.mjs`.
- **Still liegende Boote:** Boote an Boje und Anker und wartende Boote gehen beim Planen als Zusatzkosten in den Weg ein (`route` mit `boote`): Wege führen um sie herum, nicht durch das Ankerfeld hindurch.
- **Richtungen:** Ankünfte und Abfahrten verteilen sich auf die Abschnitte des Kartenrands, die das Boot erreichen kann (Westen, Nordwesten, Norden, Nordosten, Osten), ohne zweimal hintereinander denselben. Trägt `boot-kommt` ein Feld `herkunft` (0 = Westen bis 1 = Osten, aus den Spielregeln), gilt das. Ist der See für die Größe nicht mit dem Meer verbunden, kommen die Boote von den entfernten Enden des Sees.
- **Tagestörn:** Die Runde liegt auf dem freiesten Wasser in der Nähe des alten Punkts, der Kreis nur so groß, wie dort Platz ist.
- **Tagestörn eines Gastes, der noch nicht am Platz liegt (23.12.2026):** Die Spielregeln führen einen zugewiesenen Gast sofort als fest. Wartet sein Boot noch auf der Reede (Hafensignal Rot, ab Stufe 5) oder ist es noch auf der Anfahrt, fällt der Törn aus (`toerns.js`, `e.toernAus`): Das Boot fährt weiter zu seinem Platz, auch die Rückkehr ändert nichts. Kommt die Rückkehr, bevor das Boot draußen ist, dreht es keine Runde mehr. Vorher drehte es auf dem Weg ab, kreiste vor dem Hafen und kam bis zur Abreise nicht herein.
- **Enge Gasse (W2-10, 23.12.2026):** Sitzt der Start in einer kleinen Tasche (unter 400 Zellen, zum Beispiel die Gasse von Steg F bei Stegbild 8 ab Stufe 7), sucht `route` den Weg noch einmal mit 0,3 m engerem Mindestabstand. Vorher endete der Weg nach dem Ablegen in der Gasse, und das Boot fuhr von dort gerade über Stege, Kai und Land zum Tagestörn.
- **Anlegen längsseits am Gassenende (W2-10):** Liegt der Anlauf von achtern auf Land (genauer Geländetest `mgr.wasser`, nicht nur die Karte), kommt das Boot von der Seite, von vorn (`anlaufVonVorn`) oder mit gekürztem Anlauf.
- **Ankerplätze (W2-10):** Findet die Ringsuche im Ankerbereich keinen Platz, sucht sie enger (60 %, 40 % Abstand) und nimmt sonst die mittlere Warteboje, nie mehr einen ungeprüften Platz an Land. Ankerplätze im Korridor der Besuchsschiffe (`game.besuchsKorridor(x, z, r)` aus `render/services-besuch.js`, alle Fahrten der Stufe, je Karte im Spieltakt Schiff für Schiff gerechnet) werden nicht vergeben.
- **Vorbeifahrer und Besuchsschiffe (W2-10):** `vorbeiWeg` hält Abstand zu Wartebojen, Ankerplätzen und Bojenfeld (Schwoikreis plus halbe Breite plus 6 m). Das Kreuzfahrtschiff sucht seinen Drehkreis erst außerhalb aller Bojen und Ankerplätze (`verholWeg`, erster Durchgang), erst danach wie früher.
- **Für andere Module:** `game.fahrwasser.weg(von, nach, { breiteM, tiefgangM })` → `{ ok, punkte }`, `game.fahrwasser.befahrbar(x, z, radiusM, tiefgangM)`, `game.fahrwasser.karte`.

### Prüfen

- `node --test tests/fahrwasser.test.mjs`: jeder Liegeplatz in Stufe 1 bis 6, allen 13 Stegbildern und allen 10 Geländeformen ist von der Warteboje erreichbar, der Kartenrand ist von der Boje erreichbar, Bahnen und Binnensee-Runde der Vorbeifahrer liegen in jeder Form auf Wasser, kein Weg kommt Land, Steg oder Liegeplatz näher als Rumpf + 0,35 m, Bojen und Ankerplätze liegen frei, Engstellen und Freigabe. Plätze, die nur über zu flaches Wasser erreichbar sind, stehen als Hinweis in der Ausgabe.
- `node tools/fahrwasser-pruefen.cjs --stufen 1-6 --stegbilder 0-12 (oder 0,7,12) --sekunden 40 [--geraet handy] [--bilder ordner]`: spielt jede Kombination mit Tempo 8x und vollem Hafen und zählt in jedem Bild Rümpfe auf Land, auf Stegplanken, Rumpf in Rumpf und Notfall-Durchlässe (Vorbeifahrer getrennt). Braucht `cd tests && npm ci`.

## Offen

- Vorbeifahrer auf See (`render/boats/verkehr.js`) fahren auf `game.fahrwasser.vorbeiWeg(info)`: von einem Randabschnitt der Karte zu einem anderen, mindestens 25 m + 0,3 Länge von jedem Liegeplatz, große Schiffe mit höchstens 4,5 m Tiefgang (die See ist am Rand 5 bis 7 m tief). Die festen Bahnen in `data/verkehr.js` gelten nur noch ohne Karte (Testseiten). Die Binnensee-Runde weicht Inseln aus (`rundeImWasser`).
- Besuchsschiffe (`render/services-besuch.js`): Der Teil im Hafen kommt aus `data/besuchswege.js`, der Teil draußen aus `game.fahrwasser.seeWeg(von, { breiteM, laengeM, tiefgangM, groesse, nahBei })`. Neue Karte: Wege neu, sobald das Schiff am Platz oder draußen ist. Zum Prüfen: `game.besuchsWege()`, `game.besuchsPosen()` und `node tools/grossschiffe/pruefen.cjs`.
- **Großschiffwege (P84, 15.11.):** `seeWeg` sucht den Weg für Besuchsschiffe auf einem groben Raster (8 m) über den ganzen Außenring (`game.gelaende.aussenRect`) bis an dessen Rand, also weit hinter jede Zoomstufe und unabhängig davon, wohin die Kamera gerade schaut (`grosserSeeweg` in `boat-view.js`). Innerhalb der Fahrwasserkarte zählen wie bisher Stege, Molen und Pier, draußen der Abstand zum Ufer aus dem Gelände: hart Rumpfbreite plus Rand, lieber ein Viertel der Schiffslänge (der Weg hält sich in der Mitte von Seegatt und Förde). Der Weg wird über eine Schiffslänge geglättet, damit ein 180 m Schiff keine Knicke fahren muss. Nur wo das gar nicht geht, bleibt der alte Weg (Kartenrand und ein Stück hinaus) als Rückfall. `game.fahrwasser.freiRadius(x, z, tiefgangM)` sagt, wie viel freies Wasser rund um einen Punkt ist.
- **Verholen mit Schleppern (P84 Teil 2, 20.11.):** Kreuzfahrtschiff, Korvette und Minenjagdboot, die achteraus ablegen, werden mit Liegekurs an einen Punkt geschoben, an dem der ganze Drehkreis (halbe Länge plus 3 m) frei von Land, Stegen und Plätzen ist, und drehen dort (`verholWeg` in `render/services-besuch.js`). Gibt es keinen, fahren sie achteraus bis zum ersten freien Drehkreis auf dem Weg nach See; jede Fahrt wird durchgerechnet, Land schließt sie aus, fremde Liegewannen (Traditionssegler vor Anker, Seebrücke) zählen 20-fach. Ein- und Ausfahrt nutzen denselben Weg.
- **Verholen ohne Berührung (29.11.):** Jede Verholfahrt wird in Schritten von rund 2 m durchgerechnet (vorher 120 Schritte über die ganze Fahrt, zwischen zwei Schritten lagen 10 m und mehr; das Eindrehen über Pier P fiel durch). Die Schlepper schieben das Schiff bis 320 m achteraus und bis 150 m quer, auch über Eck (erst längs, dann quer oder umgekehrt), damit es erst ganz an der Pierspitze vorbei ist. Ist zwischen Pier, Stegen und Ufer kein Platz, um die Mitte zu drehen (Bodden, Küste 4), drehen sie es um einen Punkt auf der Längsachse, meist den Bug (`DREHPUNKTE`, `drehUm`); danach fährt es eine halbe Länge gerade achteraus und hängt sich an den Weg nach See. Wartebojen wiegen nur leicht (das Schiff darf über eine freie Warteboje), jeder Steg- oder Pierkontakt schließt eine Fahrt praktisch aus. Prüfen: `node tools/grossschiffe/pruefen.cjs --stufe 8 --kuesten 1-15 --seeds 1,2,3` (zählt seit PR 512 Stege, Pieren und fremde Wannen als Fund; wartet seit 29.11., bis der Spielstand die Stufe hat, sonst plante das Schiff unter Last ohne Pier P).
- **Große Schiffe am Kai (P84 Teil 2, 20.11.):** Liegt hinter einem Kaiplatz Land (Mole), kommt ein XL-Schiff von vorn, dreht auf freiem Wasser auf der Stelle (`DrehTask`), geht seitlich auf die Linie querab und rückwärts heran (`anlaufVonVorn` in `render/boat-anim.js`). Beim Ablegen fährt es erst geradeaus an der Kante entlang und dreht erst, wo der Drehkreis frei ist. Prüfung: `rumpfWegFrei` gegen die Fahrwasserkarte.
- **Große Vorbeifahrer draußen (P84, 20.11.):** Findet `vorbeiWeg` in der Fahrwasserkarte keinen Weg für ein XXL-Schiff (Küste 4: beide Kartenränder liegen im Bodden), fährt es draußen am Außenring auf dem groben Raster vorbei, nie durch die Karte (`vorbeiWegDraussen`). Jeder Vorbeiweg wird alle 4 m gegen flaches Wasser geprüft, auch das Stück hinter dem Kartenrand. Die Rumpfprobe von `grosserSeeweg` merkt sich die Tiefen auf 1 m genau, ein Seeweg im Bodden braucht so unter 1 s statt rund 10 s. Test: `tests/specs/grossschiffe.spec.mjs` ("vor dem Bodden").
- **Fahren der Besuchsschiffe:** Bug und Heck liegen auf dem Weg (Kurs = Sehne über die Schiffslänge), der Rumpf rückt in Kurven halb nach innen, so weicht er nirgends weit vom Weg ab. Wer achteraus ablegt (Kreuzfahrtschiff, Korvette, Minenjagdboot), fährt erst gerade aus seinem Platz (halbe Länge plus Breite, sonst ein Drittel oder ein Sechstel der Länge: die erste Strecke, bei der der Rumpf auf dem ganzen Weg kein Land berührt, `game.fahrwasser.rumpfAnLand`), dann achteraus weiter bis zum ersten Wendeplatz mit freiem Wasser im Umkreis der halben Länge, dreht dort auf der Stelle und fährt Bug voraus hinaus. Diese Schiffe drehen genau mit der Sehne, ohne Verzögerung; eingelaufen wird Bug voraus auf derselben Linie. Außerhalb des Spielbereichs (`spielRect` plus 60 m) fahren die Schiffe viermal so schnell, das Stück im Bild dauert so lange wie vorher.
- Die Kartensignatur enthält Geländeform und Seed (`game.gelaende.aktuell()`), keine festen Punkte auf See.
- Restliche Berührungen beim Anlegen in Stufe 4 (Stege C und B, Handy) und vereinzelt Rumpf an Rumpf in vollen Gassen.

## Dauerlieger

Bei `dauer:auslaufen` `{ id, platzId, tage }` legt der Dauerlieger ab und fährt (ab Stufe 3 durch den Durchstich) aufs Revier. Bei `tage = 0` dreht er dort unter Segeln oder Motor Runden, bei mehrtägigen Törns fährt er aus dem Bild. Bei `dauer:einlaufen` `{ id, platzId }` kommt er zurück (oder vom Rand herein) und legt wieder an seinem Platz an.

## Bezahlt-Wimpel

Hat ein Gast sein Liegegeld bezahlt (`game.sim.istBezahlt(id)`), weht am Bug ein Wimpel (gut ein Viertel der Bootslänge, weiß umrandet, über Persenning und Kajüte) an einem Stab, wie das Band oder der Aufkleber, den man im echten Hafen nach dem Bezahlen an den Bugkorb hängt. Die Farbe wechselt jeden Spieltag (Gelb, Blau, Rosa, Orange, Lila, Türkis, Zitronengelb), so sieht man auf einen Blick, wer für heute bezahlt hat. Rot und Grün sind ausgespart, die gehören den Platzschildern. Dauerlieger und Boote an der Boje bekommen keinen Wimpel. Der Wimpel springt beim Bezahlen kurz auf und flattert im Wind (`boat-view.js`, Gruppe `bezahlt-band` am Bootsmodell). Er erscheint im selben Bild wie das Kassieren. Gäste, die nachts abgerechnet wurden, liegen bis zum Ablegen am Vormittag noch in der Box und tragen den Wimpel bis dahin: Abgerechnet heißt bezahlt, was offen war, holt nachts der Hafenmeister. Die Regel steht in `render/wimpel-regel.js` (Test `tests/wimpel.test.mjs`).

## Fremde Schiffe als Hindernis

Schiffe, die ein anderes Modul bewegt (Besuchsschiffe der Services), melden sich mit `game.boatAnim.hindernis(group, { laenge, breite })` an. Der Aufruf gibt eine Funktion zum Abmelden zurück.

- boat-anim liest jedes Bild die Weltlage und `rotation.y` der Gruppe. Der Bug liegt lokal bei +x, Länge und Breite sind in Metern. Fehlen sie, misst boat-anim das Modell selbst.
- Eine Gruppe mit `visible === false` (auch über einen Elternknoten) oder ohne Elternknoten zählt nicht.
- Boote weichen dem Schiff aus, halten Abstand und warten davor. Sie fahren nie hinein, auch nicht im Notfall-Durchlass nach langem Stillstand.
