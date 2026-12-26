---
title: "0012: Doubtful positions are checked against the town"
description: What to do when a site gives positions that are often wrong.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2026-12-26 | @tritriper |

## Context

[ADR 0011](../0011-place-names/) gives a position to an item that only names a town. Some calendars do give positions,
but fall back on the middle of the country or on the address of another event, up to 1,000 km away.

## Decision

- A source may add `lat` and `lon` to `near`, when it cannot trust them. The server keeps them, with `exact: true`, when
  they are **within 15 km** of the town. Otherwise it uses the town, with `exact: false`, as in ADR 0011.
- A source that recognises a default position of its site leaves it out: near the town, only the source can tell.
- A town that cannot be found is still a refusal: nothing is left to check the position against.

## Alternatives

| Option                        | Why not                                     |
|-------------------------------|---------------------------------------------|
| Trust the site                | events shown on the other island            |
| Always use the town           | loses the venue, right for most events      |
| Refuse an item that disagrees | loses a real event because of a wrong pin   |

## Consequences

15 km keeps a beach or a race track outside its town. A wrong pin inside the town still passes.
