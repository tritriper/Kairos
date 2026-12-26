---
title: "0013: The offline copy"
description: How the page and the data stay on the phone, and what erases them.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2026-12-26 | @tritriper |

## Context

Everything must open in flight mode, after a restart ([ADR 0007](../0007-stack/)). The page needs its files and the list of
opportunities: a few megabytes of JSON, always read whole. Nothing may stay readable without a personal code.

## Decision

- **The page**: a service worker of our own, about 40 lines, always serves the built files from the phone. A small script
  writes the list of files and a version after each build. A new version is installed whole or not at all, and shows at the
  next opening.
- **The data**: the page keeps the answer of the API in the browser's Cache storage, reads it first, then asks the server
  with `If-None-Match`. An answer that is cut, unreadable or empty never replaces the copy.
- **A refused code erases the copy**, and so does « Sortir », which needs the server. Favourites, notes and the radar stay.
- The page asks the browser for persistent storage and shows the answer on the *État* page.

## Alternatives

| Option                  | Why not                                                                             |
|-------------------------|-------------------------------------------------------------------------------------|
| vite-plugin-pwa         | brings Workbox and its many packages for what 40 lines do; worth it if rules pile up |
| Data kept by the worker | the page would not know how old the data is, nor why an update failed               |
| IndexedDB               | useful to search inside big data; here everything is read at once                   |
| Keep data when refused  | friendlier with a bad network, but a removed code would keep its access             |

## Consequences

- Any new data the page needs without network goes through `Kept` (`page/offline/kept.ts`).
- A phone can open a new page with an older copy: a change of the opportunity shape must still read the previous one.
- After a deployment, the first opening still shows the previous page.
