# Architecture

Status: **proposal**, to be confirmed before the first code. It follows the decisions made so far: a TypeScript
monolith that is API-first, self-hostable with one `docker compose up`, AGPL-3.0, DCO sign-off for contributions.
What the app must do is in [spec](spec/README.md).

## Principles

1. **Easy to self-host.** One app container and one database. No separate frontend deployment, no queue
   server, no required external services.
2. **The domain is plain code.** Standings, tie-breaks, formats, scheduling and the lottery are pure
   TypeScript functions with no framework, database or HTTP imports. They are the heart of the app and are
   tested heavily.
3. **API-first.** The web UI and the public JSON API call the same service layer, so third-party apps get
   everything the UI can do.
4. **Configuration over hard-coding.** Points system, ranking weights, lottery weights, names and branding are
   settings with the source app's values as defaults.
5. **Boring, widely known tools,** so contributors can join without learning something exotic.

## Stack

| Concern | Choice | Why |
|---|---|---|
| Language | TypeScript, strict mode | One language for UI, server and domain |
| App framework | Next.js (App Router) | Widest contributor base, server-rendered UI and API routes in one deployable. SvelteKit is the alternative if we want less framework. |
| Database | PostgreSQL | Standard, strong for the standings queries. One database, not several. |
| ORM and migrations | Drizzle ORM and drizzle-kit | Typed queries, SQL-like, real migration files (the source app changed its schema by hand-run SQL) |
| Validation | Zod | One schema validates forms, API input and generates the OpenAPI spec |
| Auth | Better Auth (or Auth.js) | Username and password with sessions for the web, API tokens for apps. Decide when starting. |
| UI | Tailwind CSS and shadcn/ui | MIT, no paid kits, themeable |
| i18n | next-intl | English default, Finnish bundled, more welcome |
| Images | sharp | Re-encode, resize, thumbnails, EXIF orientation. Same safety rules as the source: check the type by content and drop metadata. |
| Tests | Vitest (unit, domain), Playwright (a few end-to-end flows) | |
| Packaging | Docker, Next.js `standalone` output | Small image, one container plus Postgres |
| CI | GitHub Actions | Lint, type check, tests, build the image |

Package manager: pnpm. Node: current LTS.

## Layers

```
HTTP / UI            src/app/**           pages, server actions, /api/v1 route handlers
   |
Application layer    src/services/**      use cases: closeTournament, recordGame, createSchedule, ...
   |                                      checks permissions, runs transactions, calls the domain
   +--> Domain        src/domain/**       pure functions and types, no I/O
   +--> Data          src/db/**           Drizzle schema, queries, migrations
   +--> Adapters      src/adapters/**     file storage, photo reader, mail (all behind interfaces)
```

Rules:

- `domain` imports nothing from the other layers (enforced by a lint rule).
- The web layer and the API layer both call `services`. Neither contains business logic.
- Permissions are decided in one place (a policy module), not in each route.
- Every service takes the acting user as an argument, so the same code works for the UI, the API and scripts.

### Domain modules

Mirror the pure services of the source app, and port their tests first:

| Module | From the source | Contents |
|---|---|---|
| `domain/scoring` | rules page, `AppController` | Game result to points (points system is a parameter), win types |
| `domain/standings` | `getStandings2` | Division and group tables from games |
| `domain/tiebreak` | `TieBreaker`, `CrossGroupOrder` | IIHF tie-break and cross-group ordering |
| `domain/formats` | `TournamentFormats` | Format definitions, validation (`problems`), division sizes |
| `domain/playoffs` | `PlayoffPlanner` | Next round from tables and games, series, walkovers |
| `domain/schedule` | `RoundRobinScheduler`, `HomeAway*` | Round robin, circle method, home/away fairness, balancer |
| `domain/lottery` | `LotteryService` | Weighted pick order |
| `domain/ranking` | `getRankings` | All-time ranking, compensation, seeds |

All of them take a random source as a parameter (seeded in tests), as the source's scheduler does.

## Data

- The schema follows [domain-model](spec/domain-model.md). Changes already decided: points are computed, users
  can be linked to players, use enums for `game_type` and `win_type`, store money-like constants as settings.
- Media files live on disk (or object storage) behind a `FileStorage` interface: local directory by default,
  S3-compatible as an option. The database stores keys, not paths.
- Migrations are generated files that run on deploy, with a clear command, never silently on every start of a
  running container without a lock.
- A **data migration script** reads a MySQL dump of the source app and writes the Rinkside schema. It is
  how the source group's site moves over, and the best proof that Rinkside is a true 1:1.

## API

- Versioned under `/api/v1`, JSON, described by an OpenAPI document generated from the Zod schemas and served at
  `/api/v1/openapi.json`.
- Reads are public or private following the site setting (see below). Writes need a token or a session.
- Tokens: per-user API tokens that can be created and revoked in the UI. Scopes follow the roles.
- Resources: tournaments, players, teams, games, standings, rankings, trophies, media. The standings and
  bracket endpoints return computed results, so apps never reimplement the rules.
- Stable pagination and error format from the start, since third parties depend on them.

## Roles and visibility

Roles stay `user`, `moderator`, `admin` as in the source, defined in the policy module. A site setting chooses
**public read access** (anyone can view) or members only. The source app is members only, so its install sets
that. Changes to roles (a player role, tournament-scoped moderators) can come later without touching the domain.

## Configuration

- Environment variables for infrastructure: database URL, auth secret, storage settings, optional API keys.
- Site settings in the database, edited in the UI: site name, logo and banner, language, public read access,
  default points system, ranking system (how many tournaments, the weights, compensation points), lottery
  weights and pick counts.
- The tournament overrides what it should, for example the points system.

## Optional features

- **Stats photo reader:** behind a `PhotoReader` interface. The first implementation uses a Claude model, as
  in the source, and is off when no key is set. Any vision model can be added. The result is always shown to a
  person to confirm and is never saved automatically.
- **Mail:** only if password reset or notifications are added. Optional.

## Deployment

- `compose.yaml`: the app and Postgres, a volume for media, a `.env` file. That is the whole production setup.
- A reverse proxy and TLS are left to the host, with examples (Caddy, Traefik) in the docs.
- A health endpoint, and a documented backup command for the database and the media volume.
- A first-run setup page creates the admin user and the first tournament, so there is no manual SQL.

## Testing

1. **Domain:** port the source app's tests first (tie-break, playoffs, scheduler, formats, lottery, cross-group
   order). Add property tests where it pays (schedules: everyone plays everyone, home games are balanced).
2. **Services:** against a real Postgres in CI, covering the flows the source left untested (add and edit
   tournaments and games, closing, users).
3. **API:** contract tests against the OpenAPI document.
4. **End-to-end:** a handful of Playwright flows: create a tournament, schedule, play, close.

## Build order

Matches the order in [open questions](spec/open-questions.md#what-to-port-first):

1. Project skeleton: Next.js, TypeScript, lint, Vitest, Docker, CI, DCO check.
2. Domain layer with the ported tests.
3. Database schema, migrations, the services, and the MySQL data migration script.
4. Web UI for reading (tournaments, standings, players, stats), then for running a tournament.
5. Public API and the OpenAPI document.
6. Uploads, the photo reader, info pages, translations.
7. Self-hosting docs, a demo seed, a first release.

## Decisions still open

- Next.js against SvelteKit. This is a taste call, and the layering above makes it cheap to change.
- Better Auth against Auth.js.
- Real teams and rosters, or video-game hockey only (see the first open question in the spec). It changes the
  model of "participant", so it must be decided before the schema is written.
