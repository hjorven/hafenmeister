# Bauen mit Vorschau

Stand 13.11.2026 (Roadmap P18). Status: gebaut. Code: `web/js/ui/bauen/` (Oberfläche, 3D) und `web/js/ui/bauen-rat.js` (Rechenteile ohne Browser, getestet in `tests/bauen.test.mjs`).

## Ablauf im Spiel

1. **Bauen** öffnet den Baumodus. Die Spielzeit hält an, damit man in Ruhe plant, und bleibt stehen, solange das Baumenü offen ist: Leertaste, F oder die Zeitknöpfe lassen sie nicht mehr hinter der Vorschau laufen, ein kurzer Hinweis über der Zeitleiste sagt „Im Baumenü steht die Zeit“; nach dem Schließen läuft sie mit dem gewählten Tempo (W2-16). Die Kamera zeigt die Bauplätze neben bzw. über der Karte. Eine eigene steile Neigung (ab 35 Grad) bleibt, flacher wird sie auf die Standardneigung gestellt. Wird das Gerät mit offenem Baumenü gedreht, setzt sich der Ausschnitt neu.
2. Über jedem freien Bauplatz des offenen Reiters steht ein Schild mit Name und Preis (W2-16: nur der offene Reiter, dazu immer die Empfehlung „Als Nächstes“; ein Schild steht höchstens rund 90 px von seinem Bauplatz, sonst wird es kleiner oder ein Punkt). Stege sind die hellen Umrisse im Wasser (`render/stege.js`), Angebote die Schilder mit Plus an Land (`render/services.js`). Versorgung und Hafenbüro, deren Gebäude noch fehlt, bekommen im Baumodus einen hellen Grundriss an Land.
3. Die Bauliste hat die Reiter **Stege** (neue Stege oben, darunter je Steg eine Zeile „<Steg> nachrüsten“, die Fingerstege, Laternen, Wasser, Baggern und Doppelbox aufklappt, [nachruesten.md](nachruesten.md)), **Versorgung** (WC, Dusche, Essen, Diesel, Strom), **Angebote** (Services), **Hafen** (Hafenbüro, nächste Ausbaustufe), **Leitstelle** (nur mit Hafenleitstelle oder Belegungsplan: Automatik je Größe und Belegungsplan je Steg) und **Deko**. Was erst in der nächsten Ausbaustufe geht, steht gestrichelt mit „Ab Ausbaustufe n“ darunter.
   Lesbar auf jedem Gerät (W2-15): Reiter in einer waagerecht wischbaren Zeile mit Pixel-Symbol, „Als Nächstes“ in einer Zeile (ganzer Satz im Titel, am PC ab 821 px Höhe zwei Zeilen), Liste füllt den Rest der Karte, geschlossen wird nur über das Kreuz oben. In der Vorschau steht die Knopfzeile („Bauen für …“, „Zurück“) unten fest. Reine Ordnung der Liste: `ordneListe()` in `ui/bauen/liste.js`, geprüft in `tests/bauen-liste.test.mjs`; Bedienung in `tests/specs/bauliste.spec.mjs`.
4. Eintrag, Schild oder Umriss antippen öffnet die **Vorschau**: Die Kamera fährt hin, das Bauwerk steht als Geisterbild im Hafen (Stege gelb, Gebäude türkis, Strom färbt die Plätze des Stegs), die Karte zeigt Nutzen, was die Gäste zuletzt vermisst haben, Preis und Kasse danach. Erst **Bauen für … €** kauft.
5. Nach dem Kauf wächst das Gebäude aus dem Boden bzw. der Steg steht da, eine Welle läuft über die Stelle, der Bauklang spielt und kurz steht „+8 Liegeplätze“ darüber. Das Hochwachsen läuft in echter Zeit, also auch in der Pause des Baumodus (Läden, Markthalle, Hafenbad, Zapfsäule, alle Angebote). Die Karte bleibt klein mit **Weiter bauen** oder **Fertig**, damit das Neue zu sehen ist. Ihre Knöpfe nehmen die ersten 0,45 s keine Klicks an, damit ein Doppelklick auf „Bauen für …“ den Kauf nicht gleich zurücknimmt.
6. **Schließen ohne Bau** fährt die Kamera weich zur Ansicht von vor dem Öffnen zurück (Blickpunkt, Breite, Neigung). Nach einem Bau bleibt sie beim Neuen, und wer im Baumodus selbst geschoben oder gezoomt hat, behält seine Ansicht.

