import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { seeded } from '../src/random.ts';
import { Solver, squareKey, Tree } from '../src/solver.ts';
import { Words } from '../src/words.ts';
import { playOut } from './playout.ts';

const words = new Words(readFileSync(new URL('../src/words.txt', import.meta.url), 'utf8'));

test('it adds a letter to what is there', () => {
  const layout = new Map([...'CAT'].map((letter, x) => [squareKey(x, 0), letter]));
  const { layout: next, left } = new Solver(new Tree(['cat', 'cats']), seeded(1)).solve(layout, ['S']);
  assert.deepEqual(left, []);
  assert.equal(next.get(squareKey(3, 0)), 'S');
});

test('it takes words apart when it has to', () => {
  const layout = new Map([...'CAT'].map((letter, x) => [squareKey(x, 0), letter]));
  const { left } = new Solver(new Tree(['cat', 'coat']), seeded(1)).solve(layout, ['O']);
  assert.deepEqual(left, []);
});

test('it says which letters it can find no place for', () => {
  const { left } = new Solver(new Tree(['cat']), seeded(1)).solve(new Map(), [...'CATQ']);
  assert.deepEqual(left, ['Q']);
});

// playOut throws if a grid isn't valid, or the table turns a move down
for (const level of ['easy', 'medium', 'hard'] as const) {
  test(`${level} players always finish, with good grids`, () => {
    for (let seed = 1; seed <= 3; seed++) {
      assert.notEqual(playOut(words, { english: 'us', length: 'short' }, [level, level], seed).winner, null);
    }
  });
}

test('a game with the same seed goes the same way', () => {
  const play = (): object => ({ ...playOut(words, { english: 'uk', length: 'short' }, ['easy', 'hard'], 7), longest: 0 });
  assert.deepEqual(play(), play());
});
