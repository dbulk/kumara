import { joined, type Letter } from './grid.ts';
import { bagFor, mixes, type Length } from './mix.ts';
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
  /** The grid of anyone it hasn't shown yet, once it's over */
  | { readonly type: 'show', readonly grid: readonly Placed[] };

/** A grid that everyone may see, at the end */
export interface Shown { readonly grid: ReadonlyArray<readonly [letter: string, x: number, y: number]>, readonly loose: string }

/** What the table tells a player. The bag is only ever how many letters are in it, and players are the numbers of those playing. */
export type News =
  | { readonly type: 'start', readonly player: number, readonly players: readonly number[], readonly options: Options, readonly letters: readonly Letter[], readonly bag: number }
  /** Someone dug, so each player drew one */
  | { readonly type: 'dug', readonly by: number, readonly letters: readonly Letter[], readonly bag: number }
  /** Someone put a letter back. Only they are told which, and what they drew. */
  | { readonly type: 'replanted', readonly by: number, readonly lost?: number, readonly letters: readonly Letter[], readonly bag: number }
  /** Someone's gone for good, and the rest play on. Their letters went back in the bag. */
  | { readonly type: 'left', readonly player: number, readonly players: readonly number[], readonly bag: number }
  | { readonly type: 'shape', readonly player: number, readonly squares: ReadonlyArray<readonly [x: number, y: number]>, readonly left: number }
  | { readonly type: 'over', readonly winner: number, readonly seconds: number, /** the winner's, unless they won because someone left */ readonly shown: Shown | null }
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
  /** Those with a hand who aren't playing: they left, or weren't there when it started */
  out?: number[];
  /** The id of the next letter drawn */
  next: number;
  winner: number | null;
  /** Whether they won because someone left */
  left?: boolean;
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

  /** Deals to this many, but for the numbers that are out, so that players can keep the numbers they have in a room */
  static start (options: Options, players: number, seed: number, now: number, out: readonly number[] = []): Table {
    const bag = shuffle(bagFor(options.length, players - out.length), seeded(seed));
    const table = new Table({ options, started: now, seed, bag, hands: Array.from({ length: players }, () => []), out: [...out], next: 0, winner: null });
    table.random(); // moves on from the seed that shuffled it
    table.players.forEach((player) => { table.draw(player, mixes[options.length].hand); });
    return table;
  }

  /** The numbers of those playing */
  get players (): number[] {
    const { hands, out = [] } = this.state;
    return [...hands.keys()].filter((player) => !out.includes(player));
  }

  /** What to tell everyone as it starts */
  opening (): Delivery[] {
    const { options, hands, bag } = this.state;
    return this.tell((player) => ({ type: 'start', player, players: this.players, options, letters: [...hands[player]], bag: bag.length }));
  }

  /** Makes a move, and returns what to tell each player */
  move (player: number, move: Move, now: number): Delivery[] {
    const { state } = this;
    if (!this.players.includes(player)) {
      return [];
    }
    if (state.winner !== null) {
      return move.type === 'show' && (player !== state.winner || state.left === true) && this.holds(player, move.grid)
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

  /** Someone's gone for good. Their letters go back in the bag and the rest play on, but if there's only one, they win. */
  resign (player: number, now: number): Delivery[] {
    const { state } = this;
    if (state.winner !== null || !this.players.includes(player)) {
      return [];
    }
    const [winner, ...more] = this.players.filter((other) => other !== player);
    if (more.length > 0) {
      state.out = [...state.out ?? [], player];
      state.bag = shuffle([...state.bag, ...state.hands[player].map(({ letter }) => letter)], seeded(state.seed));
      this.random(); // moves on from the seed that shuffled it
      state.hands[player] = [];
      return this.tell(() => ({ type: 'left', player, players: this.players, bag: state.bag.length }));
    }
    state.winner = winner;
    state.left = true;
    return this.tell(() => ({ type: 'over', winner, seconds: (now - state.started) / 1000, shown: null }));
  }

  private dig (player: number, grid: readonly Placed[], now: number): Delivery[] {
    const { state } = this;
    if (grid.length !== state.hands[player].length || !this.holds(player, grid) || !joined(grid.map(([, x, y]) => ({ x, y })))) {
      return [];
    }
    if (state.bag.length < this.players.length) {
      state.winner = player;
      return this.tell(() => ({ type: 'over', winner: player, seconds: (now - state.started) / 1000, shown: this.shown(player, grid) }));
    }
    const drawn = new Map(this.players.map((to) => [to, this.draw(to, 1)]));
    return this.tell((to) => ({ type: 'dug', by: player, letters: drawn.get(to) ?? [], bag: state.bag.length }));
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
    return this.players.map((to) => ({ to, news: news(to) }));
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
