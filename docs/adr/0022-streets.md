---
title: "0022: Streets on the map"
description: Where the streets come from, how they reach the phone, and what draws the map now.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2026-12-29 | @tritriper |

Changes one part of [ADR 0016](../0016-map/): what is under the points, and the library that draws it. The imported file, the tracks and
the way points are grouped stay.

## Context

The relief stops at zoom 11: in a town, the map was a blur. The maintainer asked for something as clean as Google Maps. The map
must keep working in flight mode, and no other site may know where the person looks.

## Decision

- **OpenStreetMap as vector tiles**, from the daily world file of [Protomaps](https://docs.protomaps.com/basemaps/downloads), which exists to
  be cut into pieces. The server cuts New Zealand out of it, down to zoom 14, with about 200 requests: 317 MB, sharp at any zoom.
  Under the ODbL: « © OpenStreetMap » is written on the map.
- **One button** on the *Sources* page fetches or renews it. The file lives beside the database, not in it nor in its backups:
  it can always be fetched again.
- **The phone reads a few kilobytes at a time** from our server. A button in *Réglages* keeps the whole file, in parts of 4 MB, so
  that a cut costs nothing. It is never downloaded without being asked, and « Prêt hors ligne » does not wait for it.
- **Without network and without the file**, the relief and the official names take over, as before.
- **MapLibre GL JS** replaces Leaflet, and `pmtiles` reads the file. The style is ours, in `page/map/style.ts`, with the font of the page:
  nothing comes from another site. Close to the mountains the relief stays, under the streets.

## Alternatives

| Option                                 | Why not                                                                              |
|----------------------------------------|--------------------------------------------------------------------------------------|
| Google Maps                            | needs a key and a card, sends every look to Google, and forbids keeping it offline   |
| Images from a public map server        | nothing without network; the servers of OpenStreetMap forbid taking them in bulk     |
| More images from LINZ, down to zoom 16 | far heavier, still a blur one zoom further, and names cannot follow our two colours  |
| The same tiles inside Leaflet          | one more add-on to follow, and a zoom that jumps from step to step while pinching    |
| Down to zoom 15                        | twice the size, for a little more detail in the buildings                            |
| The `pmtiles` command in the image     | one more program to update, for about 150 lines of ours                              |

## Consequences

- 317 MB on the server, and on a phone that asks for them.
- The page grows by about 250 kB, compressed. The map needs WebGL 2: any browser since 2021; an older one is told so.
- Fetching takes the server about 400 MB of memory, for about a minute.
- The world file changes its shape rarely, with a new major version: the names of its layers are used only in `style.ts`.