### Was die Vorschau zeigt (W2-16)

- **Stufenausbau** („Hafen erweitern“, jeder Abschnitt): die neuen Plätze des Ausbaus gelb im Wasser, die neuen Stegteile dazu gelb, Plätze, die später an neuen Stegen dazukommen, blass, Plätze, die beim Umbau wegfallen, rot. Die Kamera zeigt alles Neue (`ort.sicht`). Beim Yachthafen Ost zusätzlich Becken und Kai als blasse Umrisse (`BECKEN7`, `KAI7`). Der Preis nennt bei Abschnitten den Gesamtpreis („Preis 40.000 € (Abschnitt 1 von 3, zusammen 120.000 €)“), die Plätze kommen erst mit dem letzten Abschnitt und werden auch nur dort versprochen.
- **Zapfsäule/Bootstankstelle**: Ort am Dienststeg und Geist der Tankstelle (`game.services.tankOrt()`, `tankGeist(stufe)`).
- **Erweiterungen eines Stegs** („Steg B verlängern“, „T-Kopf an Steg B“, dasselbe an Hauptsteg C) sind gesperrt mit „Erst Steg B bauen“, bis der Steg selbst steht (Tabelle `GRUNDSTEG` in `ui/bauen/eintraege.js`; nur das Baumenü sperrt, die Regeln und der Zeitraffer-Bot kennen das nicht).
- **Gesperrte Angebote** nennen den Namen aus der Liste: „braucht Räucherei“, „braucht Fährlinie ausgebaut (Sommerfahrplan)“.
- **Baggern**: eine Zahl je Satz („An 5 von 22 Plätzen ist das Wasser zu flach …“, „Mit ausgebaggert werden 4 weitere flache Plätze …“). Rückgängig schickt den Bagger sofort weg.

## Ausbau in Bauabschnitten

Der große Ausbau zur nächsten Stufe (`ECONOMY.stufen[].ausbau`) wird in so vielen Abschnitten gebaut, wie `bautage` sagt (höchstens drei; 0 oder 1 = in einem Stück wie bisher). Durchstich und Schwimmsteg D haben zwei, Außenhafen und Großschiffpier drei Abschnitte.

1. Sind Gäste und Ruf erreicht, kostet der erste Abschnitt nur seinen Anteil (Preis geteilt durch die Zahl der Abschnitte, auf 100 € gerundet). So muss man nicht die ganze Summe auf einmal ansparen.
2. Nach dem Bezahlen steht eine Baustelle im Hafen (Ponton, Kran, Baken) an der Stelle der neuen Plätze, beim Durchstich am Seegatt, wo gegraben wird (an offener Küste zwischen den Molen). Gebaut wird über Nacht. Steht die Karte „… beauftragt“ am Morgen noch offen, sagt sie „Abschnitt 1 von 3 fertig“.
3. Am nächsten Morgen ist der Abschnitt fertig: Für die neuen Plätze stehen schon die Dalben, eine Welle läuft, „Abschnitt 1 von 2 fertig“ steigt auf. Der nächste Abschnitt lässt sich dann bezahlen.
4. Ist der letzte Abschnitt am Morgen fertig, schließt `game.sim.advanceStage({ prepaid: true })` den Ausbau ab (ohne erneut zu bezahlen) und die Feier zum Aufstieg beginnt.

Der Stand liegt im Spielstand unter `modules.bauen.ausbau` (`{ stufe, fertig, imBau, bezahlt }`) und übersteht Laden und Neustart.

Vor dem Ausbau sagt die Vorschau, was mit Booten auf Plätzen passiert, die beim Umbau wegfallen (`game.sim.stageUpPreview()`): Gäste reisen ab und zahlen noch, feste Boote ziehen um.

## Erstes Bauwerk geschenkt

