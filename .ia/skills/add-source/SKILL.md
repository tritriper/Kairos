---
name: add-source
description: Adds a data source to Kairos so that all of them look alike (description, fetch, mapping, tests, Sources page entry). Use before connecting any new site, API or file.
---

# Add a source

Read first: [`sources/source.ts`](../../../sources/source.ts) (the contract),
[`shared/opportunity.ts`](../../../shared/opportunity.ts) (the opportunity) and
[`sources/doc-campsites/`](../../../sources/doc-campsites/) (the example to copy).

1. Get a real sample first (`data-scout` agent), or the API documentation when a token is missing.
2. One folder per source, `sources/<id>/` with `source.ts` and `source.test.ts`, added to `sources/index.ts`. Fill the
   whole description: the *Sources* page shows it as is, in French. Quote the terms with their link. When they forbid
   what Kairos does, fill `askFirst`: « Tout activer » then leaves the source off. `title` is a clearer name for that page.
3. `read` yields the items one by one, through the `fetch` it receives; it throws when something is missing.
   With one page per item, let a few pages in error through and cap them, as `auckland-events` does. Several dates of one
   event are one opportunity with several `slots`: merge them in `read`.
4. `map` makes the opportunity. An unknown value stays unknown, never guessed. `key` stays the same at each update. Times
   are New Zealand wall-clock: use `toNzLocal` for anything with an offset. A slot without a known end has `end: null`.
   A price given in words goes through `priceInText`, hours through `hoursInText`, a typed link through `webAddress`.
   No position: give `place: { name, near, region }`. `near` is the town, or an address with commas ending with the town
   or region, never a venue alone; `region` tells namesakes apart. The server finds the town, or refuses the item. When
   the site's positions are not reliable, add its `lat` and `lon`: kept only close to that town.
   A sure position without a town: `place: { lat, lon }`, the server names it.
5. Tests use an **invented** example in the real format: normal case, missing fields, error, empty answer.
6. Update `.ia/sources/sources.md`.

The server already does the rest: pauses and retries, keeping the previous data after a failure, starting turned off,
hiding tokens, « Tester ». Do not redo it in a source; if it falls short, improve it for all.

Before the PR: no fetched data and no token in the diff, the fixtures, the logs or the image.
