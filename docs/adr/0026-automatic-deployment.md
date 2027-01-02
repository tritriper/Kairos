---
title: "0026: Production follows the published release"
description: The release tells the infra repository, which bumps the version; Argo CD applies it, and the database is copied first.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Accepted | 2027-01-01 | @tritriper |

Supersedes [0005](../0005-deployment/).

## Context

The manifests live in a private GitLab repository, and Argo CD applies them to the cluster. Until now someone changed the
version there after each release, after a copy of the database. The maintainer wants production to follow a release published
on GitHub, with nothing else to touch.

## Decision

- **The release tells the infra repository.** Once the image and the GitHub Release are there, the last step of `release.yml`
  calls the address kept in the secret `DEPLOY_HOOK_URL`, which starts a GitLab job. The call carries no version: the job reads
  the latest release itself, checks that its image is on GHCR, and commits the new version. The address starts jobs in the
  infra repository: it lives in that secret only. The job pushes with the token GitLab gives it for its own repository.
- **Argo CD applies the commit by itself**, for Kairos only.
- **The database is copied before the new version opens it.** The pod starts with the new image in an init container: the old
  server has stopped, so the lock of [ADR 0019](../0019-network-volume-and-backups/) is free. When the version differs from the last one that
  ran, it writes a checked copy next to the daily ones. If the copy fails, the new version does not start.
- **The job waits until the site shows the new version**, and fails otherwise: GitLab then sends an email.
- **A version is installed once.** After a revert in the infra repository, the job waits for the next release.

## Alternatives

| Option                                      | Why not                                                                                 |
|---------------------------------------------|-----------------------------------------------------------------------------------------|
| Argo CD Image Updater, planned in 0005      | one more service in the cluster; without a write token, the version is no longer in Git |
| A GitLab job that looks every hour          | no secret, but it runs all day for a few releases a month, and deploys late             |
| A GitHub webhook on releases                | sent when the release is published, minutes before its image is ready                   |
| Argo CD follows the tags of this repository | the tag exists minutes before the image: the site would be down meanwhile               |

## Consequences

Publishing a release **is** deploying it, minutes later: the checks come before the tag. The site stops for about a minute.
If the call fails, the workflow fails and the job can be started by hand in GitLab.
A bad version is not undone by itself: revert its commit in the infra repository, and delete the pod if it is stuck.
Migrations stay append-only, and the previous version must still open the database.
