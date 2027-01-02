# AGENTS.md

Single source of rules for every coding agent (Claude Code, Codex, Cursor, Copilot…)
and for humans. `CLAUDE.md` only imports this file: **never copy rules into it**.

## Read first

1. [`.ia/context/project.md`](.ia/context/project.md): what the project is, for whom, stack, glossary.
2. The skill matching your task, in [`.ia/skills/`](.ia/skills/):

| Skill                                                                | Use it when                                    |
|----------------------------------------------------------------------|------------------------------------------------|
| [`coding-conventions`](.ia/skills/coding-conventions/SKILL.md)       | writing or reviewing any code, test, doc       |
| [`git-workflow`](.ia/skills/git-workflow/SKILL.md)                   | branching, committing, opening a PR, releasing |
| [`add-source`](.ia/skills/add-source/SKILL.md)                       | connecting a site, an API or a data file       |
| [`explore-visualisation`](.ia/skills/explore-visualisation/SKILL.md) | designing the space-time view                  |

Claude Code finds the skills, and the agents of [`.ia/agents/`](.ia/agents/) (`researcher`, `reviewer`,
`data-scout`), through symlinks in `.claude/`. Other tools: open the file yourself before the task it covers.

3. Architecture and decisions: [`docs/dev/architecture/`](docs/dev/architecture/) and [`docs/adr/`](docs/adr/).
   The docs are the source of truth; if code and docs disagree, say so instead of guessing.

## Rules that always apply

- **Language.** Code, comments, commits, PRs and technical docs (`docs/dev`, `docs/adr`) in English.
  User interface and user docs (`docs/user`) in the project language (see `.ia/context/project.md`).
- **Say the plan first**, in a sentence or two, then a short update when it changes.
- **Never push to `main` or `dev`.** Work on `feat/…` or `fix/…` from `dev`, open a PR to `dev`.
- **One change ships with its tests and docs**, plus a `CHANGELOG.md` line when a user can notice it.
- **Structural decision → ADR**, from [`0000-template.md`](docs/adr/0000-template.md): dependency family, data
  model, architecture. Never rewrite an accepted ADR; supersede it.
- **Rules stay true and short.** Fix or delete a rule in the PR that makes it false, and propose new ones
  as they emerge. Write only what an agent would not do by itself.
- **Finish what was asked**, and report minor side effects instead of stopping for them.
- **Ask first** for anything irreversible or outward-facing: releases, tags, deployments, deleting data,
  force-pushing, CI secrets. Merging a release into `main` publishes and deploys it: only with the maintainer's written yes for that version.

## Commands

The CI calls the same targets as you. Run them before opening a PR.

| Command          | Does                                               |
|------------------|----------------------------------------------------|
| `make lint`      | lint                                               |
| `make typecheck` | static type checks                                 |
| `make test`      | unit tests                                         |
| `make build`     | production build of the page                       |
| `make check`     | all of them, in that order                         |
| `make image`     | build the container image and start it, with Docker |
| `make docs`      | build both documentation sites                     |

## Repository map

| Path                 | Contains                                                    |
|----------------------|-------------------------------------------------------------|
| `AGENTS.md`          | these rules (single source)                                 |
| `CLAUDE.md`          | `@AGENTS.md` import only                                    |
| `.ia/context/`       | project context for agents                                  |
| `.ia/skills/`        | task procedures (`<name>/SKILL.md`)                         |
| `.ia/agents/`        | specialised agents (`<name>.md`)                            |
| `.ia/sources/`       | external references: specs, API docs, notes worth keeping   |
| `shared/`            | shapes and rules used by both the server and the page       |
| `sources/`           | one folder per source, and the contract they all follow     |
| `server/`            | the Node server: fetch, store, API                          |
| `page/`              | the React page                                              |
| `scripts/`           | what the build and the CI run besides the usual tools       |
| `docs/user/`         | user docs → published from `main` at `/`                    |
| `docs/dev/`          | developer docs → published from `dev` at `/dev/`            |
| `docs/adr/`          | architecture decision records → published with the dev docs |
| `docs/site/`         | the Starlight app that renders both sites                   |
| `.github/workflows/` | CI (PR checks), PR title, docs, release                     |
| `CHANGELOG.md`       | user-visible changes, Keep a Changelog format               |

Project-specific rules go below this line, kept short.

## Project-specific rules

<!-- e.g. framework conventions, data rules, modules that must not depend on each other. -->

- **Data first.** The server and the *Sources* page come before polished screens; local events before other sources.
- **Public repository.** No fetched data, token, account, travel date, first name, personal code or network detail,
  in code, tests, screenshots, PRs, logs or the image ([ADR 0008](docs/adr/0008-data-and-tokens-outside-git.md)).
- **Specification.** In `.ia/context/specification.md`, ✔ is decided: do not change it without asking.
  ➜ is a proposal: do better if you can, and say why.
- **Done means seen.** Open the screen in a real browser at phone size. For anything offline: network off, page reloaded.
  Say what was not tested.
- **No build for the server.** Node runs the TypeScript files as they are: import with the `.ts` extension, and use only
  types that can be erased (no `enum`, no parameter property).
- **Simplest thing that works.** The maintainer does not necessarily read the code: you maintain it.
- **Visuals matter.** Start from the "Cartes NZ" design system (specification, section 11), then make it look better.
