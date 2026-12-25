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
make check   # lint, typecheck, test, build: the same as CI
```

## Preview the documentation

```sh
cd docs/site && npm ci
npm run dev:user   # http://localhost:4321
npm run dev:dev    # http://localhost:4322
```
