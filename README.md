# TODO

Project-level to-do list. The first code has not been written yet, see [docs/architecture.md](docs/architecture.md).
Items marked **(also PHP)** are also in the source app's TODO, to be fixed there too.

## Start

- [x] Project skeleton: Next.js 16.4.6, TypeScript strict, lint, Vitest, Docker, CI, Dependabot. Node 26 (LTS since October 2026).
      The newest version was used on 2026-11-27, check the advisories again when starting real work.
- [x] `CONTRIBUTING.md` (how to run it, where things go).
- [ ] Maybe later, if outside contributors arrive: require a DCO sign-off (`git commit -s`) with a CI check.
      Contributions are already under the AGPL by GitHub's terms, so this is only extra provenance.
- [ ] Footer "source code" link, configurable (AGPL network notice).

## Domain layer

Done (`src/domain`, ported from the source app with its tests, and checked against the PHP code where it is deterministic):
scoring, tie-break and cross-group order, division table, final ranking, playoff series and planner, round robin
schedule and home/away balancer, lottery, all-time ranking with the inactivity rule, closing (points, trophies),
formats and middle groups.

Next, following [docs/architecture.md](docs/architecture.md):

- [x] Database schema (Drizzle) and the first migration, from [docs/spec/domain-model.md](docs/spec/domain-model.md).
- [x] Auth tables and configuration (Better Auth): username or email with a password, no sign-up, roles user, moderator
  and admin, ban, and the optional link of a user to a player. The route is `/api/auth/*`.
- [x] Policy module (`src/policy`): what each role may do, from the permissions of the source app. Every action has a
  rule and a test, and anything else is denied.
- [x] The "who must sign in to read" site setting (`readAccess`, `members` by default) and the first-run setup page that
  makes the first admin, with a login page and sign-out. Settings are in `src/settings`.
- [x] Settings screen for the admin (site name, read access, ranking and lottery settings).
- [x] End-to-end test (Playwright): setup, sign-in and sign-out, a tournament from entries to closing, and what a plain user may do. More flows (settings, bans, player edits) can be added.
- [ ] Use the policy in the pages and API as they are built: every service takes the actor and calls `assertCan`.
- [ ] Admin screens for users: make an account, set a password, change the role, link a player, ban.
- [ ] Mail is optional: password reset and email verification only when SMTP is set up. Until then an admin resets.
- [x] Run the migrations when the container starts (`docker/entrypoint.sh`, a bundled `migrate.cjs`, a database lock).
- [ ] The service layer that uses the domain and checks permissions. Started: `src/services` has the context (database,
  actor, settings) and the reads of tournaments, players and the all-time ranking, with pages. Also teams, the stats table
  and the trophies. The playoff rounds and series are shown too. Writes: players and teams (add, edit, delete) are done; tournaments and entries are done too; the schedule and the pick order lottery too; entering and closing game results too (the form has the optional stats too, in a fold-out; the photo reader fills them from a photo of the stats screen, not stored; uploads are below); playoffs and closing too (seeds are in the standings now); the admin screens (users and settings, including the ranking weights, compensation, ranking points and lottery weights) too. The middle phase formats, a bronze game left out, and editing the proposed places before closing are not done.
- [ ] Stats: split by tournament, filter disqualified players, and a differential test of `playerStats` against the PHP
  stats (the formulas were ported by reading the code).
- [ ] The ranking settings (weights, compensation points) are the defaults in code: move them to the site settings.
- [ ] Standings and ranking must not crash on a closed draw: old data can have one (an import found it), and the
  domain throws on a draw. Saving a game rejects draws now; decide how bad data that is already there is shown.
- [x] Auth (Better Auth), the setup page, the first screens.
- [~] `/api/v1`: the read side, the OpenAPI document, API tokens (made by any signed in user at `/tokens`, sent as `Authorization: Bearer rk_...`, acting as the user with their current role; only a hash is stored) and the writes of games (add, save the result, reopen, mark the bronze game not played, delete), media, tournaments, players and entries are done. Still to do: writes of teams, the schedule and closing, typed response schemas in the OpenAPI document.

