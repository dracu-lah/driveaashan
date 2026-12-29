# Contributing

Issues and pull requests are welcome. Choose the issue form that fits: bug, teaching mistake,
Malayalam text or new place. For anything large, open an issue before you write it. Everyone here
follows the [code of conduct](CODE_OF_CONDUCT.md). Security problems go to
[SECURITY.md](SECURITY.md), not to an issue.

## Start

```sh
npm ci
npm run dev
```

[docs/CODE-MAP.md](docs/CODE-MAP.md) says where to change what. Screens are written in Solid 2; read
[docs/solid.md](docs/solid.md) first.

## Text

Every line exists in `content/text/en/` and `content/text/ml/` (the website's in `site/text/`).
Leave `"approved": false`: approval is a separate check by a person.

## Terms

A contribution comes under the same terms as the folder it goes into, as listed in
[NOTICE.md](NOTICE.md). By sending it you confirm that you made it, or that you have the right to
share it under those terms.

## Never add

- real coordinates, map ids, addresses, or anything that shows where someone lives;
- brand names, logos, liveries, number plates or copied car shapes;
- real people, shops or places by name without their permission;
- any file without a known licence, or taken from Google Maps, Street View or an image search;
- files under CC BY-SA, GPL-only, or "non-commercial" or "no derivatives" terms from others,
  without agreeing it first.

## A file made by someone else

Add its row to `ASSET-LICENSES.csv` with author, source, licence and attribution text. Fonts also need their licence text in the same folder. `npm test`
fails when a shipped file has no row.

## Checks

Run `npm run typecheck`, `npm run lint` and `npm test`; for screen changes also
`npm run test:browser`. CI runs all of them on your pull request.
