# Einstieg für neue Spieler

Stand: 12.11.2026 (Roadmap-Paket P03: Liegegeld beim Anlegen, Anteil beim Rundgang, Zeitsteuerung statt Sonne, Kamera zum wartenden Boot). Code: `web/js/features/einstieg.js`, Test: `tests/einstieg.test.mjs`.

Kein Tutorial mit Story, sondern Hinweis-Kreise: Ein leuchtender Kreis zeigt auf die Stelle, um die es geht, daneben steht ein kurzer Satz. Die Schritte folgen dem, was im Spiel gerade passiert, nicht einer festen Uhr.

| Nr. | Schritt | Kreis zeigt auf | Endet, wenn |
|---|---|---|---|
| 1 | Willkommen | eine Warteboje | mindestens 6 s zu sehen und ein wartendes Boot liegt im Bild |
| 2 | Ein Boot wartet | das wartende Boot | ein Boot angelegt hat |
| 3 | Liegegeld beim Anlegen | die Münze am Boot (gleich nach dem Anlegen) | eine Münze eingestrichen ist (Antippen oder Strich; den Knopf „Kassieren“ gibt es erst mit dem Hafenbüro). Der Text sagt auch: Was liegen bleibt, holt abends der Hafenmeister, aber nur einen Teil (vier Fünftel; die Zahl kommt aus den Regeln, `roundShare` oder `uncollectedShare`). |
| 4 | Der Tag läuft | Vorspul-Knopf 3x der Zeitsteuerung unten links (Text nennt Pause, 1x, 3x, 8x, am PC Taste F) | vorgespult oder „Weiter“ |
| 5 | Hafen ausbauen (das erste Bauwerk ist geschenkt) | Knopf „Bauen“ | „Bauen“ gedrückt oder „Weiter“; „Bauen“ öffnet gleich die Vorschau des geschenkten Toilettenhäuschens (`docs/bauen.md`, Erstes Bauwerk geschenkt). Ist das Geschenk schon eingelöst, nennt der Text es nicht. |
| 6 | Tagesziele | Knopf „Tagesziele“ | „Los geht’s“ |

- Ein Boot, das in den Regeln schon wartet, in 3D aber noch von draußen anfährt, zählt erst, wenn es im Bild liegt.
- Liegt das wartende Boot nach den 6 s Willkommen außerhalb des Bildes (Handy quer, großer PC-Ausschnitt), fährt die Kamera weich zu ihm (`game.camera.flyTo`), höchstens dreimal, damit sie dem Spieler nicht hinterherzieht.
- Zu Beginn von Schritt 2 rahmt die Kamera einmal Boot und freie Plätze zusammen. Liegt das Boot noch weit draußen, zoomt sie dafür heraus (höchstens auf das 2,2-Fache), nie hinein. Vorher stand am PC manchmal nur das Boot auf offenem Wasser im Bild, der Text sprach aber vom leuchtenden Platz.
- Im flachen Querformat (Höhe unter 500 px) steht der Text rechts, wenn das Ziel links liegt, sonst links.
- Im flachen Querformat (Handy quer) tritt die Seitenleiste mit den Tagesziele-Tafel hinter die Blase zurück (`ui-phone.css`). Schritt 6 entfällt dort, der Einstieg endet nach Schritt 5.
- Schritt 3: Bis die Münze erscheint (das Boot fährt von der Boje in die Box, das dauert einige Sekunden), zeigt der Kreis auf das anlegende Boot, mit Hafenbüro sonst auf „Kassieren“. Liegt das Boot außerhalb des Bildes, fährt die Kamera hin.
- Schritt 4 entfällt, wenn schon vorgespult wird (wer 3x oder 8x drückt, kennt die Zeitsteuerung).
- Bis das erste Boot angelegt hat, hält der Einstieg wartende Boote mit `game.sim.holdBoat(id, true, { geduld: false })` an der Boje fest, damit sie nicht von selbst einfahren. Solange ruht auch ihre Geduld (`boat.geduldRuht`, `sim.patienceFrom`): Wer den Text erst in Ruhe liest, sieht das erste Boot nicht wegfahren. Nach dem Loslassen zählt die Geduld von vorn (`boat.geduldAb`). Vorher fuhr jedes Boot nach 30 s Spielzeit an der Boje weiter, im Neulingstest blieb so der ganze erste Tag ohne Gast (Prüfwelle 29.11.).
- Der Text lässt Tipps auf das Spiel durch, nur seine Knöpfe fangen sie ab. Ist die Bootskarte offen, ist der Text ausgeblendet.
- „Einstieg beenden“ beendet ihn jederzeit. Nach einem ganzen Spieltag schließt er von selbst.
- Während das Boot an der Leine gezogen wird, sind Kreis und Text ausgeblendet.
- Während des Überblicksflugs beim Laden (`body.hm-ueberblick`, main.js) und solange ein Fenster der Spielstände offen ist (`.hm-save-backdrop`: Start-Karte, beschädigter Spielstand) sind Kreis, Text und Tipps ausgeblendet; die 6 s von Willkommen zählen erst danach.
- Texte unterscheiden Finger (Handy, Tablet) und Maus (PC).
- Gespeichert in `state.modules.einstieg` (`{ fertig, erledigt, v2, v3, startTag }`; v3 hat den Vorspul-Schritt von `sonne` in `tempo` umbenannt). Ein neues Spiel beginnt den Einstieg wieder, ältere Spielstände ohne Eintrag bekommen ihn auch.
- Zum Ansehen neu starten: `?einstieg=1` an die Adresse hängen, zum Beispiel `https://hafenmeister.jorven.de/?einstieg=1`.
- Im Testmodus `?stufe=n` gibt es keinen Einstieg (der Spielstand wird dort nie gespeichert, er käme sonst nach jedem Neuladen wieder). Mit `?stufe=n&einstieg=1` läuft er trotzdem.
- Liegt das wartende Boot hinter einem Schild (Seitenleiste, Zeit, Bauen), verschwindet der Kreis dort und die Kamera fährt zum Boot.

