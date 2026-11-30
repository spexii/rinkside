# Rinkside

Open-source, self-hostable hockey tournament manager.

Run your own tournament or league: teams, players, schedules, game results,
standings, brackets, photos and stats. One Docker setup, host it wherever you like.

> **Status:** early development. The rules of the tournament (scoring, tie-breaks, standings, playoffs,
> schedules, lottery, rankings) are written and tested as a pure TypeScript library in `src/domain`. There is no
> database or interface yet.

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

## Development

You need Node 26 and pnpm (`npm install --global pnpm`), or just Docker.

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm build:migrate && pnpm test:e2e   # browser tests, see below
```

The browser tests (Playwright) start the built app on a fresh database. Point `E2E_ADMIN_URL` at a PostgreSQL server
they may create a database in (the same one as `TEST_DATABASE_URL` works), and install a browser once with
`pnpm exec playwright install chromium`.

Run the whole thing the way it is hosted (the app and PostgreSQL):

```bash
cp .env.example .env   # set a database password
docker compose up -d --build
```

Health check: `http://localhost:3000/api/v1/health`.

### Reading stats from a photo (optional)

Set `ANTHROPIC_API_KEY` in `.env` and moderators get a "Read from a photo" button on the games page: pick a photo of the end-of-game stats screen and the form is filled for you to check and save. Nothing is saved by the reading, and what cannot be read is left empty. `PHOTO_READER_MODEL` picks the model (default `claude-sonnet-5-5`). Each reading is one paid call to the Anthropic API, only when the button is pressed; without a key the feature is off. The photo is sent to the API and is not stored.

### Images and videos

Moderators add images and videos on the tournament's "Images and videos" page: to the tournament or to one of its games, with a caption and the category stats or pose, and move images up and down. An image is checked by its content (JPEG or PNG, up to 20 MB), turned upright, stripped of all metadata, kept at most 2400 px wide and given a thumbnail. Videos are a YouTube or Vimeo link or id, or another https link. The files are in `MEDIA_DIR` (default `./media`, the `media` volume of the Docker setup): back that volume up with the database.

The read API is under `/api/v1` (tournaments, players, teams, stats, trophies, ranking) and is described at `/api/v1/openapi.json`. It uses the session cookie of a signed-in user, so who may read follows the site setting; tokens for other apps are still to come, and so are writes through the API except for media and the photo reader.

The planned design is in [docs/architecture.md](docs/architecture.md), the behaviour to build in [docs/spec](docs/spec/README.md).

## License

[AGPL-3.0](LICENSE). Self-hosting for your own league is unaffected. If you run a modified version as a service, you must share your changes.

Contributions are accepted under the same license.
