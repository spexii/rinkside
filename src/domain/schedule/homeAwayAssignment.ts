import type { Rng } from "../random";
import { playerFairness } from "./homeAwayFairness";

/**
 * Who is the home player in each game of a single round robin.
 *
 * Every player has a quota: how many of their games they play at home. The quotas add up to the number of games, so
 * the assignment is a way of giving every game to one of its two players so that everybody gets exactly their quota.
 * That is always possible for a full round robin. Games can also be pinned down in advance (see `withCycle`), and then
 * it is not guaranteed, which is why the changes that can fail return null or false instead of a broken assignment.
 *
 * Players are numbered 0..size-1, 0 is the best ranked.
 */
export class HomeAwayAssignment {
  /** home[i][j] is true when i is the home player against j */
  private home: boolean[][];
  /** pinned[i][j] is true when the game of i and j may not be turned around */
  private pinned: boolean[][];
  /** Home games of each player at the moment */
  private count: number[] = [];

  /**
   * @param size Number of players
   * @param quota Home games each player must end up with
   */
  constructor(
    readonly size: number,
    private readonly quota: readonly number[],
  ) {
    this.home = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => i < j));
    this.pinned = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
    this.recount();
  }

  /** Whether i is the home player in the game against j. */
  isHome(i: number, j: number): boolean {
    return this.home[i][j];
  }

  /** Whether every player has exactly their quota of home games. */
  isBalanced(): boolean {
    return this.count.every((n, i) => n === this.quota[i]);
  }

  /**
   * Decide every game that is not pinned by chance, so that the schedules differ from each other. The quotas are not
   * met after this, call `repair`.
   */
  randomize(rng: Rng): void {
    for (let i = 0; i < this.size; i++) {
      for (let j = i + 1; j < this.size; j++) {
        if (!this.pinned[i][j]) {
          this.home[i][j] = rng.int(0, 1) === 1;
          this.home[j][i] = !this.home[i][j];
        }
      }
    }
    this.recount();
  }

  /**
   * Turn games around until every player has exactly their quota of home games.
   *
   * A player with too many home games hands one over to an opponent. If that opponent has no room either, they hand
   * one over further, and so on until someone with too few home games is reached. Every game on the way is turned
   * around, and only the two ends change their number of home games. Each round removes one extra home game, so this
   * ends. If a player with too many home games cannot reach anyone with too few over games that are not pinned, the
   * quotas cannot be met.
   *
   * @returns False if the quotas cannot be met with the pinned games
   */
  repair(): boolean {
    for (let source = this.firstWithTooMany(); source !== null; source = this.firstWithTooMany()) {
      const path = this.findPath(source);
      if (path === null) {
        return false;
      }

      for (let k = 0; k < path.length - 1; k++) {
        this.home[path[k]][path[k + 1]] = false;
        this.home[path[k + 1]][path[k]] = true;
      }
      this.count[source] -= 1;
      this.count[path[path.length - 1]] += 1;
    }

    return true;
  }

  /**
   * A copy where the three players play each other in a cycle: a is home against b, b against c and c against a, or
   * the other way round. Every one of the three then has one home and one away game among the three. The cycle that
   * turns fewer games around is tried first.
   *
   * @returns The copy with the quotas met, or null if the cycle can't be fitted in
   */
  withCycle(a: number, b: number, c: number): HomeAwayAssignment | null {
    let cycles = [[a, b, c], [a, c, b]];
    if (this.turnsNeeded(cycles[1]) < this.turnsNeeded(cycles[0])) {
      cycles = cycles.reverse();
    }

    for (const cycle of cycles) {
      const copy = this.clone();
      for (let k = 0; k < 3; k++) {
        const home = cycle[k];
        const away = cycle[(k + 1) % 3];
        copy.home[home][away] = true;
        copy.home[away][home] = false;
        copy.pinned[home][away] = true;
        copy.pinned[away][home] = true;
      }
      copy.recount();

      if (copy.repair()) {
        return copy;
      }
    }

    return null;
  }

  /**
   * Makes the home and away games more even among players of a similar rank, see `homeAwayFairness`, without changing
   * how many home games anybody has.
   *
   * A cycle of players (a is home against b, b against c, ... and the last one against a) turned around gives every
   * one of them the same number of home games as before, but against different opponents. Random cycles of games that
   * are not pinned are turned, and a turn is kept if it does not make the split worse for the players on the cycle.
   * The pinned games stay as they are.
   *
   * @param tries How many cycles are tried
   * @param maxLength The most players on a cycle
   */
  improve(rng: Rng, tries: number, maxLength = 6): void {
    for (let t = 0; t < tries; t++) {
      const cycle = this.randomCycle(rng, maxLength);
      if (cycle === null) {
        continue;
      }

      const before = this.scoreOf(cycle);
      this.turn(cycle);
      if (this.scoreOf(cycle) > before + 1e-9) {
        this.turn(cycle);
      }
    }
  }

  private clone(): HomeAwayAssignment {
    const copy = new HomeAwayAssignment(this.size, this.quota);
    copy.home = this.home.map((row) => [...row]);
    copy.pinned = this.pinned.map((row) => [...row]);
    copy.count = [...this.count];

    return copy;
  }

  /** Follows random home games from a random player until a player is met for the second time. */
  private randomCycle(rng: Rng, maxLength: number): number[] | null {
    const start = rng.int(0, this.size - 1);
    const walk = [start];
    const position = new Map<number, number>([[start, 0]]);

    for (let step = 0; step < maxLength; step++) {
      const from = walk[walk.length - 1];
      const next: number[] = [];
      for (let to = 0; to < this.size; to++) {
        if (to !== from && this.home[from][to] && !this.pinned[from][to]) {
          next.push(to);
        }
      }
      if (next.length === 0) {
        return null;
      }

      const to = next[rng.int(0, next.length - 1)];
      if (position.has(to)) {
        return walk.slice(position.get(to));
      }
      position.set(to, walk.length);
      walk.push(to);
    }

    return null;
  }

  private scoreOf(players: readonly number[]): number {
    return players.reduce((sum, player) => sum + playerFairness(this, player), 0);
  }

  /** Turns every game of a cycle around. */
  private turn(cycle: readonly number[]): void {
    const length = cycle.length;
    for (let k = 0; k < length; k++) {
      const x = cycle[k];
      const y = cycle[(k + 1) % length];
      this.home[x][y] = !this.home[x][y];
      this.home[y][x] = !this.home[y][x];
    }
  }

  private turnsNeeded(cycle: readonly number[]): number {
    let turns = 0;
    for (let k = 0; k < 3; k++) {
      if (!this.home[cycle[k]][cycle[(k + 1) % 3]]) {
        turns += 1;
      }
    }

    return turns;
  }

  private recount(): void {
    for (let i = 0; i < this.size; i++) {
      this.count[i] = 0;
      for (let j = 0; j < this.size; j++) {
        if (i !== j && this.home[i][j]) {
          this.count[i] += 1;
        }
      }
    }
  }

  private firstWithTooMany(): number | null {
    for (let i = 0; i < this.size; i++) {
      if (this.count[i] > this.quota[i]) {
        return i;
      }
    }

    return null;
  }

  /**
   * The shortest chain of home games that starts from a player with too many home games and ends at a player with
   * too few, the games not being pinned.
   */
  private findPath(source: number): number[] | null {
    const previous = new Map<number, number | null>([[source, null]]);
    const queue = [source];

    for (let q = 0; q < queue.length; q++) {
      const from = queue[q];
      for (let to = 0; to < this.size; to++) {
        if (to === from || previous.has(to) || !this.home[from][to] || this.pinned[from][to]) {
          continue;
        }

        previous.set(to, from);
        if (this.count[to] < this.quota[to]) {
          const path: number[] = [];
          for (let node: number | null = to; node !== null; node = previous.get(node) ?? null) {
            path.unshift(node);
          }

          return path;
        }
        queue.push(to);
      }
    }

    return null;
  }
}