- [~] Media: uploads, thumbnails, categories, order, videos and the gallery are done (services, API, a page for moderators). Still to do: crop and rotate in the browser before uploading, profile pictures and team logos, a button on the game row to attach a photo to a game and read it in one step, a check of the Origin header on the form posts of the API, removing the files when a tournament is deleted (the rows go with it, the files stay).

- [x] i18n (next-intl): the interface, the dates, the messages of the actions and of the services are in English and Finnish, by a site setting. Still to do: a language of each user and `Accept-Language` for the API.
- [x] About page: a text for each language written in the settings, above the rules generated from the settings (points of a game, ranking weights and compensation, ranking points by place, team pick draw shares, the formats). Still to do: a configurable rules text per tournament format, and the explanation of how the home games are shared by the actual schedule.
- [x] Playoff bracket view (`/tournaments/{id}/bracket`): the rounds as columns, a division on each side and the final in the middle, drawn from the format before any game exists (with the places as labels) and filled in from the games. A pure function in `domain/playoffs/bracket.ts`, ported from the PHP app with its tests. Still to do: the middle phase of the bracket (a middle-phase format shows the playoff part only), links to the games, a bracket in the API.

## Rules and settings to build (decided)

- [ ] Points system as a **tournament setting**, default 3-2-1-0, computed from the scores and win type.
- [ ] Site setting: login required for everyone (default, as in the source) or only for moderators and admins.
- [ ] Ranking settings: window of 4 tournaments, weights 1 / 0.75 / 0.5 / 0.25, compensation points 600.
- [ ] **Inactive players get no compensation points (also PHP).** Done in Rinkside's domain layer
      (`compensationCandidates`, with tests); the PHP app and the screens are left. A player who has not played in any of the last
      four official closed tournaments is inactive and gets no compensation. Playing a tournament resets this.
      Settle the edge cases with tests: the window is the four tournaments before the one being closed, and a
      disqualified tournament does not count as playing.
- [ ] Link users to players (optional), players edit their own profile.

## Fix, do not copy (from the source app)

Each of these should be done right in Rinkside. Where marked, fix them in the PHP app as well.

- [ ] **Rewrite the standings as pure functions (also PHP).** The source's `getStandings2()` is one method of
      about 600 lines with magic numbers for game types and dead code. In Rinkside: a `GameType` enum, small
      functions in `domain/standings`, written test-first from the PHP tests. In the PHP app: refactor it with
      tests written first, and check whether the old `getStandings()` is still used.
- [ ] **Game points computed, not typed (also PHP).** Derive points from the scores and win type.
- [ ] Escape player and team names everywhere (also PHP: `close.php` and other templates still print them raw).
- [ ] Re-read the user and role on each request instead of trusting the role in the session (also PHP).
- [ ] Write the past playoff structures down as presets of the formats (the source never wrote them down as
      rules, see its TODO).
- [ ] Tests for the write flows the source left untested: add and edit of tournaments and games, closing,
      users (also PHP).
- [ ] Quirks of the source's final ranking, found while porting it (`getStandings2`). Rinkside handles them on
      purpose, check them in the PHP app too (also PHP):
      - The final and the bronze game are read with `first()`, so a best-of series of more than one game would only
        use its first game. Rinkside takes the winner of the series. Check what prod data has (best-of values of
        the final and the bronze game).
      - A semifinal that is not decided is treated as won by the away player. Rinkside is "not ready" until both
        semifinals have a winner.
      - A disqualified player who is placed by the playoffs is also added to the end of the ranking, so appears
        twice. Rinkside lists the entry once, in its playoff place. Decide what a disqualified medalist should get.
      - The code that ranks the quarterfinal losers is commented out ("not in use yet?"). Not ported.
- [ ] Real migrations instead of hand-run SQL files.
