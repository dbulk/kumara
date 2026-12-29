import type { Letter } from './grid.ts';
import { seeded, type Random } from './random.ts';
import { difficulty, keySquare, Solver, squareKey, Tree, type Layout } from './solver.ts';
import type { Move, News, Placed } from './table.ts';

export type Level = 'easy' | 'medium' | 'hard';

interface Skill {
  /** Which words it knows, from 1 to 3 */
  readonly words: number;
  /** Seconds to see where a new letter goes */
  readonly think: number;
  /** Seconds for each letter it moves */
  readonly place: number;
  /** How often it takes words apart to try again before it's stuck */
  readonly tries: number;
}

export const skills: Readonly<Record<Level, Skill>> = {
  easy: { words: 1, think: 10, place: 2.6, tries: 6 },
  medium: { words: 2, think: 6, place: 1.8, tries: 16 },
  hard: { words: 3, think: 2.8, place: 1, tries: 50 }
};

/** What it does next, and when, in ms of play. With no move it's stuck, and wants to be asked again. */
export interface Plan { readonly at: number, readonly move: Move | null }

/** Enough to carry on from, as JSON */
export interface BotState {
  readonly level: Level;
  readonly seed: number;
  readonly hand: readonly Letter[];
  /** Where it has its letters, or will by the time of its plan */
  readonly grid: readonly Placed[];
  readonly bag: number;
  readonly plan: Plan | null;
  /** When it began on that plan, and the letters it's still to place for it, in order */
  readonly began: number;
  readonly moving: readonly number[];
}

const REPLANT_NEEDS = 3;

/** A simulated player. It hears only what any player does, and says what it would do next. */
export class Bot {
  state: BotState;
  private readonly tree: Tree;

  constructor (state: BotState, known: readonly string[]) {
    this.state = state;
    this.tree = new Tree(known);
  }

  static fresh (level: Level, seed: number): BotState {
    return { level, seed, hand: [], grid: [], bag: 0, plan: null, began: 0, moving: [] };
  }

  hear (news: News, now: number): void {
    const { state } = this;
    if (news.type === 'start') {
      this.state = { ...state, hand: news.letters, grid: [], bag: news.bag };
    } else if (news.type === 'dug' || (news.type === 'replanted' && news.letters.length > 0)) {
      const lost = news.type === 'replanted' ? news.lost : undefined;
      this.state = {
        ...state,
        hand: [...state.hand.filter(({ id }) => id !== lost), ...news.letters],
        grid: state.grid.filter(([id]) => id !== lost),
        bag: news.bag
      };
    } else if (news.type === 'replanted') {
      this.state = { ...state, bag: news.bag };
      return;
    } else {
      return;
    }
    this.think(now);
  }

  /** The letters it has placed by now, as it doesn't put them all down at once */
  placed (now: number): readonly Placed[] {
    const waiting = new Set(this.waiting(now));
    return this.state.grid.filter(([id]) => !waiting.has(id));
  }

  private waiting (now: number): readonly number[] {
    const { plan, began, moving } = this.state;
    const done = plan === null || now >= plan.at ? 1 : (now - began) / (plan.at - began);
    return moving.slice(Math.floor(moving.length * done));
  }

  /** Finds places for its letters, and plans to dig when it would have got them there. One that has just sat down keeps the plan it had. */
  think (now: number, sitting = false): void {
    if (this.state.hand.length === 0 || (sitting && this.state.plan !== null)) {
      return;
    }
    const { hand, grid, level, bag, seed, plan } = this.state;
    const random = seeded(seed);
    const { think, place, tries } = skills[level];
    const letters = new Map(hand.map(({ id, letter }) => [id, letter]));
    const layout: Layout = new Map(grid.map(([id, x, y]) => [squareKey(x, y), letters.get(id) ?? '']));
    const placed = new Set(grid.map(([id]) => id));
    const loose = hand.filter(({ id }) => !placed.has(id)).map(({ letter }) => letter);
    const solution = new Solver(this.tree, random).solve(layout, loose, tries);
    const next = assign(hand, grid, solution.layout);

    const before = new Map(grid.map(([id, x, y]) => [id, squareKey(x, y)]));
    const moved = next.filter(([id, x, y]) => before.get(id) !== squareKey(x, y)).map(([id]) => id);
    const waiting = this.waiting(now).filter((id) => !moved.includes(id) && next.some(([other]) => other === id));
    const stuck = solution.left.length > 0;
    const seconds = (think * (stuck ? 1.5 : 1) + place * moved.length) * spread(random);
    // If it was still busy with the last letters, it sees to these after them
    const at = Math.max(now, plan?.at ?? 0) + seconds * 1000;

    let move: Move | null = { type: 'dig', grid: next };
    if (stuck) {
      const there = new Set(next.map(([id]) => id));
      const [worst] = hand.filter(({ id }) => !there.has(id)).sort((a, b) => difficulty(b.letter) - difficulty(a.letter));
      move = bag >= REPLANT_NEEDS ? { type: 'replant', id: worst.id } : null;
    }
    this.state = { ...this.state, grid: next, plan: { at, move }, began: now, moving: [...waiting, ...moved], seed: Math.floor(random() * 2 ** 32) };
  }
}

/** Gives each square one of the player's letters, leaving the ones that are there already */
function assign (hand: readonly Letter[], grid: readonly Placed[], layout: Layout): Placed[] {
  const letters = new Map(hand.map(({ id, letter }) => [id, letter]));
  const open = new Map(layout);
  const placed: Placed[] = [];
  for (const [id, x, y] of grid) {
    const square = squareKey(x, y);
    if (open.get(square) === letters.get(id)) {
      placed.push([id, x, y]);
      open.delete(square);
      letters.delete(id);
    }
  }
  for (const [square, letter] of open) {
    const found = [...letters].find(([, other]) => other === letter);
    if (found !== undefined) {
      letters.delete(found[0]);
      placed.push([found[0], ...keySquare(square)]);
    }
  }
  return placed;
}

/** Mostly near 1, now and then twice that or half. People aren't steady either. */
function spread (random: Random): number {
  const normal = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  return Math.exp(0.35 * Math.min(Math.max(normal, -2), 2));
}
