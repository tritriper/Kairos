---
title: Releasing
description: Ship a version, publish the image, deploy.
sidebar:
  order: 4
---

The step-by-step procedure is in `.ia/skills/git-workflow/SKILL.md` → *Release procedure*.

## What the automation does

| Event                   | Workflow       | Result                                                                   |
|-------------------------|----------------|--------------------------------------------------------------------------|
| PR opened or updated    | `ci.yml`       | lint, typecheck, tests, build, image build, docs build                   |
| PR title edited         | `pr-title.yml` | checks the Conventional Commit title                                     |
| push to `main` or `dev` | `docs.yml`     | user docs from `main` at `/`, dev docs from `dev` at `/dev/`             |
| tag `vX.Y.Z` on `main`  | `release.yml`  | image `ghcr.io/tritriper/kairos:X.Y.Z` + GitHub Release, then production |

The release stops before building anything if the tag is not on `main`, has no section in `CHANGELOG.md`, or differs from
the version in `package.json`, which the *Réglages* page shows.

## Deploying

First time: see [Deploying](../deploying/).

**Publishing a release deploys it.** The last step of `release.yml` calls the address in the secret `DEPLOY_HOOK_URL`. A job of the
infra repository then reads the latest release and bumps the version; Argo CD applies it. The database is copied before the new version opens it. The site stops for
about a minute. See [ADR 0026](../../adr/0026-automatic-deployment/).

To go back, revert the commit of that version in the infra repository. If the pod never started, delete it too: Kubernetes
does not replace it by itself. That version is not offered again, the next one is.
