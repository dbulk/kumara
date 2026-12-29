import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GameRoom, LONGEST_MESSAGE, type RoomNews, type Sending, type ToPlayer } from '../src/room.ts';

const options = { english: 'uk', length: 'short' } as const;

/** Every call goes through JSON, as a server may forget everything between them */
class Server {
  private saved: string;
  now = 0;

  constructor (players = 2) {
    this.saved = JSON.stringify(GameRoom.create({ ...options, players }, 5)?.state);
  }

  do<T> (action: (room: GameRoom) => T): T {
    const room = new GameRoom(JSON.parse(this.saved));
    const result = action(room);
    this.saved = JSON.stringify(room.state);
    return result;
  }

  join (key: string): { player: number, news: ToPlayer[] } | null {
    const joined = this.do((room) => room.join(key, this.now));
    return joined === null ? null : { player: joined.player, news: read(joined.sendings, joined.player) };
  }

  send (player: number, message: object): Sending[] {
    return this.do((room) => room.receive(player, JSON.stringify(message), this.now));
  }

  ready (player: number): Sending[] {
    return this.send(player, { type: 'ready', ready: true });
  }

  /** Both in, and started */
  begin (): Sending[] {
    this.join('a');
    this.join('b');
    this.send(0, { type: 'ready', ready: true });
    return this.send(1, { type: 'ready', ready: true });
  }

  line (player: number): number[][] {
    return this.do((room) => room.state.table?.hands[player].map(({ id }, x) => [id, x, 0]) ?? []);
  }
}

const read = (sendings: readonly Sending[], to: number): ToPlayer[] => sendings.filter((sending) => sending.to === to).map(({ message }) => JSON.parse(message) as ToPlayer);
const types = (sendings: readonly Sending[], to: number): string[] => read(sendings, to).map(({ type }) => type);

test('a room only opens with options there are', () => {
  for (const bad of [null, {}, { english: 'fr', length: 'full' }, { english: 'us', length: 'long' }, { ...options, players: 1 }, { ...options, players: 5 }, { ...options, players: '3' }]) {
    assert.equal(GameRoom.create(bad, 1), null);
  }
  assert.deepEqual(GameRoom.create({ ...options, extra: 1 }, 1)?.state.options, options);
});

test('it takes two, and starts when both are ready', () => {
  const server = new Server();
  assert.equal(server.join('a')?.player, 0);
  assert.equal(server.join('b')?.player, 1);
  assert.equal(server.join('c'), null);
  assert.deepEqual(types(server.send(0, { type: 'ready', ready: true }), 1), ['room']);
  const started = server.send(1, { type: 'ready', ready: true });
  assert.deepEqual(types(started, 0), ['room', 'start']);
  assert.deepEqual(types(started, 1), ['room', 'start']);
});

test('nobody is sent the letters of the other, or their key', () => {
  const server = new Server();
  const started = server.begin();
  const [, start] = read(started, 0);
  assert.ok(start.type === 'start');
  const theirs = server.line(1).map(([id]) => id);
  assert.ok(start.letters.every(({ id }) => !theirs.includes(id)));
  const [view] = read(started, 0) as RoomNews[];
  assert.deepEqual(Object.keys(view.players[1] ?? {}), ['name', 'here', 'ready', 'left']);
});

test('someone who drops out can come back to their letters', () => {
  const server = new Server();
  server.begin();
  server.send(0, { type: 'dig', grid: server.line(0) });
  server.send(1, { type: 'shape', squares: [[0, 0]], left: 15 });
  const dropped = read(server.do((room) => room.drop(0, server.now)), 1) as RoomNews[];
  assert.equal(dropped[0].players[0]?.left, 60);
  server.now = 30_000;
  assert.equal(server.join('c'), null);
  const back = server.join('a');
  assert.deepEqual(back?.news.map(({ type }) => type), ['room', 'sync', 'shape']);
  const sync = back?.news[1];
  assert.ok(sync?.type === 'sync' && sync.letters.length === 16);
  assert.equal(server.do((room) => room.wakeAt), null);
});

