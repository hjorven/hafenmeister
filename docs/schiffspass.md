# Schiffe aus Helling (P149)

Paket B aus Issue 610. Ein in Helling gebautes Schiff kann mit seinem Schiffspass im eigenen Hafen einlaufen.

## Eingang

- Link `https://hafenmeister.jorven.de/?schiff=HL-…`: Nach dem Start wird der Pass eingereicht, die Pinnwand
  öffnet sich mit der Antwort, und `schiff` verschwindet aus der Adresse (wie `?code=`).
- Feld „Schiffspass“ an der Pinnwand im Gästebuch (Knopf „Einlaufen lassen“ oder Enter).
- Leser und Gruß: `web/js/data/helling-pass.js`, unverändert aus dem Issue (Gegenstück in Helling:
  `js/nachbar.js`). Tests `tests/helling-pass.test.mjs` mit den Beispielpässen.

## Ablauf

- Am Morgen nach dem Pass wird eines der erwarteten Boote zu diesem Schiff: Modell je Typ
  (`data/helling-schiffe.js`), Name aus dem Pass, Heimathafen Helling, Anmeldung per Funk, Ehrenplatz als Wunsch,
  eine Nacht (`ECONOMY.hellingPass.naechte`). Bootskarte: „Gebaut in Helling, <Werft>, n Sterne“.
- Beim Festmachen steht es in der Chronik. Nach der Abreise steht an der Pinnwand ein Gruß-Code `HG-…`
  (`grussVon({ nummer, anker, stufe })`) mit Knopf „Kopieren“. Zufriedene Schiffe können wie jeder Gast als
  Stammgast wiederkommen.
- Passt das Schiff noch an keinen Platz: „Die „Bella“ wartet, bis dein Hafen groß genug ist (Stufe n)“. Der Pass
  bleibt gemerkt und wird jeden Morgen neu geprüft.
- Expeditions- und Kreuzfahrtschiff haben keinen Gastliegeplatz: Sie warten auf die Kreuzfahrtpier (Stufe 6) und
  kommen dann mit dem nächsten regelmäßigen Kreuzfahrtbesuch, der ihren Namen trägt. Kein Besuch mehr als ohne Pass.
  Im Bild ist es das Kreuzfahrtschiff der Pier.
- Container und Gastanker laufen nie ein: am Morgen danach fahren sie draußen vorbei und grüßen mit dem Horn,
  dazu Chronik und Gruß-Code.
- Ein Pass „Hin“ (Ruderboot) gehört zu Gretes Geschichte (P148, docs/hin-und-her.md): Brief 6 kommt sofort, Hin
  macht neben der Her fest, Gruß-Code danach. Jeder andere Pass schaltet Brief 7 von Hinrichs frei.

## Grenzen

- Jede Schiffsnummer zählt je Spielstand einmal („kennt dein Hafen schon“), höchstens ein Schiff am Tag, nie im
  Winter oder am letzten Saisontag. Nicht im Kreativmodus und nicht im Wochenhafen.
- Kein Vorteil: Das Schiff nimmt den Platz eines Gasts ein, der ohnehin gekommen wäre, und zahlt wie er.
- Der Name ist fremde Eingabe: nur über `textContent`. Karten der Schiffe zählen nicht zur Gästekarten-Grenze
  der Pinnwand, höchstens sechs bleiben hängen.

## Technik

- Regeln: `web/js/features/helling-regeln.js` (Hooks `arrivals`, `night`), Spielstand `state.modules.helling`.
- Browser: `web/js/features/schiffspass.js`, `game.helling = { einreichen, feld, karte, paesse }`.
- Prüfen: `node --test tests/helling-pass.test.mjs tests/schiffspass.test.mjs`,
  `cd tests && npx playwright test specs/schiffspass.spec.mjs --trace off`.

Beispielpässe:

```text
HL-20TJ-0TR0-0B0D-628X-1H6                               Hin, Ruderboot, 5 Sterne, Nummer 88
HL-2AJ4-03W0-1KJ5-970W-4GW9-3G02-0MJ0-28E2-841E-7W0      Königin der Förde, Yacht, 4 Sterne
HL-2W2T-09C0-4PH9-A184-2HRK-5RA9-1D9B-C                  Lebenswerk, Kreuzfahrtschiff, 5 Sterne
```

## Hinweis auf Helling (P150)

- `HELLING_URL` in `web/js/data/hin-und-her.js` ist leer, solange Helling privat ist. Dann zeigt Hafenmeister
  weder Link noch Knopf. Mit einer `https://`-Adresse steht unter jeder Karte von drüben „Die Werft gegenüber ist
  ein eigenes Spiel: Helling“ als Link (`hellingLink()` in `ui/gaestepost.js`). Jorven entscheidet, wann.
- Werfthafen (Stufe 9): Am Werftgelände neben der Halle steht ein Schild „Helling“ (`features/schiffspass.js`).
- Sobald der eigene Schiffslift steht (Service `werft`), schreibt die Werft gegenüber einmal eine Karte: „Jetzt habt
  ihr also selbst einen Lift. Wenn mal was klemmt: Wir sind gegenüber.“ (nie am Tag eines Briefs, nur wo Gretes
  Geschichte läuft: Ostsee, nicht Kreativ, nicht Wochenhafen).
