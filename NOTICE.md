# Licences and notices

Copyright (C) 2026 dracu-lah and DriveAashan contributors

This file is the one place that says which terms cover what. It is not legal advice.

## What is covered by what

| What | Where | Terms |
|---|---|---|
| Program code, including the code that draws the 3D art and screens and makes sounds | `src/`, `tools/`, `tests/`, `index.html`, config files, and everything not listed below | GNU AGPL, version 3 or any later version (`AGPL-3.0-or-later`), [LICENSE](LICENSE) |
| Our own text, translations, lesson and level files | `content/` | [CC BY-NC-SA 4.0](LICENSES/CC-BY-NC-SA-4.0.txt) |
| Our own art, sound and picture files, and the screenshots and videos of the game that we publish | `public/` (files marked so in `ASSET-LICENSES.csv`), the media in `site/` | [CC BY-NC-SA 4.0](LICENSES/CC-BY-NC-SA-4.0.txt) |
| Road files made from map data | `roads/` | [ODbL 1.0](LICENSES/ODbL-1.0.txt) |
| Files made by others | listed in `ASSET-LICENSES.csv`; font licences lie beside the fonts | Their own licences |
| npm packages inside the build | listed by the build in `licences/packages.json` | Their own licences |
| `uqr` (QR codes for friends' links; holds Project Nayuki's QR Code generator) | npm package, used by `src/ui/friends/` | MIT, Copyright (c) Project Nayuki and 2023 Anthony Fu |
| The name "DriveAashan" and any logo | | Not licensed, see [TRADEMARKS.md](TRADEMARKS.md) |

The line between code and art runs by folder, not by what a file looks like. Art that is written
as program code is code, so the AGPL covers it. The AGPL allows commercial use. The
non-commercial condition reaches only the files and published pictures in the CC BY-NC-SA rows.
Text and level files are read by the program but stay separate works under their own terms.

## Additional terms for the code (AGPL section 7)

- Keep the copyright notice and the credits, also the ones shown in the game (section 7(b)).
- Mark a changed version as changed, and do not present it as the original (section 7(c)).
- No right is given to use the name "DriveAashan" or any logo (section 7(e)).

If you run a changed version for other people over a network, section 13 requires you to offer
them its source code.

## Map and height data

Road data © OpenStreetMap contributors, available under the Open Database License (ODbL) 1.0:
<https://www.openstreetmap.org/copyright>

Road heights use values adapted from the Copernicus height model:

> produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH
> 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved

The organisations in charge of the Copernicus programme by law or by delegation do not incur any
liability for any use of the Copernicus WorldDEM-30.

These organisations do not endorse this game. Anyone who passes the height data on is bound by
the same duties. Licence text:
<https://docs.sentinel-hub.com/api/latest/static/files/data/dem/resources/license/License-COPDEM-30.pdf>

## Files made by others

`ASSET-LICENSES.csv` gives the author, source and licence of each file. Files under CC BY need
the credit in its `attribution` column wherever they are shared. Our licences do not replace
theirs.
