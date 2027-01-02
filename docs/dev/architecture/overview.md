---
title: Overview
description: How the system is built. Source of truth for the architecture.
---

Built so far: the server, the sources, the *Sources* page, *Explorer*, the map, the space-time views, the page of an opportunity
and the offline copy.

## Context

```mermaid
flowchart LR
  sites[Websites, APIs, files] --> server[Server]
  server --> db[(SQLite)]
  server -- fresher data, when online --> page[Page on the phone]
  page --> copy[(Offline copy)]
```

## Components

| Component | Responsibility                                                      | Code       |
|-----------|---------------------------------------------------------------------|------------|
| Server    | fetch the sources, keep data and tokens, serve the page             | `server/`  |
| Page      | show what fits a place and a time range, always from the local copy | `page/`    |
| Sources   | one folder each: where, what, how, how often, terms                 | `sources/` |
| Shapes    | the opportunity, its types and tags, what the API answers           | `shared/`  |

## From a site to the page

```mermaid
flowchart LR
  read["read: items as the site gives them"] --> map["map: a draft"]
  map --> check["check: refused items are counted, with the reason"]
  check --> replace["replace all the data of the source, in one transaction"]
  replace --> api["/api/opportunities"]
```

| Where              | Does                                                                              |
|--------------------|-----------------------------------------------------------------------------------|
| `server/reader.ts` | gives a source its polite `fetch`, checks each item, adds site, dates and island  |
| `server/places.ts` | official place names, for items that only name a town and for `/api/places`        |
| `server/runner.ts` | runs one source at a time, when due or on demand; keeps the old data on a failure |
| `server/vault.ts`  | encrypts the tokens and masks them in every error, example and stored item        |
| `server/store.ts`  | SQLite; the only file that knows the tables                                       |
| `server/backups.ts`| a copy of the database every day, the last seven kept                             |
| `server/app.ts`    | the API; everything under `/api` needs a session, except opening one              |
| `server/session.ts`| the personal codes, and the cookie that says who is asking                        |

A read counts as failed when it throws, gives nothing usable, or refuses more items than it keeps. A failed source is
tried again after 6 hours at most.

## In the page

Everything that decides what to show is plain TypeScript in `page/explore/`, tested without a browser. The components
only draw.

| Where              | Does                                                                                    |
|--------------------|-----------------------------------------------------------------------------------------|
| `../data.tsx`      | what the screens need: opportunities, place names, map; from the phone, then the server |
| `address.ts`       | the place, the range, the order, the view and the open panel, in the address of the page |
| `moment.ts`        | turns « aujourd'hui » or two dates into a range of New Zealand time                     |
| `Drop.tsx`         | what the bar opens over the page: the search of a place, the interests and the legend   |
| `WhenBar.tsx`      | the button of the dates; `Calendar.tsx` is what it opens, `month.ts` the days of a month |
| `place-search.ts`  | finds a town by its name with MiniSearch; `places.ts` is the only place that loads it   |
| `ideas.ts`         | puts together the sheets of one event; `duplicates.ts` says which ones are the same     |
| `museums.ts`       | says which sheets are one museum, by name and position                                  |
| `select.ts`        | keeps what is near, possible and wanted, then ranks it by adding points; the map asks for any distance |
| `sun.ts`           | sunrise and sunset, for the walks                                                       |
| `opening-hours.ts` | the common part of OpenStreetMap `opening_hours`; anything else is shown « à vérifier » |
| `holidays.ts`      | the public holidays of a range, and of the region of a place; a year at a time          |
| `families.ts`      | the seven families of the radar, and where each tag and type goes                       |
| `interests.ts`     | the levels of the radar and what is turned off                                          |
| `notebook.ts`      | favourites, done and notes                                                              |
| `export.ts`        | the favourites as a CSV file for Google My Maps                                         |

What a person keeps (notebook, radar) is read and written on the phone, under a key of their own:

| Where in `page/`   | Does                                                                                    |
|--------------------|-----------------------------------------------------------------------------------------|
| `person.ts`        | who entered their code; someone else on the same phone gets a page opened again         |
| `personal-sync.ts` | exchanges one kind of thing with the server; the phone never waits for it               |
| `personal.ts`      | when to do it: opening, return to the page, network back                                |
| `People.tsx`       | *Personnes* page, where the admins give and take back the codes and the admin right      |

The pages opened from *Explorer* start with `Back.tsx`: the page before, or the parent when opened from a link. `Settings.tsx` leads to
*Sources* and *Personnes*. The signs of the buttons are drawn in `Icon.tsx`.

The map is in `page/map/`, on the same `Selection`:

