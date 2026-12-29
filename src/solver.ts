import { shuffle, type Random } from './random.ts';

/** Letters by square, with squares as one number so that lines can be walked quickly */
export type Layout = Map<number, string>;

const WIDTH = 4096;
const MIDDLE = WIDTH / 2;
export const squareKey = (x: number, y: number): number => (y + MIDDLE) * WIDTH + x + MIDDLE;
export const keySquare = (key: number): [x: number, y: number] => [key % WIDTH - MIDDLE, Math.floor(key / WIDTH) - MIDDLE];

const ACROSS = 1;
const DOWN = WIDTH;
const LONGEST = 9; // letters in the words it plays
const A = 65;

/** Words as a tree of their letters */
export class Tree {
  private readonly next: Int32Array;
  private readonly ends: Uint8Array;

  constructor (words: readonly string[]) {
    const short = words.filter((word) => word.length <= LONGEST);
    const most = short.reduce((sum, word) => sum + word.length, 1);
    const next = new Int32Array(most * 26);
    const ends = new Uint8Array(most);
    let size = 1;
    for (const word of short) {
      let node = 0;
      for (let i = 0; i < word.length; i++) {
        const branch = node * 26 + (word.charCodeAt(i) & 31) - 1;
        node = next[branch] ||= size++;
      }
      ends[node] = 1;
    }
    this.next = next.slice(0, size * 26);
    this.ends = ends.slice(0, size);
  }

  /** The node after a letter, or 0 if no word goes on that way */
  step (node: number, letter: string): number {
    return this.next[node * 26 + letter.charCodeAt(0) - A];
  }

  isEnd (node: number): boolean {
    return this.ends[node] === 1;
  }

  has (word: string): boolean {
    let node = 0;
    for (const letter of word) {
      node = this.step(node, letter);
      if (node === 0) {
        return false;
      }
    }
    return this.isEnd(node);
  }
}

/** Letters to put on empty squares, which make a word with what's there */
type Play = ReadonlyArray<readonly [square: number, letter: string]>;

// The hardest letters are placed first, while there's a choice of places
const worth: Partial<Record<string, number>> = { Q: 9, Z: 7, J: 7, X: 7, V: 5, K: 4, W: 4, F: 3.5, Y: 3, B: 3, H: 3, C: 3, G: 3, P: 3, M: 3, U: 2.5, D: 2.2, I: 2, O: 2 };
export const difficulty = (letter: string): number => worth[letter] ?? 1.6;

export interface Solution { readonly layout: Layout, /** letters it found no place for */ readonly left: readonly string[] }

/**
 * Finds places for loose letters. It adds to the layout it's given if it can. If not it takes some words apart and tries
 * again, then starts over. It counts its steps instead of its time, so it does the same on any device.
 */
export class Solver {
  private readonly words: Tree;
  private readonly random: Random;

  constructor (words: Tree, random: Random) {
    this.words = words;
    this.random = random;
  }

  solve (layout: Layout, loose: readonly string[], tries = 60): Solution {
    let best = this.fill(layout, loose);
    for (let i = 0; i < tries && best.left.length > 0; i++) {
      // A little is taken apart at first, and all of it now and then towards the end
      const words = layout.size === 0 || (i > tries / 2 && i % 4 === 0) ? Infinity : 1 + Math.floor(i / 8);
      const { kept, taken } = this.takeApart(layout, words);
      const next = this.fill(kept, [...loose, ...taken]);
      if (next.left.length < best.left.length) {
        best = next;
      }
    }
    return best;
  }

  /** Adds words until nothing's left, or nothing fits */
  private fill (start: Layout, loose: readonly string[]): Solution {
    const layout = new Map(start);
    let left = [...loose];
    while (left.length > 0) {
      const play = this.choose(layout, left);
      if (play === undefined) {
        break;
      }
      for (const [square, letter] of play) {
        layout.set(square, letter);
        left.splice(left.indexOf(letter), 1);
      }
      left = [...left];
    }
    return { layout, left };
  }

  private choose (layout: Layout, loose: readonly string[]): Play | undefined {
    let best: Play | undefined;
    let most = -Infinity;
    const rarest = Math.max(...loose.map(difficulty));
    for (const play of this.plays(layout, loose)) {
      let score = this.random() * 3;
      for (const [, letter] of play) {
        const value = difficulty(letter);
        score += value + (value === rarest ? 2 : 0);
      }
      if (play.length === loose.length) {
        score += 100; // that's all of them
      }
      if (score > most) {
        most = score;
        best = play;
      }
    }
    return best;
  }

