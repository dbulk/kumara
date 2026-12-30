import type { Letter } from './grid.ts';
import { seeded } from './random.ts';
import { Table, type Delivery, type Move, type News, type Options, type Placed, type TableState } from './table.ts';

// A game between friends, for a server to run. It has no dependencies, timers or connections of its own: the server passes on
// what players send, says when they come and go, and keeps the state. The build makes it room.js, beside the game.

/** What a room is opened with. The game's own part of it is the same as when playing alone. */
export interface RoomOptions extends Options { /** How many it's for, from 2 to 4 */ readonly players: number }

/** Who's in the room. Everyone is told whenever it changes. */
export interface RoomNews {
  readonly type: 'room';
  readonly you: number;
  readonly options: Options;
  readonly playing: boolean;
  /** Whose room it is. The game doesn't start until they're ready, but can with seats that nobody has taken. */
  readonly maker: number | null;
  /** Null for a seat nobody has taken */
  readonly players: ReadonlyArray<{
    /** What they're called, or '' if they haven't said */
    readonly name: string;
    readonly here: boolean;
    /** Whether they've pressed Start, or Play Again */
    readonly ready: boolean;
    /** Seconds until they're out of the game, if they've dropped out of one */
    readonly left: number | null;
  } | null>;
}

/** The game as it stands, for a player who comes back to it */
export interface SyncNews {
  readonly type: 'sync';
  readonly player: number;
  readonly players: readonly number[];
  readonly options: Options;
  readonly letters: readonly Letter[];
  readonly bag: number;
}

export type ToPlayer = News | RoomNews | SyncNews;

/** What a player sends besides their moves */
export type FromPlayer = Move | { readonly type: 'ready', readonly ready: boolean } | { readonly type: 'name', readonly name: string } | { readonly type: 'leave' };

/** A message for a player, to send if they're connected */
export interface Sending { readonly to: number, readonly message: string }

interface Seated {
  /** What they made up to come back with. Nobody else sees it. */
  readonly key: string;
  name?: string;
  here: boolean;
  ready: boolean;
  /** When the others stop waiting for them, if they aren't back, in ms */
  due: number | null;
}

/** All there is to a room, for saving as JSON */
export interface RoomState {
  readonly version: 1;
  readonly options: Options;
  seed: number;
  table: TableState | null;
  /** Whose room it is. Someone else's, if they leave or are away for too long. */
  maker?: number | null;
  seats: Array<Seated | null>;
  /** The last shape of each player's grid, and how it ended, for one who comes back */
  shapes: Array<News | null>;
  ending: News[];
}

const MOST_PLAYERS = 4;
const MOST_LETTERS = 288; // in the bag for four
const AWAY = 60_000; // ms to come back in
/** Characters in a message. A server can turn down longer ones before they get here. */
export const LONGEST_MESSAGE = 8000;
const LONGEST_KEY = 100;
export const LONGEST_NAME = 12;

export class GameRoom {
  readonly state: RoomState;

  constructor (state: RoomState) {
    this.state = state;
  }

  /** Null if the options aren't any there are. The seed should be a random whole number under 2 ** 32. */
  static create (options: unknown, seed: number): GameRoom | null {
    const { english, length, players = 2 } = (options ?? {}) as Partial<RoomOptions>;
    if (!isWhole(players) || players < 2 || players > MOST_PLAYERS || (english !== 'us' && english !== 'uk') || (length !== 'full' && length !== 'short')) {
      return null;
    }
    return new GameRoom({
      version: 1, options: { english, length }, seed, table: null, maker: null, seats: Array(players).fill(null), shapes: Array(players).fill(null), ending: []
    });
  }

