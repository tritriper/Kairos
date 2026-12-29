---
title: "0020: What stays where it is, from several sources"
description: How a walk imported by hand and the same one fetched from its site become one sheet.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2026-12-29 | @tritriper |

## Context

The walks first came from a file gathered by hand: ratings, French summaries, climbs, and favourites kept under its identifiers.
The server now reads the same walks from the site of the Department of Conservation. [ADR 0015](../0015-duplicates/) compares dates, so it
never looks at what is always there.

## Decision

- **The file stays, and is completed, never replaced.** Nothing is deleted, on the server or on the phone.
- **Two walks are the same when they have the same page**, whatever their name. A page that one source gives to several walks
  proves nothing.
- **The last one read speaks**: name, restrictions, grade, distance. What it does not say comes from the other.
- **What was rated by hand keeps** its rating, its summary and its duration, read by a person.
- **Details that explain each other** (duration and its remark, distance) come from the same source.
- Favourites, notes and tracks are found under any of the identifiers, as for events. From now on, for events too, a change is
  written under all of them: when one source stops giving the idea, the favourite stays on the sheet of the other.
- The length tag of a joined walk (*Petite balade*, day, several days) is that of the duration shown.

## Alternatives

| Option                                       | Why not                                                                   |
|----------------------------------------------|---------------------------------------------------------------------------|
| Drop the walks of the file                   | loses the ratings, the climbs, and about 70 walks DOC no longer lists      |
| Compare names and positions                  | DOC gives the middle of the track, up to 25 km from its start, and « Lake Track » is common |
| Give fetched walks the identifiers of the file | the public repository would hold a list made for one person             |

## Consequences

- A new source of walks joins the others only if it links to the same page.
- Turning the source off changes nothing to what the file gives.