## Hinweise beim ersten Mal

Nach dem Einstieg erscheint jeder dieser Hinweise einmal pro Spielstand (gemerkt in `state.modules.einstieg.hinweise`), in derselben Blase mit dem Knopf „Verstanden“. Nach 20 s im Bild schließt er von selbst; solange er wartet oder das Bild ruckelt, läuft diese Zeit nicht ab. Solange eine Karte, das Bauen oder der Fotomodus offen ist, wartet er.

| Hinweis | Auslöser | Kreis |
|---|---|---|
| Ein Boot ist weitergefahren | `sim:turnedAway` mit `reason: 'patience'` | keiner |
| Kein Platz an den Bojen | `sim:turnedAway` mit `reason: 'queueFull'` | keiner |
| Der Hafen kann wachsen | `sim:stageReady` | Knopf „Bauen“ |
| Versorgung für heute voll | `hafenzeichen:voll` | keiner |
| Hafen voll: ins Päckchen | `paeckchen:moeglich` | keiner |
| Gäste bewerten deinen Hafen (J5) | `gaestebuch:bewertung`, nur wenn der Einstieg schon fertig ist: Der Tipp steht dann, während die Blase über dem ablegenden Boot zu sehen ist. Eine Abreise mitten im Einstieg zählt nicht, sonst käme der Tipp viel später ohne Blase. Die Tage nennt der Text aus `economy.js` `ruf.tage`. | Ruf oben (`#rep`) |

Ein neuer Stammgast ist seit P94 kein Tipp mehr, er steht abends in der Abendzeile des Tagesabschlusses ([meldungen.md](meldungen.md#meldungsbudget-und-abendzeile-p94)).

Sturm und Winter stehen nicht in der Liste: Beide erklärt das Ereignisschild (`events/banner.js`) bei jedem Auftreten.

Zum Ausprobieren (Browser-Konsole, im laufenden Spiel): neues Spiel, Einstieg beenden, dann einen Auslöser schicken.
Jeder Hinweis kommt pro Spielstand nur einmal, für einen zweiten Versuch also wieder mit `newGame` beginnen.

```js
const g = window.hafenmeister;
g.sim.newGame(42);
g.einstieg.beenden();
g.tagesziele?.waehle?.(0);   // Kartenwahl des ersten Tages schließen, sonst wartet der Tipp auf sie
g.emit('stammgast:neu', { boatId: 1 });
```

Die Schritte des Einstiegs (Blase und Kreis) warten ebenso, solange das Baumenü offen ist: Es führt dann selbst.

## Hilfe im Menü

`web/js/features/hilfe.js`: Menüpunkt „Hilfe“ (`#btn-hilfe`, Symbol `hilfe` aus `ui/pixel-symbole.js`). Die Tafel `#hm-hilfe` zeigt die sechs Grundgriffe mit Pixelbild (Boote an den Bojen, Einweisen, Liegegeld, Zeit, Bauen, Tagesziele und Ausbau), Texte getrennt für Finger und Maus. Der Knopf „Einstieg wiederholen“ startet den Einstieg neu (`game.einstieg.start()`); schon gesehene Hinweise bleiben gesehen.

Test: `tests/specs/einstieg.spec.mjs` prüft auf allen Geräten, dass jedes Hinweisziel existiert, kein Text Gelöschtes nennt (Sonne, Leiste), die Hilfe sechs Bilder zeigt und „Einstieg wiederholen“ wirkt, und dass ein Hinweis nur einmal kommt.

## Zusammenspiel mit anderen Meldungen

Blase und Tipps folgen der Meldungs-Ordnung (`docs/meldungen.md`): Morgen-Zettel, Kartenwahl, Tagesabschluss, Feier und Dauerplatz-Meldungen gehen vor; die Blase tritt solange zurück und kommt danach wieder.
