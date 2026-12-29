# Code map

Where things are, for someone new to the project.

## How a frame flows

1. `src/app/main.ts` starts the game and the loop in `src/app/loop.ts`.
2. The loop runs the game in fixed steps of 1/60 s. Each step calls `step()` of the drive on screen,
   `src/app/levelSession.ts` for a level.
3. Input: `src/input/index.ts` turns touch, keys and gamepad into one `DriveInput`.
4. Simulation: `src/app/level/drive.ts` passes it to `World.step` (`src/sim/world.ts`), which moves
   the vehicle and traffic and judges the rules. It has no graphics and no DOM.
5. The same step records the drive, plays sounds and writes what the HUD shows.
6. Picture: once per screen refresh, `draw(alpha)` of the session blends the last two steps.
   `src/app/scene/stage.ts` hands the result to `src/render/`, which draws it with Three.js.
7. Screen: `src/ui/` (Solid 2) lies over the canvas: HUD, cards and menus.

## Folders

| Folder | Its one job |
|---|---|
| `src/app/` | The game's flow: which drive or screen is on, and saving |
| `src/app/level/` | One step or event of a level |
| `src/app/coach/`, `src/app/drill/` | The brake-only drive and the clutch drill |
| `src/app/scene/` | The stage, and what stands around the road of a drive |
| `src/sim/` | What happens on the road, without graphics |
| `src/sim/road/` | Road shape: height, lanes, junctions, practice grounds |
| `src/sim/rules/` | Mistake rules: `index.ts` judges, `param.ts` the named rules, one file for each vehicle family, `town/` |
| `src/sim/world/`, `traffic/`, `types/` | The parts of `world.ts`, `traffic.ts` and `types.ts` |
| `src/sim/town/` | Lights, gates, stop lines and traffic on other roads |
| `src/sim/vehicle/` | How a vehicle moves; `data/` holds each vehicle's numbers |
| `src/render/` | 3D drawing: the renderer and what everything shares |
| `src/render/road/` | Road, ground, plants, signs, sky and rain |
| `src/render/player/` | Cameras, cabin, mirrors and the player's own vehicle and body |
| `src/render/traffic/` | Cars, two-wheelers and people on the road |
| `src/render/cast/`, `landmarks/`, `town/`, `vehicles/` | Models: road users, landmarks, town streets, the player's larger vehicles |
| `src/audio/` | Sound; `synth/` makes sounds in code |
| `src/input/` | Touch, keyboard, gamepad and wheel |
| `src/ui/` | Everything drawn over the 3D view, one folder per screen |
| `src/ui/parts/` | Components and icons shared by screens |
| `src/friends/` | Data and rules for playing with friends: links, scores, board |
| `content/` | Levels, texts, questions, scenery and recorded demo drives, as data |
| `roads/` | Road pieces the levels are built from |
| `public/` | Fonts, sounds and icons shipped as they are |
| `site/` | The website |
| `tools/` | Build steps, checks and generators |
| `tests/` | `sim`, `app`, `render`, `friends`, `content`: unit tests; `drive`: whole levels; `browser`: Playwright, its test pages in `browser/pages/` |

## I want to change ...

