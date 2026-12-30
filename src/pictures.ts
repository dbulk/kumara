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

/** Each player's when there are more than two, by number, and what they're called if they don't say. They're the skins kūmara come in. */
export const COLORS = ['Red', 'Gold', 'Purple', 'Orange'] as const;
export type Color = typeof COLORS[number];

const paint = (element: HTMLElement, color: Color | null): void => {
  if (color !== null) {
    element.style.setProperty('--skin', `var(--${color.toLowerCase()})`);
  }
};

/** The others' grids while playing: their shapes, and how many letters they have left to place */
export class Peeks {
  readonly element = el('div', { className: 'peeks' });
  private readonly shown = new Map<number, HTMLElement>();

  show (player: number, name: string | null, color: Color | null, squares: readonly Spot[], left: number): void {
    const picture = drawing(squares, 12);
    picture.setAttribute('role', 'img');
    picture.setAttribute('aria-label', name === null ? 'The shape of their grid' : `The shape of ${name}’s grid`);
    const peek = el('div', { className: 'peek' }, picture,
      ...name === null ? [el('p', {}, `They have ${left} left`)] : [el('p', { className: 'name' }, name), el('p', {}, `${left} left`)]);
    paint(peek, color);
    this.shown.set(player, peek);
    this.element.replaceChildren(...[...this.shown].sort(([a], [b]) => a - b).map(([, other]) => other));
  }

  /** Only these are still playing */
  keep (players: readonly number[]): void {
    for (const [player, peek] of this.shown) {
      if (!players.includes(player)) {
        peek.remove();
        this.shown.delete(player);
      }
    }
  }
}

/** A grid with its letters, for the end */
export function finalGrid (title: string, color: Color | null, { grid, loose }: Shown): HTMLElement {
  const picture = drawing(grid.map(([, x, y]) => [x, y]), 8);
  picture.setAttribute('role', 'img');
  picture.setAttribute('aria-label', `${title}: the final grid`);
  for (const [letter, x, y] of grid) {
    const text = document.createElementNS(NS, 'text');
    text.setAttribute('x', String(x + 0.5));
    text.setAttribute('y', String(y + 0.76));
    text.textContent = letter;
    picture.append(text);
  }
  const figure = el('figure', {}, el('figcaption', {}, title), picture, el('p', {}, loose === '' ? 'Every letter placed' : `Left over: ${[...loose].join(' ')}`));
  paint(figure, color);
  return figure;
}
