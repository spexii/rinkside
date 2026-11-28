import type { HomeAwayAssignment } from "./homeAwayAssignment";

/**
 * How evenly the players' home and away games are divided between opponents of a similar rank. A game against a close
 * opponent is decided more by the home advantage than a game against a much better or worse one, so it is the close
 * opponents that should be split evenly into home and away games.
 *
 * For a player the opponents are taken in rank distance order: the ones at the distance of one rank (at most two, one
 * on each side), then those within two ranks, and so on. After each step the difference between the home and away
 * games so far is counted, and the differences are added up with the weight 1/distance. Zero is a perfect split at
 * every distance, which can't always be reached as an odd number of games can't be divided evenly. Lower is better.
 *
 * @param player The rank of the player, 0 is the best
 */
export function playerFairness(assignment: HomeAwayAssignment, player: number): number {
  const { size } = assignment;
  let home = 0;
  let away = 0;
  let score = 0;

  for (let distance = 1; distance < size; distance++) {
    for (const opponent of [player - distance, player + distance]) {
      if (opponent >= 0 && opponent < size) {
        if (assignment.isHome(player, opponent)) {
          home += 1;
        } else {
          away += 1;
        }
      }
    }
    score += Math.abs(home - away) / distance;
  }

  return score;
}

/** The scores of all the players added up. */
export function totalFairness(assignment: HomeAwayAssignment): number {
  let total = 0;
  for (let player = 0; player < assignment.size; player++) {
    total += playerFairness(assignment, player);
  }

  return total;
}
