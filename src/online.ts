import type { FromPlayer, RoomNews, RoomOptions, SyncNews, ToPlayer } from './room.ts';
import type { Seat } from './seat.ts';
import type { News } from './table.ts';

/** Set by a page that can connect players. See the README. */
export interface Rooms {
  /** The code in the link that opened the page, if one did */
  readonly invited: string | null;
  create: (options: RoomOptions) => Promise<Room>;
  /** Also comes back to a room, if this tab was in it. Rejects if it's full or gone. */
  join: (code: string) => Promise<Room>;
}

/** A connection to a room. Messages that come before onmessage is set are kept for it. */
export interface Room {
  readonly code: string;
  /** For a friend to open. Only the page knows its own address. */
  readonly link: string;
  send: (message: string) => void;
  onmessage: ((message: string) => void) | null;
  /** Called when the connection is lost, but not after leave() */
  onclose: (() => void) | null;
  leave: () => void;
}

export interface OnlineHandlers {
  readonly onnews: (news: News | SyncNews) => void;
  /** Someone came, went or got ready */
  readonly onroom: (room: RoomNews) => void;
  /** Whether it's trying to get back */
  readonly onlost: (lost: boolean) => void;
  /** It couldn't */
  readonly onfail: () => void;
}

const RETRIES = [0.5, 1, 2, 4, 8, 15, 15, 15]; // seconds, up to the minute there is to come back in

/** A seat in a room, which it gets back to by itself if the connection is lost */
export class Online implements Seat {
  onnews: Seat['onnews'] = null; // the handlers have it
  view: RoomNews | null = null;
  private room: Room;
  private readonly rooms: Rooms;
  private readonly handlers: OnlineHandlers;
  private left = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor (rooms: Rooms, room: Room, handlers: OnlineHandlers) {
    this.rooms = rooms;
    this.room = room;
    this.handlers = handlers;
    this.use(room);
  }

  get code (): string {
    return this.room.code;
  }

  get link (): string {
    return this.room.link;
  }

  send (message: FromPlayer): void {
    this.room.send(JSON.stringify(message));
  }

  /** For good, unlike closing the page */
  leave (): void {
    if (!this.left) {
      this.left = true;
      clearTimeout(this.timer);
      this.send({ type: 'leave' });
      this.room.leave();
    }
  }

  private use (room: Room): void {
    this.room = room;
    room.onclose = () => { this.comeBack(0); };
    room.onmessage = (message) => {
      const news = JSON.parse(message) as ToPlayer;
      if (this.left) {
        return;
      }
      if (news.type === 'room') {
        this.view = news;
        this.handlers.onroom(news);
      } else {
        this.handlers.onnews(news);
      }
    };
  }

  private comeBack (tries: number): void {
    if (this.left) {
      return;
    }
    if (tries >= RETRIES.length) {
      this.left = true;
      this.handlers.onfail();
      return;
    }
    this.handlers.onlost(true);
    this.timer = setTimeout(() => {
      this.rooms.join(this.code).then((room) => {
        if (this.left) {
          room.leave();
          return;
        }
        this.handlers.onlost(false);
        this.use(room);
      }, () => { this.comeBack(tries + 1); });
    }, RETRIES[tries] * 1000);
  }
}
