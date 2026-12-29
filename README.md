# DriveAashan

A free phone browser game that helps complete beginners get ready for their first driving lesson.
The roads are Kerala's. It needs no login and, after one visit, no internet.

![The driver's view in the game: a red bank hides where the road bends.](site/media/hero-wide.webp)

**Play it: <https://driveaashan.nevil.dev>**

## What is in it

- Car lessons on blind bends and narrow roads, a half clutch and hill practice, and parking.
- Ten town levels: turns, crossroads, a zebra crossing, traffic lights, a roundabout, a railway
  crossing, overtaking, night, and a drive across the town.
- Levels and a free ride for scooter, motorcycle, auto-rickshaw, bus and lorry.
- A busy road with other traffic, and road questions for one to four people on one phone.
- English and Malayalam. Touch, keyboard or gamepad.

## What it does not claim

- No licensed driving instructor has reviewed the lessons.
- No native speaker has checked the Malayalam.
- It has not been tried with learners.
- It is not licence test practice, and no government body or driving school is connected with it.
  For rules, fees and applications ask your state's transport office.
- A game cannot teach how a real clutch and steering feel, your vehicle's width, balance, head
  turns, judging real speed and distance, or nerves. Learn those in a real vehicle with a
  licensed instructor.
- The places are inspired by real roads. They are not a map.

Do not play while driving, or while waiting in traffic as the driver.

## Run it

You need Node.js 22.12 or newer.

```sh
git clone https://github.com/dracu-lah/driveaashan.git
cd driveaashan
npm ci
npm run dev
```

| Command | What it does |
|---|---|
| `npm run build` | Builds the game into `dist/` and the website, with the game under `play/`, into `dist-site/` |
| `npm run build:beta` | The same, marked as an unchecked test version and kept out of search |
| `npm run build:release` | The same as `build`, but stops while any text or question is unapproved |
| `npm run preview:site` | Serves `dist-site/` |
| `npm run record` | Films the running game again for `site/media/`; needs `ffmpeg` |

The public address is in `site/settings.ts` (or `SITE_URL`). `wrangler.jsonc` serves `dist-site/`
as Cloudflare Workers static assets; a fork must change the name and the host there.

### Visitor count and recording

Both are off unless the build is given an ID, so a fork or a local build sends nothing.

| | Cloudflare Web Analytics | Microsoft Clarity |
|---|---|---|
| Get the ID | Cloudflare dashboard, Web Analytics, Add a site, enter the host name, copy the token from the snippet | clarity.microsoft.com, New project, Settings, Overview, copy the project ID |
| Also set there | Manage site, "Enable with JS Snippet installation", or visits are counted twice and Do Not Track is ignored | Settings, Masking, keep "Strict"; do not add the tracking code by hand |
| Build variable | `VISITOR_COUNT_TOKEN` | `CLARITY_ID` |
| Who is counted | Everyone whose browser does not ask otherwise. No cookies | Only visitors who answer yes. Sets cookies |
| Number to read | Visits and Page views; group by Path: `/en/` and `/ml/` are the home page, `/play/` the game. "Visits" counts only arrivals from outside | Dashboard, live users and users. An undercount: those who said no or never answered are missing |

Build with `VISITOR_COUNT_TOKEN=<token> CLARITY_ID=<id> npm run build`, then deploy `dist-site/` as usual.

Microsoft says Clarity is not to be used on sites or apps aimed at people under 18. Before setting
`CLARITY_ID`, decide whether that fits; do not present the game as one for children.

## Test it

```sh
npm run typecheck
npm run lint
npm run check:levels
npm test
npx playwright install chromium   # once
npm run test:browser
```

The tests that drive whole levels and the browser tests take a long time.

## Folder map

| Folder | What is in it |
|---|---|
| `src/sim/` | The road, vehicles, traffic and rules, without graphics or DOM |
| `src/render/`, `src/audio/`, `src/input/` | 3D drawing, sound, and controls |
| `src/ui/`, `src/app/`, `src/friends/` | Screens, the game's flow, and playing with friends |
| `content/` | Levels, questions and the game's text in both languages |
| `roads/` | Road shapes used by the levels |
| `public/` | Fonts, sounds and icons shipped with the game |
| `site/` | The website's pages, words and pictures |
| `tools/` | Build steps and checks |
| `tests/` | Unit, drive and browser tests |

To find the file for a change, read [docs/CODE-MAP.md](docs/CODE-MAP.md).

## Licences

Copyright (C) 2026 dracu-lah and DriveAashan contributors. The exact terms are in
[NOTICE.md](NOTICE.md). This summary is not legal advice.

| What | Terms |
|---|---|
| Code, and the art the code draws | [GNU AGPL 3.0 or later](LICENSE) |
| Our text, lessons, level files, pictures, sounds and videos | [CC BY-NC-SA 4.0](LICENSES/CC-BY-NC-SA-4.0.txt) |
| Road files made from map data | [ODbL 1.0](LICENSES/ODbL-1.0.txt) |
| Files made by others | Their own licences, listed in [ASSET-LICENSES.csv](ASSET-LICENSES.csv) |
| The name "DriveAashan" and its logo | Not licensed, see [TRADEMARKS.md](TRADEMARKS.md) |

You may play, read, change and share it, and use the code in your own project, also a paid one, if
you share your source under the same licence, keep the credits and say what you changed. You may
not take the code into a closed product, sell our text or art files, or give your version the name
"DriveAashan".

Road data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Height data
notices are in [NOTICE.md](NOTICE.md).

## Take part

See [CONTRIBUTING.md](CONTRIBUTING.md). Instructors and Malayalam speakers are especially welcome.
Please follow the [code of conduct](CODE_OF_CONDUCT.md), and report security problems as
[SECURITY.md](SECURITY.md) says.

Comments and sources that cite "private plan" or "private research" refer to the project's
planning files, which are not published.
