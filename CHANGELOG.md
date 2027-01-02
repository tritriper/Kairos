# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions: [SemVer](https://semver.org/).
One change per line, written for users. Sections: Added, Changed, Deprecated, Removed, Fixed, Security.

## [Unreleased]

## [0.5.1] - 2027-01-02

### Added

- On *Horizon*, two fingers that spread or close across the screen shorten or lengthen the period, and the dates below follow. Up and down, they still change the distance from the chosen place. A touchpad does the same.
- *Personnes*: give someone the admin right, and their own code opens *Sources* and *Personnes* too. The maintainer can copy their favourites, notes and radar to them, to go on under their own name.

## [0.5.0] - 2027-01-01

### Added

- *Voir le temps*, on *Carte*: the map tilts, and what has a date rises over its place, the later the higher. The dates become a line to slide: the days pass under the period, which stays in place. Pull one of its ends to change its length, or let the time play.
- *Carte* turns and tilts with two fingers, or the right button of a mouse.

### Changed

- *Carte* takes almost the whole screen. The numbers by type leave their row: the signs and their colours are explained with the interests, in one panel over the page.
- The date of the data leaves *Carte*: it is in the settings. Who the map comes from is written at first, then behind a small « i ».
- *Voir le temps* is an icon on the map, a clock over a tilted map, pink while the time shows.
- The favourites alone are a filter in the panel of the interests, no longer a star on the map.
- The place is now a search. *Carte* goes there, and always shows the whole country; *Horizon* and *Liste* still keep to a distance.
- What is touched on the map is easier to read, with a few words about it. Alone, a point has the sign and the colour of its type.
- *Carte* opens first, then *Horizon* and *Liste*. Touching a day in *Horizon* opens it on *Carte*.
- The dates are one button at the bottom of every view. It opens a calendar: touch the first day, then the last one. Hours are still there, under it.
- *Carte* shows the folded model of the country from afar, and the streets when you come closer. Nothing to import again.

### Removed

- *Relief*, now part of *Carte*, and the row of days under *Horizon*. Addresses kept with it open *Carte*.
- The buttons *Aujourd'hui*, *Demain*, *Week-end* and *7 jours*, replaced by the calendar. Addresses kept with them still work.

### Fixed

- *Carte* no longer stops with an error when the phone took its drawing back, for instance after a sleep.

## [0.4.0] - 2026-12-30

### Added

- *Tout*, beside the radar: shows everything whatever the interests, and gives them back as they were once turned off.
- *Mes favoris*, the star on the map: only your favourites, wherever they are and whatever the dates and the interests, without network too.
- *Exporter*, in the *Carnet*: your favourites in a file for Google My Maps, that updates the same map the next times without doubles.
- *Relief* and *Carte* look at the same place, equally close: move or zoom one, the other opens there. *Relief* stops a few kilometres from the ground.
- Public holidays: one quiet line on the days concerned, in the four views and without network. Regional ones only show around a place of their region.

### Changed

- *Relief* moves like *Carte*: one finger slides the model, two fingers zoom, turn and tilt it. With a mouse, the wheel zooms and the right button turns.
- The radar has seven families instead of 10 interests at most. Touch the name of one for its details: each follows its family, unless you set it apart. The levels already set are kept.
- *Marché*, *Musée* and *Marcher* alone decide for their own: turning *Manger et boire* off no longer hides the farmers' markets.
- To turn an interest off, slide it to the centre or touch the crossed circle; touching a name now opens its details.

### Removed

- The sheets « Férié : … » that repeated each public holiday for every town. Nothing to import again.

## [0.3.0] - 2026-12-29

### Added

- *Réglages*, the gear at the top of the home page: *Sources*, *Personnes* and what was the *État* page, all in one place.
- A real map: streets, names, parks and buildings of the whole country, sharp at any zoom, in light and dark. To fetch once, on the *Carte* line of *Sources*.
- *Garder les rues*, in *Réglages*: the map with its streets works without network, for about 320 MB on the phone.
- *Tout activer*, on the *Sources* page: every source that is ready, in one touch, except the sites that must agree first.
- When nothing is there, a button shows the first distance where something is, and how much.

### Changed

- Clearer names on the *Sources* page: *DOC, campings* and *DOC, randos* no longer look the same, *Auckland* and *Central Otago* say where they are.
- Icons replace the texts at the top of each page, and join the names of the four views at the bottom.
- More buttons are now icons: favourite, done, map, directions, dates, update and leave, which now asks first.
- What has already begun shows its last day in the list, instead of today for all of them.
- Each line of the list has the sign and the colour of its type, as in *Horizon*, and what is only unknown takes one word: « horaires ? ».

### Fixed

- The cross of the chosen place no longer covers the number of ideas gathered there on the map.
- Coming back from *Réglages* or *Sources* keeps the place, the dates and the line of the list you were at.

## [0.2.1] - 2026-12-29

### Fixed

