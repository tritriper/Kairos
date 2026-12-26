---
title: "0015: One event, several sources"
description: When two sheets become one, what the merged sheet says, and where it is done.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2026-12-26 | @tritriper |

## Context

The same festival comes from a regional agenda, a national one and the file gathered by hand. It must show once, with all its
links. Two different events must never become one: the second would be lost without anyone knowing.

## Decision

- **Three answers**: same, maybe, different. Only *same* is merged. *Maybe* keeps two sheets that link to each other.
- **Same** needs most days in common, starts within 90 minutes, the same town, no two different venues, and names where
  nothing points to something else: one may add a year, « Festival », « NZ Tour » or the town; « Party », a number or a new
  word makes it a *maybe*. Without a distinctive word (« Live Music », « Santa Parade »), the names
  must be the same, in the same venue.
- **Two shortcuts**: a name with a sponsor in front, when both sheets give the same page and it is not the page of several
  events; and two agricultural shows in one town on the same days, whatever the society is called.
- **Never** two sheets of one source, nor two that disagree through a third one.
- **The merged sheet**: the official site speaks, or else the one with confirmed dates, then hours, then an exact position.
  A weekly rhythm comes before all: a single date would lose the other weeks.
  The others fill in what it does not say. Other days or another hour on another site are told next to its link.
- **Done in the page**, from the copy on the phone, each time the data changes. The server and the copy keep what each source
  said, so a better rule corrects past mistakes at once.
- **Favourites, « fait » and notes** are found under the identifier of any source of the event, and changed under all those
  that have them: the sheet that speaks may change from one fetch to the next.

## Alternatives

| Option                                | Why not                                                                                |
|---------------------------------------|----------------------------------------------------------------------------------------|
| Merge on the server                   | changes the shape of the copy on the phones, and needs the rhythm of the weekly markets, read by the page |
| One score with a threshold            | needs many examples to be set, and cannot be explained                                 |
| Merge the doubts too                  | in the trials, most of them were different events                                      |
| A stable identifier for each group    | must be stored, and split again when a source corrects itself                          |

## Consequences

- Some true duplicates stay as two sheets, such as a race whose two sheets name its two ends.
- The words that prove nothing are lists in `page/explore/duplicates.ts`: extend them when a new source shows a mistake.
- Each sheet is compared with all the others that have dates. Fine for a few thousand; beyond, compare by region.
- A screen reads `useIdeas`, never the raw list, except to count what each source gave.
