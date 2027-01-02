# Project context

The full specification, in French, is [`specification.md`](specification.md). Read it before any product work.

## What and why

Kairos answers one question: "if I am at this place on this day in New Zealand, what can I do?"
It gathers events, races, walks, museums and places to sleep from many sites, and shows what fits a
place and a time range, best first. It is not a planner.

## Users

A few travellers, on a phone, often without network. The site is private; the code is public.
The maintainer, and whoever they make an admin, also run the *Sources* page.

## Languages

| Scope                             | Language |
|-----------------------------------|----------|
| Code, comments, commits, dev docs | English  |
| User interface, user docs         | French   |
| Specification and source research | French   |

## Stack

TypeScript everywhere: React Router (single-page app that works offline) and a small Node server with SQLite.
See ADR [0007](../../docs/adr/0007-stack.md), [0009](../../docs/adr/0009-common-shape.md),
[0010](../../docs/adr/0010-server.md) and [0013](../../docs/adr/0013-offline-copy.md).

## Deployment

- Container image: `ghcr.io/tritriper/kairos:X.Y.Z`, built when a new version reaches `main`.
- Manifests: in the maintainer's infra repository, which installs each published release by itself
  ([0026](../../docs/adr/0026-automatic-deployment.md)).

## Boundaries

No day-by-day itinerary, booking, turn-by-turn guidance, public access or user-to-user sharing.
No weather in the first version.

## Glossary

| Term        | Meaning                                                                     |
|-------------|-----------------------------------------------------------------------------|
| Opportunity | anything to do or a place to sleep: a place, a time rule, a duration        |
| Source      | a site, API or file that gives opportunities, and how to fetch it           |
| Radar       | the spider chart where each person weighs 7 families of interests, 1 to 5   |
| Range       | the chosen time: part of a day, a day, a week, or any other span            |
