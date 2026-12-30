import type { Delivery, Move, News, Table } from './table.ts';

/** What the screen, or a simulated player, plays through. It can't tell where the table is. */
export interface Seat {
  send: (move: Move) => void;
  onnews: ((news: News) => void) | null;
}

/** Seats at a table in this browser */
export class LocalTable {
  readonly table: Table;
  readonly seats: readonly Seat[];
  private readonly now: () => number;
  private readonly waiting: Delivery[] = [];
  private busy = false;

  constructor (table: Table, now: () => number) {
    this.table = table;
    this.now = now;
    this.seats = Array.from({ length: table.state.hands.length }, (_, player): Seat => ({
      send: (move) => { this.deliver(table.move(player, move, this.now())); },
      onnews: null
    }));
  }

  /** Tells everyone a new game has started. Not for one that's carried on with. */
  open (): void {
    this.deliver(this.table.opening());
  }

  /** In order, even when hearing something makes a player send a move of their own */
  private deliver (news: readonly Delivery[]): void {
    this.waiting.push(...news);
    if (this.busy) {
      return;
    }
    this.busy = true;
    for (let next = this.waiting.shift(); next !== undefined; next = this.waiting.shift()) {
      this.seats[next.to].onnews?.(next.news);
    }
    this.busy = false;
  }
}
