# Gretes Geschichte „Hin und Her“ (P148)

Paket A aus Issue 610 („Verbindung zu Helling“). Eine kleine Geschichte ohne Meldungsart und ohne Wirkung
auf Geld, Ruf oder Liegeplätze: Sie steht im Bild und an der Pinnwand der Gästepost. Die Namen, das Haus,
die Plätze und die Sätze sind im Issue festgelegt und werden hier nicht verändert.

## Was der Spieler sieht

- **Stufe 0:** Das Ruderboot vom Verleih heißt „Her“ (Schild am Heck). Die Begrüßung sagt dazu:
  „Das Ruderboot gehört Grete aus dem Haus mit den grünen Läden. Sie leiht es dir.“
- **Ab Stufe 1:** Her liegt längsseits an der Wurzel von Steg A mit dem Schild „1“. Daneben ist Platz „2“
  frei. Beide Plätze sind nur Bild, keine Liegeplätze der Regeln. Das erste Haus im Dorf (haus-1) hat grüne
  Fensterläden.
- **Briefe:** Sieben Karten der Art `drueben` an der Pinnwand, abends in der Abendzeile als „Post von Grete“
  (ohne Anführungszeichen, Boote weiter mit). Nie zwei am selben Tag.
- **Ab Brief 2** liegt Fischer Hinrichs mit S1-1 neben Platz 2.
- **Nach Brief 6** läuft am nächsten Morgen die „Hin“ von See ein (im Winter erst zum Saisonbeginn) und macht
  auf Platz 2 fest. Moment, Logbuch und Chronik: „Hin und Her liegen nebeneinander.“ Neuer Wimpel
  „Hin und Her“ (Gruppe Sammeln).
- **Ohne Schiffspass** (Paket B) endet die Geschichte nach Hins Ankunft mit dem Satz an der Pinnwand:
  „Was Hinrichs dazu sagt, weiß man in der Werft gegenüber.“ Brief 7 von Hinrichs kommt nur, wenn schon ein
  Schiff mit Pass aus Helling da war.
- **Antippen** von Her, Platz 2, Hinrichs, Hin oder Gretes Haus zeigt eine Sprechblase mit dem, was Grete
  gerade sagt (je nach Brief).

## Wann die Briefe kommen

| Brief | Von | Bedingung |
|---|---|---|
| 1 | Grete | Stufe 1, nachdem dort `ECONOMY.hinUndHer.gaeste` (10) Gäste angelegt haben |
| 2 | Grete | Stufe 2, ebenso |
| 3 | Werft gegenüber | Stufe 3 |
| 4 | Grete | Stufe 4 |
| 5 | Grete | Stufe 5 |
| 6 | Werft gegenüber | `hinNach` (5) Tage nach Brief 5, oder sobald ein Pass mit dem Namen „Hin“ kommt |
| 7 | Fischer Hinrichs | am Tag nach Hins Ankunft, wenn schon ein Schiff mit Pass da war |

Alte Spielstände und Teststände (`?stufe=n`): Die Briefe kommen nacheinander, einer am Tag, ab dem ersten,
der fehlt. Nur Ostsee, nicht im Kreativmodus, nicht im Wochenhafen.

## Technik

- Texte: `web/js/data/hin-und-her.js`. Zahlen: `web/js/data/zahlen/hinUndHer.js`.
- Regeln ohne Browser: `web/js/features/hin-und-her-regeln.js` (Hook `night`, würfelt nie).
  Spielstand `state.modules.hinUndHer`, siehe Kopf der Datei. Schnittstelle für Paket B:
  `passGekommen(state, { name })`.
- Lage der Plätze: `web/js/features/hin-und-her-lage.js` (beide Stegseiten, nur Wasser, nie über Boxen,
  1,6 m Wasser hinter dem Heck von Her, damit nichts unter Kai oder Ufer liegt).
- Bild, Antippen, Hin-Anfahrt: `web/js/features/hin-und-her.js`, `game.hinUndHer`.
- Briefe hängen über `anPinnwand()` aus `features/gaestepost.js`. Sie zählen nicht zur Grenze
  `POST.pinnwand` und haben eigene ids (`drueben-n`): Die Gästekarten und damit die Besuche bleiben genau wie
  ohne Geschichte.

## Prüfen

- `node --test tests/hin-und-her.test.mjs`
- `node tools/balance.mjs --laeufe 20` und `node tools/balance.mjs --laeufe 20 --ohne-geschichte`: gleiche
  Tabellen, dazu die Zeile „Hin und Her (P148)“ mit den Brieftagen.
- `cd tests && npx playwright test specs/hin-und-her.spec.mjs --trace off`