  /** Someone connected. The key is one they made up for this room, and the same one brings them back to their seat. Null if it's full. */
  join (key: string, now: number): { player: number, sendings: Sending[] } | null {
    const { seats } = this.state;
    if (key === '' || key.length > LONGEST_KEY) {
      return null;
    }
    let player = seats.findIndex((seat) => seat?.key === key);
    const back = player !== -1;
    if (!back) {
      player = seats.indexOf(null);
      if (player === -1 && this.state.table !== null) {
        player = seats.findIndex((seat) => seat?.here === false && seat.due === null); // someone who hasn't been back since a game
      }
      if (player === -1 || this.playing) {
        return null;
      }
    }
    seats[player] = { key, name: back ? seats[player]?.name : '', here: true, ready: false, due: null };
    const maker = this.maker === null ? null : seats[this.maker];
    if (maker === null) {
      this.state.maker = player;
    } else if (!maker.here && !this.playing) {
      maker.due ??= now + AWAY; // there's someone waiting for them now
    }
    return { player, sendings: [...this.view(now), ...back ? this.catchUp(player) : []] };
  }

  /** What to do with a message from a player. One that makes no sense is ignored. */
  receive (player: number, message: string, now: number): Sending[] {
    const { state } = this;
    const seat = state.seats[player];
    const move = seat === null || seat === undefined ? null : readMessage(message);
    if (seat === null || seat === undefined || move === null) {
      return [];
    }
    if (move.type === 'leave') {
      const news = this.playing ? this.resign(player, now) : [];
      this.passOn(player);
      state.seats[player] = null;
      const opening = this.startIfReady(now);
      return [...news, ...this.view(now), ...opening].filter(({ to }) => to !== player);
    }
    if (move.type === 'name') {
      if (this.playing) {
        return [];
      }
      seat.name = move.name;
      return this.view(now);
    }
    if (move.type === 'ready') {
      if (this.playing) {
        return [];
      }
      seat.ready = move.ready;
      const opening = this.startIfReady(now);
      return [...this.view(now), ...opening];
    }
    if (state.table === null || (move.type === 'show' && state.ending.some((news) => news.type === 'shown' && news.player === player))) {
      return [];
    }
    return this.pass(new Table(state.table).move(player, move, now));
  }

  /** Someone's connection was lost */
  drop (player: number, now: number): Sending[] {
    const seat = this.state.seats[player];
    if (seat === null || seat === undefined) {
      return [];
    }
    Object.assign(seat, { here: false, ready: false, due: now + AWAY });
    return this.view(now);
  }

  /** When to call wake(), in ms, or null. It can change with every other call. */
  get wakeAt (): number | null {
    const due = this.state.seats.flatMap((seat) => seat?.due ?? []);
    return due.length === 0 ? null : Math.min(...due);
  }

  /** Goes on without anyone who was away for too long */
  wake (now: number): Sending[] {
    const { seats } = this.state;
    const news: Sending[] = [];
    let late = false;
    seats.forEach((seat, player) => {
      if (seat === null || seat.due === null || seat.due > now) {
        return;
      }
      late = true;
      seat.due = null;
      this.passOn(player);
      if (this.playing) {
        news.push(...this.resign(player, now));
        if (this.playing) {
          seats[player] = null; // the others play on, and there's no coming back to it
        }
      }
    });
    if (!late) {
      return [];
    }
    const opening = this.startIfReady(now);
    return [...news, ...this.view(now), ...opening];
  }

  /** Whether there's nobody in it. It can be deleted once that's been so for a while. */
  get empty (): boolean {
    return this.state.seats.every((seat) => seat === null || !seat.here);
  }

  private get playing (): boolean {
    return this.state.table !== null && this.state.table.winner === null;
  }

  private get maker (): number | null {
    const { maker, seats } = this.state;
    const first = seats.findIndex((seat) => seat !== null);
    return maker ?? (first === -1 ? null : first);
  }

  /** If it's their room, it becomes that of someone who's here. With nobody here it stays theirs. */
  private passOn (player: number): void {
    const other = this.state.seats.findIndex((seat, i) => i !== player && seat?.here === true);
    if (this.maker === player) {
      this.state.maker = other === -1 ? player : other;
    }
  }

  /** Starts once everyone here is ready, with whoever's room it is among them. It waits for anyone who has just dropped out, but not for empty seats. */
  private startIfReady (now: number): Sending[] {
    const { seats } = this.state;
    const here = seats.filter((seat) => seat?.here === true);
    const ready = !this.playing && here.length >= 2 && here.every((seat) => seat?.ready === true) &&
      this.maker !== null && seats[this.maker]?.here === true && seats.every((seat) => seat === null || seat.due === null);
    return ready ? this.start(now) : [];
  }

