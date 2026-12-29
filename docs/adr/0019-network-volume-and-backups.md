---
title: "0019: A database that accepts a network volume, and a copy every day"
description: How the database stays whole on a network volume, and what is left if it does not.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2026-12-29 | @tritriper |

## Context

Favourites, notes, codes and tokens cannot be fetched again. A cluster often offers only network volumes (NFS), and SQLite
[advises against them](https://www.sqlite.org/useovernet.html): locks are unreliable there, and
[WAL](https://www.sqlite.org/wal.html), the mode used so far, is not made for them.

## Decision

- One process opens the database, takes the exclusive lock at once and keeps it until it stops. A second one fails to start.
- The rollback journal replaces WAL, which gave nothing here: a single connection has no reader to let through.
- Once a day the server writes a complete copy with `VACUUM INTO`, reads it again with `integrity_check`, then renames it.
  This proves that the copy is consistent, not that the disk behind the network kept it.
  One file per day of the week in `backups/`, next to the database: the last seven are kept.
- Sending the copies elsewhere is the job of the cluster: it depends on where they go, and needs its own password.

## Alternatives

| Option                       | Why not                                                                           |
|------------------------------|-----------------------------------------------------------------------------------|
| A volume on one machine      | the safest for SQLite, but ties the site to that machine; still possible          |
| PostgreSQL                   | made for this, but one more service to run and the whole store to write again     |
| A copy made by another process | the exclusive lock forbids it, and copying the live file can give a damaged one |
| Sending the copies ourselves | one more password and one more thing to set up in the site                        |

## Consequences

The risk of a network volume is lower, not gone: the copies are what protects the data. The server answers nobody during the
copy, so it is made when it is night in New Zealand. After a machine dies, the volume keeps its lock for a while: the
server restarts until it is free. NFS 4 frees it by itself after a minute or two; NFS 3 may need it done by hand. The database cannot be read by another tool while the server runs.
