---
title: "0024: The folded model on the map"
description: One map for the relief and the streets, which can be turned and tilted.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2027-01-01 | @tritriper |

First step of one single map. Until it also shows the time, *Relief* stays, as decided in [ADR 0018](../0018-space-time/).

## Context

*Relief* and *Carte* show the same place in two views, and one has to choose. The maintainer asked for a single map: the folded
model from afar, the streets close up, without a button, then the time rising when the map is tilted. He agreed to build it after
trying a mock-up. How the time is chosen is still open, and not decided here.

## Decision

- **The folded model is a layer of the MapLibre map**, drawn by three.js in the same canvas with the matrix of the map:
  `page/map/folded.ts`. The names, the points, the gestures and the offline copy are those of the map, unchanged.
- **The zoom alone chooses the ground**: the model when a phone shows 300 km or more, the streets under 180 km, a fade in between.
- **The same model** as *Relief* ([ADR 0018](../0018-space-time/)): `toWebMap` moves its vertices to the projection of the web maps when it
  opens. Nothing to import again.
- **The map turns and tilts**, up to 60°. *Recentrer* also puts it straight.
- The mountains keep their size on the screen while zooming: at full height, they would hide what is behind them. The cliffs too:
  MapLibre draws nothing much deeper than its ground.

## Alternatives

| Option                                    | Why not                                                                             |
|-------------------------------------------|-------------------------------------------------------------------------------------|
| Two canvases with the same camera         | worked in the mock-up, but gestures, names and points would all be written twice    |
| Images of the model made beforehand       | flat: nothing left to see once the map is tilted                                    |
| MapLibre with terrain                     | needs height images offline, and the folded look would be lost                      |

## Consequences

- *Carte* now loads three.js too, 140 kB compressed, after its first drawing. The service worker keeps it.
- Without a model, or if it fails, the map stays as it was: relief images from afar.
- A change of MapLibre that touches custom layers must be checked from afar, tilted, in light and dark.