„Jetzt ausbauen“ im Zielbrett (und jedes Öffnen mit Reiter „hafen“) geht direkt in die Vorschau des Ausbaus, ohne das Geschenk; das Geschenk kommt nur über den Bauen-Knopf.

Weicher Start (Roadmap Ü15, J4): Öffnet man in Stufe 1 ohne Toilette das erste Mal „Bauen“, legt das Spiel den Preis des Toilettenhäuschens (35 €, aus `economy.js`) als Geschenk in die Kasse und öffnet gleich dessen Vorschau. Ein grüner Kasten sagt, dass das Geld geschenkt ist, der Knopf „Bauen für 35 €“ leuchtet. Gekauft wird wie immer erst mit dem Knopf; „Zurück“ führt zur Liste, das Geschenk bleibt in der Kasse.

- Einmal pro Spielstand (`state.modules.bauen.geschenk` = Betrag), auch wenn der Einstieg beendet wurde. Kein Geschenk, wenn schon eine Toilette steht oder der Hafen über Stufe 1 ist.
- Im Tagesabschluss steht es unter „Sonstiges“ mit „Geschenk fürs erste Bauwerk“. Es zählt nicht als verdientes Geld (`stats.dayIncome`, `stats.totalIncome`), also nicht für Aufstieg, besten Tag oder Tagesziele.
- Der Einstieg (Schritt 5) sagt „Das erste Bauwerk ist geschenkt“, solange das Geschenk noch aussteht.
- Ereignis `bauen:geschenk` { key, betrag }.

## Sparziel

In der Vorschau von allem, was gerade zu teuer ist, steht **Als Sparziel merken**. Dann:

- läuft unter dem Geld ein dünner Balken, der sich füllt,
- steht über dem Bauplatz ein Schild „Sparziel: … 900 € von 2.500 €“ (auch außerhalb des Baumodus, antippen öffnet die Vorschau),
- zeigt „Als Nächstes“ den Stand und, sobald es reicht, „Sparziel erreicht: … bauen“ mit einem kurzen Klang.

Gebaut oder nicht mehr im Bauplan: Das Sparziel fällt weg. Noch einmal tippen löst es. Gespeichert unter `modules.bauen.sparziel`.

## Kauf zurücknehmen

Nach jedem Kauf steht auf der Karte zehn Sekunden lang **Rückgängig (10 s)**. Weil im Baumodus die Zeit steht, ist in der Zeit nichts anderes passiert: Kasse, Ausgaben des Tages, Stege, Nachrüstungen, Versorgung, Hafenbüro, Angebote und Bauabschnitte kommen genau auf den Stand vor dem Kauf zurück. Den Stufenausbau in einem Stück (Stufe 1 zu 2) kann man nicht zurücknehmen, weil dabei schon Boote umgezogen sind; Bauabschnitte schon.

## Zu wenig Platz für Preisschilder

Passen nicht alle Schilder ins Bild (Handy hochkant, viele Bauplätze), wird ein Schild erst kleiner (nur der Preis), dann zum Punkt mit Plus. Antippen öffnet in jedem Fall die Vorschau.

## Als Nächstes

Über dem Bauen-Knopf steht immer genau ein Hinweis, tippen öffnet die passende Vorschau. Der Knopf trägt einen gelben Punkt, wenn sich der Vorschlag gerade bezahlen lässt. Ein angeheftetes Sparziel geht allem vor. Sonst gilt die Reihenfolge (`waehleSchritt` in `bauen-rat.js`):

1. Ausbaustufe bereit (Gäste und Ruf erreicht, Geld reicht für die Stufe oder den nächsten Bauabschnitt).
2. Platzmangel: mindestens zwei Boote weitergefahren oder abends 85 % der Gastplätze belegt. Fuhren mindestens zwei Boote einer Größe weiter (`bedarf().wegGr`, gezählt in `ui/bauen/index.js` über die Größe bei der Ankunft), ist der Vorschlag ein Steg mit Plätzen für diese Größe („Zuletzt 7 M-Boote weitergefahren. Steg B bringt 8 Plätze für M.“, Feld `plaetzeFuer` der Stegeinträge: eine Box nimmt ihre Größe und kleinere auf). Sonst der bezahlbare Steg mit den meisten Plätzen.
3. Offene Wünsche: mindestens zwei Gäste haben zuletzt etwas vermisst, dann die passende Versorgung.
4. Fehlende Grundversorgung (zum Beispiel noch gar kein WC).
5. Ziel der Ausbaustufe: wie viele Gäste, welcher Ruf oder wie viel Geld noch fehlt.
6. Etwas Neues, das sich bezahlen lässt.
7. In der letzten Stufe, wenn nichts mehr zu bauen ist: das Abschlussziel der Region (`regionsSchritt`).

