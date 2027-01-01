---
title: "0025: The time over the map"
description: One map that shows when things happen once it is tilted, and one period for every view.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2027-01-01 | @tritriper |

Second step of one single map, after [ADR 0024](../0024-folded-model-on-the-map/). It replaces *Relief*, decided in
[ADR 0018](../0018-space-time/); *Horizon* stays as decided there.

## Context

Four views were too many. The maintainer asked for a map that opens first, and where the time appears when it is tilted. He chose
among mock-ups how to pick the time: a calendar when the map is flat, a thin line to slide when it is tilted, never both.

## Decision

- **Three views**: *Carte*, which opens first, *Horizon*, *Liste*. *Relief* and the row of days go away.
- **One period for all of them**, the one of the address. On the tilted map, it is the height: the ground is its start, the top
  of the screen its end.
- **Tilted**, what has a date stands over its place at its time, and what is always there stays on the ground, paler. An evening
  is a mark, what lasts several days a bar. An unknown hour is « ? », in the middle of its day.
- **The button of the dates becomes the slider**, at the same place and the same height, so that the map never moves. Pulling it
  moves the time at each frame; the address follows when the finger lifts.
- **Drawn on a canvas over the map**, by the code of *Horizon*, with the matrix that MapLibre gives to its custom layers:
  `page/map/time-layer.ts`. Under 25° of tilt nothing rises: seen from above, a column would hide its own place.

## Alternatives

| Option                                       | Why not                                                                        |
|----------------------------------------------|--------------------------------------------------------------------------------|
| A period of fixed length, apart from the dates | two times to understand, one for the list and one for the map                 |
| « Soon », without a period                   | tried by the maintainer, not kept                                              |
| A slider on the flat map too                 | everything of the period is already there: it takes room and says nothing      |
| The marks in three.js or as map symbols      | neither lays out names; the brush of *Horizon* already does                    |

## Consequences

- ADR 0018 set aside « time upwards over the model » because stems falsify the distance. Here each stem has a ring on the ground,
  and one gesture lays the map flat again.
- The addresses kept with `vue=relief`, or without a view, open *Carte*.
- On the tilted map, the marks of the time are for the finger only: the list stays the accessible view.
- A change of MapLibre that touches custom layers must also be checked here, at a zoom of streets.
