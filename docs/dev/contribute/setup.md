---
title: Setup
description: Get a working development environment.
sidebar:
  order: 1
---

## Requirements

- Git, with symlinks enabled on Windows: `git config --global core.symlinks true`
  (and Developer Mode on), so the `.claude/` links resolve.
- Node.js 24.

## Get the code

```sh
git clone https://github.com/tritriper/Kairos && cd Kairos
git switch dev
```

## Run the checks

```sh
npm ci       # once
make check   # lint, typecheck, test, build: the same as CI
```

`make image` also builds the container image and checks that it starts. It needs Docker.

## Run the site

```sh
npm ci
cp .env.example .env   # then fill it in
npm run dev:server     # the API, on port 3000
npm run dev:page       # the page, reloaded on save: http://localhost:5173
```

The database is in `data/`, ignored by Git. Delete the folder to start afresh.

## Preview the documentation

```sh
cd docs/site && npm ci
npm run dev:user   # http://localhost:4321
npm run dev:dev    # http://localhost:4322
```
