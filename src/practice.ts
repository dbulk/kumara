import { Grid } from './grid.ts';

// Stands in for the bag until there are rules: letters to try the grid with, most of them laid out in the larger ones

export type Size = '21' | '40' | '72';

const layouts: Record<Size, { loose: string, rows: string[] }> = {
  21: { loose: 'KUMARAGARDENSPOILTHEE', rows: [] },
  40: {
    loose: 'TEAPI',
    rows: [
      '...WORMS',
      'H.M....E',
      'A.ORANGE',
      'R.U....D',
      'VINES..S',
      'E.D.O...',
      'S..RIDGE',
      'T...L...'
    ]
  },
  72: {
    loose: 'TEAPI',
    rows: [
      '.G...........',
      'HARVEST......',
      '.R......P....',
      '.D..V...U....',
      '.E..I..ORANGE',
      '.N..N...P....',
      'RIDGE.C.L...S',
      '.N..STORE...E',
      '.G.R..M..G..E',
      '...O..P.MOUND',
      '...O..O..L..S',
      '...T..SPADE..',
      '.BASKET......'
    ]
  }
};

export function practice (size: Size): Grid {
  const { loose, rows } = layouts[size];
  const placed = rows.flatMap((row, y) => [...row].map((letter, x) => ({ letter, x, y }))).filter(({ letter }) => letter !== '.');
  const grid = new Grid([...placed.map(({ letter }) => letter), ...loose].map((letter, id) => ({ id, letter })));
  placed.forEach((square, id) => { grid.move([id], square); });
  return grid;
}
