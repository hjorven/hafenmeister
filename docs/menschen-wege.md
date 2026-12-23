# Wege der Menschen auf dem Gelände

Stand: 23.12.2026. Status: gepflegt. Fund B aus dem Arbeitsplan: Die Menschen liefen auf festen Koordinaten (alte Nehrung, Uferweg, Dorfstraße) und damit auf den neuen Küsten teils durch Wasser oder ins Leere.

## Wie das Wegenetz entsteht

Code: `web/js/people/netz.js` (ohne Three.js), aufgerufen von `web/js/render/people.js`.

1. **Bodenraster** über den Laufbereich (x -420 bis 430, y -200 bis 520, alle 3 Planeinheiten = 1,9 m) aus `punkt()` des Geländes: Höhe und Bodenart. Begehbar ist trockenes Land ab 0,2 m über dem Wasser (darunter nasse Wiese und Pfützen), nicht Schilf, Steinschüttung oder Watt. Die erste Zelle am Wasser bleibt frei (1,9 m Abstand), damit niemand an Kaikanten oder am Strand ins Wasser tritt. Das Raster wird je Stufe, Region und Küste gemerkt (erster Aufbau rund 0,3 bis 0,8 s, danach 50 bis 100 ms).
2. **Kosten je Boden:** Wege und Pflaster 0,55, Wiese 1, Sand 1,1, Dünen 1,5, Wald 1,8, Felder 2,2 bis 2,4. Die Leute bleiben so auf Wegen und laufen nicht quer durchs Rapsfeld.
3. **Hindernisse:** Grundrisse aller Gebäude, Services und Anlagen (jedes Bauteil über 1 m Höhe, mit 0,9 m Abstand), Deko-Stücke, die Dorfhäuser und die Häuserzeile aus `landschaft/vielfalt.js` (je Stufe, sobald `dorfWachstum` und `hafenortZeile` da sind), Kirche, Mühle und Höfe.
4. **Laufnetz:** ein Knoten je 6 Planeinheiten auf freiem Boden, Kanten zu den acht Nachbarn nur bei freier Sicht über begehbaren Boden und ohne Hang über 0,55 m je Meter. Dazu Stege, Kais und Piers aus `data/harbor.js` (je Stegbild), die Molen aus `gelaende.js` und die Seebrücke aus `landschaft/strand.js` als Linien; ihre Enden hängen am nächsten Laufknoten (höchstens 11 Einheiten weg).
   **Nur Gebautes (seit 21.11.2026):** Im Spiel kommen Stege und Liegeplätze nicht direkt aus `data/harbor.js`, sondern aus `game.stege.gebaut()` (`render/stege.js`): genau die Stegstücke und Plätze, die als Steg im Wasser stehen (Start, gekaufte Stegprojekte, Stufenausbau). Bauplätze, Stegprojekte späterer Stufen und das Stück hinter dem letzten gebauten Platz fehlen im Netz; die Aussicht liegt am gebauten Ende. `render/stege.js` meldet jede Änderung mit dem Ereignis `stege` (Kauf, Ausbau, Laden, neues Spiel), `render/people.js` baut das Netz dann neu, ohne dass jemand springt. Ohne Spielregeln (Testansicht `?stufe=n`, Tests ohne `gebaut`) gelten alle Stege der Stufe.
5. **Ziele:** Türen der Gebäude, Steg- und Molenköpfe, Seebrückenkopf, Strandplätze auf Sand außerhalb des Hafens mit Badestelle im flachen Wasser davor (dahinter muss offenes Wasser liegen, kein Bach), dazu Aussichtspunkte am Ufer für Küsten ohne Sandstrand.
   **Landanschluss (seit 23.12.2026, Welle 2 W2-07):** Eine Stegwurzel sucht bis 24 Einheiten weit nach Land; liegt kein Laufknoten nah genug (Kaimauer vor dem Ufer, Gebäude dahinter), führt ein Landgang auf gerader Linie zur nächsten freien Bodenzelle, nie durch ein Gebäude; sonst hängt die Wurzel am nächsten anderen Steg oder Kai. Kais haben alle 12 Einheiten einen Zugang zum Land dahinter. Molen sind begehbar, Wellenbrecher ab Stufe 4 (Seenotretter, Außenhafen); Enden von Seepiers hängen an Kai und Mole. Getrennte Landstücke (Steilhang, Deich, Nordsee-Küsten 11 und 15) verbinden kurze Treppen und Uferwege (bis 48 Einheiten, 12 m Höhe, nur über trockenes Land).
