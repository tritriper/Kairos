---
title: "0006: Specialised agents live in .ia/agents/"
description: Reusable agent definitions, shared through a symlink like the skills.
---

| Status   | Date       | Deciders   |
|----------|------------|------------|
| Proposed | 2026-12-25 | @tritriper |

## Context

Some work needs its own context window: research, or a review by someone who did not write the code.
[ADR 0002](../0002-agents-md-single-source/) gives rules, context and skills a home, but not agents.

## Decision

- One file per agent, `.ia/agents/<name>.md`, with `name` and `description` in the frontmatter.
- `.claude/agents` is a symlink to `../.ia/agents`, as for the skills.
- The template ships two, useful in any project: `researcher` and `reviewer`. A project adds its own.
- An agent file says its mission, its limits and what it returns. Shared rules stay in `AGENTS.md`.

## Alternatives

| Option                         | Why not                                            |
|--------------------------------|----------------------------------------------------|
| Agents stored in `.claude/`    | ties shared knowledge to one tool                  |
| Describing them in `AGENTS.md` | every session pays for instructions it may not use |

## Consequences

Same Windows constraint as the skills: `core.symlinks` must be enabled.
