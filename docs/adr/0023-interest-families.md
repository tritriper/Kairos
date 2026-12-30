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
  families is a concert. Every trail race is an official one, so trail decides. Anything else it has
  counts only when it was raised above 3, by itself or with another family.
- **« Tout » is never saved**, nor in the address. The settings are not touched, « back » does not change it, and the next opening of
  the site starts from the settings.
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
- A page kept from version 0.3 drops the families it reads. Once updated, the phone takes them back from the server: a translated
  radar is dated 1 ms earlier, so that the whole one wins. If the radar is changed on that old page first, that change wins and the
  families are worked out again from what is left.
- What was hidden only by a second tag shows again: with *Manger et boire* off, the farmers' markets now follow *Marché*, and with
  *Source chaude* off, a walk to one follows *Marcher*.
