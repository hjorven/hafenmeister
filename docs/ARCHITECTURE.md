# Architecture

How the code in this repository fits together. The detailed specs in `docs/` are in German; this page links to them where they go deeper.

## Overview

Hafenmeister is a static web app. There is no bundler and no build step: [`web/`](../web) is published as is. The browser loads [`web/index.html`](../web/index.html), an import map points `three` at the vendored copy in [`web/vendor/three-0.187.0/`](../web/vendor), and [`web/js/main.js`](../web/js/main.js) starts the game.

| Part | Where | Uses Three.js |
|---|---|---|
| Game rules and economy | `web/js/sim.js`, `state.js`, `data/` | no |
| Terrain maths and boat routing | `web/js/render/landschaft/gelaende.js`, `world/fahrwasser.js` | no |
| 3D scene | `web/js/render/` | yes |
| Interface | `web/js/ui/`, `web/css/` | partly |
| Features (one or two files each, rules often in a separate `*-regeln.js`) | `web/js/features/` | partly |
| Saving and offline | `web/js/save/`, `web/sw.js` | no |
| Sound | `web/js/audio/` | no |

Keeping the rules and the terrain free of Three.js is deliberate: Node tests and the balancing simulation import the same files the game runs.

## Start-up and modules

`main.js` calls `createGame()` from [`core/game.js`](../web/js/core/game.js), which sets up the renderer, the camera and the shared `game` object. It then imports 83 modules from its `MODULES` list in parallel with `Promise.allSettled` and calls their `init(game)` functions in list order. Each module attaches what it owns to `game`, for example `game.sim`, `game.bootLod` or `game.boatTypes`. A module that fails to load is logged and skipped, so one broken feature does not stop the game from starting.

Modules talk through the `game` object and a small event bus (`game.on`, `game.emit`, in `web/js/core/ereignisse.js`). Per-frame work registers with `game.onTick(fn)`, which passes the frame time in seconds and 0 while the game is paused.

Field list, coordinate rules and which module owns which file: [`grundgeruest.md`](grundgeruest.md).

## Coordinates

World units are metres. `x` points east, `z` points south (north is `-z`), `y` points up, and the water surface is at `y = 0`. The harbour plans in [`data/harbor.js`](../web/js/data/harbor.js) use plan units of 0.62 m; `gelaende.js` converts them.

## Rendering

The camera ([`core/camera.js`](../web/js/core/camera.js)) is a perspective camera that orbits a point on the water. The player can pan, zoom, rotate freely and tilt it; the further out it zooms, the steeper the view, so the edge of the landscape stays hidden. The pixel version switches to an orthographic projection. Boats, buildings, people and animals are built in code from simple geometry. There are no imported 3D model files.

Three modules keep the number of draw calls down on phones:

- **[`render/boot-lod.js`](../web/js/render/boot-lod.js)** sorts every boat into three levels of detail by its length on screen in rendered pixels: full model from 64 px, one baked mesh per boat between 20 and 64 px (medium), and a coloured block below 20 px, with all far boats in two draw calls. Moored medium and far boats are drawn in batches and rock in the vertex shader with the same formula as the CPU animation in `boat-anim.js`, so nothing jumps when a boat switches level. Moving boats get one baked mesh each instead. Hiding uses render layers instead of `.visible`, because other modules also toggle boat parts. Each batched boat keeps an invisible hit box, so tapping it still works. Compare with `?lod=aus`; read the current numbers from `game.bootLod.stand()`.
- **[`render/buendeln.js`](../web/js/render/buendeln.js)** merges the parts of buildings and services that never move. It runs each model's `update()` at ten sample points, each with a different animation time and time of day, marks every part whose position, rotation, scale, visibility or opacity changed, and merges the rest into one mesh per material. Waving flags and other moving parts stay separate.
- **[`render/sammler.js`](../web/js/render/sammler.js)** goes one step further and draws all still parts on land together (buildings, services, jetties, signs), grouped by material type. Colours move into the vertices, so a hundred colours no longer mean a hundred draw calls. Materials that change colour (windows at night, lamps, paint) get one merged mesh each that uses the real material. A part that moves, is shown or hidden, or gets a new shape or material is drawn on its own again in the same frame and collected again once it has been unchanged for 0.75 seconds. Like `boot-lod.js`, it hides parts with render layers. Compare with `?sammeln=aus`.

