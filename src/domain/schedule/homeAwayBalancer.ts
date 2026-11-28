/**
 * Decides who is the home player in a given set of games between players, which can be any set of pairs, not a full
 * round robin (for example the games still missing from a group where some of the players have already met).
 *
 * Only the given games are looked at: nothing that was played before has an effect. Every player gets half of their
 * games at home. With an odd number of games the player has one home game more or less, and the extra home game goes
 * to the better ranked half of the players with an odd number of games. If that cannot be done with the given games,
 * everybody still gets a split of at most one game apart.
 *
 * @param pairs The games, the first player of each pair the one who is home if it is possible
 * @param ranking The players, the best ranked first. Players that are not listed are the worst ranked.
 * @returns The games in the order they were given
 */
export function balanceHomeAway<T>(
  pairs: ReadonlyArray<readonly [T, T]>,
  ranking: readonly T[] = [],
): Array<{ home: T; away: T }> {
  const home: T[] = [];
  const edges = new Map<T, number[]>();

  pairs.forEach(([first, second], index) => {
    if (first === second) {
      throw new RangeError("A player cannot play against themselves");
    }
    home[index] = first;
    edges.set(first, [...(edges.get(first) ?? []), index]);
    edges.set(second, [...(edges.get(second) ?? []), index]);
  });

  const count = new Map<T, number>([...edges.keys()].map((player) => [player, 0]));
  for (const player of home) {
    count.set(player, count.get(player)! + 1);
  }
  const countOf = (player: T) => count.get(player)!;
  const gamesOf = (player: T) => edges.get(player)!.length;

  // First every player within one game of an even split, then the extra home games to the best
  move(
    pairs, home, count, edges,
    (player) => 2 * countOf(player) - gamesOf(player) >= 2,
    (player) => 2 * countOf(player) - gamesOf(player) <= -1,
  );

  const target = targets(edges, ranking);
  move(
    pairs, home, count, edges,
    (player) => countOf(player) > target.get(player)!,
    (player) => countOf(player) < target.get(player)!,
  );

  return pairs.map(([first, second], index) => ({
    home: home[index],
    away: home[index] === first ? second : first,
  }));
}

/**
 * The home games the players should have: half of their games, and for those with an odd number of games the extra
 * one for the better ranked half of them.
 */
function targets<T>(edges: ReadonlyMap<T, number[]>, ranking: readonly T[]): Map<T, number> {
  const order = new Map(ranking.map((player, index) => [player, index]));
  const odd: T[] = [];
  const target = new Map<T, number>();

  for (const [player, games] of edges) {
    target.set(player, Math.floor(games.length / 2));
    if (games.length % 2 === 1) {
      odd.push(player);
    }
  }

  // Players that are not in the ranking are the worst. The sort is stable, so the given order decides then.
  odd.sort((a, b) => (order.get(a) ?? Infinity) - (order.get(b) ?? Infinity) || 0);
  for (const player of odd.slice(0, Math.floor(odd.length / 2))) {
    target.set(player, target.get(player)! + 1);
  }

  return target;
}

/**
 * Hands home games over along chains of games, from players that are over to players that are under: a player hands a
 * home game over to an opponent, who hands one over to the next if they are not under themselves, and so on. Only the
 * two ends change their number of home games.
 */
function move<T>(
  pairs: ReadonlyArray<readonly [T, T]>,
  home: T[],
  count: Map<T, number>,
  edges: ReadonlyMap<T, number[]>,
  over: (player: T) => boolean,
  under: (player: T) => boolean,
): void {
  let moved: boolean;
  do {
    moved = false;

    for (const source of edges.keys()) {
      while (over(source)) {
        const path = findPath(pairs, home, edges, source, under);
        if (path === null) {
          break;
        }

        let end = source;
        for (const index of path) {
          end = pairs[index][0] === end ? pairs[index][1] : pairs[index][0];
          home[index] = end;
        }
        count.set(source, count.get(source)! - 1);
        count.set(end, count.get(end)! + 1);
        moved = true;
      }
    }
  } while (moved);
}

/** The shortest chain of games, each one home for the player it starts from, from the source to a player that is under. */
function findPath<T>(
  pairs: ReadonlyArray<readonly [T, T]>,
  home: readonly T[],
  edges: ReadonlyMap<T, number[]>,
  source: T,
  under: (player: T) => boolean,
): number[] | null {
  const via = new Map<T, [T, number] | null>([[source, null]]);
  const queue: T[] = [source];

  for (let q = 0; q < queue.length; q++) {
    const from = queue[q];
    for (const index of edges.get(from)!) {
      if (home[index] !== from) {
        continue;
      }

      const to = pairs[index][0] === from ? pairs[index][1] : pairs[index][0];
      if (via.has(to)) {
        continue;
      }

      via.set(to, [from, index]);
      if (under(to)) {
        const path: number[] = [];
        for (let node: T = to; via.get(node) !== null; node = via.get(node)![0]) {
          path.unshift(via.get(node)![1]);
        }

        return path;
      }
      queue.push(to);
    }
  }

  return null;
}
