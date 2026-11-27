# Open questions and generalization

Things to decide before or while porting, and what in the source is specific to its group and should not
become a hard-coded rule.

## Decisions

1. **(Decided: video-game hockey first.)** Video-game hockey, real hockey, or both? The source tracks players who pick NHL teams in a console
   game. Real-ice tournaments have teams with rosters, goalies and penalties, a very different model. The
   fastest and most faithful path is video-game-first. A "participant" abstraction (a person or a team) would
   leave the door open. The name "Rinkside" suggests real rinks, so this should be decided on purpose.
2. **Public by default?** The source requires login for everything except the front and info pages. A general
   app should have a setting for public read access.
3. **Multi-tenant or single-tenant?** One install per group (simple) or several organizations in one
   install. Single tenant with several tournaments is the 1:1 behaviour.
4. **How much of the "official" idea to keep.** Official tournaments count in the all-time ranking, stats and
   trophies, unofficial ones do not. Probably keep as is.
5. **Points system.** Make the 3-2-1-0 system a tournament setting.
6. **Ranking system.** The last four tournaments with weights 1, .75, .5, .25 and 600 compensation points
   are all numbers a group may want to change. Make them settings with these defaults.
7. **Users linked to players.** Needed for players editing their own profile or entering their own results.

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
