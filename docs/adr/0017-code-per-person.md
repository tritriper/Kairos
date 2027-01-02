---
title: "0017: A code per person"
description: How each person gets a code, and keeps their own favourites and radar.
---

| Status                               | Date       | Deciders   |
|--------------------------------------|------------|------------|
| Accepted, superseded in part by 0027 | 2026-12-26 | @tritriper |

## Context

A few people share the site. Each needs their own favourites, notes and radar, found again after a new installation, and a
code that can be taken back. There was a single code, in the environment ([ADR 0010](../0010-server/)), and one notebook
([ADR 0014](../0014-notebook/)).

## Decision

- **The maintainer's code stays in the environment.** It works with an empty database, and nobody can lock it out from the
  site. It alone opens *Sources* and *Personnes*.
- **The server makes the other codes**: 16 random characters, shown once. The database only keeps their SHA-256 hash, which
  is enough for a code that nobody chose.
- **The cookie names its owner** and is signed with their code. A new code, or none, closes their sessions and no others.
- **Taking a code back keeps what the person has.** Erasing them is a second step.
- **The radar is exchanged like the notebook**: whole, both ways, the latest change wins. The server keeps both in one
  table, by person and by kind. A phone that never exchanged a radar
  takes the one of the server: what was set there started from the default.
- **On the phone, each person has their own keys.** The maintainer keeps the names used before, so nothing has to move. When
  someone else enters, the page opens again for them. Each exchange names the person it is for, and the server refuses it
  when the session belongs to someone else.

## Alternatives

| Option                                     | Why not                                                                |
|--------------------------------------------|------------------------------------------------------------------------|
| All the codes in the environment           | a new person would need the cluster and a restart                      |
| A user name and a password                 | more to type and to forget, for a handful of people                    |
| Codes chosen by the maintainer             | easy to guess, and a slow hash would be needed                         |
| Erase the phone when someone else enters   | loses what was written without network and not copied yet              |
| Send the code in a link                    | an installed page on iPhone would ask for it anyway                    |

## Consequences

- What was kept before belongs to the maintainer.
- A lost code cannot be read again: the maintainer gives a new one.
- A person whose code is taken back while offline keeps reading their copy until the phone finds a network.
- What someone wrote stays in the phone they used, out of sight, until its site data is erased.