Reicht das Geld nicht, sagt der Hinweis, wie viel noch fehlt. Während des Einstiegs und im Fotomodus ist er ausgeblendet.

Der Bedarf (weitergefahrene Boote, offene Wünsche, Belegung am Abend) wird aus den Ereignissen der Spielregeln mitgezählt und liegt im Spielstand unter `modules.bauen` (heute und gestern).

## Schnittstelle

```js
game.bauen.oeffnen('versorgung');      // Baumodus, optional mit Reiter
game.bauen.vorschau('steg:b-lang');    // Vorschau: steg:<projekt>, versorgung:<wc|dusche|essen|diesel|strom>,
                                       // angebot:<service>, hafen:buero, hafen:stufe
game.bauen.naechsterSchritt();         // { text, ziel, leistbar } oder null
game.bauen.bedarf();                   // { weg, offen: { dusche: 4 }, belegt, plaetze, abend }
game.bauen.ausbau();                   // { name, n, fertig, imBau, teile, preis } oder null
game.bauen.sparziel();                 // key oder null; game.bauen.setzeSparziel(key | null)
game.bauen.schliessen();
```

Ereignisse: `bauen:offen`, `bauen:zu`, `bauen:vorschau { key }`, `bauen:gebaut { key, name, kosten }`, `bauen:abschnitt { stufe, abschnitt, von, kosten }`, `bauen:abschnittFertig { stufe, abschnitt, von }`, `bauen:zurueck { key, kosten }`, `bauen:sparziel { key }`.

Gekauft wird nur über `game.sim` (Stege, Versorgung, Hafenbüro, Ausbaustufe) und `game.services.bauen(id)`. Preise und Wirkungen kommen aus `web/js/data/economy.js`, dieses Modul rechnet keine eigenen Zahlen.

## Eigene Bau-Einträge anmelden (`game.bauen.anbieten`, seit W2-01)

Features melden ihre Einträge im Baumenü selbst an, statt dass `ui/bauen/` jedes Feature kennt. So ändert ein Paket nur seine eigene Datei.

```js
import { RANG } from '../ui/bauen/hilfen.js';

// in init(game), vor dem ersten Öffnen des Baumenüs
const weg = game.bauen?.anbieten?.(({ stufe, bedarf, plaetzeOrt, gastPlaetze }) => {
  return (game.meinFeature?.angebote?.() ?? []).map((a) => ({
    key: `mein:${a.id}`, art: 'hafen', id: a.id, name: a.name, kosten: a.kosten,
    gesperrt: a.grund ?? null, kurz: a.kurz, nutzen: [a.nutzen],
    ort: () => plaetzeOrt(a.plaetze), kaufen: () => game.meinFeature.kaufen(a.id),
  }));
}, { rang: RANG.neu });
// weg() meldet die Einträge wieder ab
```

- Die Funktion läuft bei jedem Zeichnen der Liste und gibt eine Liste von Einträgen zurück (alle Felder im Kopf von `ui/bauen/index.js`). Wirft sie, fehlen nur ihre Einträge.
- `rang` legt die Stelle in der Liste fest (`RANG` in `ui/bauen/hilfen.js`: steg 100, nachruesten 200, baggern 300, umbauen 400, bojenfeld 500, verschoenern 600, versorgung 700, angebot 800, buero 900, naturecke 950, neu 990, stufe 1000). Bei gleichem Rang gilt die Reihenfolge der Anmeldung.
- `hilfe` liefert `stufe`, `bedarf()` (wie `game.bauen.bedarf()`), `plaetzeOrt(ids)` (Mitte mehrerer Plätze für Kamera und Schild) und `gastPlaetze()`.
- Seit W2-01 so angemeldet: Nachrüsten, Baggern, Umbauen, Bojenfeld, Verschönern, Naturecke.

