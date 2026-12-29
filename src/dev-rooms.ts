import type { Room, Rooms } from './online.ts';
import { GameRoom, type Sending } from './room.ts';

// A pretend server, only for `npm start`: it joins tabs of one browser, with the rooms in localStorage. The build leaves it out.

const PREFIX = 'kumara-dev-room:';

interface Post { readonly code: string, readonly keys: Array<string | undefined>, readonly sendings: readonly Sending[] }

const keyFor = (code: string): string => {
  const name = `${PREFIX}key:${code}`;
  const key = sessionStorage.getItem(name) ?? crypto.randomUUID();
  sessionStorage.setItem(name, key);
  return key;
};

/** Does something with a room, one tab at a time, and tells the players */
async function visit<T> (code: string, channel: BroadcastChannel, action: (room: GameRoom) => { result: T, sendings: readonly Sending[] }): Promise<T> {
  return await navigator.locks.request(PREFIX + code, () => {
    const saved = localStorage.getItem(PREFIX + code);
    if (saved === null) {
      throw new Error('There is no such room');
    }
    const room = new GameRoom(JSON.parse(saved));
    const keys = room.state.seats.map((seat) => seat?.key); // from before, or one who has just left wouldn't hear
    const { result, sendings } = action(room);
    localStorage.setItem(PREFIX + code, JSON.stringify(room.state));
    const post: Post = { code, keys: room.state.seats.map((seat, i) => seat?.key ?? keys[i]), sendings };
    channel.postMessage(post);
    channel.dispatchEvent(new MessageEvent('message', { data: post })); // a channel doesn't hear itself
    return result;
  });
}

/** Holds a lock for as long as this tab is here, as the browser gives it up however the tab goes. Returns what lets go of it. */
async function hold (key: string): Promise<() => void> {
  return await new Promise((held) => {
    void navigator.locks.request(PREFIX + key, async () => {
      await new Promise<void>((letGo) => { held(letGo); });
    });
  });
}

async function connect (code: string): Promise<Room> {
  const channel = new BroadcastChannel(PREFIX + code);
  const key = keyFor(code);
  const letGo = await hold(key);
  const kept: string[] = [];
  const watched = new Set<string>();
  /** Tells the room when another tab has gone, while holding its lock so that it can't come back before that */
  const watch = (other: string): void => {
    watched.add(other);
    void navigator.locks.request(PREFIX + other, async () => {
      watched.delete(other);
      if (!done) {
        await visit(code, channel, (room) => {
          const player = room.state.seats.findIndex((seat) => seat?.key === other && seat.here);
          return { result: null, sendings: player === -1 ? [] : room.drop(player, Date.now()) };
        });
      }
    });
  };
  let done = false;
  let listener: Room['onmessage'] = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  channel.addEventListener('message', ({ data }: MessageEvent<Post>) => {
    for (const { to, message } of data.sendings) {
      if (data.keys[to] === key) {
        if (listener === null) {
          kept.push(message);
        } else {
          listener(message);
        }
      }
    }
    // Whoever is still here wakes the room when someone's been away too long
    clearTimeout(timer);
    const state = localStorage.getItem(PREFIX + code);
    if (state === null) {
      return;
    }
    const room = new GameRoom(JSON.parse(state));
    for (const seat of room.state.seats) {
      if (seat?.here === true && seat.key !== key && !watched.has(seat.key)) {
        watch(seat.key);
      }
    }
    const at = room.wakeAt;
    if (at !== null) {
      timer = setTimeout(() => { void visit(code, channel, (room) => ({ result: null, sendings: room.wake(Date.now()) })); }, at - Date.now() + 50);
    }
  });
  let player: number;
  try {
    player = await visit(code, channel, (room) => {
      const joined = room.join(key, Date.now());
      if (joined === null) {
        throw new Error('The room is full');
      }
      return { result: joined.player, sendings: joined.sendings };
    });
  } catch (error) {
    channel.close();
    letGo();
    throw error;
  }

  const url = new URL(location.href);
  url.searchParams.set('room', code);
  return {
    code,
    link: url.href,
    send (message) { void visit(code, channel, (room) => ({ result: null, sendings: room.receive(player, message, Date.now()) })); },
    get onmessage () { return listener; },
    set onmessage (next) {
      listener = next;
      kept.splice(0).forEach((message) => { next?.(message); });
    },
    onclose: null,
    leave () {
      done = true;
      clearTimeout(timer);
      sessionStorage.removeItem(`${PREFIX}key:${code}`);
      // Once what was sent has been dealt with
      void navigator.locks.request(PREFIX + code, () => {
        channel.close();
        letGo();
      });
    }
  };
}

export const devRooms: Rooms = {
  invited: new URLSearchParams(location.search).get('room'),
  async create (options) {
    const code = crypto.randomUUID().slice(0, 8);
    localStorage.setItem(PREFIX + code, JSON.stringify(GameRoom.create(options, Math.floor(Math.random() * 2 ** 32))?.state));
    return await connect(code);
  },
  join: connect
};
