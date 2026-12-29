---
title: "0021: Museums from OpenStreetMap"
description: Where the opening hours come from, and how a museum imported by hand and the same one on the map become one sheet.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2026-12-29 | @tritriper |

## Context

The museums came from a file gathered by hand, without a single opening hour. OpenStreetMap has most of the museums of the country,
and the hours of a good third of them. The rule of [ADR 0020](../0020-fixed-things/), same page same thing, does not work here: the
file links to the site of the museum, or to nothing, and the map to its own object.

## Decision

- **One call a week to Postpass**, the query service of Geofabrik, for the whole country. No key.
- All the museums that have a name, and only the galleries that Wikidata knows: the others are nearly all shops.
- **Two sheets are one museum** when they are close and one name is the usual form of the other (« Te Papa »), or when they have the
  same site and nobody else in their source does. A word such as « museum », or the name of the town, proves nothing.
  Rather two sheets than a wrong one.
- The joined sheet has the shortest name, the hours of whoever knows them, and the closure of whoever announces it. For the price,
  an amount wins, then « paid » over « free »: on the map, « free » may be for residents only. The rest is as in ADR 0020.
- **An hour that is not understood is shown as it was written**, « à vérifier ». Months and dates are now understood.
- **A position without a town** gets its name from the official list of [ADR 0011](../0011-place-names/): most objects of the map have none.

## Alternatives

| Option                                | Why not                                                                         |
|---------------------------------------|---------------------------------------------------------------------------------|
| The daily extract of the country      | the whole map in one file, and a reader for its format, to keep 350 objects      |
| Overpass, the usual query service     | shared limits: it blocks an address for hours, and ours may be shared           |
| The site of each museum               | one reader per museum                                                           |
| Google Places                         | a paid key, and terms that forbid keeping the answers                           |

## Consequences

- The hours are as good as the last person who wrote them: the site of the museum is one touch away on the sheet.
- An object drawn again on the map changes identifier. A favourite survives if the museum is also in the file.
- The same call can give the hostels, the showers and the shops.
