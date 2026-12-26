---
title: "0011: Official place names, fetched by the server"
description: How an event that only names a town gets a position, without data in the repository.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2026-12-26 | @tritriper |

## Context

[ADR 0009](../0009-common-shape/) refuses an item without a position, and most local calendars give only a venue and a
town. [ADR 0008](../0008-data-and-tokens-outside-git/) keeps fetched data out of the repository and the image.

## Decision

- The **server** downloads the official list of place names (LINZ, CC BY 4.0, no key) the first time an item needs it,
  keeps it in its database, and reads it again after 30 days. The repository holds only the address and the rules.
- A source gives `near`, a town or an address, and `region` when it knows it, instead of a position. The server adds the
  position of the town, with `exact: false`.
- **Exact names only**, whatever the case, accents or macrons. An address is read from its end: the town or region
  first, then a more precise name near it. An unknown town stops the search: what comes before is a venue.
- **Two possible places count as none.** The item is refused, with the reason on the *Sources* page. A short list in the
  code settles the few towns that share their name with a hamlet.
- Without any list, the read of the source fails and its previous data stays. An old list is used when a new one cannot
  be read.

## Alternatives

| Option                               | Why not                                                              |
|--------------------------------------|----------------------------------------------------------------------|
| The list in the repository or image  | fetched data in public, against ADR 0008; stale                      |
| An online address search (Nominatim) | one call per event, usage limits, and a guess when it is not sure    |
| Tolerant search                      | right for a person who sees the results, wrong when nobody checks    |
| The list as a source                 | it gives no opportunity, and would be one more switch to turn on     |

## Consequences

Regional calendars become usable. Their events are placed at the town, not at the venue. The list is there for the choice
of a place on the phone, which will need its own route. The licence asks to name LINZ: the *Sources* page does.
