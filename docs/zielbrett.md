# Zielbrett: drei Plätze für alle Ziele (P92)

Stand: 14.12.2026. Status: gebaut (P92, Paket 3 der überarbeiteten Spielidee, [spielidee.md](spielidee.md) Abschnitt 5).

## Was der Spieler sieht

Links unter dem Wetter steht ein Brett mit drei festen Plätzen, immer in dieser Reihenfolge und nie mehr als drei:

| Platz | Schild | Inhalt | Woher |
|---|---|---|---|
| 1. Hafenziel | Flagge, "Ausbau 2/3", "Hafenziel", "Saison 3" | nächster Ausbau mit Gästen, Ruf und Kasse; in Stufe 6 das Regionsziel; im Endlosspiel die Saisonziele | `ui/oberflaeche.js` (`#hm-ziel`), `features/aufstieg.js` |
| 2. Heute | "Tagesziel wählen" oder "Heute 2/5", dahinter fünf kleine Sterne | Tagesziel aus drei Karten, Stern der Woche | `features/tagesziele.js` (`.hm-tafel`) |
| 3. Auftrag | Symbol und Kurztext, z. B. "Morgen Sturm +1" | höchstens ein besonderer Auftrag mit Knopf | `ui/zielbrett.js` (`#hm-auftrag`) |

Jedes Schild klappt eine Tafel darunter auf; es ist immer nur eine offen (wie Wetter und Menü). Seit W2-26 bleiben am Handy alle Schilder an ihrem Platz, wenn eins aufklappt: die anderen werden nur blass (ein Tipp darauf wechselt die Tafel), und ein zweiter Tipp an derselben Stelle schließt die Tafel wieder. Am Handy quer liegt die offene Tafel rechts neben der Spalte, die Zeitsteuerung unten links bleibt sichtbar und bedienbar. Am Handy hochkant liegen die drei Plätze nebeneinander in einer Zeile (P95): Hafenziel nur mit Fahne und Stand, Auftrag mit Symbol und Kurzwort („Foto: Hafen“, voller Text in der Tafel); die Tafeln klappen direkt darunter auf. Die Regeln dafür stehen in `ui/zielbrett.js` (Stil `#hm-zielbrett-stil`). Das Wetter steht seit P95 nicht mehr über dem Brett, sondern als Feld in der Statuszeile neben Geld und Ruf.

**Stern der Woche.** Das Wochenziel war bis P92 ein eigenes Ziel mit eigener Aufgabe. Jetzt füllt jedes geschaffte Tagesziel einen von fünf Sternen; fünf in sieben Saisontagen bringen das 12-fache Grundgeld und das nächste Deko-Stück ([neue-features.md](neue-features.md) Abschnitt 6, Zahlen `ECONOMY.tagesziele.woche`).

**Auftrag.** Sammelt, was vorher nur als Meldung kam und danach verschwand. Gezeigt wird der wichtigste, die übrigen als "+N" am Schild und als "Danach: ..." in der Tafel:

1. Ereignis vorbereiten mit offener Entscheidung: Sturm (sturmklar machen), Regatta und große Feste (Plätze freihalten). Knopf wie auf der Ereigniskarte (`game.vorbereitung.handle`).
2. Seltener Besucher, angemeldet oder wartend: "Platz freihalten" öffnet den Funk (`game.besucher.zeige`).
3. Sonder-Fotoauftrag (nur heute), dann der wechselnde Fotoauftrag: "Zum Foto" (`game.fotoauftraege.zumFoto`).
4. Erledigte Vorbereitung oder reiner Hinweis (z. B. "In 4 Tagen: Hanse-Woche") ohne Knopf.

Ein neuer Auftrag bekommt einen blinkenden Punkt, bis seine Tafel einmal offen war. Die Meldungen der Module (Ereigniskarte, Funk, Fotoauftrag im Meldeplatz) bleiben unverändert: Sie kündigen an, das Brett ist der Ort zum Nachsehen.

## Entscheidungen

- **Bestehende Schilder wiederverwendet.** Hafenziel und Tafel behalten ihre IDs und Klassen (`#hm-ziel`, `.hm-tafel`), nur ihr Platz ändert sich: Das Brett `#hm-zielbrett` liegt in `#hm-seite`. So bleiben Tests, Messwerkzeuge und andere Module, die diese Schilder suchen, gültig.
- **Reihenfolge Hafenziel vor Heute.** Die Spielidee nummeriert so; das langfristige Ziel steht oben, das Tagesgeschäft darunter.
- **Auftrag nicht im Spielstand.** Er wird jede Sekunde aus den Modulen gelesen; nichts kann auseinanderlaufen.
- **Kein neuer SAVE_VERSION.** Der Stern der Woche ändert nur `state.modules.ziele`; das Modul hat seit P13 eine eigene Versionsnummer (jetzt 3) und baut alte Stände beim Laden selbst um (`migriereZiele` in `features/tagesziele.js`, Test in `tests/tagesziele.test.mjs`). So bleibt SAVE_VERSION 5 frei für den Hafenverbund (P73). Umbau: Deko, Gutschein, seltener Gast, Zahl der geschafften Tagesziele und die heutige Wahl bleiben; die laufende Woche beginnt neu (die alte Aufgabe zählte andere Dinge), eine schon geschaffte Woche läuft geschafft zu Ende.
- **Fünf in sieben Tagen** genau wie in der Spielidee; die alte Woche hatte 4 lange Tage, weil die Aufgaben groß waren. Mit einem Tagesziel am Tag braucht der Stern mindestens fünf Tage.
- **Erfolge, Herausforderungen, Wochenhafen, Kreativmodus** bleiben, wo sie sind: Erfolge im Logbuch, die Spielarten im Menü "Neues Spiel". Im Kreativmodus gibt es weiter keine Tagesziele; das Hafenziel zeigt dort den freien Ausbau. Der Wochenhafen-Chip steht als Spielart-Anzeige unter dem Brett.

## Schnittstellen

- `game.zielbrett = { auftrag(), weitere(), oeffnen(platz), zu() }`; `platz` ist `'hafen' | 'heute' | 'auftrag'` oder 1 bis 3.
- `auftraege(game)` in `ui/zielbrett.js` ist ohne Browser testbar (`tests/zielbrett.test.mjs`).
- Neue Auftragsquellen: eine Funktion in `ui/zielbrett.js` ergänzen, die `{ quelle, art, symbol, rang, kurz, titel, text, erledigt, knopf? }` liefert. Höchstens ein Auftrag steht auf dem Brett; eine neue Quelle braucht eine Begründung nach Leitregel 4 und 5 der Spielidee (drei Plätze, Meldungsbudget).
- `wochenziel:erreicht` heißt jetzt "Stern der Woche voll" (`art: 'sterne'`); Logbuch und Erfolge hängen unverändert daran.

## Prüfen

- `node --test tests/tagesziele.test.mjs tests/zielbrett.test.mjs`
- Browser: `tests/specs/zielbrett.spec.mjs` (Reihenfolge, ein Auftrag mit Knopf, nie über Zeit/Bauen, Migration im Spiel).
- Vorschaubilder: Projektordner `zielbrett/`.
