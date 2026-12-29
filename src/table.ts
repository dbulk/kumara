import type { Letter, Square } from './grid.ts';
import { mixes, type Length } from './mix.ts';
import { seeded, shuffle } from './random.ts';
import type { English } from './words.ts';

/** Fixed when a game starts */
export interface Options { readonly english: English, readonly length: Length }

/** A letter's id and square. They're short, as they are sent to the room. */
export type Placed = readonly [id: number, x: number, y: number];

/** What a player tells the table */
export type Move =
  | { readonly type: 'dig', readonly grid: readonly Placed[] }
  | { readonly type: 'replant', readonly id: number }
  /** How their grid looks, after anyone digs */
  | { readonly type: 'shape', readonly squares: ReadonlyArray<readonly [x: number, y: number]>, readonly left: number }
  /** The grid of someone who didn't win, once it's over */
  | { readonly type: 'show', readonly grid: readonly Placed[] };

/** A grid that everyone may see, at the end */
export interface Shown { readonly grid: ReadonlyArray<readonly [letter: string, x: number, y: number]>, readonly loose: string }

/** What the table tells a player. The bag is only ever how many letters are in it. */
export type News =
  | { readonly type: 'start', readonly player: number, readonly players: number, readonly options: Options, readonly letters: readonly Letter[], readonly bag: number }
  /** Someone dug, so each player drew one */
  | { readonly type: 'dug', readonly by: number, readonly letters: readonly Letter[], readonly bag: number }
  /** Someone put a letter back. Only they are told which, and what they drew. */
  | { readonly type: 'replanted', readonly by: number, readonly lost?: number, readonly letters: readonly Letter[], readonly bag: number }
  | { readonly type: 'shape', readonly player: number, readonly squares: ReadonlyArray<readonly [x: number, y: number]>, readonly left: number }
  | { readonly type: 'over', readonly winner: number, readonly seconds: number, readonly shown: Shown }
  | { readonly type: 'shown', readonly player: number, readonly shown: Shown };

export interface Delivery { readonly to: number, readonly news: News }

/** All there is to a table, for saving as JSON */
export interface TableState {
  readonly options: Options;
  readonly started: number; // ms
  /** Changes each time it's used */
  seed: number;
  bag: string[];
  hands: Letter[][];
  /** The id of the next letter drawn */
  next: number;
  winner: number | null;
}

const REPLANT = 3; // letters drawn for the one put back

/**
 * The rules. It knows whose letters are whose, and trusts players on whether their words are words. A move that can't be
 * made is ignored, as it may only be late: two can dig at once, and the first to arrive counts.
 */
export class Table {
  readonly state: TableState;

  constructor (state: TableState) {
    this.state = state;
  }

  static start (options: Options, players: number, seed: number, now: number): Table {
    const { letters, hand } = mixes[options.length];
    const table = new Table({
      options, started: now, seed, bag: shuffle([...letters], seeded(seed)), hands: Array.from({ length: players }, () => []), next: 0, winner: null
    });
    table.random(); // moves on from the seed that shuffled it
    table.state.hands.forEach((_, player) => { table.draw(player, hand); });
    return table;
  }

  get players (): number {
    return this.state.hands.length;
  }

  /** What to tell everyone as it starts */
  opening (): Delivery[] {
    const { options, hands, bag } = this.state;
    return hands.map((letters, player) =>
      ({ to: player, news: { type: 'start', player, players: this.players, options, letters: [...letters], bag: bag.length } }));
  }

  /** Makes a move, and returns what to tell each player */
  move (player: number, move: Move, now: number): Delivery[] {
    const { state } = this;
    if (state.winner !== null) {
      return move.type === 'show' && player !== state.winner && this.holds(player, move.grid)
        ? this.tell(() => ({ type: 'shown', player, shown: this.shown(player, move.grid) }))
        : [];
    }
    switch (move.type) {
      case 'dig': return this.dig(player, move.grid, now);
      case 'replant': return this.replant(player, move.id);
      case 'shape': {
        const { squares, left } = move;
        return squares.length + left === state.hands[player].length
          ? this.tell(() => ({ type: 'shape', player, squares, left })).filter(({ to }) => to !== player)
          : [];
      }
      default: return [];
    }
  }

  private dig (player: number, grid: readonly Placed[], now: number): Delivery[] {
    const { state } = this;
    if (grid.length !== state.hands[player].length || !this.holds(player, grid) || !joined(grid.map(([, x, y]) => ({ x, y })))) {
      return [];
    }
    if (state.bag.length < this.players) {
      state.winner = player;
      return this.tell(() => ({ type: 'over', winner: player, seconds: (now - state.started) / 1000, shown: this.shown(player, grid) }));
    }
    const drawn = state.hands.map((_, to) => this.draw(to, 1));
    return this.tell((to) => ({ type: 'dug', by: player, letters: drawn[to], bag: state.bag.length }));
  }

  private replant (player: number, id: number): Delivery[] {
    const { state } = this;
    const letter = state.hands[player].find((held) => held.id === id);
    if (letter === undefined || state.bag.length < REPLANT) {
      return [];
    }
    state.hands[player] = state.hands[player].filter((held) => held !== letter);
    const letters = this.draw(player, REPLANT); // before it goes back, so it can't be one of them
    state.bag.splice(Math.floor(this.random() * (state.bag.length + 1)), 0, letter.letter);
    return this.tell((to) => ({ type: 'replanted', by: player, bag: state.bag.length, ...to === player ? { lost: id, letters } : { letters: [] } }));
  }

  private draw (player: number, count: number): Letter[] {
    const letters = this.state.bag.splice(-count).map((letter) => ({ id: this.state.next++, letter }));
    this.state.hands[player].push(...letters);
    return letters;
  }

  private random (): number {
    const random = seeded(this.state.seed);
    const value = random();
    this.state.seed = Math.floor(random() * 2 ** 32);
    return value;
  }

  private tell (news: (to: number) => News): Delivery[] {
    return this.state.hands.map((_, to) => ({ to, news: news(to) }));
  }

  /** Whether each of these is the player's, once, on a square of its own */
  private holds (player: number, grid: readonly Placed[]): boolean {
    const hand = new Set(this.state.hands[player].map(({ id }) => id));
    return grid.every(([id, x, y]) => hand.delete(id) && Number.isSafeInteger(x) && Number.isSafeInteger(y)) &&
      new Set(grid.map(([, x, y]) => `${x},${y}`)).size === grid.length;
  }

  private shown (player: number, grid: readonly Placed[]): Shown {
    const letters = new Map(this.state.hands[player].map(({ id, letter }) => [id, letter]));
    const placed = grid.map(([id, x, y]) => {
      const letter = letters.get(id) ?? '';
      letters.delete(id);
      return [letter, x, y] as const;
    });
    return { grid: placed, loose: [...letters.values()].join('') };
  }
}

/** Whether every square can be reached from every other */
export function joined (squares: readonly Square[]): boolean {
  const left = new Map(squares.map((square) => [`${square.x},${square.y}`, square]));
  const found = squares.slice(0, 1);
  found.forEach(({ x, y }) => { left.delete(`${x},${y}`); });
  for (let square = found.pop(); square !== undefined; square = found.pop()) {
    for (const [x, y] of [[square.x + 1, square.y], [square.x - 1, square.y], [square.x, square.y + 1], [square.x, square.y - 1]]) {
      const next = left.get(`${x},${y}`);
      if (next !== undefined) {
        left.delete(`${x},${y}`);
        found.push(next);
      }
    }
  }
  return left.size === 0;
}