## Dateien

Seit W2-01 ist das frühere `ui/bauen.js` geteilt. Besitz in Welle 2 laut Planung: `index.js`, `eintraege.js`, `vorschau.js`, `ort.js`, `ausbau.js` (W2-16), `liste.js`, `stil.js` (W2-15).

| Datei | Inhalt |
|---|---|
| `ui/bauen/index.js` | Einstieg, gemeinsamer Zustand `bau`, `game.bauen`, Andockstelle `anbieten` |
| `ui/bauen/eintraege.js` | Einträge der Kernbauten (Stege, Versorgung, Angebote, Büro, Stufe) und Zusammenführen der angemeldeten |
| `ui/bauen/liste.js` | Reiter, Liste, Layout, Schalter Automatik und Belegungsplan |
| `ui/bauen/vorschau.js` | Vorschau, Geisterbild, Umrisse, Kaufen, Rückgängig, Fertig-Anzeige |
| `ui/bauen/ort.js` | Kamera beim Bauen, Ort zeigen, Preisschilder, Sparschild |
| `ui/bauen/ausbau.js` | Ausbau in Bauabschnitten, Baustelle |
| `ui/bauen/stil.js` | CSS des Baumenüs |
| `ui/bauen/hilfen.js` | kleine Helfer und `RANG` |

## Andockstellen in anderen Dateien

- `web/js/ui/hud.js`: Der Bauen-Knopf öffnet nicht mehr die alte Liste, sobald `game.bauen` da ist.
- `web/js/render/stege.js` und `web/js/render/services.js`: Ein Tipp auf einen freien Bauplatz öffnet die Vorschau. Ein Tipp auf ein gebautes Angebot öffnet weiter dessen eigene Karte.
- `web/js/sim.js` und `web/js/bridge.js`: `advanceStage({ prepaid: true })` schließt einen abschnittsweise bezahlten Ausbau ab, ohne Ziel und Kasse erneut zu prüfen.
- `web/js/render/services.js`: `game.services.neuZeichnen()` nach dem Zurücknehmen eines Angebots.
- `web/js/render/buildings.js`: Toilette, Sanitärgebäude, Dusche, Kiosk, Restaurant, Hafenmeister und Hafenbüro stehen erst, wenn die passende Stufe gekauft ist (vorher standen sie ab der Ausbaustufe schon da, der Kauf änderte im Bild nichts). Mit `?stufe=n` (Ansicht ohne Kaufen) bleibt alles sichtbar. Neu: `game.buildings.lage(id)` und `game.buildings.fuerKauf(art, stufe)`.

## Ausprobieren

1. Spiel öffnen, ein paar Boote anlegen und kassieren.
2. **Bauen** drücken: Schilder über den Bauplätzen, Liste mit Reitern in einer Zeile.
3. „Toilettenhäuschen“ antippen: Kamera fährt an Land, Geisterbild, Preis. **Bauen für 35 €**: Das Häuschen wächst aus dem Boden.
4. Baumodus schließen: Über dem Knopf steht der nächste Schritt, zum Beispiel „Noch 20 zufriedene Gäste bis zum Dorfhafen am See“.

## Testschalter `?services=alle`

Baut alles, was es in der Teststufe `?stufe=n` geben kann (Ausbaustufen mit `abStufe` bis n), auf Wahlplätzen die erste Option (`?wahl=2` die zweite). Ohne `?stufe` wirklich alles. Vorher fuhren mit `?stufe=6&services=alle` schon Fähre und Werft (Stufe 8 und 9).

## Offen

- Werftgelände (Ausbau Stufe 8 zu 9) hat noch keinen Geist in der Vorschau (keine neuen Liegeplätze, das Gelände entsteht in `render/landschaft/`).
- Die Sperre „Erst Steg B bauen“ gilt nur im Baumenü; in den Regeln (`regeln/ausbau.js` `openJettyProjects`) und damit im Zeitraffer-Bot und in `tools/balance.mjs` fehlt sie noch.
