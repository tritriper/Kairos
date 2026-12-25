---
name: add-source
description: Adds a data source to Kairos so that all of them look alike (description, fetch, mapping, tests, Sources page entry). Use before connecting any new site, API or file.
---

# Add a source

The common shape (opportunity, source folder, *Sources* page) must exist first. If it does not, build it before any source.

1. Get a real sample first (`data-scout` agent), or the API documentation when a token is missing.
2. One folder per source. Its description says: site and link, what it gives, how and how often to fetch it, token
   needed or not, sign-up steps, quoted terms with their link.
3. Map to the opportunity. An unknown value stays unknown, never guessed. Keep the link to the original page, the date
   read, the expiry date and an identifier that stays the same at each update.
4. Tests use an **invented** example in the real format: normal case, missing fields, error, empty answer.
5. A failed or partial fetch keeps the previous data.
6. New sources start turned off. "Tester" must show an example and the error, never the token.
7. Update `.ia/sources/sources.md`.

Before the PR: no fetched data and no token in the diff, the fixtures, the logs or the image.
