# Domain model

Entities of the source app, with the fields that matter. Names are the source's column names, to make
porting and data migration easy. Suggested changes for Rinkside are marked **Change**.

## Users

Logins of the people who run the site. Not the same thing as players.

| Field | Notes |
|---|---|
| username | Unique |
| password | Hashed |
| role | `user`, `moderator` or `admin` (see [features.md](features.md#roles-and-permissions)) |

Rules: the last admin and your own account cannot be deleted. Users are not linked to players.
**Change:** link a user to a player (optional), so players can edit their own profile.

## Players

A person who takes part in tournaments.

| Field | Notes |
|---|---|
| firstname, lastname | Required, 50 characters |
| nicknames | Free text, 255 characters |
| birthdate | Optional |
| additional_info | Free text |
| image | File extension of the profile picture, 10 characters. The file is on disk. |

A player that is used anywhere (a game, a tournament entry or ranking points) cannot be deleted.

## Teams

The team a player picks. In the source these are NHL teams.

| Field | Notes |
|---|---|
| city | Required, for example "Toronto" |
| name | Required, for example "Maple Leafs" |
| initials | Required, unique, letters and digits only |
| logo | Uploaded image, optional |

A used team cannot be deleted.

## Tournaments

| Field | Notes |
|---|---|
| name, place | Required. `place` is where it is played. |
| console, game | Required, 20 characters. For example the console and the game edition. |
| start_date, end_date | The end is optional. |
| info | Free text note shown on the tournament page |
| players | The player limit (optional). Together with the format it decides the division sizes. |
| divisions | The number of divisions |
| qualifying_amount | How many players of each division advance |
| game_rounds | How many times everyone plays everyone in a division (1 = single round robin) |
| wild_card_best_of, eighthfinals_best_of, quarterfinals_best_of, semifinals_best_of, bronze_game_best_of, final_best_of | The series length of each playoff round. **Empty means the round is not played.** |
| format | `manual` or one of the formats in [formats-and-scheduling.md](formats-and-scheduling.md) |
| bracket | `fixed` or `reseed`. Empty means the default of the format. A manual tournament has none. |
| official | Counts in the all-time ranking, stats and trophies |
| all_stats | Every game of the tournament has the full stats (shots, hits and so on), so averages are meaningful |
| closed | The tournament is over, the final ranking and trophies exist, games cannot be added |

A tournament has to fit its format. The rules are in the formats document.

## Tournament entries (`tournament_player_teams`)

A player's participation in one tournament.

| Field | Notes |
|---|---|
| tournament, player | The pair is one entry |
| team | The team the player picked for this tournament |
| division | The division number (1..divisions). 0 means not assigned. With one division everybody is in it. |
| disqualified | See disqualification in [rules.md](rules.md#disqualification) |
| pick_order | The saved position in the team pick lottery, null when not drawn |

## Games

One game between two players.

| Field | Notes |
|---|---|
| related_tournament | The tournament |
| related_division | The division for regular season games, 0 for playoff games |
| game_type | 0 regular season, 1 final, 2 bronze game, 3 semifinal, 4 quarterfinal, 5 eighthfinal, 99 wild card round |
| round | For the regular season, the cycle number (which round robin lap) |
| home_player, away_player | |
| home_team, away_team | The teams the players used |
| home_score, away_score | Goals |
| home_points, away_points | Standings points of the game. **Entered by hand in the source.** See [rules.md](rules.md#game-points). |
| win_type | 1 regulation, 2 overtime, 3 shootout, 4 walkover (not played, given to the opponent). Empty is allowed. |
| home_/away_ shots, hits, fo, pims, ppg, ppt | Shots, hits, faceoffs won, penalty minutes, power play goals and power play opportunities. All optional. |
| additional_info | Free text |
| played | Date, defaults to the start date of the tournament |
| closed | The result is final. An open game is a scheduled game still to be played. |
| voided | The game is left out of everything, see disqualification |

Games that count in the standings and stats ("counted games") exclude voided games and walkovers.

**Change:** compute `*_points` from the scores and `win_type` instead of asking for them. The source asks a
human to type them, which is a source of mistakes.

## Media

Images and videos of a tournament or a game.

| Field | Notes |
|---|---|
| tournament, game | A game is optional, so media can belong to the tournament only |
| media_type | Image or video |
| category | `stats` (photo of the stats screen) or `pose` (the pose photo), else none |
| caption | |
| directory, extension, thumb | Where the image file is, and whether it is a thumbnail |
| url, youtubeid, vimeoid | For videos |
| position | The order of the images of a game inside their category |

## Ranking system

Two tables.

- `ranking_points`: a lookup of **points by final place** (place 1 gets N points, place 2 gets M, ...). Edited by
  moderators.
- `tournament_ranking_points`: the result of one closed tournament per player: `ranking` (final place),
  `points`, `division`, `division_position`, `compensation` (the points are compensation points, not earned),
  `disqualified`, and `info` (a short text of how the place was decided).

## Trophies (`tournament_trophies`)

One row per closed tournament: `gold`, `silver`, `bronze` (player ids) and `most_goals`, a comma separated
list of player ids because of ties.

## Other tables

- `sessions`: login sessions.
- `i18n`: translation table of the CakePHP translate behaviour, created by a schema file but not used by any
  model that was found.
