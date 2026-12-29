import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import type { BotState, Plan } from '../src/bot.ts';
import { Clock } from '../src/clock.ts';
import { Rival, type Answer, type Ask } from '../src/rival.ts';
import type { Seat } from '../src/seat.ts';
import type { Move } from '../src/table.ts';

const asks: Ask[] = [];
let answer: (data: Answer) => void = () => {};
globalThis.Worker = class {
  set onmessage (listener: (event: { data: Answer }) => void) { answer = (data) => { listener({ data }); }; }
  postMessage (ask: Ask): void { asks.push(ask); }
  terminate (): void {}
} as unknown as typeof Worker;

let now = 0;
performance.now = () => now;
mock.timers.enable({ apis: ['setTimeout'] });
const pass = (ms: number): void => {
  now += ms;
  mock.timers.tick(ms);
};

const state = (plan: Plan | null): BotState => ({ level: 'easy', seed: 1, hand: [], grid: [], bag: 9, plan, began: 0, moving: [] });
const dig: Move = { type: 'dig', grid: [] };

function sit (): { sent: string[], seat: Seat, clock: Clock, rival: Rival } {
  asks.length = 0;
  const sent: string[] = [];
  const seat: Seat = { send: ({ type }) => { sent.push(type); }, onnews: null };
  const clock = new Clock();
  const rival = new Rival(seat, clock, state(null), []);
  clock.run(true);
  rival.run(true);
  return { sent, seat, clock, rival };
}

test('it moves when its plan is due, leaving out pauses', () => {
  const { sent, clock, rival } = sit();
  answer({ id: 1, state: state({ at: 1000, move: dig }), placed: [] });
  pass(600);
  clock.run(false);
  rival.run(false);
  pass(5000);
  assert.deepEqual(sent, ['shape']);
  clock.run(true);
  rival.run(true);
  pass(399);
  assert.deepEqual(sent, ['shape']);
  pass(1);
  assert.deepEqual(sent, ['shape', 'dig']);
  rival.stop();
});

test('news makes it think again, and drop the plan it had', () => {
  const { sent, seat, rival } = sit();
  answer({ id: 1, state: state({ at: 1000, move: dig }), placed: [] });
  seat.onnews?.({ type: 'dug', by: 0, letters: [], bag: 7 });
  pass(2000);
  assert.deepEqual(sent, ['shape']);
  answer({ id: 2, state: state({ at: 2500, move: dig }), placed: [] });
  pass(500);
  assert.deepEqual(sent, ['shape', 'shape', 'dig']);
  rival.stop();
});

test('when it has lost it shows its grid', () => {
  const { sent, seat } = sit();
  answer({ id: 1, state: state({ at: 1000, move: dig }), placed: [] });
  seat.onnews?.({ type: 'over', winner: 0, seconds: 1, shown: { grid: [], loose: '' } });
  answer({ id: 2, state: state({ at: 1000, move: dig }), placed: [] });
  pass(2000);
  assert.deepEqual(sent, ['shape', 'show']);
});