| Where in `page/map/` | Does                                                                                    |
|----------------------|-----------------------------------------------------------------------------------------|
| `drawing.ts`         | the only file that runs MapLibre: draws a scene, says what was touched                  |
| `folded.ts`          | the folded model of the country as a layer of the map, seen from afar                   |
| `style.ts`           | the colours, the widths and the names of the map, from the ground to the labels         |
| `streets.ts`         | reads the streets from the phone or the server; keeps them on the phone when asked      |
| `MapView.tsx`        | turns the selection into a scene; `Sheet.tsx`: what was touched; `Credits.tsx`: thanks  |
| `shown.ts`           | what is on the map: the selection or the favourites, and when each one is possible      |
| `map-store.ts`       | what is chosen, where one looks, if the map is tilted, and the days being slid          |
| `time-layer.ts`      | tilted, what has a date over its place, on a canvas drawn with each frame of the map    |
| `timed.ts`           | when each thing stands between the ground and the top                                   |
| `rise.ts`            | where a place and a height are on the screen                                            |
| `groups.ts`          | points that would overlap become one                                                    |
| `labels.ts`          | where names find room, for what `brush.ts` draws; MapLibre does it for the map          |
| `near.ts`, `track.ts`| a name for any point; the lines of the walks                                            |

The period of the address is the height of the tilted map. `WhenBar.tsx` shows it as a button and a calendar, or as `Slider.tsx` when the
map is tilted. While a finger pulls, only `slidStore` changes: the canvas follows it without the page. The address has it when the finger lifts.

*Horizon* is in `page/spacetime/`, on the same `Selection` and the same address. It shares the sheet of the map, and what is chosen:

| Where in `page/spacetime/` | Does                                                                                 |
|----------------------------|--------------------------------------------------------------------------------------|
| `days.ts`                  | which days each thing happens, and another first day for the same range              |
| `use-happenings.ts`        | the same for the whole selection and the days around, for the tilted map too         |
| `Horizon.tsx`              | turns the selection into a scene                                                     |
| `stage.ts`                 | the canvas, and what the fingers (`gestures.ts`) do to the period and the distance    |
| `horizon.ts`, `depth.ts`   | days side by side, distance towards the back; latitude without a place               |
| `brush.ts`, `look.ts`      | marks, names and what is under the finger; one shape and one colour per type         |
| `terrain.ts`, `model.ts`   | the folded model in three.js, for `folded.ts`; where its positions are on a web map  |

## Without network

```mermaid
flowchart LR
  open[Opening] --> worker["sw.js: files of the page, from the phone"]
  worker --> copy["Kept: data, from the phone"]
  copy --> ask{"server: newer?"}
  ask -- yes, whole and readable --> replace[replace the copy]
  ask -- no, or no answer --> keep[keep it]
  ask -- code refused --> erase[erase it, ask for the code]
```

| Where in `page/offline/`      | Does                                                                       |
|-------------------------------|----------------------------------------------------------------------------|
| `worker.js`                   | the service worker; `scripts/build-worker.ts` adds the list of files to it |
| `kept.ts`                     | keeps one list of the API on the phone; one `Kept` per address             |
| `phone.ts`                    | installs the worker, asks for persistent storage, notices a new page       |
| `Status.tsx`, `StatusLink.tsx`| what *Réglages* and *Explorer* say of the copy: whole or not, and how old   |

The server is asked at each opening, when the network comes back, and on return to the page after 5 minutes. An answer
that takes more than 2 minutes is given up, 20 for the images of the map.

The streets are too big for this: `StreetsCopy.tsx` brings them only when asked, part by part, in a cache of their own. On the server,
`server/streets.ts` fetches them and `server/archive.ts` cuts New Zealand out of the world.

To try it: `npm run build`, `npm start`, open the page once, stop the server, reload. `npm run dev:page` has no worker.

## Data

An *opportunity* is a place, a time rule and a duration. Fields and time rules are in sections 5 and 6 of
`.ia/context/specification.md`.

- A failing source blocks nothing: the last good answer and its date are kept.
- A partial update never replaces the copy in place.
- Nothing is readable without a personal code. Only an admin's, the maintainer's being one, opens *Sources* and *Personnes*.

## Decisions

[Stack](../../adr/0007-stack/) · [Data and tokens outside Git](../../adr/0008-data-and-tokens-outside-git/) ·
[Common shape](../../adr/0009-common-shape/) · [Server](../../adr/0010-server/) ·
[Place names](../../adr/0011-place-names/) ·
[Doubtful positions](../../adr/0012-doubtful-positions/) ·
[Offline copy](../../adr/0013-offline-copy/) ·
[Notebook](../../adr/0014-notebook/) ·
[One event, several sources](../../adr/0015-duplicates/) ·
[Museums from OpenStreetMap](../../adr/0021-museums/) ·
[What stays where it is, from several sources](../../adr/0020-fixed-things/) ·
[Map](../../adr/0016-map/) ·
[Streets on the map](../../adr/0022-streets/) ·
[Folded model on the map](../../adr/0024-folded-model-on-the-map/) ·
[Interests by families](../../adr/0023-interest-families/) ·
[A code per person](../../adr/0017-code-per-person/) ·
[Admins](../../adr/0027-admins/) ·
[Space-time views](../../adr/0018-space-time/) ·
[Time over the map](../../adr/0025-time-over-the-map/) ·
[Automatic deployment](../../adr/0026-automatic-deployment/) ·
[Network volume and backups](../../adr/0019-network-volume-and-backups/)
