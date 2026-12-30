import assert from 'node:assert/strict';
import { test } from 'node:test';
import { joined } from '../src/grid.ts';
import { bagFor, mixes } from '../src/mix.ts';
import { Table, type Delivery, type Move, type Placed } from '../src/table.ts';

const options = { english: 'us', length: 'full' } as const;
const start = (seed = 1, players = 2): Table => Table.start(options, players, seed, 0);

/** All of a player's letters in a line, as the table doesn't read them */
const line = (table: Table, player: number): Placed[] => table.state.hands[player].map(({ id }, x) => [id, x, 0]);
const dig = (table: Table, player: number): Delivery[] => table.move(player, { type: 'dig', grid: line(table, player) }, 5000);
const letters = (table: Table): string => [...table.state.bag, ...table.state.hands.flat().map(({ letter }) => letter)].sort().join('');

test('each bag has as many letters as it should, and each player starts with their hand', () => {
  assert.equal(mixes.full.letters.length, 144);
  assert.equal(mixes.short.letters.length, 72);
  const table = start();
  assert.deepEqual(table.state.hands.map((hand) => hand.length), [21, 21]);
  assert.equal(table.state.bag.length, 102);
});

test('everyone draws one when someone digs, and sees only their own', () => {
  const table = start();
  const news = dig(table, 1);
  assert.deepEqual(news.map(({ to, news }) => [to, news.type, news.type === 'dug' && news.letters.length]), [[0, 'dug', 1], [1, 'dug', 1]]);
  assert.deepEqual(table.state.hands.map((hand) => hand.length), [22, 22]);
  assert.deepEqual(news[0].news.type === 'dug' && news[0].news.letters[0], table.state.hands[0][21]);
});

test('when two dig at once, the late one is ignored', () => {
  const table = start();
  const late = line(table, 1);
  dig(table, 0);
  assert.deepEqual(table.move(1, { type: 'dig', grid: late }, 0), []);
  assert.equal(table.state.bag.length, 100);
});

test('a dig needs all the letters, each once, on squares of their own and joined up', () => {
  const table = start();
  const good = line(table, 0);
  const theirs = line(table, 1);
  const bad: Placed[][] = [
    good.slice(1),
    [...good.slice(1), good[1]],
    [...good.slice(1), theirs[0]],
    good.map(([id]) => [id, 0, 0]),
    good.map(([id, x]) => [id, x * 2, 0]),
    good.map(([id, x], i) => [id, i === 0 ? 0.5 : x, 0])
  ];
  for (const grid of bad) {
    assert.deepEqual(table.move(0, { type: 'dig', grid }, 0), []);
  }
  assert.equal(table.state.bag.length, 102);
});

test('replanting swaps one for three, and only that player is told which', () => {
  const table = start();
  const before = letters(table);
  const [{ id }] = table.state.hands[0];
  const news = table.move(0, { type: 'replant', id }, 0);
  assert.equal(table.state.hands[0].length, 23);
  assert.equal(table.state.bag.length, 100);
  assert.equal(letters(table), before);
  assert.deepEqual(news[1].news, { type: 'replanted', by: 0, letters: [], bag: 100 });
  assert.equal(news[0].news.type === 'replanted' && news[0].news.lost, id);
});

test('replanting needs three in the bag', () => {
  const table = start();
  table.state.bag.length = 2;
  assert.deepEqual(table.move(0, { type: 'replant', id: table.state.hands[0][0].id }, 0), []);
  table.state.bag = ['X', 'Y', 'Z'];
  assert.equal(table.move(0, { type: 'replant', id: table.state.hands[0][0].id }, 0).length, 2);
  assert.equal(table.state.bag.length, 1);
});

test('you win when you could dig but there are too few left to go around', () => {
  const table = start();
  table.state.bag.length = 2;
  assert.equal(dig(table, 0)[0].news.type, 'dug');
  assert.equal(table.state.bag.length, 0);
  const [{ news }] = dig(table, 1);
  assert.ok(news.type === 'over');
  assert.equal(news.winner, 1);
  assert.equal(news.seconds, 5);
  assert.equal(news.shown?.grid.length, 22);
  assert.deepEqual(dig(table, 0), []);
});

test('after it, the other shows their grid, with the letters they had left', () => {
  const table = start();
  table.state.bag = [];
  dig(table, 0);
  const news = table.move(1, { type: 'show', grid: line(table, 1).slice(0, 18) }, 0);
  assert.ok(news[0].news.type === 'shown');
  assert.equal(news[0].news.shown.grid.length, 18);
  assert.equal(news[0].news.shown.loose.length, 3);
});

test('a seed and moves replay exactly, even through JSON halfway', () => {
  const play = (saved: boolean): string => {
    let table = start(99);
    for (let i = 0; i < 40; i++) {
      const move: Move = i % 3 === 0 ? { type: 'replant', id: table.state.hands[i % 2][i].id } : { type: 'dig', grid: line(table, i % 2) };
      table.move(i % 2, move, i);
      if (saved) {
        table = new Table(JSON.parse(JSON.stringify(table.state)));
      }
    }
    return JSON.stringify(table.state);
  };
  assert.equal(play(false), play(true));
  assert.notEqual(JSON.stringify(start(1).state.bag), JSON.stringify(start(2).state.bag));
});

test('the bag grows with the players, in the same mix', () => {
  assert.deepEqual([2, 3, 4].map((players) => bagFor('full', players).length), [144, 216, 288]);
  assert.deepEqual([2, 3, 4].map((players) => bagFor('short', players).length), [72, 108, 144]);
  const count = (letters: readonly string[], letter: string): number => letters.filter((other) => other === letter).length;
  for (const letter of new Set(mixes.full.letters)) {
    assert.ok(Math.abs(count(bagFor('full', 3), letter) - count([...mixes.full.letters], letter) * 1.5) <= 0.5, letter);
  }
});

test('when one of three leaves, their letters go back and the others play on', () => {
  const table = start(1, 3);
  const before = letters(table);
  const news = table.resign(0, 0);
  assert.deepEqual(news.map(({ to, news }) => [to, news]), [1, 2].map((to) => [to, { type: 'left', player: 0, players: [1, 2], bag: 216 - 42 }]));
  assert.equal(letters(table), before);
  assert.deepEqual(table.move(0, { type: 'dig', grid: [] }, 0), []); // no letters left isn't a win
  assert.deepEqual(dig(table, 2).map(({ to }) => to), [1, 2]);
  assert.deepEqual(table.state.hands.map((hand) => hand.length), [0, 22, 22]);
  table.state.bag.length = 2; // enough for two
  assert.equal(dig(table, 1)[0].news.type, 'dug');
  const [{ news: over }] = table.resign(1, 0);
  assert.ok(over.type === 'over' && over.winner === 2);
});

test('numbers that are out from the start are dealt nothing', () => {
  const table = Table.start(options, 4, 1, 0, [1]);
  assert.deepEqual(table.state.hands.map((hand) => hand.length), [21, 0, 21, 21]);
  assert.equal(table.state.bag.length, 216 - 63);
  assert.deepEqual(table.opening().map(({ to }) => to), [0, 2, 3]);
});

test('squares are joined by their sides, not corners', () => {
  assert.ok(joined([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }]));
  assert.ok(!joined([{ x: 0, y: 0 }, { x: 1, y: 1 }]));
});