test('after 60 seconds the other wins', () => {
  const server = new Server();
  server.begin();
  server.do((room) => room.drop(1, 1000));
  assert.equal(server.do((room) => room.wakeAt), 61_000);
  assert.deepEqual(server.do((room) => room.wake(60_999)), []);
  const over = read(server.do((room) => room.wake(61_000)), 0)[0];
  assert.ok(over.type === 'over' && over.winner === 0 && over.shown === null);
  assert.deepEqual(types(server.send(0, { type: 'show', grid: server.line(0) }), 0), ['shown']);
  assert.deepEqual(server.send(0, { type: 'show', grid: server.line(0) }), []); // once is enough
  assert.deepEqual(server.join('b')?.news.map(({ type }) => type), ['room', 'sync', 'over', 'shown']);
});

test('leaving gives the other the game, and the seat to anyone', () => {
  const server = new Server();
  server.begin();
  const left = server.send(0, { type: 'leave' });
  assert.deepEqual(types(left, 1), ['over', 'room']);
  assert.deepEqual(types(left, 0), []);
  assert.equal(server.join('c')?.player, 0);
});

test('both can play again, with other letters', () => {
  const server = new Server();
  const first = read(server.begin(), 0)[1];
  server.do((room) => { (room.state.table?.bag ?? []).length = 0; });
  assert.deepEqual(types(server.send(0, { type: 'dig', grid: server.line(0) }), 1), ['over']);
  server.send(0, { type: 'ready', ready: true });
  const again = read(server.send(1, { type: 'ready', ready: true }), 0)[1];
  assert.ok(first.type === 'start' && again.type === 'start');
  assert.notDeepEqual(first.letters, again.letters);
});

/** Three in a room for three, and started */
function three (): Server {
  const server = new Server(3);
  ['a', 'b', 'c'].forEach((key) => server.join(key));
  [0, 1, 2].forEach((player) => server.ready(player));
  return server;
}

const start = (sendings: readonly Sending[], to: number): Extract<ToPlayer, { type: 'start' }> | undefined =>
  read(sendings, to).find((news) => news.type === 'start');

test('a room for four starts when all four are ready', () => {
  const server = new Server(4);
  ['a', 'b', 'c', 'd'].forEach((key) => server.join(key));
  assert.equal(server.join('e'), null);
  for (const player of [2, 0, 3]) {
    assert.equal(start(server.ready(player), 0), undefined);
  }
  const started = server.ready(1);
  assert.deepEqual([0, 1, 2, 3].map((to) => start(started, to)?.player), [0, 1, 2, 3]);
  assert.deepEqual(start(started, 0)?.players, [0, 1, 2, 3]);
});

test('only the maker can start it with seats empty, and nobody can join after that', () => {
  const server = new Server(4);
  ['a', 'b', 'c'].forEach((key) => server.join(key));
  server.ready(1);
  assert.equal(start(server.ready(2), 0), undefined);
  const started = server.ready(0);
  assert.deepEqual(start(started, 2)?.players, [0, 1, 2]);
  assert.equal(start(started, 2)?.bag, 108 - 45);
  assert.equal(server.join('d'), null);
});

test('it waits a minute for someone who dropped out before it started, then goes on without them', () => {
  const server = new Server(3);
  ['a', 'b', 'c'].forEach((key) => server.join(key));
  server.do((room) => room.drop(1, 0));
  server.ready(2);
  assert.equal(start(server.ready(0), 0), undefined);
  const started = server.do((room) => room.wake(60_000));
  assert.deepEqual(start(started, 0)?.players, [0, 2]);
  assert.deepEqual(start(started, 2)?.player, 2);
});

test('a room whose maker has gone is someone else’s', () => {
  const server = new Server(3);
  ['a', 'b', 'c'].forEach((key) => server.join(key));
  const [left] = read(server.send(0, { type: 'leave' }), 1) as RoomNews[];
  assert.equal(left.maker, 1);
  server.join('d'); // in the maker's old seat
  server.do((room) => room.drop(1, 0));
  const [away] = read(server.do((room) => room.wake(60_000)), 2) as RoomNews[];
  assert.equal(away.maker, 0);
});

test('a maker who is away when the first friend comes has a minute to be back', () => {
  const server = new Server(3);
  server.join('a');
  server.do((room) => room.drop(0, 0));
  server.do((room) => room.wake(60_000));
  server.now = 500_000;
  assert.equal((server.join('b')?.news[0] as RoomNews).maker, 0);
  assert.equal(server.do((room) => room.wakeAt), 560_000);
  assert.equal((read(server.do((room) => room.wake(560_000)), 1)[0] as RoomNews).maker, 1);
});

