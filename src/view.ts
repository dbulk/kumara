import type { Square } from './grid.ts';

export interface Point { readonly x: number, readonly y: number }
export interface Box { readonly left: number, readonly top: number, readonly width: number, readonly height: number }

export const inside = ({ x, y }: Point, { left, top, width, height }: Box): boolean =>
  x >= left && x < left + width && y >= top && y < top + height;

const SMALLEST = 14; // px, for a square
const LARGEST = 90;

/** The part of the endless grid that shows, and how large. Points are in px from the top left of the board. */
export class View {
  /** How wide a square is */
  cell = 44;
  /** Where the corner of square 0, 0 is */
  x = 0;
  y = 0;

  squareAt ({ x, y }: Point): Square {
    return { x: Math.floor((x - this.x) / this.cell), y: Math.floor((y - this.y) / this.cell) };
  }

  /** The top left of a square */
  corner ({ x, y }: Square): Point {
    return { x: this.x + x * this.cell, y: this.y + y * this.cell };
  }

  pan (x: number, y: number): void {
    this.x += x;
    this.y += y;
  }

  /** Zooms, with what's under the point staying there */
  zoom (factor: number, { x, y }: Point): void {
    const cell = Math.min(Math.max(this.cell * factor, SMALLEST), LARGEST);
    const scale = cell / this.cell;
    this.x = x - (x - this.x) * scale;
    this.y = y - (y - this.y) * scale;
    this.cell = cell;
  }

  /** Shows all of these squares with one to spare around them, no larger than asked for */
  fit (squares: readonly Square[], { left, top, width, height }: Box, largest: number): void {
    const xs = squares.length === 0 ? [0] : squares.map(({ x }) => x);
    const ys = squares.length === 0 ? [0] : squares.map(({ y }) => y);
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    const across = Math.max(...xs) - x + 1;
    const down = Math.max(...ys) - y + 1;
    this.cell = Math.max(Math.min(largest, width / (across + 2), height / (down + 2)), SMALLEST);
    this.x = left + width / 2 - (x + across / 2) * this.cell;
    this.y = top + height / 2 - (y + down / 2) * this.cell;
  }

  /** Pans just enough for a square to show */
  reveal (square: Square, { left, top, width, height }: Box): void {
    const { x, y } = this.corner(square);
    const by = (at: number, start: number, length: number): number =>
      Math.max(start + this.cell / 2 - at, 0) || Math.min(start + length - this.cell * 1.5 - at, 0);
    this.pan(by(x, left, width), by(y, top, height));
  }
}
