import type { Box, Point } from './view.ts';

/** How wide the tray and header are when they're beside the board, on a phone held sideways */
export const SIDE = 168;

export interface TrayLayout { readonly box: Box, readonly size: number, readonly pitch: number, readonly columns: number, readonly rows: number }

/** Fits a tray of so many letters into a board: along the bottom, or down the right if sideways. They shrink rather than scroll. */
export function layTray (count: number, board: Box, sideways: boolean, unit: number, header = 0): TrayLayout {
  const pad = 6 * unit;
  const width = sideways ? SIDE * unit : board.width;
  const most = sideways ? board.height - header : board.height * 0.36;
  const fit = (pitch: number): { columns: number, rows: number } => {
    const columns = Math.max(Math.floor((width - 2 * pad) / pitch), 1);
    return { columns, rows: Math.max(Math.ceil(count / columns), 1) };
  };
  let pitch = 48 * unit;
  while (pitch > 20 && fit(pitch).rows * pitch + 2 * pad > most) {
    pitch--;
  }
  const { columns, rows } = fit(pitch);
  const height = sideways ? most : rows * pitch + 2 * pad;
  const left = sideways ? board.left + board.width - width : board.left;
  return { box: { left, top: board.top + board.height - height, width, height }, size: pitch * 0.9, pitch, columns, rows };
}

/** The top left of a letter in the tray. The rows are centered. */
export function slotCorner (slot: number, { box, size, pitch, columns, rows }: TrayLayout, count: number): Point {
  const across = rows === 1 ? Math.max(count, 1) : columns;
  const left = box.left + (box.width - across * pitch) / 2 + (pitch - size) / 2;
  const top = box.top + (pitch - size) / 2 + 6 * (pitch / 48);
  return { x: left + (slot % columns) * pitch, y: top + Math.floor(slot / columns) * pitch };
}

/** Which slot is at a point in the tray, whether or not it has a letter */
export function slotAt ({ x, y }: Point, layout: TrayLayout, count: number): number {
  const first = slotCorner(0, layout, count);
  const gap = (layout.pitch - layout.size) / 2;
  const column = Math.floor((x - first.x + gap) / layout.pitch);
  const row = Math.floor((y - first.y + gap) / layout.pitch);
  return column < 0 || column >= layout.columns || row < 0 ? -1 : row * layout.columns + column;
}

/** The loose letters, in the order the player has them. There are no gaps. */
export class Tray {
  ids: number[] = [];

  /** Makes it hold just these. New ones go at the end. */
  update (loose: readonly number[]): void {
    this.ids = [...this.ids.filter((id) => loose.includes(id)), ...loose.filter((id) => !this.ids.includes(id))];
  }

  swap (a: number, b: number): void {
    this.ids = this.ids.map((id) => id === a ? b : id === b ? a : id);
  }
}
