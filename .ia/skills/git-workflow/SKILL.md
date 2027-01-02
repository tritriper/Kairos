---
name: git-workflow
description: Branching model, Conventional Commits, pull requests and the release procedure (release/vX.Y.Z, tag, back-merge). Use before creating a branch, committing, opening a PR or preparing a release.
---

# Git workflow

## Branches

| Branch              | From   | Merges into | How                         |
|---------------------|--------|-------------|-----------------------------|
| `main`              | —      | —           | released code only          |
| `dev`               | `main` | —           | integration, default branch |
| `feat/<slug>`       | `dev`  | `dev`       | PR, **squash merge**        |
| `fix/<slug>`        | `dev`  | `dev`       | PR, **squash merge**        |
| `release/vX.Y.Z`    | `dev`  | `main`      | PR, **merge commit**        |
| `main` (back-merge) | —      | `dev`       | PR, **merge commit**        |

- Agents never push to `main` or `dev`. GitHub does not protect `main` yet, and what reaches it is deployed;
  `dev` allows direct and force pushes by the maintainer only.
- `<slug>` is short kebab-case English: `feat/csv-export`, `fix/login-timeout`.
- Keep branches short-lived; rebase on `dev` (or merge `dev` in) before asking for review.
- An urgent production fix is a `fix/…` on `dev`, then a patch release.

## Commits: Conventional Commits

Format: `type(scope?): summary`, English, imperative, lower case, no final period, ≤ 72 chars.

| Type       | For                                   | SemVer bump |
|------------|---------------------------------------|-------------|
| `feat`     | a new user-visible capability         | minor       |
| `fix`      | a bug fix                             | patch       |
| `docs`     | documentation only                    | none        |
| `test`     | tests only                            | none        |
| `refactor` | code change with no behaviour change  | none        |
| `perf`     | performance improvement               | patch       |
| `build`    | build system, dependencies            | none        |
| `ci`       | CI configuration                      | none        |
| `chore`    | anything else (tooling, housekeeping) | none        |
| `revert`   | undo a merged change                  | as undone   |

A breaking change adds `!` (`feat!: drop v1 API`) and a `BREAKING CHANGE:` footer: **major** bump.

Because `feat/` and `fix/` PRs are squash-merged, **the PR title becomes the commit on `dev`**.
CI checks the PR title (`.github/workflows/pr-title.yml`); commits inside the branch are free-form.

## Pull requests

- Target `dev` (except release and back-merge PRs).
- Fill the PR template; tick only what is true.
- CI must be green: lint, typecheck, tests, build, docs build, PR title.
- One subject per PR. If the description needs "and also", split it.
- Agents prepare and open PRs; **merging is a human decision** unless the maintainer said otherwise.

## Versioning

[Semantic Versioning](https://semver.org/): `MAJOR.MINOR.PATCH`, tags `vX.Y.Z`.
The next version comes from the commits since the last tag (highest bump wins).

## Release procedure

Agents may prepare steps 1 to 3. **Merging (step 4) publishes and deploys: only with the maintainer's written yes for this version.**

1. `git switch dev && git pull`, then `git switch -c release/vX.Y.Z`.
2. In `CHANGELOG.md`, rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD`, add an empty
   `## [Unreleased]` above it, and the compare link at the bottom. Then run
   `npm version X.Y.Z --no-git-tag-version`: the *Réglages* page shows this version.
   Only release fixes go on this branch, no features.
3. Commit `chore(release): vX.Y.Z`, push, open a PR `release/vX.Y.Z` → `main`.
4. Once green and approved: **merge commit** (not squash) into `main`.
5. Nothing to do. The `release` workflow sees a version without a tag, runs the checks again, creates the tag, builds and
   pushes `ghcr.io/<owner>/<repo>:X.Y.Z`, creates the GitHub Release with the notes of the CHANGELOG, and deploys it.
   If it fails, rerun it. If GitHub refuses the tag because the workflows of `main` and `dev` differ, or if the code has to change
   once the tag is there, release the next version from `dev`. A push to `main` that keeps the version publishes nothing.
6. Back-merge: open a PR `main` → `dev`, **merge commit**. Delete `release/vX.Y.Z`.
7. Deployment: nothing to do. Production installs the published release by itself a few minutes later, after a copy of the
   database (`docs/adr/0026-automatic-deployment.md`). Check that *Réglages* shows the new version.

Pushes to `main` publish the user docs; pushes to `dev` publish the developer docs.