| I want to change | Open first |
|---|---|
| A hint text | `content/text/en/common.json` (or the level's file), and the same key in `content/text/ml/` |
| A level | `content/levels/<id>.json` |
| A rule, or its limit | the level file; the code is `src/sim/rules/` |
| A vehicle's behaviour | `src/sim/vehicle/`; its numbers are in `data/` |
| A button | `src/ui/hud/controls.ts` on the driving screen, `src/ui/parts/` elsewhere |
| A sound | `src/audio/sounds.ts` (files), `src/audio/cues.ts` (when) |
| A scene (what stands by the road) | `src/app/scene/dressing.ts`, `content/scenery/` |
| A website page | `site/pages.ts`, words in `site/text/` |

## Where else to look

| I want to change | Open first |
|---|---|
| What a level file may hold | `tools/content/schema.ts` |
| What a mistake card shows | `src/app/card.ts` |
| What happens after a mistake | `src/app/level/mistake.ts` |
| The "Next time" line of a card | `src/app/nextTime.ts` |
| A vehicle's size or power | `src/sim/vehicle/data/car.ts` (one file per kind; marks in `data/SOURCES.md`) |
| A vehicle's look | `src/render/traffic/cars.ts`, or `src/render/vehicles/index.ts` for auto, bus and lorry |
| A road sign | `src/render/road/signs.ts` |
| Other traffic | `src/sim/traffic.ts`; who is on the road is in the level file |
| A traffic light or railway crossing | `src/sim/town/lamps.ts`, `src/sim/town/crossings.ts` |
| The camera | `src/render/player/cameras.ts` |
| A touch button | `src/ui/hud/controls.ts` (what is shown), `src/input/touch.ts` (what it does) |
| A keyboard key | `src/input/keys.ts` |
| A gamepad button | `src/input/gamepad.ts` |
| A screen | `src/ui/<name>/`; drive screens open from `src/ui/index.ts`, menus from `src/app/menus.ts` |
| A button or card used on many screens | `src/ui/parts/` |
| Where a stop stands on the map | `src/ui/map/places.ts` |
| Which level opens next | `src/app/progress.ts` |
| How stars are earned | `src/sim/stars.ts` |
| What is saved on the phone | `src/app/save.ts` |
| A road question | `content/questions/`; its words are in `content/text/<lang>/quiz.json` |
| The quiz rules | `src/app/quiz.ts` |
| The long round of 30 questions | `src/app/longRound.ts`, screens in `src/ui/quiz/long/` |
| Parking | `src/sim/parked.ts` (how well), `src/app/parking.ts` (the view), `content/levels/park.1.json` |
| The free drive | `src/app/free.ts`, `src/ui/free/` |
| The friends link | `src/friends/link.ts` |
| "Watch me once" | `src/app/demos.ts`, recorded by `tools/demos/record.ts` |
| The offline copy | `tools/pwa/sw.js`, built by `tools/pwa/worker.ts` |
| Install and update offers | `src/app/offline.ts` |
| Full screen, sideways screen, "turn your phone" | `src/app/fullScreen.ts`, `src/app/turnGate.ts`, `src/ui/turn/` |
| Picture quality and frame pacing | `src/render/quality.ts` |
| Drawing limits (draws, triangles) | `tests/render/draws.test.ts` |

## Add a level

1. Write `content/levels/<id>.json`. Start from the nearest level. The id sets the chapter:
   `1.7` is a car level; the others start with `2w.`, `auto.`, `bus.`, `lorry.`, `park.` or `town.`.
   `src/app/loader.ts` finds the file by its name.
2. Name road pieces from `roads/`. New ones are made by the scripts in `tools/roads/`.
3. Add its words in `content/text/en/<id>.json` and `content/text/ml/<id>.json`, with
   `"approved": false`.
4. Check it: `node tools/content/check.ts <id>`.
5. If the map page is full, add a place in `src/ui/map/places.ts`.
6. Add a drive test in `tests/drive/`, and record the demo with `node tools/demos/record.ts <id>`.

## Which test to run

| You changed | Run |
|---|---|
| Anything | `npm run typecheck` and `npm run lint` |
| `src/sim/` | `npx vitest run tests/sim tests/drive` |
| `src/app/` | `npx vitest run tests/app` |
| `src/render/` | `npx vitest run tests/render` |
| `src/friends/` | `npx vitest run tests/friends` |
| `content/`, `roads/`, `public/` | `npm run check:levels` and `npx vitest run tests/content` |
| A screen or the controls | `npx playwright test tests/browser/<name>.spec.ts` |
| The website | `npm run build`, then `npx playwright test tests/browser/site.spec.ts` |

One file: `npx vitest run tests/sim/stops`. The drive and browser tests are slow.