- An interest at 1, the lowest level of the radar, is now turned off: *Rando* at 1 takes all the walks out of the list. Level 2 keeps them at the bottom.

## [0.2.0] - 2026-12-29

### Added

- New source: about 1,300 walks of the Department of Conservation, read from its site every week, with distance, time, grade and seasonal closures.
- New source, to unlock with an API login and turned off until then: the events of Eventfinda, for the whole country. Its terms ask for their agreement, and *Powered by Eventfinda* shows on the screens that have its events.
- *Effacer ses données*, on the *Sources* page: a source turned off can take away what it gave, on the server and on the phones.
- *Petite balade*, a new tag for the radar: walks under 5 km and about an hour and a half.
- New source: about 340 museums and art galleries from OpenStreetMap, read every week, a good third of them with their opening hours.
- New source: the races of the whole country from Running.life, about 280, read every three days: road, trail, orienteering, triathlon.
- New source: about 95 social runs from NZ Clubs, read every week: the Saturday parkruns and the running clubs, with their next meetings.
- Opening hours that change with the season, or close on a date such as 25 December, are now understood.

### Changed

- Events given by several sites are put together about twice as fast when one source has thousands of them.
- A museum of the imported file and the same one from OpenStreetMap show as one, now with its hours when they are known.
- A walk of the imported file and the same one fetched from its site show as one, with your favourites, your notes and the ratings given by hand.

## [0.1.1] - 2026-12-29

### Added

- The server keeps a copy of everything it holds, one a day for the last seven days, and its database accepts a network volume.

## [0.1.0] - 2026-12-29

### Added

- *Explorer*, the new home page: what there is to do around you today, tomorrow, this weekend or in the next 7 days, best first.
- Another place and another time: search a town by its name, even misspelled, set how far to look, pick dates and hours.
- *Intérêts*: a radar to set with a finger, from 1 to 5; the list follows at once. Each type turns on or off with one touch.
- A page for each opportunity: dates, details, why it is ranked there, its source, *Maps*, and your own favourite, « fait » and note.
- *Carnet*: your favourites, what you have done and your notes in one place, copied to the server and back after a reinstallation.
- *Carte*: the same ideas on the relief of the country, with the tracks of the walks; touch anywhere to look around that point.
- *Horizon*: the days side by side and the distance towards the back, to see at once what happens when and how far.
- *Relief*: the same ideas on a model of the country to turn with a finger, with their day; touch a day in *Horizon* to open it.
- A strip of the days to come, higher when more happens, to slide from one day to another.
- *Liste*, *Horizon*, *Relief* and *Carte* are always at the bottom of the screen.
- The relief and the tracks are imported once in *Sources*, then stay on the phone.
- What looks like a favourite goes up a little in the list.
- An event announced by several sites shows once, with all its links; when it is not sure, the two pages point to each other.
- *Sources* page: turn a source on, test it, paste its token, import a file, see what failed.
- First sources: the campsites of the Department of Conservation, and a file of opportunities gathered by hand.
- New source: the agricultural fairs and horse shows of the Royal Agricultural Society.
- New source: the farmers' markets of the whole country, with their day, hours and season.
- New source: concerts, shows, sport, festivals and exhibitions in Auckland, with the hours of each session.
- Southland events: Invercargill, Gore, Te Anau, the Catlins and Stewart Island, with their hours and prices.
- Wellington events: concerts, shows, matches, exhibitions and festivals, with the days of each season; a date known only by its month is marked as to be confirmed.
- Central Otago events: markets, shows, races, concerts and exhibitions around Cromwell and Alexandra, with every date of a series.
- Wānaka events: races, concerts, markets, exhibitions and nature volunteering around the lake, with every date of a series.
- Rotorua events: concerts, shows, races, mountain biking, stock cars and the night market, with every date of a series.
- Marlborough winery events: concerts among the vines, tastings and outdoor cinema around Blenheim, with the dates of a series when the site gives them.
- Events that only name a town are placed at that town; when several towns fit, they are refused with the reason.
- Everything opens without network once the site was opened with it: list, pages of opportunities, search for a town, radar, favourites.
- The site can be installed on the home screen.
- *État* page: ready offline or not, protected storage, date of the data and of each site.
- The site opens with a personal code.
- One code per person: the maintainer gives it or takes it back on the *Personnes* page, and each has their own favourites, notes and radar.
- *Intérêts* are copied to the server too, and come back after a reinstallation.
- *État* page: whose code this phone has, and « Sortir ».
- *État* page: the version of Kairos this phone has.

[Unreleased]: https://github.com/tritriper/Kairos/compare/v0.5.1...dev
[0.5.1]: https://github.com/tritriper/Kairos/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/tritriper/Kairos/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/tritriper/Kairos/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/tritriper/Kairos/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/tritriper/Kairos/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/tritriper/Kairos/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/tritriper/Kairos/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/tritriper/Kairos/releases/tag/v0.1.0
