import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GameRoom, LONGEST_MESSAGE, type RoomNews, type Sending, type ToPlayer } from '../src/room.ts';

const options = { english: 'uk', length: 'short' } as const;

/** Every call goes through JSON, as a server may forget everything between them */
class Server {
  private saved: string;
  now = 0;

  constructor () {
    this.saved = JSON.stringify(GameRoom.create(options, 5)?.state);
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
  for (const bad of [null, {}, { english: 'fr', length: 'full' }, { english: 'us', length: 'long' }]) {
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
  assert.deepEqual(Object.keys(view.players[1] ?? {}), ['here', 'ready', 'left']);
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

test('nonsense is ignored', () => {
  const server = new Server();
  server.begin();
  const before = server.do((room) => JSON.stringify(room.state));
  const bad = ['', 'null', '[]', '1', '{"type":"dig"}', '{"type":"dig","grid":[[1,2]]}', '{"type":"dig","grid":[[1,2,"3"]]}', '{"type":"replant","id":"1"}',
    '{"type":"replant","id":1e99}', '{"type":"shape","squares":[[0,0]],"left":-1}', '{"type":"ready"}', '{"type":"start"}', `"${'x'.repeat(LONGEST_MESSAGE)}"`];
  for (const message of bad) {
    assert.deepEqual(server.do((room) => room.receive(0, message, 0)), [], message.slice(0, 50));
  }
  assert.deepEqual(server.send(5, { type: 'leave' }), []);
  assert.equal(server.do((room) => JSON.stringify(room.state)), before);
  assert.equal(server.join(''), null);
});