  /** Words that could go on the layout. With many letters it only looks in some places, as there are plenty. */
  private plays (layout: Layout, loose: readonly string[]): Play[] {
    const found: Play[] = [];
    if (layout.size === 0) {
      this.walk(layout, squareKey(0, 0), ACROSS, loose, found, true);
      return found;
    }
    const lines: Array<[square: number, direction: number]> = [];
    const few = loose.length <= 4;
    for (const square of layout.keys()) {
      lines.push([square, ACROSS], [square, DOWN]);
      if (few) { // beside other words too, not only through them
        for (const direction of [ACROSS, DOWN]) {
          const across = direction === ACROSS ? DOWN : ACROSS;
          lines.push([square + across, direction], [square - across, direction]);
        }
      }
    }
    const starts = new Set<number>(); // doubled, plus one if it goes down
    for (const [square, direction] of few ? lines : shuffle(lines, this.random).slice(0, 14)) {
      let start = square;
      for (let empty = 0; empty <= Math.min(loose.length, LONGEST - 1); start -= direction) {
        if (!layout.has(start)) {
          empty++;
        }
        if (!layout.has(start - direction)) {
          starts.add(start * 2 + (direction === DOWN ? 1 : 0));
        }
      }
    }
    for (const start of starts) {
      this.walk(layout, Math.floor(start / 2), start % 2 === 1 ? DOWN : ACROSS, loose, found, false);
    }
    return found;
  }

  /** Every word from one square, using at least one loose letter and touching what's there */
  private walk (layout: Layout, start: number, direction: number, loose: readonly string[], found: Play[], alone: boolean): void {
    const counts = new Map<string, number>();
    loose.forEach((letter) => { counts.set(letter, (counts.get(letter) ?? 0) + 1); });
    const play: Array<[number, string]> = [];
    const side = direction === ACROSS ? DOWN : ACROSS;
    const visit = (square: number, node: number, length: number, touching: boolean): void => {
      const there = layout.get(square);
      if (there !== undefined) {
        const next = this.words.step(node, there);
        if (next !== 0) {
          visit(square + direction, next, length + 1, true);
        }
        return;
      }
      if (length > 1 && play.length > 0 && touching && this.words.isEnd(node)) {
        found.push([...play]);
      }
      if (length >= LONGEST) {
        return;
      }
      const crossing = layout.has(square - side) || layout.has(square + side);
      for (const [letter, count] of counts) {
        const next = count === 0 ? 0 : this.words.step(node, letter);
        if (next !== 0 && (!crossing || this.words.has(this.crossed(layout, square, letter, side)))) {
          counts.set(letter, count - 1);
          play.push([square, letter]);
          visit(square + direction, next, length + 1, touching || crossing);
          play.pop();
          counts.set(letter, count);
        }
      }
    };
    visit(start, 0, 0, alone);
  }

  /** What a letter would make the other way */
  private crossed (layout: Layout, square: number, letter: string, side: number): string {
    let word = letter;
    for (let i = square - side, next = layout.get(i); next !== undefined; i -= side, next = layout.get(i)) {
      word = next + word;
    }
    for (let i = square + side, next = layout.get(i); next !== undefined; i += side, next = layout.get(i)) {
      word += next;
    }
    return word;
  }

  /** Takes away some words, but for letters that others share, and then whatever isn't joined to the largest part */
  private takeApart (layout: Layout, words: number): { kept: Layout, taken: string[] } {
    if (words === Infinity) {
      return { kept: new Map(), taken: [...layout.values()] };
    }
    const kept = new Map(layout);
    for (let i = 0; i < words && kept.size > 0; i++) {
      const squares = [...kept.keys()];
      const square = squares[Math.floor(this.random() * squares.length)];
      const direction = kept.has(square + ACROSS) || kept.has(square - ACROSS) ? ACROSS : DOWN;
      const side = direction === ACROSS ? DOWN : ACROSS;
      runThrough(kept, square, direction)
        .filter((next) => !kept.has(next - side) && !kept.has(next + side))
        .forEach((next) => { kept.delete(next); });
    }
    this.clean(kept);
    const largest = parts(kept).reduce((a, b) => b.length > a.length ? b : a, []);
    const joined = new Set(largest.length > 1 ? largest : []); // one letter alone isn't a word
    const taken: string[] = [];
    for (const [square, letter] of layout) {
      if (!joined.has(square)) {
        kept.delete(square);
        taken.push(letter);
      }
    }
    return { kept, taken };
  }

  /** Letters shared with words side by side are left as bits of a word. Takes those away until there are only words. */
  private clean (layout: Layout): void {
    const isBad = (run: readonly number[]): boolean => run.length > 1 && !this.words.has(run.map((square) => layout.get(square)).join(''));
    for (let changed = true; changed;) {
      changed = false;
      for (const square of [...layout.keys()]) {
        for (const direction of [ACROSS, DOWN]) {
          const run = layout.has(square) && !layout.has(square - direction) ? runThrough(layout, square, direction) : [];
          if (isBad(run)) {
            run.forEach((bad) => { layout.delete(bad); });
            changed = true;
          }
        }
      }
    }
  }
}

function runThrough (layout: Layout, square: number, direction: number): number[] {
  let first = square;
  while (layout.has(first - direction)) {
    first -= direction;
  }
  const run: number[] = [];
  for (let next = first; layout.has(next); next += direction) {
    run.push(next);
  }
  return run;
}

function parts (layout: Layout): number[][] {
  const left = new Set(layout.keys());
  const found: number[][] = [];
  for (const first of left) {
    left.delete(first);
    const part = [first];
    for (const square of part) { // it grows as this goes
      for (const next of [square + ACROSS, square - ACROSS, square + DOWN, square - DOWN]) {
        if (left.delete(next)) {
          part.push(next);
        }
      }
    }
    found.push(part);
  }
  return found;
}
