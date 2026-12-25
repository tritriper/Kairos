# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions: [SemVer](https://semver.org/).
One change per line, written for users. Sections: Added, Changed, Deprecated, Removed, Fixed, Security.

## [Unreleased]

### Added

- Specialised agents in `.ia/agents/`, with a `researcher` and a `reviewer`.
- Agent rules: say the plan first, finish what was asked. Shorter `coding-conventions` skill.

### Fixed

- CI fails until the Makefile is filled in and no template text is left, instead of passing with no real check.
- Release workflow no longer fails when the release was already published from the GitHub UI.
- PR title check runs again: GitHub has blocked its trigger on public repositories since December 2026.
- PR titles accept the `revert` type.

### Security

- Third-party CI actions are pinned by commit, and updates wait a week before being proposed.

## [1.0.0] - 2026-11-07

### Added

- Project structure from the template: agent rules, skills, docs site, CI and release workflows.

### Fixed

- Setup checklist now covers the `github-pages` environment and the exact branch rulesets.

<!-- Compare links, one per release:
[Unreleased]: https://github.com/OWNER/REPO/compare/vX.Y.Z...HEAD
[X.Y.Z]: https://github.com/OWNER/REPO/compare/vX.Y.(Z-1)...vX.Y.Z
-->

[Unreleased]: https://github.com/tritriper/project-template/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/tritriper/project-template/releases/tag/v1.0.0
