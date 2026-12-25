---
title: "0008: Data and tokens stay out of Git"
description: The repository says where and how to fetch; the site holds what was fetched.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2026-12-26 | @tritriper |

## Context

The repository is public. The data comes from many sites, some of which need an account and a token.

## Decision

| Place      | Holds                                              | Never holds                            |
|------------|----------------------------------------------------|----------------------------------------|
| Repository | code; for each source, where and how to fetch what | fetched data, tokens, personal details |
| Server     | fetched data, encrypted tokens, favourites         |                                        |
| Phone      | an offline copy of the data, favourites            | tokens                                 |

- The maintainer creates the accounts and enters the tokens in the site's *Sources* page, which never shows them again.
- The container image follows the same rule as the repository. Test examples are invented.

## Alternatives

| Option                       | Why not                                                   |
|------------------------------|-----------------------------------------------------------|
| Tokens as CI or Git secrets  | the site fetches the data, not the CI                     |
| Data files in the repository | public redistribution of other sites' data, stale quickly |

## Consequences

Existing data is imported through the *Sources* page. One encryption key is needed on the server, set once.
