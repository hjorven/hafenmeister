# Hafenmeister

*Deutsche Fassung. English: [README.md](README.md).*

Ein gemütliches Aufbauspiel in 3D für den Browser. Du fängst mit einem kleinen Steg und sechs Liegeplätzen an und baust ihn Stufe für Stufe zum Seehafen aus, in dem Traditionssegler, Fähren und Kreuzfahrtschiffe festmachen. Boote laufen von See ein, du weist jedem einen Liegeplatz zu und streichst das Liegegeld ein.

**[Jetzt spielen auf hafenmeister.jorven.de](https://hafenmeister.jorven.de/)** · [Pixel-Fassung](https://hafenmeister.jorven.de/pixel/) · [Roadmap](https://hafenmeister.jorven.de/roadmap/)

Läuft auf Handy, Tablet und PC, hoch und quer, in jedem Browser mit WebGL.

**So geht's:** Ein wartendes Boot antippen, dann einen der leuchtenden Liegeplätze (oder das Boot an der Schleppleine dorthin ziehen). Karte mit dem Finger verschieben, mit zwei Fingern oder dem Mausrad zoomen, mit zwei Fingern oder Q und E drehen.

![Voller Hafen in Stufe 6: Stege, Wellenbrecher und die offene Ostsee. Eine Karte fragt nach einem Liegeplatz für das Trainerboot des Jugendtrainings](docs/bilder/banner.jpg)

## Was im Spiel steckt

- **9 spielbare Stufen:** vom Steg mit 6 Plätzen bis zum Seehafen (Stufe 6, Abschluss der Ostsee), danach Hafenstadt, Fährhafen und Werfthafen als Stufe 7 bis 9, dazu das Endlosspiel.
- **15 Küsten:** zehn nach Vorbildern an Ost- und Nordsee (Bodden, Bucht, Flussmündung, Schären, Förde, Watt und andere), fünf aus echten Karten. Jede Karte hat ihren eigenen Weg hinaus auf See.
- **Zwei Meere:** die Ostsee und danach die Nordsee mit Gezeiten und eigenen Festen.
- **21 Bootsmodelle in fünf Größen**, von der Jolle bis zum Kreuzfahrtschiff, und 68 kurze Bootsgeschichten, die sich im Hafen abspielen.
- **24 Services an Land** (Slipanlage, Mastkran, Werkstatt, Radtour, Werft und mehr), jeder mit eigener Wirkung auf Gäste und Kasse.
- **Ein Spieltag dauert 5 Minuten**, dazu Winterpause, Wetter, zwölf Ereignisse zum Vorbereiten (Sturm, Regatta, Mittsommer, Heringstage und andere), Logbuch und 39 Erfolge, die als Wimpel, Pokale und Tafeln im Hafen auftauchen.
- **Offline spielbar:** lässt sich als Web-App installieren, bis zu 8 Speicherplätze, Spielstand als Datei sichern.

Nach der Balancing-Rechnung dauert die Ostsee 99 bis 113 Spieltage, rund 8 bis 9,5 Stunden bei normaler Geschwindigkeit.

## Roadmap und Arbeitsstand

Das Spiel wird weiter ausgebaut: Stufe 10 bis 20 und zuletzt ein kleiner Online-Teil.

<a href="https://hafenmeister.jorven.de/roadmap/"><img src="docs/roadmap-fortschritt.svg" alt="Fortschritt der Roadmap nach Wellen" width="100%"></a>

- [Roadmap-Seite](https://hafenmeister.jorven.de/roadmap/): alle Pakete mit Filter, Suche und Bildern aus dem Spiel. Quelle ist [docs/roadmap.md](docs/roadmap.md).
- [docs/arbeitsplan.md](docs/arbeitsplan.md): was gerade läuft und was als Nächstes kommt.
- [docs/aenderungen.md](docs/aenderungen.md): was sich für Spieler geändert hat.

## Lokal starten

```bash
python3 -m http.server 8000 --directory web
```

Dann http://localhost:8000 öffnen. Jeder statische Webserver geht. Die Tests brauchen Node 22; der erste Lauf installiert Playwright und Chromium in `tests/`.

## Tests

```bash
bash tests/pruefen.sh --schnell
```

Prüft die veröffentlichten Pfade, die Node-Tests ohne die langen Simulationen und die Browser-Tests auf einem Handy hochkant. Endet mit `Alles grün.` und dauert rund 6 Minuten. Alles: `bash tests/pruefen.sh`. Mehr in [docs/tests.md](docs/tests.md).

## Wegweiser

- [docs/plan.md](docs/plan.md): das Spielkonzept. Wo Dokumente sich widersprechen, gilt dieses.
- [docs/grundgeruest.md](docs/grundgeruest.md): das `game`-Objekt, Module und Koordinaten.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): Aufbau des Codes (englisch).
- [docs/veroeffentlichen.md](docs/veroeffentlichen.md): wie die Seite veröffentlicht wird.

## Lizenz

Der Code steht unter der [MIT-Lizenz](LICENSE). Mitgelieferte Fremddateien behalten ihre eigene Lizenz: Three.js (MIT, [`web/vendor/three-0.187.0/LICENSE`](web/vendor/three-0.187.0/LICENSE)) und die Schrift Pixelify Sans (SIL Open Font License, [`web/fonts/OFL-pixelify-sans.txt`](web/fonts/OFL-pixelify-sans.txt)).
