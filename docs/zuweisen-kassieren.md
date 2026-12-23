# Zuweisen und Kassieren (W2-17)

Stand: 23.12.2026. Paket W2-17 aus Welle 2 (Funde aus Welle 1: `anlegen` B1, B3, C1, C3, C4, C5, C6, Beobachtung, I1, I2; `cozy` B1; `zr` B1, B2; `ereignisse` C3; `buero` C3; `barriere` B1 Teil Kasse). Ergänzt [anlegen.md](anlegen.md) (P96) und [kasse.md](kasse.md) (P97).

## Was sich geändert hat

| Was | Wie jetzt | Wo |
|---|---|---|
| Münzsymbol der Geldanzeige | Bleibt nach der ersten Einnahme. Die Klimper-Regel setzt kein `display` mehr, die Klasse geht per `animationend` (Rückfall nach 0,6 s) wieder weg | `render/kasse.js` |
| Rand-Mitlaufen beim Ziehen | Randzone 8 % des Bildes (22 bis 64 px statt fest 64 px), Tempo 0,35 Bildbreiten je Sekunde (vorher am Handy 1,1), Anlauf erst nach 250 ms im Rand, nie bei eingerasteter Leine. Werte in `RAND` | `ui/gesten.js` `randSchub` |
| Wertschild beim Einrasten | Gesamtbetrag wie die Bootskarte: "32 € · 2 Nächte · 4,8 Anker", Kurzhalt "10 € kurz"; Päckchen höchstens `raft.maxNights` | `ui/gesten.js` `liegegeldText`, `naechteBeimAnlegen` |
| Ein Begriff "Passt" | Wertschild "Passt" statt "passgenau". Der Viertelanker (P10) steht erst beim Festmachen am Boot ("Passt +0,25 Anker"), nicht schon beim Zuweisen über dem Boot an der Boje. Zeigt `anlegen-gefuehl.js` im selben Moment sein Schild ("Passt! 20 cm je Seite"), wird daraus ein Text: "Passt 20 cm je Seite · +0,25 Anker". Umlegen: "Umgelegt", "Passt" beim Festmachen | `ui/gesten.js` |
| Gold nur für die besten Plätze | Erfüllen mehr als die Hälfte der passenden Plätze einen Wunsch (ab Stufe 4 oft alle), bleiben die drei besten nach Platzwert gold (Anker, dann Liegegeld), die anderen türkis. Gilt beim Ziehen, beim Antippen und für die Sterne | `regeln/zuweisen.js` `besteWunschPlaetze` (über `sim.js`), `ui/gesten.js` |
| Strich-Magnet | Setzt der Finger bis 60 px neben einer Münze auf (kein Boot dort), entscheidet die erste Bewegung: läuft sie auf eine Münze zu (höchstens rund 37 Grad daneben), wird ein Kassierstrich daraus, sonst schiebt sie die Karte. Bis zur Entscheidung (10 px) steht die Karte | `ui/gesten.js` |
| Eingestrichene Münzen | Sind sofort nicht mehr antippbar (`userData.pick = null`), ein neuer Strich greift sie nicht mehr | `ui/gesten.js` |
| Texte am Boot | Breiter als das Bild: Schrift wird kleiner (mindestens 12 px). Flottille am schmalen Bild kürzer ("Flottille zusammen +0,8 Anker") | `ui/gesten.js` |
| Bojengeld | Ab 3 Booten ein Text "Bojengeld +74 € (9 Boote)" über dem sichtbaren Boot nächst der Mitte; ist keines im Bild, kein Text (Betrag im Tagesabschluss) | `ui/gesten.js` |
| Kurs zeigen (I1) | Nach dem Zuweisen 2,2 s eine gestrichelte Linie vom Boot über seinen Fahrweg zur Box. Steht die Fahrt noch nicht (Pause, Signal), wird der Weg einmal so erfragt, wie ihn die Fahrt selbst rechnet (`boatAnim.router`); ohne Weg keine Linie | `ui/gesten.js` `zeichneKurs` |
| Boot quittiert (I2) | "Kurs B14" am Boot (nur im Bild), L/XL/XXL geben einen leisen Hornstoß | `ui/gesten.js` `quittieren` |
| Münze über den Wunsch-Symbolen | Solange `ui/vorschau.js` nach dem Festmachen die Wunschreihe zeigt (4,6 s), steht die Münze darüber und sinkt danach weich ab | `render/bootsansicht/muenzen.js` |
| Tresor | Kasse und Schlange halten 1,6 m Abstand zu den Wegen der Landschaft | `render/kasse.js` `ortSuchen` |
| Weniger Bewegung | Kasse leuchtet in drei Stufen auf statt zu wackeln, Geldanzeige leuchtet statt zu hüpfen | `render/kasse.js` |

## Entscheidungen

- Gold bleibt eine Regel der Spielregeln (`besteWunschPlaetze` ist rein und in `regeln/zuweisen.js`), aber `wishBerths` bleibt unverändert ("erfüllt einen Wunsch"), weil Flottillen, Bootskarte und Tests es so lesen.
- Die Bootskarte (`ui/hud.js`, Halter W2-21) färbt beim Antippen weiter alle Wunsch-Boxen gold; `ui/gesten.js` färbt die nicht besten gleich danach türkis. Sauberer wäre, wenn `hud.js` `goldFuer` nutzte (siehe Offen).
- Fender beim Einlaufen (N2) nicht gebaut: braucht `render/boats/*` und `boat-anim.js` (Halter W2-37).

## Offen

- `ui/hud.js` (W2-21): beim Antippen dieselbe Gold-Auswahl nutzen statt nachzufärben.
- `render/anlegen-gefuehl.js` (W2-14): Schild selbst "Passt" statt "Passt!" schreiben; heute ändert es `textAmBoot`.
- N2 Fender raus beim Einlaufen (W2-37 oder später).

## Prüfen

- `node --test tests/anlegen-kassieren.test.mjs` (Gold, Rand, Wertschild, Begriffe, Klimper-Regel).
- Im Spiel: Prüfskripte unter `/mnt/project-files/welle2/w2-17/skripte/` (Ziehen PC/Handy, Gold Stufe 5, Strich-Magnet, Bojengeld, Passt, Tresor).

## Kann kollidieren mit

- P96/W2-14 `anlegen-gefuehl.js` (Passt-Schild, `anlegen:passt`), P46/P104 Serie (`passgenau` im Ereignis bleibt), P27 Päckchen, P32 Flottillen, P91 Hafensignal (Kurs bei Rot bis zur Reede), P97 Kasse, W2-21 Bootskarte.
