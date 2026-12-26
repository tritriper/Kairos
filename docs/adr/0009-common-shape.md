---
title: "0009: One shape for opportunities, one folder per source"
description: What every source must give, and where the common work is done.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2026-12-26 | @tritriper |

## Context

Dozens of sources will be written one by one, by different agents. The list, the map and the space-time view must read
them all without knowing where they come from.

## Decision

- **Opportunity**: `shared/opportunity.ts`, checked at run time with Zod. Required: key, type, name, position, time rule,
  link. Everything else says "unknown" when it is not known.
- **Time**: four rules (always, recurring, dated, daylight). Dates are New Zealand wall-clock text without an offset
  (`2030-02-10T15:00`), because that is what sites publish and what the app shows. A missing end is `null`.
- **Position**: required, with `exact: false` when it is only that of the town. An item without one is refused, and the
  *Sources* page says how many.
- **Source**: one folder in `sources/` with a description, `read` (gets the items) and `map` (makes a draft). The server
  does the rest, the same way for all: pauses, retries, checks, dates, storage, tokens, « Tester ».
- **All or nothing**: a read replaces all the data of its source, or none.

## Alternatives

| Option                         | Why not                                                             |
|--------------------------------|---------------------------------------------------------------------|
| Sources described in YAML only | every site has its quirks: it would grow into a language of its own |
| UTC instants for dates         | "all day on the 10th" has no instant; conversions invite mistakes   |
| Keep items without a position  | no screen could show them around a place                            |
| Merge new items into the old   | cancelled events would stay for ever                                |

## Consequences

A new source is two short functions and a test. Changing the shape touches every source: add optional fields rather than
change existing ones. Regional calendars that give only an address will need a list of place names to find a position.
