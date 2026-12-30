---
title: "0023: Interests by families"
description: Seven fixed branches on the radar, details that follow them, and how the older settings are read.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2026-12-30 | @tritriper |

## Context

The radar held 10 interests at most, chosen among 27 tags and 8 types. It was soon full, and more branches cannot be set with a finger.
What was not on it counted as 3, and could not be turned off.

## Decision

Seven fixed families, each with its details, in `page/explore/families.ts`.

- **A detail follows its family** until it is set apart. Set to the level of its family, it follows again.
- **A family that is off takes everything with it**, even what was set apart, and gives it back as it was. Turning one detail on in it
  leaves the others off.
- **Every tag and every type has one place**, checked by a test. *Marché*, *Musée* and *Pratique* are details. *Rando*, *Course*,
  *Nature* and *Dormir* are the family itself, so they share one switch. An event without a tag is an « autre événement »;
  the *Événements* switch above the list stays apart.
- **What a thing is comes first.** A walk over several days that is off stays hidden even with a beach on the way, and a concert for
  families is a concert. Anything else it has counts only when it was raised above 3.
- **« Tout » is in the address**, like the place and the dates, not in the settings. They are never touched, and the next opening
  of the site starts from them.
- **The saved shape does not change**: `axes` and `off`, with the families as new keys, so the server needs nothing. A radar without
  them is an older one, and is translated each time it is read: a family takes the most common level of its details, the others are set apart.

## Alternatives

| Option                             | Why not                                                                         |
|------------------------------------|---------------------------------------------------------------------------------|
| More than 10 branches              | sectors too narrow for a finger, names on top of each other                     |
| The person chooses the branches    | what is not chosen stays out of reach, as before                                |
| Details off only by themselves     | *Marcher* off would still show some walks                                       |
| « Tout » saved with the interests  | forgotten on, it would hide what was set, on every phone                        |

## Consequences

- A new tag must go in a family: the test says so.
- A page kept from version 0.3 that changes its radar after a newer one did puts the older shape back: the families are then
  worked out again. It lasts until that phone updates itself.
