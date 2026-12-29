import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { Online, type Room } from '../src/online.ts';

class FakeRoom implements Room {
  readonly code = 'abc';
  readonly link = 'https://example.com/?room=abc';
  readonly sent: string[] = [];
  onmessage: Room['onmessage'] = null;
  onclose: Room['onclose'] = null;
  left = false;
  send (message: string): void { this.sent.push(message); }
  leave (): void { this.left = true; }
}

function setUp (join: () => Promise<Room>) {
  const heard: unknown[] = [];
  const first = new FakeRoom();
  const online = new Online({ invited: null, create: join, join }, first, {
    onnews: (news) => { heard.push(news.type); },
    onroom: (news) => { heard.push(news.type); },
    onlost: (lost) => { heard.push(lost); },
    onfail: () => { heard.push('failed'); }
  });
  return { heard, first, online };
}

const settle = async (): Promise<void> => { for (let i = 0; i < 5; i++) { await Promise.resolve(); } };

test('a lost connection is got back, and used', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => { mock.timers.reset(); });
  const second = new FakeRoom();
  let tries = 0;
  const { heard, first, online } = setUp(async () => {
    if (++tries < 2) {
      throw new Error('Not yet');
    }
    return second;
  });
  first.onclose?.();
  mock.timers.tick(500);
  await settle();
  mock.timers.tick(1000);
  await settle();
  assert.equal(tries, 2);
  second.onmessage?.(JSON.stringify({ type: 'sync' }));
  online.send({ type: 'replant', id: 3 });
  assert.deepEqual(second.sent, ['{"type":"replant","id":3}']);
  assert.deepEqual(heard, [true, true, false, 'sync']);
});

test('it gives up after about a minute', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => { mock.timers.reset(); });
  const { heard, first } = setUp(async () => { throw new Error('No'); });
  first.onclose?.();
  for (let seconds = 0; seconds < 61; seconds += 0.5) {
    mock.timers.tick(500);
    await settle();
  }
  assert.equal(heard[heard.length - 1], 'failed');
});

test('leaving says so, and stops it coming back', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => { mock.timers.reset(); });
  let tries = 0;
  const { first, online } = setUp(async () => { tries++; return new FakeRoom(); });
  first.onclose?.();
  online.leave();
  mock.timers.tick(5000);
  await settle();
  assert.equal(tries, 0);
  assert.deepEqual(first.sent, ['{"type":"leave"}']);
  assert.ok(first.left);
});
