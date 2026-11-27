# Rinkside

Open-source, self-hostable hockey tournament manager.

Run your own tournament or league: teams, players, schedules, game results,
standings, brackets, photos and stats. One Docker setup, host it wherever you like.

> **Status:** early planning. Nothing to run yet.

## Background

Rinkside grows out of a long-running, mostly hand-written PHP (CakePHP) application that has managed a group
of friends' NHL video game tournaments for years (private repository). Rinkside is its rewrite as a general,
open-source tournament manager on a modern stack, developed with AI assistance. The behaviour of the original
app is documented in [docs/spec](docs/spec/README.md) and is the specification the rewrite is checked against. The planned design is in [docs/architecture.md](docs/architecture.md).

## Goals

- Self-hostable with a single `docker compose up`
- Tournament formats: round robin, groups, playoffs and brackets
- Configurable points and tie-break rules
- Multiple tournaments per install
- English by default, translations welcome
- Themeable (logo, colors, banner)
- Documented JSON API, so others can build apps on top of it

## License

[AGPL-3.0](LICENSE). Self-hosting for your own league is unaffected. If you run a modified version as a service, you must share your changes.

Contributions are accepted under the same license, with a DCO sign-off (`git commit -s`).
