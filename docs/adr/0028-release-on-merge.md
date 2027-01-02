---
title: "0028: A version is published when it reaches main"
description: The release workflow starts on a push to main with a new version in package.json, and creates the tag itself.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Proposed | 2027-01-02 | @tritriper |

## Context

A release started with a tag, which the maintainer created from the GitHub page for releases. Agents prepare everything else, and their
access to GitHub sends branches, not tags. The maintainer wants to say yes once, in writing, and touch nothing after that.

## Decision

`release.yml` starts on each push to `main`. When the version of `package.json` has no tag, it runs the checks of `ci.yml`, builds
and pushes the image, then creates the tag and the GitHub Release, and tells the infra repository
([ADR 0026](../0026-automatic-deployment/)). When the version is already tagged, it does nothing.

## Alternatives

| Option                                  | Why not                                                                   |
|-----------------------------------------|---------------------------------------------------------------------------|
| Keep the tag by hand                    | one more step for the maintainer at each version                          |
| A token that lets agents push tags      | one more secret to keep, with more rights than this needs                 |
| A button to start the workflow by hand  | the same step, somewhere else                                             |
| Start once the CI has finished on `main` | such a workflow runs the file of the default branch, `dev`, not of `main` |

## Consequences

No new secret or setting. Merging into `main` **is** publishing and deploying: what protects production is the maintainer's
written yes before that merge, and the checks. GitHub does not enforce the yes.
A failed run is started again from GitHub: it picks up the same version.
