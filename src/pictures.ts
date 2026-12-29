import { el } from '@dbulk/game-shell';
import type { Shown } from './table.ts';

type Spot = readonly [x: number, y: number];

const NS = 'http://www.w3.org/2000/svg';

/** A drawing with a unit for each square, showing all of these and no fewer than so many across */
function drawing (spots: readonly Spot[], least: number): SVGSVGElement {
  const xs = spots.length === 0 ? [0] : spots.map(([x]) => x);
  const ys = spots.length === 0 ? [0] : spots.map(([, y]) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [across, down] = [Math.max(...xs) - left + 1, Math.max(...ys) - top + 1];
  const [width, height] = [Math.max(across, least), Math.max(down, least)];
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `${left - (width - across) / 2} ${top - (height - down) / 2} ${width} ${height}`);
  const tiles = document.createElementNS(NS, 'path');
  tiles.setAttribute('d', spots.map(([x, y]) => `M${x + 0.04} ${y + 0.04}h.92v.92h-.92z`).join(''));
  svg.append(tiles);
  return svg;
}

/** The other player's grid while playing: its shape, and how many letters they have left to place */
export class Peek {
  readonly element = el('div', { className: 'peek' });

  show (squares: readonly Spot[], left: number): void {
    const picture = drawing(squares, 12);
    picture.setAttribute('role', 'img');
    picture.setAttribute('aria-label', 'The shape of their grid');
    this.element.replaceChildren(picture, el('p', {}, `They have ${left} left`));
  }
}

/** A grid with its letters, for the end */
export function finalGrid (name: string, { grid, loose }: Shown): HTMLElement {
  const picture = drawing(grid.map(([, x, y]) => [x, y]), 8);
  picture.setAttribute('role', 'img');
  picture.setAttribute('aria-label', `${name}: the final grid`);
  for (const [letter, x, y] of grid) {
    const text = document.createElementNS(NS, 'text');
    text.setAttribute('x', String(x + 0.5));
    text.setAttribute('y', String(y + 0.76));
    text.textContent = letter;
    picture.append(text);
  }
  return el('figure', {}, el('figcaption', {}, name), picture, el('p', {}, loose === '' ? 'Every letter placed' : `Left over: ${[...loose].join(' ')}`));
}
