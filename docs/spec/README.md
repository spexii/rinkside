# Rinkside specification

This is the specification of the app that Rinkside is generalized from: a tournament manager that has run
a group of friends' console hockey tournaments for years. It was extracted by reading the source of that app
(CakePHP, MySQL) and its tests. It describes **what the app does**, not how it is built, so that the rewrite
can be checked against it.

How reliable is it? It was written from the code and its comments, not from running every screen. Where the
PHP behaviour matters, the PHP tests in the source app (`TieBreakerTest`, `PlayoffPlannerTest`,
`RoundRobinSchedulerTest`, `TournamentFormatsTest`, `CrossGroupOrderTest`, `LotteryServiceTest`, the controller
tests) are the final authority. They should be ported as test cases for the new domain layer.

## What the app is

Important to know first: the source app manages **video game hockey tournaments between people**, not
real-ice tournaments. Every participant ("player") is a person with a controller. Each player picks an NHL team
(a "team") for the tournament and plays the games of the tournament against the others in the NHL video
game. Because of that:

- The unit that competes is a *player*, and the team is that player's pick for one tournament.
- Game stats come from the video game's end-of-game screen (shots, hits, faceoffs, penalty minutes, power
  plays), and a photo of that screen can be read automatically.
- The schedule cares about home and away, because the home player has a small advantage in the game.
- The team pick order is drawn by a lottery weighted by the all-time ranking.

Whether Rinkside stays video-game-first or also supports real teams is the biggest open question,
see [open-questions.md](open-questions.md).

## Files

| File | Contents |
|---|---|
| [domain-model.md](domain-model.md) | Entities, their fields and relations |
| [rules.md](rules.md) | Scoring, standings, tie-breaks, ranking points, trophies |
| [formats-and-scheduling.md](formats-and-scheduling.md) | Tournament formats, round robin scheduling, home and away, playoffs, the lottery |
| [features.md](features.md) | Feature inventory by area, roles and permissions, uploads, photo reader |
| [open-questions.md](open-questions.md) | Decisions to make, and what is specific to the source group |

## Terms

| Term | Meaning |
|---|---|
| Tournament | One event with a set of players, a format and a schedule |
| Division | A group (A, B, ...) the players play the regular season in |
| Regular season | The round robin games inside the divisions (`game_type` 0) |
| Playoffs | The knockout games after the regular season |
| Middle groups | An optional phase between regular season and playoffs, see the formats |
| Official tournament | Counts in the all-time rankings, stats and trophies. Unofficial ones are kept apart. |
| Seed | A player's place in the all-time ranking before the tournament starts |
