---
title: "0007: TypeScript, React Router, one small server"
description: One language, two parts, and a page that works offline.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2026-12-26 | @tritriper |

## Context

The code is written and maintained mostly by coding agents. The app must work offline on a phone and be served by a
single container.

## Decision

- TypeScript everywhere, one repository.
- Page: React Router as a single-page app, installed as a PWA. It always reads its local copy.
- Server: a small Node service with SQLite. It fetches the sources, stores them and serves the page.

Libraries inside these parts (Vite, `vite-plugin-pwa`, Leaflet, three.js) are proposed, not decided.

## Alternatives

| Option           | Why not                                                          |
|------------------|------------------------------------------------------------------|
| Remix 3          | recent and without React: few examples, especially offline       |
| Rust server      | solid, but a second language for a very simple service           |
| Android package  | kept as a fallback if the offline test fails on the real phone   |

## Consequences

Offline storage belongs to the site's address: it must be final before the first installation.