5a. **Dienste ohne feste Tür** (Läden, Fischhalle, Segelclub, Räucherei, Ausrüster, Segelmacher, Hafenbad, Seenotretter, Museumshafen, Werft): Die Tür liegt vor dem Grundriss an der Seite, von der ein Laufknoten frei zu sehen ist, am liebsten mittig. Liegt sie in einer Tasche zwischen Gebäuden ohne Weg zum Ort, nimmt das Netz die nächstbeste Seite. Am selben Ziel verteilen sich die Leute (`P.VERTEILEN`, höchstens `P.ZIEL_PLAETZE` je Ziel).
6. **Woher die Leute kommen:** Spaziergänger aus Dorfhäusern, Wohnhäusern und von den Straßenenden am Kartenrand; Badegäste von der Wiese hinter dem Strand.

`netz.weg(a, b)` sucht mit A* und zieht den Weg danach gerade, aber nur über gleich guten Boden. Auf dem Boden folgt die Figur beim Gehen der Geländehöhe.

## Prüfen

- `node --test tests/menschen.test.mjs`: alle Stufen, alle Küstenformen in Stufe 1 und 6: jeder Weg zu Toilette, Kiosk und Restaurant nur über trockenes Land und nie durch einen Grundriss, Strandplätze an Land, Badestellen im flachen Wasser.
- `tests/specs/menschen-stege.spec.mjs` (Browser): echtes Spiel Stufe 1 bis 6 ohne gekaufte Stegprojekte, nach einem Kauf, nach Speichern und Laden und im Einstieg: kein Wegknoten, kein Platz und keine Figur auf einem ungebauten Steg (am PC zusätzlich zwei weitere Küsten und Stegbilder).
- Selbstprüfung im Netz: `netz.ohneLand` (Liegeplätze ohne Weg an Land), `netz.ohneWeg` (Ziele, zu denen Gebäude den Weg sperren) und `netz.inseln` (Ziele auf Land ohne Verbindung im Gelände). Die ersten beiden sollen leer sein; im Browser meldet die Konsole `[menschen] ... ohne Weg an Land`. Der Browser-Test "Stufe 4 bis 9" baut alle Dienste der Stufe wie im Spiel und prüft alle drei Listen.
- Im Spiel: `?stufe=4&leute=voll&gelaende=N&seed=S` belegt alle Plätze. Gemessen über alle zehn Küsten (Stufe 1, 3, 5, 6, mit Stegbild): keine Figur im Wasser.
- Vorschaubilder: `/mnt/project-files/menschen/gelaende/`.

## Bekannte Grenzen

- Slip-Lücke: Seit W2-05 reicht die Kaifläche bis y 4, aber erst ab x -150. Westlich davon liegt weiter ein Wasserstreifen; je nach Spielstand-Seed schließen Gebäude dort eine Tasche ein, und Steg F (F02) oder der Grillplatz haben keinen Weg zum Ort. Der Browser-Test führt beide als Ausnahme `SLIP_LUECKE` (Restfund für ein Gelände-Folgepaket).
- Küste 1 Seed 3 Stufe 4: der Wellenbrecher mit der Seenotretter-Station liegt auf einer Insel im Gelände (steht in `netz.inseln`), ab Stufe 5 führt die Westmole hin.
- Treppen und Uferwege sind Wege im Netz ohne eigenes Treppenmodell.
- Steilküste, Förde, Watt und Schären haben kaum oder keinen Sandstrand; dort gibt es keine Badegäste, nur Aussichtspunkte am Ufer.
