# Entweder-oder-Ausbauten ab Stufe 7 (P93)

Stand: 14.12.2026. Status: gebaut. Paket P93 aus der [Roadmap](roadmap.md), Welle 7. Begründung: [spielidee.md](spielidee.md) Abschnitt 4 ("Entscheidungen beim Bauen"), Plan: [ausbau-stufe-7-20.md](ausbau-stufe-7-20.md) Abschnitt 3a.

Nach dem Regionsabschluss soll Geld eine Wahl bleiben und kein Zähler. Darum hat jede Stufe ab 7 einen Wahlplatz: Dort passt nur eine von zwei Optionen. Die erste Wahl ist frei und kostet den vollen Preis. Wer später wechseln will, kann das **erst im nächsten Winter**, der Umbau kostet **die Hälfte** des Preises der neuen Option; die alte wird zurückgebaut (ohne Erstattung).

## Die drei Wahlplätze

| Stufe | Wahlplatz | Option A (bisheriger Ausbau) | Option B (neu) |
|---|---|---|---|
| 7 Hafenstadt | Platz an der Promenade | Ladenzeile mit Markthalle (32.000 €): mehr Crews kaufen ein, auch bei Regen, mehr Tagesgäste in den Läden | **Hafenbad** (32.000 €): Becken an der Kaimauer mit Sprungturm, Liegen, Umkleide. 700 € je Sonnentag, bei Regen ein Fünftel, mehr Ruf (+0,15), mehr kleine Familienboote (S ×1,1, M ×1,05), schöneres Hafenfest |
| 8 Fährhafen | Ausbau des Fährterminals | Autodeck mit Vorstau (45.000 €): mehr Fahrgeld je Abfahrt | **Ausflugsfahrten** (45.000 €, braucht den Sommerfahrplan): die Inselfähre fährt am Nachmittag eine vierte Tour zu den Seehundsbänken, 320 Tagesgäste in den Ort, zählt als Fährabfahrt für das Ziel der Stufe 8; bei Regen fahren weniger mit |
| 9 Werfthafen | Ausrichtung des Schiffslifts | Refit für Großyachten (55.000 €): mehr Geld je Überholung, Großyachten im Lift | **Traditionswerft** (55.000 €): Bootsbauhalle aus Holz, Helling mit Spanten eines neuen Kutters, Holzstapel. Der Lift hebt nur noch Traditionssegler, dafür 1.100 € Tagesgeschäft, Ruf +0,2, schönere Hafenfeste |

Die Markthalle ist wetterfest, das Hafenbad an Sonnentagen stärker; über eine Saison mit rund einem Drittel Regentagen liegen beide nah beieinander (Test `tests/entweder-oder.test.mjs`). So ist keine Option die sichere Antwort.

## So spielt es sich

- Im Baumenü steht bei beiden Optionen, dass hier nur eines passt. Ist eine gebaut, zeigt die andere „Wechsel erst im Winter“ und im Winter den halben Preis.
- Die Karte des Service (Antippen des Gebäudes) zeigt den Umbau ebenso, im Sommer mit „geht erst im Winter, für ... €“.
- Im Kreativmodus gilt die Wintersperre nicht.
- W2-18 (Welle 1 s7 B5, B6): Das Fenster reicht vom Winter bis zum zweiten Frühlingstag (`fruehjahrTage: 2` in `WAHLPLAETZE`, `kontext.saisonTag`), weil der Winter nur zwei Tage hat und „Winter überspringen“ am ersten Frühlingsmorgen landet. Der Wechsel verlangt die Rufschwelle nicht noch einmal. Die Schätzung zieht den Wegfall der anderen Option ab: „Statt Hafenbad: an einem Tag wie gestern etwa 380 € weniger (Hafenbad brachte 1.250 €)“ (`schaetzung` liefert `statt` und `netto`, Satz aus `schaetzSatz`).

## Technik

- Daten: `web/js/data/services.js` `WAHLPLAETZE` (`promenadenplatz`, `faehrplatz`, `liftplatz`, je `winter: true, umbauAnteil: 0.5`), Texte der Services `hafenbad`, `ausflugsfahrten`, `traditionswerft`. Zahlen in `web/js/data/economy.js` `services.*`, Übersicht [zahlen.md](zahlen.md).
- Regeln: `web/js/services/rules.js` `pruefe` (Wintersperre `kontext.winter`, Ausnahme `kontext.immer`, halber Preis), `wahlKonflikt` liefert `winter` und `umbauAnteil`. `render/services.js` setzt `winter` und `immer` (Kreativ- und Testmodus).
- Ansicht: Modelle `hafenbad`, `ausflugsfahrten`, `traditionswerft` in `render/services-models.js`, jeweils am Anker des Service, den sie ersetzen (Läden, Fährterminal, Werft), dort wo sonst Markthalle, Vorstau oder Refit-Büro stehen. Fahrplan mit vier Abfahrten in `data/besuchswege.js` (`faehrplan(4)`), Lift-Modelle der Traditionswerft `werftModell(tag, stufe, { trad: true })`.
- Spielstand: keine Umwandlung nötig (`SAVE_VERSION` bleibt). Alte Stände mit Markthalle, Autodeck oder Refit haben damit schon Option A gewählt.
- Hafencode: die drei Services hinten an `SERVICES_V1` angehängt; alte Codes bleiben gültig, je Wahlplatz erreicht höchstens eine Option ihre Stufe.

## Geprüft

- `node --test tests/entweder-oder.test.mjs` (Daten, erste Wahl, Wintersperre, halber Preis, Kreativ, Ausflugsfahrten als vierte Abfahrt, Fahrplan ohne Überlappung, Traditionswerft nur mit Traditionsseglern, Charakter Markthalle gegen Hafenbad), dazu `services-wirkung`, `hafencode`, alle Node-Tests.
- Im Spiel an PC und Handy mit `?stufe=9&services=alle`, jeweils vorher und nachher: Bilder in `/mnt/project-files/p93/`.
