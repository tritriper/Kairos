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

`release.yml` starts on each push to `main` and compares the version of `package.json` with the tags. Higher than all of them: it runs
the checks of `ci.yml`, creates the tag, builds and pushes the image, creates the GitHub Release, and tells the infra repository
([ADR 0026](../0026-automatic-deployment/)). Already tagged: it does nothing. Lower: it fails and publishes nothing.

## Alternatives

| Option                                  | Why not                                                                   |
|-----------------------------------------|---------------------------------------------------------------------------|
| The version in a variable of GitHub     | to change by hand, and it can differ from the code                        |
| Keep the tag by hand                    | one more step for the maintainer at each version                          |
| A token that lets agents push tags      | one more secret to keep, with more rights than this needs                 |
| A button to start the workflow by hand  | the same step, somewhere else                                             |
| Start once the CI has finished on `main` | such a workflow runs the file of the default branch, `dev`, not of `main` |

## Consequences

No new secret or setting. Merging into `main` **is** publishing and deploying: what protects production is the maintainer's
written yes before that merge, and the checks. GitHub does not enforce the yes, and `main` is not protected yet.
A failed run is started again from GitHub: it picks up the same version. Once the tag is there, other code needs another version.
GitHub may refuse the tag if `dev` has other workflow files than `main`: cut the release from an up-to-date `dev`.