Measurements and the reasoning behind the thresholds: [`leistung-boote.md`](leistung-boote.md) and [`leistung-gebaeude.md`](leistung-gebaeude.md).

## Terrain and boat routing

The terrain is a set of pure functions: depth and height at any point, based on one of 15 coast shapes. Ten are generated, five are traced from real maps by [`tools/kuesten/`](../tools/kuesten). The landscape module turns those functions into meshes.

[`world/fahrwasser.js`](../web/js/world/fahrwasser.js) plans boat routes:

1. `baueKarte()` lays a grid over the water. Each cell stores its depth and its distance to the nearest obstacle (land, breakwater, beach, jetty, berth).
2. `route()` runs A\* for a boat with a given radius and draught. A cell is open only if the boat fits and the water is deep enough. The path prefers the middle of open water, avoids soft zones such as mooring fields, is smoothed along lines of sight and moved to starboard where there is room.
3. Narrow passages where two boats cannot pass each other are reported with the route, and `boat-anim.js` lets boats through them one direction at a time.

## Game rules and numbers

`sim.js` runs the harbour day: arrivals, waiting buoys, berth assignment, mooring fees, reputation, stage goals. Every number it uses, from prices to the length of a day (270 s of day plus 30 s of evening), comes from [`data/economy.js`](../web/js/data/economy.js). [`zahlen.md`](zahlen.md) is generated from that file by `node tools/zahlen.mjs --schreiben`, and a test fails if it is out of date.

[`tools/balance.mjs`](../tools/balance.mjs) plays the real rules many times without graphics, with three player types (efficient, relaxed and idle), and reports how long each stage takes. Results: [`balancing.md`](balancing.md).

## Saving and offline

Saves are JSON in `localStorage`, with up to 8 slots, and can be exported and imported as a file. Safari on iPhone and iPad deletes `localStorage` for sites not visited in 7 days, but not for web apps installed on the home screen, so the game ships a manifest and a service worker ([`web/sw.js`](../web/sw.js), registered in `save/pwa.js`). The service worker also lets the game start without a connection. Details: [`speichern.md`](speichern.md).

## Pixel version

[`web/pixel/index.html`](../web/pixel/index.html) fetches the normal game page, sets its base URL to the game folder, and adds a pixel stylesheet, `pixel.js` and the Pixelify Sans font. The pixel version therefore always runs the current game code. Spec: [`pixel-art.md`](pixel-art.md).

## Tests and checks

| What | Command | Where it runs |
|---|---|---|
| Quick check before a merge | `bash tests/pruefen.sh --schnell` | locally, about 6 minutes |
| Node tests (rules, terrain, routes, data) | `bash tests/node-tests.sh` | locally and in CI |
| Browser tests (Playwright) on phone and tablet in both orientations, and desktop | `cd tests && npx playwright test` | locally (phone only with `--schnell`) and in CI, sharded per device |
| Published paths | `bash tools/check-pages.sh web` | locally and in CI |
| Full play-through per coast and device | `tools/zeitraffer/` | GitHub Actions, started by hand |
| Leaked keys and tokens | gitleaks | every pull request, `main` and weekly |

Test mode, URL switches and the full list: [`tests.md`](tests.md).

## Deployment

A Cloudflare Worker serves the site at [hafenmeister.jorven.de](https://hafenmeister.jorven.de/). On every push to `main`, Workers Builds runs `bash tools/build-pages.sh`, which copies `web/` to `_site/` and builds the roadmap page, then uploads `_site/` as static assets ([`wrangler.jsonc`](../wrangler.jsonc)). The older GitHub Pages workflow (`.github/workflows/pages.yml`) builds the same folder and still publishes a mirror at [hjorven.github.io/hafenmeister](https://hjorven.github.io/hafenmeister/).

## Roadmap tooling

[`docs/roadmap.md`](roadmap.md) is the only source for work packages. [`tools/roadmap.mjs`](../tools/roadmap.mjs) turns it into the data for the [roadmap page](https://hafenmeister.jorven.de/roadmap/) and the progress image shown in [`README.de.md`](../README.de.md); the READMEs only link to the page. Screenshots for the page are kept small with [`tools/roadmap-bild.sh`](../tools/roadmap-bild.sh) (800 px, at most three per package). A scheduled workflow runs it every 30 minutes and commits only when something changed.
