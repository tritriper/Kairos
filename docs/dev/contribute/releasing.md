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
| new version on `main`   | `release.yml`  | checks, tag, image `ghcr.io/tritriper/kairos:X.Y.Z`, GitHub Release, then production |

The version is the one in `package.json`, which the *Réglages* page shows. When it already has a tag, nothing is published. The
release stops before building anything if the version is lower than the last one, if `CHANGELOG.md` has no section for it, or if a
check fails.

## Deploying

First time: see [Deploying](../deploying/).

**Merging a new version into `main` publishes and deploys it** ([ADR 0028](../../adr/0028-release-on-merge/)). The last step of `release.yml` calls the address in the secret `DEPLOY_HOOK_URL`. A job of the
infra repository then reads the latest release and bumps the version; Argo CD applies it. The database is copied before the new version opens it. The site stops for
about a minute. See [ADR 0026](../../adr/0026-automatic-deployment/).

To go back, revert the commit of that version in the infra repository. If the pod never started, delete it too: Kubernetes
does not replace it by itself. That version is not offered again, the next one is.
