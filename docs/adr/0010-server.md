---
title: "0010: A server without a build, with built-in SQLite"
description: How the server runs, stores, and keeps the site private.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2026-12-26 | @tritriper |

## Context

[ADR 0007](../0007-stack/) chose a small Node service with SQLite. It must stay easy to maintain, run in one container and
keep both data and tokens private.

## Decision

- Node 24 runs the TypeScript files directly, uses its own SQLite (`node:sqlite`) and its own test runner.
- Three libraries at run time: Hono and its Node adapter (HTTP), Zod (checks). Oxlint checks the code.
- One process and one database file: a single replica, on a volume.
- Tokens are encrypted with AES-256-GCM. The key comes from the environment, never from the database.
- A personal code opens a session kept in a signed cookie. For now there is one code, the maintainer's, set in the
  environment. Ten wrong codes in 15 minutes close the door for 15 minutes.

## Alternatives

| Option                | Why not                                                                  |
|-----------------------|--------------------------------------------------------------------------|
| better-sqlite3        | a native module to compile, for the same database                        |
| Compiled server       | one more step and one more output to debug                               |
| ESLint                | its TypeScript rules do not support TypeScript 7 yet                     |
| Login by the proxy    | ties the app to one cluster, and favourites need to know who is asking   |
| Limit codes by address| behind a proxy the address depends on its settings; one limit is simpler |

## Consequences

Only TypeScript that can be erased is allowed. Losing the key means pasting the tokens again, nothing worse. Codes for the
other travellers come with favourites and will live in the database.
