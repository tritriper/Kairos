---
title: "0018: The space-time views"
description: What Horizon and Relief show, where the model of the country comes from, and what draws them.
---

| Status                               | Date       | Deciders   |
|--------------------------------------|------------|------------|
| Accepted, superseded in part by 0025 | 2026-12-26 | @tritriper |

## Context

The space-time view must show many opportunities at once: what, how far, when (specification, section 15). Three rounds of
prototypes were judged from screenshots alone. The maintainer tried the last three and kept two: *Horizon*, with *Relief* as its map.

## Decision

- **Horizon**: days across, distance towards the back, in a light perspective. Position says when and how far, shape and
  colour say the type, size says how well it ranks. Without a place, latitude replaces the distance.
- **Relief**: a folded model of the country, the day written in each mark. It answers « where », and opens from a day
  of *Horizon*.
- Both draw the `Selection` of the list, with the same address, and open the same sheet as the map.
- **Marks and names are drawn on a canvas**, by our own code: no library lays out names in perspective.
- **three.js** draws the model, and nothing else. It is loaded when *Relief* opens; the service worker keeps it for
  offline use.
- **The model travels in the map file** ([ADR 0016](../0016-map/)), as an optional `model`, for the same reasons: imported
  by hand, kept by the phone, never in the repository.

```json
{
  "model": {
    "vertices": ["<x>", "<y>", "<z>"],
    "faces": ["<vertex>", "<vertex>", "<vertex>", "<kind of ground, 0 to 6>"],
    "coasts": [["<first vertex>", "<one after the last>"]],
    "shelves": [[["<x>", "<y>"]]]
  }
}
```

## Alternatives

| Option                                   | Why not                                                                       |
|------------------------------------------|-------------------------------------------------------------------------------|
| Place on two dimensions, time in depth   | far days unreadable, and the distance cannot be judged                        |
| Time upwards over the model              | mistaken for the north; stems under the marks falsify the distance            |
| One disc per day, going away             | tried by the maintainer, not kept                                             |
| Colour for the day                       | the day already has its axis or its number                                    |
| The model without three.js               | hidden faces, light and shadows are what it is for                            |
| MapLibre with terrain                    | needs height images and much more data offline, for a less readable country   |

## Consequences

- 140 kB more to download, compressed, plus 0.2 MB for the model.
- A map file imported before has no model: *Relief* says so and still places the marks.
- Without WebGL, the same: marks and circles, no ground.
- A canvas says nothing to a screen reader: the list stays the accessible view.
- A change of `toModel` in `page/spacetime/model.ts` makes imported models wrong.
