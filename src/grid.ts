export interface Square { readonly x: number, readonly y: number }
export type Direction = 'across' | 'down';
export interface Letter { readonly id: number, readonly letter: string }

const key = ({ x, y }: Square): string => `${x},${y}`;

export const step = ({ x, y }: Square, direction: Direction, by = 1): Square =>
  direction === 'across' ? { x: x + by, y } : { x, y: y + by };

/** A player's letters and where they are. It has no edges. A letter that isn't on it is loose. */
export class Grid {
  letters: readonly Letter[];
  private readonly squares = new Map<number, Square>();
  private readonly ids = new Map<string, number>();

  constructor (letters: readonly Letter[]) {
    this.letters = [...letters]; // the table adds to its own
  }

  add (letters: readonly Letter[]): void {
    this.letters = [...this.letters, ...letters];
  }

  remove (id: number): void {
    this.lift(id);
    this.letters = this.letters.filter((letter) => letter.id !== id);
  }

  /** Where a letter is, unless it's loose */
  where (id: number): Square | undefined {
    return this.squares.get(id);
  }

  at (square: Square): number | undefined {
    return this.ids.get(key(square));
  }

  get placed (): Square[] {
    return [...this.squares.values()];
  }

  /**
   * Puts the first letter on a square, and the others where they were beside it. One letter can go on another: they swap,
   * or the other comes loose if this one was. Several have to fit, or nothing moves.
   */
  move (ids: readonly number[], to: Square): boolean {
    if (ids.length === 1) {
      const [id] = ids;
      const from = this.squares.get(id);
      const other = this.at(to);
      this.lift(id);
      if (other !== undefined && other !== id) {
        this.lift(other);
        if (from !== undefined) {
          this.put(other, from);
        }
      }
      this.put(id, to);
      return true;
    }
    const targets = this.targets(ids, to);
    if (!this.fits(ids, to)) {
      return false;
    }
    ids.forEach((id) => { this.lift(id); });
    ids.forEach((id, i) => { this.put(id, targets[i]); });
    return true;
  }

  /** Where each letter would go if they were moved */
  targets (ids: readonly number[], to: Square): Square[] {
    const from = this.squares.get(ids[0]) ?? to;
    return ids.map((id) => {
      const { x, y } = this.squares.get(id) ?? from;
      return { x: x - from.x + to.x, y: y - from.y + to.y };
    });
  }

  fits (ids: readonly number[], to: Square): boolean {
    return ids.length === 1 || this.targets(ids, to).every((square) => {
      const other = this.at(square);
      return other === undefined || ids.includes(other);
    });
  }

  /** Takes a letter off the grid */
  lift (id: number): void {
    const square = this.squares.get(id);
    if (square !== undefined) {
      this.squares.delete(id);
      this.ids.delete(key(square));
    }
  }

  /** The letters in a row through this one, from the first. One alone isn't a run, so it has none. */
  run (id: number, direction: Direction): number[] {
    const middle = this.squares.get(id);
    if (middle === undefined) {
      return [];
    }
    let start = middle;
    while (this.at(step(start, direction, -1)) !== undefined) {
      start = step(start, direction, -1);
    }
    const run: number[] = [];
    for (let square = start, next = this.at(square); next !== undefined; next = this.at(square)) {
      run.push(next);
      square = step(square, direction);
    }
    return run.length > 1 ? run : [];
  }

  /** Every run, across and down */
  get runs (): number[][] {
    return (['across', 'down'] as const).flatMap((direction) => [...this.squares]
      .filter(([, square]) => this.at(step(square, direction, -1)) === undefined)
      .map(([id]) => this.run(id, direction))
      .filter((run) => run.length > 0));
  }

  spell (run: readonly number[]): string {
    return run.map((id) => this.letters.find((letter) => letter.id === id)?.letter ?? '').join('');
  }

  private put (id: number, square: Square): void {
    this.squares.set(id, square);
    this.ids.set(key(square), id);
  }
}

/** What's wrong with a grid that has every letter in it */
export interface Faults { readonly joined: boolean, /** runs that aren't words */ readonly wrong: number[][] }

export function check (grid: Grid, isWord: (word: string) => boolean): Faults {
  return { joined: joined(grid.placed), wrong: grid.runs.filter((run) => !isWord(grid.spell(run))) };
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
