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
- **Same** needs most days in common, starts within 90 minutes, places that agree, and names where nothing points to
  something else: a year, an accent, « Festival », « NZ Tour » or the town may differ; « Party », a number or a new word may
  not. Two shortcuts: the same web page, when it is not the page of a venue; and two agricultural shows in one town on the
  same days. Without a distinctive word (« Live Music »), the names must be the same, in the same venue.
- **Never** two sheets of one source, nor two that disagree through a third one.
- **The merged sheet**: the official site speaks, or else the one with confirmed dates, then hours, then an exact position.
  The others fill in what it does not say. Another hour on another site is told next to its link.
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

- Some true duplicates stay as two sheets, such as a sponsor's name in front (« Acme Round the Lake »), unless they share a page.
- The words that prove nothing are lists in `page/explore/duplicates.ts`: extend them when a new source shows a mistake.
- Each sheet is compared with all the others that have dates. Fine for a few thousand; beyond, compare by region.
- A screen reads `useIdeas`, never the raw list, except to count what each source gave.