  private start (now: number): Sending[] {
    const { state } = this;
    state.seats = state.seats.map((seat) => seat?.here === true ? seat : null);
    const table = Table.start(state.options, state.seats.length, state.seed, now, state.seats.flatMap((seat, player) => seat === null ? [player] : []));
    state.seed = Math.floor(seeded(state.seed ^ 0x5bd1e995)() * 2 ** 32); // the next game's
    state.table = table.state;
    state.ending = [];
    state.shapes = state.shapes.map(() => null);
    state.seats.forEach((seat) => { if (seat !== null) { seat.ready = false; } });
    return this.pass(table.opening());
  }

  private resign (player: number, now: number): Sending[] {
    return this.state.table === null ? [] : this.pass(new Table(this.state.table).resign(player, now));
  }

  private pass (deliveries: readonly Delivery[]): Sending[] {
    for (const { news } of deliveries) {
      if (news.type === 'shape') {
        this.state.shapes[news.player] = news;
      } else if (news.type === 'left') {
        this.state.shapes[news.player] = null;
      }
    }
    const [first] = deliveries;
    if (first !== undefined && (first.news.type === 'over' || first.news.type === 'shown')) {
      this.state.ending.push(first.news); // it's the same for everyone
    }
    return deliveries.map(({ to, news }) => send(to, news));
  }

  private catchUp (player: number): Sending[] {
    const { table, options, shapes, ending } = this.state;
    if (table === null) {
      return [];
    }
    const sync: SyncNews = { type: 'sync', player, players: new Table(table).players, options, letters: table.hands[player], bag: table.bag.length };
    return [sync, ...shapes.filter((news, other) => news !== null && other !== player) as News[], ...ending].map((news) => send(player, news));
  }

  private view (now: number): Sending[] {
    const { seats, options } = this.state;
    const players = seats.map((seat) => seat === null ? null
      : { name: seat.name ?? '', here: seat.here, ready: seat.ready, left: seat.due === null || !this.playing ? null : Math.max(Math.ceil((seat.due - now) / 1000), 0) });
    return seats.flatMap((seat, you) => seat === null ? [] : [send(you, { type: 'room', you, options, playing: this.playing, maker: this.maker, players })]);
  }
}

const send = (to: number, news: ToPlayer): Sending => ({ to, message: JSON.stringify(news) });

/** A name on one line, without characters that can't be seen, as some turn the text around them back to front */
const tidy = (name: string): string =>
  [...name.normalize('NFC').replace(/\s/g, ' ').replace(/\p{C}/gu, '').replace(/ +/g, ' ').trim()].slice(0, LONGEST_NAME).join('').trim();

const isWhole = (value: unknown): value is number => Number.isSafeInteger(value);
const isListOf = (value: unknown, width: number): value is number[][] =>
  Array.isArray(value) && value.length <= MOST_LETTERS && value.every((item) => Array.isArray(item) && item.length === width && item.every(isWhole));

/** Anyone can send anything, so nothing gets further unless it's just as it should be */
function readMessage (message: string): FromPlayer | null {
  if (message.length > LONGEST_MESSAGE) {
    return null;
  }
  let data: Record<string, unknown> | null;
  try {
    data = JSON.parse(message) as Record<string, unknown> | null;
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) {
    return null;
  }
  const { type, grid, id, squares, left, ready, name } = data;
  switch (type) {
    case 'dig':
    case 'show': return isListOf(grid, 3) ? { type, grid: grid as unknown as Placed[] } : null;
    case 'replant': return isWhole(id) ? { type, id } : null;
    case 'shape': return isListOf(squares, 2) && isWhole(left) && left >= 0 ? { type, squares: squares as unknown as Array<[number, number]>, left } : null;
    case 'ready': return typeof ready === 'boolean' ? { type, ready } : null;
    case 'name': return typeof name === 'string' ? { type, name: tidy(name) } : null;
    case 'leave': return { type };
    default: return null;
  }
}
