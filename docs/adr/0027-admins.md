---
title: "0027: Admins"
description: Someone who enters with their own code can run the site like the maintainer.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2027-01-02 | @tritriper |

Changes one point of [ADR 0017](../0017-code-per-person/): the maintainer's code alone opened *Sources* and *Personnes*.

## Context

The maintainer wants to use the site under their own name, like the others, and still run it. What they kept so far hangs on the
maintainer's code.

## Decision

- **Being an admin is a right of a person**, in the database. It opens everything the maintainer's code opens, the rights of the
  others included. It is read at each request: giving it or taking it back needs no new code.
- **The maintainer's code stays as it was**, always an admin. It cannot be locked out from the site, so it is the way back in.
- **Nobody changes their own line in *Personnes***: a slip would close the door, or hide a new code before it was read.
- **The maintainer can copy what they keep** to someone, by hand: favourites, notes and radar. The latest change wins, as between
  two phones. Nothing leaves the maintainer.

## Alternatives

| Option                                      | Why not                                                                   |
|---------------------------------------------|---------------------------------------------------------------------------|
| Give a name to the maintainer               | the code of the cluster would stay the one typed every day, on every phone |
| Several levels of rights                    | nobody needs them, for a handful of people                                |
| Move the favourites when the right is given | wrong when the admin is someone else, and it could not be undone          |

## Consequences

- An admin can paste a token, never read one, like the maintainer.
- An admin can take the right away from any other. The maintainer's code repairs it.
- After the copy, the two notebooks live apart.
