---
title: Overview
description: How the system is built. Source of truth for the architecture.
---

Built so far: the server, the sources and the *Sources* page. The offline copy and the screens to explore are not.

## Context

```mermaid
flowchart LR
  sites[Websites, APIs, files] --> server[Server]
  server --> db[(SQLite)]
  server -- fresher data, when online --> page[Page on the phone]
  page --> copy[(Offline copy)]
```

## Components

| Component | Responsibility                                                      | Code       |
|-----------|---------------------------------------------------------------------|------------|
| Server    | fetch the sources, keep data and tokens, serve the page             | `server/`  |
| Page      | show what fits a place and a time range, always from the local copy | `page/`    |
| Sources   | one folder each: where, what, how, how often, terms                 | `sources/` |
| Shapes    | the opportunity, its types and tags, what the API answers           | `shared/`  |

## From a site to the page

```mermaid
flowchart LR
  read["read: items as the site gives them"] --> map["map: a draft"]
  map --> check["check: refused items are counted, with the reason"]
  check --> replace["replace all the data of the source, in one transaction"]
  replace --> api["/api/opportunities"]
```

| Where              | Does                                                                              |
|--------------------|-----------------------------------------------------------------------------------|
| `server/reader.ts` | gives a source its polite `fetch`, checks each item, adds site, dates and island  |
| `server/places.ts` | official place names, for items that only name a town; rules in `place-finder.ts`  |
| `server/runner.ts` | runs one source at a time, when due or on demand; keeps the old data on a failure |
| `server/vault.ts`  | encrypts the tokens and masks them in every error, example and stored item        |
| `server/store.ts`  | SQLite; the only file that knows the tables                                       |
| `server/app.ts`    | the API; everything under `/api` needs a session, except opening one              |

A read counts as failed when it throws, gives nothing usable, or refuses more items than it keeps. A failed source is
tried again after 6 hours at most.

## Data

An *opportunity* is a place, a time rule and a duration. Fields and time rules are in sections 5 and 6 of
`.ia/context/specification.md`.

- A failing source blocks nothing: the last good answer and its date are kept.
- A partial update never replaces the copy in place.
- Nothing is readable without a personal code.

## Decisions

[Stack](../../adr/0007-stack/) · [Data and tokens outside Git](../../adr/0008-data-and-tokens-outside-git/) ·
[Common shape](../../adr/0009-common-shape/) · [Server](../../adr/0010-server/) ·
[Place names](../../adr/0011-place-names/) ·
[Doubtful positions](../../adr/0012-doubtful-positions/)
