import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Grid } from '../src/grid.ts';

/** Letters laid out as they're drawn, then loose ones. Their ids count from 0. */
function lay (rows: string[], loose = ''): Grid {
  const placed = rows.flatMap((row, y) => [...row].map((letter, x) => ({ letter, x, y }))).filter(({ letter }) => letter !== '.');
  const grid = new Grid([...placed.map(({ letter }) => letter), ...loose].map((letter, id) => ({ id, letter })));
  placed.forEach((square, id) => { grid.move([id], square); });
  return grid;
}

function drawn (grid: Grid): string[] {
  const xs = grid.placed.map(({ x }) => x);
  const ys = grid.placed.map(({ y }) => y);
  const rows: string[] = [];
  for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
    let row = '';
    for (let x = Math.min(...xs); x <= Math.max(...xs); x++) {
      const id = grid.at({ x, y });
      row += id === undefined ? '.' : grid.spell([id]);
    }
    rows.push(row);
  }
  return rows;
}

test('a loose letter dropped on another takes its place', () => {
  const grid = lay(['CAT'], 'U');
  grid.move([3], { x: 1, y: 0 });
  assert.deepEqual(drawn(grid), ['CUT']);
  assert.equal(grid.where(1), undefined);
});

test('two letters on the grid swap', () => {
  const grid = lay(['TAC']);
  grid.move([0], { x: 2, y: 0 });
  assert.deepEqual(drawn(grid), ['CAT']);
});

test('dropped where it was, a letter stays', () => {
  const grid = lay(['CAT']);
  grid.move([1], { x: 1, y: 0 });
  assert.deepEqual(drawn(grid), ['CAT']);
  assert.deepEqual(grid.where(1), { x: 1, y: 0 });
});

test('runs are found from any letter in them, and one letter is not a run', () => {
  const grid = lay(['CAT', '.R.', '.T.']);
  assert.deepEqual(grid.run(2, 'across'), [0, 1, 2]);
  assert.deepEqual(grid.run(4, 'down'), [1, 3, 4]);
  assert.deepEqual(grid.run(0, 'down'), []);
});

test('a word can move onto squares it is leaving, but not onto other letters', () => {
  const grid = lay(['CAT.', '...S']);
  assert.ok(grid.move([0, 1, 2], { x: 1, y: 0 }));
  assert.deepEqual(drawn(grid), ['CAT', '..S']);
  assert.ok(!grid.move([0, 1, 2], { x: 1, y: 1 }));
  assert.deepEqual(drawn(grid), ['CAT', '..S']);
});

test('a word can be moved by any of its letters', () => {
  const grid = lay(['CAT']);
  grid.move([2, 0, 1], { x: 0, y: 5 });
  assert.deepEqual(grid.where(0), { x: -2, y: 5 });
});

test('every run is read once, across and down', () => {
  const grid = lay(['CAT', '.R.', '.T.']);
  assert.deepEqual(grid.runs.map((run) => grid.spell(run)), ['CAT', 'ART']);
});

test('letters can be drawn and put back', () => {
  const grid = lay(['CAT']);
  grid.add([{ id: 9, letter: 'S' }]);
  grid.move([9], { x: 3, y: 0 });
  grid.remove(0);
  assert.deepEqual(drawn(grid), ['ATS']);
  assert.equal(grid.letters.length, 3);
});
