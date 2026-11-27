# Rules: scoring, standings, rankings

These are the rules the source app shows its users on its rules page, plus the ones found only in code.

## Game points

Games cannot end in a draw.

**Regular season.** Tied after regulation: a five minute overtime, then a shootout if still tied.

| Result | Points |
|---|---|
| Win in regulation | 3 |
| Win in overtime or shootout | 2 |
| Loss in overtime or shootout | 1 |
| Loss in regulation | 0 |

**Playoffs.** Sudden death overtime until someone scores. No points are given.

In the source the points are typed into the game form by a moderator. Rinkside should compute them from
the scores and the win type, and make the points system a **tournament setting** (3-2-1-0 is the default,
2-1-0 and others are common).

## Standings of a division

Rows per player: games, wins, losses, overtime results, goals for and against, goal difference, points.
The order is by points, with ties solved by the tie-break below. Only closed, counted games are used
(see disqualification for the games that are left out).

## Tie-break

When players are level on points, the source uses the IIHF procedure. It is implemented in `TieBreaker`
and has its own tests, so it is a good first thing to port.

- **Two tied players:** their mutual game decides. The winner is ahead.
- **Three or more:** form a mini-group where only the games between those players count. Apply in turn:
  1. Points
  2. Goal difference
  3. Goals scored
  4. If three or more are still tied: add the games against the nearest better-placed player outside the
     mini-group, then apply 1 to 3 again.
  5. The same with the second nearest player outside the mini-group.
  6. The seed: the ranking before the tournament.
- **Whenever a step separates some of the players,** the ones still tied form a new mini-group and the
  procedure starts again from step 1. This goes on until two are left, and their mutual game decides.
- **Steps 4 and 5 only apply when every game between the tied players has been played.** Otherwise the result
  would depend on which opponents each of them happened to have met, so the seed (6) decides directly. The
  row gets a note saying how the place was decided, and the app shows the note.
- If nothing solves it, the place is marked unsolved.

### Across divisions

Players from different divisions are compared by (`CrossGroupOrder`): 1) place in the division, 2) points,
3) goal difference, 4) goals scored, 5) seed. The note says which criterion decided.

## Final ranking of a tournament

Made when a tournament is closed:

1. Places 1 to 4 come from the playoffs: the final decides 1 and 2, the bronze game 3 and 4. If the
   semifinals are played but not the finals yet, the places of those four players are known but not their order.
2. Everyone else is ordered by the place they reached (the division place, with middle groups the group
   and the place in it), and players from different divisions are compared by the cross-group rules above.
3. Disqualified players go last.
4. The moderator checks the table on the close page, and can change the players, divisions, notes,
   compensation and disqualification flags before saving.

## Ranking points and the all-time ranking

- A closed tournament gives each player points from the lookup table by their final place.
- **The all-time ranking** is built from the last **four** closed official tournaments. The newest counts
  fully, and each older one counts 25 percentage points less: **1.0, 0.75, 0.5, 0.25**.
- Players with equal total points: the one with more points from the latest tournament is ahead.
- Players who have never ranked are listed last, ordered by name ("unranked").
- Only **official** tournaments count.

### Compensation points

A player who did not play a tournament but has played at least one earlier official, closed tournament
without being disqualified can get **600 compensation points** for it (a configurable constant). The close
page lists eligible players with their current ranking points. The point is that missing a tournament does not
push someone out of the four-tournament window with zero points.

**Planned rule: inactive players get no compensation.** A player who has not played in any of the last four
official, closed tournaments (the same window the ranking uses) has dropped out of the ranking window and
is considered **inactive**: they no longer get compensation points. Playing a tournament makes them active again,
and the count starts over. This is not in the source app yet (it is in the TODO of both projects). The window
length is the same setting as the ranking window.

### Seeds

The seed of a player before a tournament is the place in the all-time ranking as it was before the
tournament started (by start date, then id). Players not ranked yet follow in the order they registered.
It is the last tie-break and decides the order of the team pick lottery (see formats).

## Trophies

At closing:

- **Gold, silver, bronze** go to places 1, 2 and 3.
- **Top scorer:** the player with the most goals in regular season games of the tournament (counted games
  only). Ties give the trophy to every player with the same number of goals, so the field holds a list.
- The trophies page counts medals per player (sorted by golds, silvers, bronzes, then name) and top scorer
  trophies. Only official tournaments count.

Re-opening a closed tournament deletes its ranking points and trophies, so it can be closed again.

## Disqualification

A player can be disqualified in a tournament (for example for cheating, or for dropping out).

- **Before playoffs:** all the player's regular season games are **voided**. They stay in the database but leave
  the standings, tie-breaks and stats, so everyone else is in the same situation.
- **After playoffs have started:** voiding is not done. The open playoff games of the player are given to the
  opponents as **walkovers**: closed at 1-0 with win type 4. If both players of a game are disqualified, the
  game is left as it is.
- A disqualification can be undone only before the playoffs start.
- A closed tournament cannot be changed.
- The disqualified player gets **0** ranking points and goes last in the table.
- The stats of a disqualified player in that tournament are hidden from the stats page by default, with an
  option to show them. The opponents keep their games.

## Stats

Per player over official tournaments, from counted games: games, wins, win percent, goals for and against
(and per game), points (and per game), shots, hits, faceoffs (percent), penalty minutes, power play
percent, penalty kill (short-handed) percent, shooting percent, shutouts. Averages that need the full stats
only use tournaments marked `all_stats`. Stats can be split by regular season and playoffs, and by
the tournament, and the table is sortable.