test('when one of three leaves, the others play on', () => {
  const server = three();
  server.send(1, { type: 'shape', squares: [[0, 0]], left: 14 });
  const left = server.send(1, { type: 'leave' });
  assert.deepEqual(types(left, 0), ['left', 'room']);
  assert.deepEqual(types(left, 1), []);
  assert.equal(server.join('d'), null);
  server.do((room) => room.drop(0, 0));
  assert.deepEqual(server.join('a')?.news.map(({ type }) => type), ['room', 'sync']); // and no shape of one who left
  const over = read(server.send(2, { type: 'leave' }), 0)[0];
  assert.ok(over.type === 'over' && over.winner === 0 && over.shown === null);
});

test('one of three who is away too long is out, and can have a seat in the next game', () => {
  const server = three();
  server.do((room) => room.drop(1, 0));
  const woken = server.do((room) => room.wake(60_000));
  assert.deepEqual(types(woken, 0), ['left', 'room']);
  assert.equal(server.join('b'), null);
  server.do((room) => { (room.state.table?.bag ?? []).length = 0; });
  assert.deepEqual(types(server.send(2, { type: 'dig', grid: server.line(2) }), 0), ['over']);
  assert.equal(server.join('b')?.player, 1);
  server.ready(0);
  server.ready(1);
  assert.deepEqual(start(server.ready(2), 1)?.players, [0, 1, 2]);
});

test('two of three who are away too long at once leave the last to win', () => {
  const server = three();
  server.do((room) => room.drop(0, 0));
  server.do((room) => room.drop(1, 0));
  const woken = server.do((room) => room.wake(60_000));
  assert.deepEqual(types(woken, 2), ['left', 'over', 'room']);
});

test('after a game, a new friend can have the seat of someone who has not been back', () => {
  const server = new Server();
  server.begin();
  server.do((room) => { (room.state.table?.bag ?? []).length = 0; });
  server.send(0, { type: 'dig', grid: server.line(0) });
  server.do((room) => room.drop(1, 0));
  assert.equal(server.join('c'), null);
  server.do((room) => room.wake(60_000));
  assert.equal(server.join('c')?.player, 1);
});

test('a room saved by v0.1.0 carries on', () => {
  const server = new Server();
  server.begin();
  server.do((room) => {
    delete room.state.maker;
    delete room.state.table?.out;
  });
  assert.deepEqual(types(server.send(0, { type: 'dig', grid: server.line(0) }), 1), ['dug']);
  assert.deepEqual(types(server.send(0, { type: 'leave' }), 1), ['over', 'room']);
});

test('names are told to everyone, tidied, and kept by one who comes back', () => {
  const server = new Server(3);
  ['a', 'b'].forEach((key) => server.join(key));
  const nameOf = (sendings: readonly Sending[]): string | undefined => (read(sendings, 1)[0] as RoomNews).players[0]?.name;
  assert.equal(nameOf(server.send(0, { type: 'name', name: ' Sam\n\u202E  Lee ' })), 'Sam Lee');
  assert.equal(nameOf(server.send(0, { type: 'name', name: 'Bartholomew Smith' })), 'Bartholomew');
  assert.equal(nameOf(server.send(0, { type: 'name', name: 'Mārama' })), 'Mārama');
  server.do((room) => room.drop(0, 0));
  assert.equal((server.join('a')?.news[0] as RoomNews).players[0]?.name, 'Mārama');
  server.send(0, { type: 'leave' });
  assert.equal((server.join('c')?.news[0] as RoomNews).players[0]?.name, '');
});

test('nonsense is ignored', () => {
  const server = new Server();
  server.begin();
  const before = server.do((room) => JSON.stringify(room.state));
  const bad = ['', 'null', '[]', '1', '{"type":"dig"}', '{"type":"dig","grid":[[1,2]]}', '{"type":"dig","grid":[[1,2,"3"]]}', '{"type":"replant","id":"1"}',
    '{"type":"replant","id":1e99}', '{"type":"shape","squares":[[0,0]],"left":-1}', '{"type":"ready"}', '{"type":"name","name":5}', '{"type":"start"}', `"${'x'.repeat(LONGEST_MESSAGE)}"`];
  for (const message of bad) {
    assert.deepEqual(server.do((room) => room.receive(0, message, 0)), [], message.slice(0, 50));
  }
  assert.deepEqual(server.send(5, { type: 'leave' }), []);
  assert.equal(server.do((room) => JSON.stringify(room.state)), before);
  assert.equal(server.join(''), null);
});
