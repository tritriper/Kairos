---
title: "0014: The notebook, on the phone and on the server"
description: How favourites, done and notes stay the same on several phones and survive a new installation.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2026-12-26 | @tritriper |

## Context

Favourites, « fait » and notes are written on the phone, often without network. They must survive a new installation, and
the same person may use two phones.

## Decision

- The phone is where they are read and written. It never waits for the server.
- **One exchange**, `POST /api/notebook`: the phone sends its whole notebook, the server puts the two together and gives the
  result back, and the phone does the same with what changed meanwhile. It happens at the opening, when the page or the
  network comes back, shortly after a change, and every minute after a failure.
- **The latest change of an entry wins**, one entry per opportunity. A change is always dated after the one it replaces, even
  when the clock of the phone goes back.
- An emptied entry stays as a trace, or the other phone would bring it back.

## Alternatives

| Option                                  | Why not                                                                         |
|-----------------------------------------|---------------------------------------------------------------------------------|
| A queue of changes to send              | must survive restarts and failures; a notebook is a few kilobytes, sent whole   |
| The server decides, the phone is a copy | nothing could be written without network                                         |
| A date for the favourite, one for the note | keeps both when two phones change the same entry offline; too rare for now   |
| A synchronisation library               | made for large data and shared editing                                          |

## Consequences

- Two phones that change the same entry without network keep only the last change.
- The database now holds something that no source can give again: its volume is worth a backup.
- One code means one notebook. A code per person will need an owner for each entry.
- The levels of the radar are still on the phone only.
