# Tournament formats, scheduling and the lottery

Mostly pure logic with no database access in the source (`app/src/Service`). It is the part of the app that
ports best, and every piece has unit tests there.

## Formats

A format says how many divisions a tournament has, how many players advance, how the first playoff round
is paired and how the later rounds work. Choosing one when creating a tournament fills in the rest.

| id | Divisions | Players advancing from the divisions (in total) | First round pairing | Bracket |
|---|---|---|---|---|
| `manual` | any | any | none: games are added by hand | none |
| `single_division` | 1 | 4, 8 or 16 | `single` | `reseed` |
| `two_divisions_nhl` | 2 | 4, 8 or 16 | `division` | `fixed` |
| `two_divisions_cross` | 2 | 4, 8 or 16 | `cross` | `reseed` |
| `two_divisions_middle` | 2 | 6 (3 per division), plus 2 from the lower middle group = 8 in the playoffs | `single` | `reseed` |

`qualifying_amount` is the number advancing **per division**, and the total (divisions times that) must be one of
the allowed numbers.

Pairings of the first playoff round, the better seed is home:

- `single`: one group, 1 plays N, 2 plays N-1 and so on.
- `division`: the same inside each division, and the division winners meet in the final (the NHL way).
- `cross`: across divisions: A1 against B4, A2 against B3, B1 against A4, B2 against A3 (the IIHF way).

Brackets for the later rounds:

- `fixed`: the winners of the first round meet as the tree says.
- `reseed`: in every round the best remaining player plays the worst. With the `division` pairing
  both stay inside their division until the final.

Constraints are checked when saving a tournament (`TournamentFormats::problems`, and the test next to it):

- The number of divisions must be the one the format needs.
- The total advancing (divisions times `qualifying_amount`) must be an allowed number of the format.
- A division needs more players than advance from it. A wild card round needs at least one more.
- With a middle phase: no wild card round, and each division needs more players than go to the upper group
  (3 + 1 = 4 here), so that the lower group has players from both divisions and games left to play.
  A division cap follows from the player limit (the others must still reach their minimum).

### Middle groups (`two_divisions_middle`)

After the regular season the best `qualifying_amount` players of each division form the **upper group**.
Everyone in it advances. The rest form the **lower group**, where the best `lower_advance` (2) advance.
Inside a group only the games between players who have not met yet are played, and the games already
played in the division count in the group table. The home and away of the new games are assigned so everyone
gets about half at home (see `HomeAwayBalancer`). The playoffs are drawn from the upper group followed by the
lower group, as one group.

## Regular season schedule

For one division with N players, everybody plays everybody `game_rounds` times (cycles).

**Who is home.** Home games are divided as evenly as possible. With an odd number of games per player
(an even number of players) the **better ranked half** gets the extra home game. Players of similar rank
are grouped in threes (ranks 1-3, 4-6, ...) that play each other in a cycle, so each gets one home and one away
game against opponents of about their own strength. The remaining games are turned around, without changing
anyone's number of home games, until home and away games are as even as can be found against opponents of
similar rank (`HomeAwayFairness`, a score with weight 1/distance).

Why it matters in the source: the home player in the NHL video game plays periods 1 and 3 attacking up, which
is a small but real advantage. This is the video-game-specific part of scheduling, and a general version could
make it optional.

**The order.** Games are laid out in rounds with the circle method, so everybody plays about equally often at
any point. Inside a round the games where both players have had the longest break go first. With six or more
players nobody plays two games in a row.

**Preview and save.** The organizer sees a preview (with a seed for the random choices, so it can be repeated),
and re-rolls it until happy. Saving checks that nothing has changed since the preview and that no schedule
exists yet. Saving is all or nothing. The tournament must be full, and every player needs a division and a team.

## Playoffs (`PlayoffPlanner`)

Rounds: wild card (optional), eighthfinals, quarterfinals, semifinals, then the final and the bronze game, as many
as the number of advancing players needs. The planner takes the division tables and the playoff games that exist
and says what to do next: create the next round, wait, or finished.

- The **wild card** is a fight for the last advancing place of each division: the last-place player against the
  first one outside. The winner takes the place. It is played only when it has a best-of value.
- The better seed has the home advantage in every game.
- A round is created when all the series of the previous round are decided.
- A **series** is best of N (the `*_best_of` field of the round). The planner creates the games of the round
  together (status `open` means all games exist and the last ones are not played yet), and it lists the
  unplayed games of a series that already has a winner ("best of 3 won 2-0 does not need the third game"),
  which the app deletes.
- The wild card is played only when its best-of value is set. Disqualified players get walkovers, see
  [rules.md](rules.md#disqualification).

## The team pick lottery (`LotteryService`)

Before the tournament the players pick their teams in an order. The order is drawn:

- The **winner of the last tournament picks first** without a draw (if playing).
- The next picks are drawn. The number of drawn picks depends on the number of players (`Lottery.picks`: 4+
  players: 1, 8+: 2, 12+: 3, 16+: 4, 20+: 5).
- Each remaining player's chance is a **weight by ranking position** (`Lottery.weights`, best first, for
  example 18.5, 13.5, 11.5, ... down to 1). A player who has been drawn is out of the following draws.
- The rest follow in ranking order. Players new to the tournaments (unranked) come last, in the order they
  registered.
- The result is saved (`pick_order`). Redrawing is possible, and the saved order is marked stale if players
  were registered after the draw.

All the numbers are configuration.

## Randomized divisions

For several divisions, the "randomize" action shuffles the entries and deals them to the divisions in turn.
