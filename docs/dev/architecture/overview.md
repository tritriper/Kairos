---
title: Overview
description: How the system is built. Source of truth for the architecture.
---

Target design, not built yet.

## Context

```mermaid
flowchart LR
  sites[Websites, APIs, files] --> server[Server]
  server --> db[(SQLite)]
  server -- fresher data, when online --> page[Page on the phone]
  page --> copy[(Offline copy)]
```

## Components

| Component | Responsibility                                                      | Code |
|-----------|---------------------------------------------------------------------|------|
| Server    | fetch the sources, keep data and tokens, serve the page             |      |
| Page      | show what fits a place and a time range, always from the local copy |      |
| Sources   | one folder each: where, what, how, how often, terms                 |      |

## Data

An *opportunity* is a place, a time rule and a duration. Fields and time rules are in sections 5 and 6 of
`.ia/context/specification.md`.

- A failing source blocks nothing: the last good answer and its date are kept.
- A partial update never replaces the copy in place.
- Nothing is readable without a personal code.

## Decisions

[Stack](../../adr/0007-stack/) · [Data and tokens outside Git](../../adr/0008-data-and-tokens-outside-git/)
