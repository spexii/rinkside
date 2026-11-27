# Open questions and generalization

Things to decide before or while porting, and what in the source is specific to its group and should not
become a hard-coded rule.

## Decisions

Decided on 2026-11-27 unless noted.

1. **Video-game hockey first.** Real-ice teams with rosters are out of scope for now. The model keeps the
   door open with the "entry" abstraction, see [architecture](../architecture.md#decisions).
2. **Who must log in** is a site setting. The default is the source's behaviour: everyone has to log in
   (regular users too), except for the front and info pages. The other option requires login only for
   moderators and admins, so everything that is read-only is public.
3. **Single-tenant.** One install per group, with any number of tournaments.
4. **Official tournaments stay as they are.** They count in the all-time ranking, stats and trophies,
   unofficial ones do not.
5. **Points system:** 3-2-1-0 in regular season (regulation win 3, overtime or shootout win 2, overtime or
   shootout loss 1, regulation loss 0), computed from the result, and a **setting of the tournament**.
6. **Ranking system is configurable,** defaults from the source: the last four official tournaments, weights
   1, 0.75, 0.5, 0.25, and 600 compensation points. New rule: compensation points are only for
   **active** players, see [rules.md](rules.md#compensation-points).
7. **Users are linked to players** (optional link), so players can edit their own profile and, later,
   enter their own results.

## Specific to the source group (do not hard-code)

- The name, logo, banner and the history text.
- Finnish strings and the `dd.mm.yyyy` dates (keep Finnish as a bundled translation).
- The `two_divisions_middle` format: it was built for one past tournament (the source calls it "XVI") and
  is a good test of format flexibility, but may not be a core preset.
- The lottery weights and pick counts, the 600 compensation points.
- The list of NHL teams and their logos (a seed data pack, licensing of the logos should be checked).
- The "stats" and "pose" photo categories, which come from the group's habit of photographing the screen.
- The `console` and `game` strings of a tournament.

## Known weaknesses of the source (do not copy)

These are tracked in [TODO.md](../../TODO.md), including the ones to fix in the source app too.

- The standings code is one controller method of about 600 lines with magic numbers for the game types.
  Rewrite as pure functions with a game type enum, covered by the tests from the PHP project.
- Player and team names are printed unescaped in some templates.
- The session trusts the role stored in the session until it expires.
- Game points typed by hand.
- Past playoff structures were never written down as rules. The source's notes list which past tournaments
  followed the cross-over bracket and which the fixed tree. The presets above capture the current ones.
- No tests for several write flows (add and edit of tournaments and games, closing, users).

## What to port first

1. Domain layer: game result to points, standings, `TieBreaker`, `CrossGroupOrder`, ranking points and
   the all-time ranking. Port the PHP tests as the first tests.
2. Formats, `PlayoffPlanner`, round robin scheduling and the home/away balancer.
3. Lottery.
4. Data model, migrations and a data migration script from the source database (the first real install).
5. Web UI, then the public JSON API.
6. Uploads, photo reader, and the info pages.
