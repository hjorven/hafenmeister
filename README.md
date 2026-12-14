# Hafenmeister

A cosy 3D harbour builder that runs in the browser. You start with a small jetty and six berths and build it, stage by stage, into a seaport where tall ships, ferries and cruise ships tie up. Boats come in from the sea, you give each one a berth, and in the evening you collect the mooring fees.

**[Play at hafenmeister.jorven.de](https://hafenmeister.jorven.de/)** · [Pixel version](https://hafenmeister.jorven.de/pixel/) · [Roadmap](https://hafenmeister.jorven.de/roadmap/)

Works on phone, tablet and desktop, in portrait and landscape, in any browser with WebGL. The game text is in German.

**How to play:** tap a waiting boat, then tap one of the berths that light up (or drag the boat there on its tow line). Drag to move the map, pinch or scroll to zoom, two fingers or Q and E to rotate.

![A full harbour at stage 6: piers, a breakwater and the open Baltic. A card asks for a berth for the coach boat of a youth sailing session](web/roadmap/bilder/p68-pr473-pc-voller-hafen.jpg)

## What is in the game

- **8 playable stages.** From a jetty with 6 berths to *Seehafen* (the seaport, stage 6, which ends the campaign), then *Hafenstadt* and *Fährhafen* as stages 7 and 8. The early stage names change with the coast. After the campaign goal you can keep playing in endless mode.
- **15 coasts.** Ten are generated from Baltic and North Sea landscape types (lagoon, bay, river mouth, skerries, fjord, mudflats and others), five are traced from real maps (Marstrand, Punat, Shilshole Bay, Tivat in the Bay of Kotor, Porto Cervo). Each map has its own route out to sea.
- **Two seas.** The Baltic, and after it the North Sea, with tides and its own festivals.
- **21 boat models in five size classes**, from dinghies to cruise ships, and 68 short boat stories that play out while a boat is in port.
- **23 services on land** (slipway, mast crane, repairs, bike tours and more), each with its own effect on guests and income.
- **A 5-minute game day**, winter breaks, weather, twelve events across both seas to prepare for (storm, regatta, midsummer, herring days and others), a logbook and 38 achievements that show up as pennants, trophies and plaques in the harbour.
- **Offline play.** Installs as a web app, keeps up to 8 save slots and can export a save as a file.

Balancing runs put the Baltic campaign at 99 to 113 game days, about 8 to 9.5 hours at normal speed.

The game is in active development. Stages 9 to 20 and a small online part are planned; see the [roadmap](https://hafenmeister.jorven.de/roadmap/).

## The hard part: rendering

A full harbour at stage 6 has well over 100 boats. Each boat is built from 20 to 30 parts, and drawing them one by one cost about 1,800 draw calls on a phone, for the boats alone.

[`web/js/render/boot-lod.js`](web/js/render/boot-lod.js) gives every boat one of three levels of detail, based on its length on screen, in rendered pixels:

| Level | When | What is drawn |
|---|---|---|
| near | 64 px and longer | the full model, animated on the CPU |
| medium | 20 to 64 px | the boat baked into one mesh, about one draw call per boat instead of 20 to 30 |
| far | under 20 px | a coloured block (hull, deck, cabin, mast); all distant moored boats together take two draw calls |

Two details matter:

- Batched boats rock in the vertex shader with the same formula the CPU animation uses, so a boat does not jump when it changes level.
- Boats are hidden with render layers, not `.visible`, because other modules toggle parts of a boat on and off. A batched boat keeps an invisible hit box, so tapping it still works.

Buildings and services are merged in two steps. [`web/js/render/buendeln.js`](web/js/render/buendeln.js) runs each model's animation at ten sample points and merges the parts that never move, per material. [`web/js/render/sammler.js`](web/js/render/sammler.js) then draws all still parts on land together, and takes a part out again in the same frame it starts to move.

Measured on a full stage 6 harbour with an emulated iPhone 13 and software rendering, so only the ratio between the times is meaningful:

| | Draw calls, all boats | Draw calls, whole scene | CPU time of `render()` per frame |
|---|---|---|---|
| Before | 1,797 | 2,725 | 10.8 to 13.4 ms |
| After | 600 | 1,570 | 5.9 to 7.7 ms |

The second step, `sammler.js`, then took the rest of the scene on a phone from 1,170 to 483 draw calls.

The full measurements are in [`docs/leistung-boote.md`](docs/leistung-boote.md) and [`docs/leistung-gebaeude.md`](docs/leistung-gebaeude.md) (German). There is a switch to compare: add `?lod=aus` to the address.

## How it is built

- **No build step.** About 94,000 lines of plain JavaScript in 210 ES modules under [`web/js/`](web/js), served as static files from [`web/`](web). [Three.js](https://threejs.org/) 0.187 is vendored and loaded through an import map.
- **Rules separate from rendering.** The simulation ([`sim.js`](web/js/sim.js), [`state.js`](web/js/state.js)), the terrain ([`render/landschaft/gelaende.js`](web/js/render/landschaft/gelaende.js)) and the boat routing do not import Three.js, so the same code runs in the game and in Node tests.
- **Boat routing.** [`world/fahrwasser.js`](web/js/world/fahrwasser.js) builds a grid over the water with depth and distance to the nearest obstacle, then runs A\* for each boat's width and draught. Routes keep to the middle of free water, are smoothed, and shift to starboard where there is room. Narrow passages work as one-way sections.
- **One source for numbers.** Every price, timer and goal lives in [`data/economy.js`](web/js/data/economy.js). [`docs/zahlen.md`](docs/zahlen.md) is generated from it.
- **Hosting.** A Cloudflare Worker serves the static files ([`wrangler.jsonc`](wrangler.jsonc)); each push to `main` deploys.

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Run it locally

```bash
python3 -m http.server 8000 --directory web
```

Then open http://localhost:8000. Any static file server works. The tests need Node 22; the first run installs Playwright and Chromium in `tests/`.

## Tests

```bash
bash tests/pruefen.sh --schnell
```

This checks the published paths, runs the Node tests without the long simulations, and runs the browser tests on a phone in portrait. It ends with `Alles grün.` ("all green") and takes about 6 minutes. For pull requests that change code, GitHub Actions runs all 105 Node test files and the 47 Playwright specs on five device profiles: phone and tablet in both orientations, and desktop at 1440 x 900. Details: [`docs/tests.md`](docs/tests.md) (German).

## Project layout

| Folder | Contents |
|---|---|
| [`web/`](web) | The game. Published as is. |
| [`web/js/render/`](web/js/render) | Boats, buildings, terrain, people, level of detail |
| [`web/js/data/`](web/js/data) | Harbour layout, boats, services, numbers |
| [`web/pixel/`](web/pixel) | The pixel version of the interface |
| [`docs/`](docs) | Game design, roadmap and feature specs (German) |
| [`tests/`](tests) | Node tests and Playwright specs |
| [`tools/`](tools) | Balancing simulation, roadmap generator, berth and route checks, automated play-through of the whole game per coast and device |

## Documentation

The working documents are in German. Good starting points:

- [`docs/plan.md`](docs/plan.md): the game design. Where documents disagree, this one wins.
- [`docs/roadmap.md`](docs/roadmap.md): every work package and its status. The [roadmap page](https://hafenmeister.jorven.de/roadmap/) shows the same data with filters.
- [`docs/grundgeruest.md`](docs/grundgeruest.md): the `game` object, module loading and coordinates.
- [`docs/aenderungen.md`](docs/aenderungen.md): what changed for players.

[README.de.md](README.de.md) has the German overview with the current work and the full roadmap table.

## Licence

The code is under the [MIT licence](LICENSE). Bundled third-party files keep their own licences: Three.js (MIT, [`web/vendor/three-0.187.0/LICENSE`](web/vendor/three-0.187.0/LICENSE)) and the Pixelify Sans font (SIL Open Font License, [`web/fonts/OFL-pixelify-sans.txt`](web/fonts/OFL-pixelify-sans.txt)).
