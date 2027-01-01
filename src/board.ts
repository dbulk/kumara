import { el, reducedMotion } from '@dbulk/game-shell';
import { Gestures } from './gestures.ts';
import { check, step, type Direction, type Faults, type Grid, type Square } from './grid.ts';
import { layTray, slotAt, slotCorner, Tray, type TrayLayout } from './tray.ts';
import { inside, View, type Box, type Point } from './view.ts';

const LIFT = 42; // px that what's dragged floats above a finger, or it would be hidden
const LIFT_TIME = 90; // ms it takes to rise
const EDGE = 34; // px from the edge where dragging pans the board
const EDGE_WAIT = 250; // ms there before it does, as letters from the tray cross that edge
const EDGE_SPEED = 0.45; // px a ms
const GLIDE = 130; // ms for a letter to get where it's going
const REACH = 22; // px from the middle of a handle that a finger still gets it

const KINDS = ['purple', 'gold', 'red', 'orange']; // of kūmara. They only look different.

/** Letters that move together. The first is the one that's put on a square. */
interface Held { readonly ids: readonly number[], readonly corner: Point, readonly size: number }

interface Drag {
  readonly held: Held;
  /** Where in the first letter it's held, in letters. A word can be held outside of that. */
  readonly grip: Point;
  readonly lift: number;
  readonly start: number;
  point: Point;
  last: number;
  /** When it got to the edge of the board */
  edge: number | null;
}

interface Spot { readonly x: number, readonly y: number, readonly size: number }

const arrows: Partial<Record<string, [Direction, number]>> = {
  ArrowUp: ['down', -1],
  ArrowDown: ['down', 1],
  ArrowLeft: ['across', -1],
  ArrowRight: ['across', 1]
};

export interface BoardHandlers {
  /** The player moved a letter, onto the grid or back to the tray */
  readonly onChange: (to: 'grid' | 'tray') => void;
  /** They tried to dig, but something was wrong */
  readonly onWrong: () => void;
  readonly onDig: () => void;
  readonly onReplant: (id: number) => void;
}

/** What the board needs to know of the game */
export interface Status {
  /** Null until the words have loaded */
  readonly isWord: ((word: string) => boolean) | null;
  /** Whether the next dig wins */
  readonly last: boolean;
  readonly canReplant: boolean;
}

/** Draws a grid with the tray of loose letters over its edge, and lets the player move them */
export class Board {
  readonly element = el('div', { className: 'board', role: 'group', ariaLabel: 'Your letters' });
  private grid: Grid | undefined;
  private readonly tray = new Tray();
  private readonly view = new View();
  private readonly gestures: Gestures<Held>;

  private readonly squares = el('div', { className: 'squares' });
  private readonly panel = el('div', { className: 'tray' });
  private readonly targets = el('div', { className: 'targets' });
  private readonly cursorBox = el('div', { className: 'cursor' });
  private readonly bandBox = el('div', { className: 'band', hidden: true });
  private readonly handles: Record<Direction, HTMLElement> = {
    across: el('div', { className: 'handle across' }),
    down: el('div', { className: 'handle down' })
  };
  private readonly digButton = el('button', { type: 'button', className: 'dig' });
  private readonly loadingText = el('p', {}, 'Loading the words…');
  private readonly finish = el('div', { className: 'finish' }, this.loadingText, this.digButton);
  private readonly replantButton = el('button', { type: 'button', className: 'replant' }, 'Replant');
  private readonly message = el('div', { className: 'message', role: 'status' });
  private readonly standing = el('p', { className: 'standing', role: 'status', hidden: true });
  private readonly handlers: BoardHandlers;
  private status: Status = { isWord: null, last: false, canReplant: false };
  /** What was wrong at the last dig, until a letter moves */
  private faults: Faults | null = null;
  private readonly tiles = new Map<number, HTMLElement>();
  private spots = new Map<number, Spot>();

  private width = 0;
  private height = 0;
  private unit = 1;
  private sideways = false;
  private header = 0;
  private layout: TrayLayout = layTray(0, { left: 0, top: 0, width: 0, height: 0 }, false, 1);

  private selected: readonly number[] = [];
  /** What was selected before a rectangle was drawn, which adds to it */
  private banded: readonly number[] | null = null;
  private cursor: Square = { x: 0, y: 0 };
  private direction: Direction = 'across';
  private typing = false; // whether the cursor shows
  private dragging: Drag | null = null;
  private frame = 0;

  constructor (handlers: BoardHandlers) {
    this.handlers = handlers;
    this.panel.append(this.finish);
    this.digButton.addEventListener('click', () => { this.dig(); });
    this.replantButton.addEventListener('click', () => {
      this.replantButton.blur();
      if (this.selected.length === 1) {
        this.replant(this.selected[0]);
      } else {
        this.say('Tap a letter first, or drag it here');
      }
    });
    const zoom = (factor: number) => (): void => {
      this.view.zoom(factor, middle(this.room));
      this.draw();
    };
    const buttons = [
      viewButton('−', 'Zoom out', zoom(1 / 1.25), 'zoom'),
      viewButton('+', 'Zoom in', zoom(1.25), 'zoom'),
      viewButton('Fit', 'Fit', () => { this.fit(); })
    ];
    this.element.append(this.squares, this.targets, this.cursorBox, this.bandBox, this.handles.across, this.handles.down, this.panel,
      el('div', { className: 'views' }, ...buttons), this.replantButton, this.message, this.standing);
    this.gestures = new Gestures<Held>(this.element, {
      find: this.find,
      tap: this.tap,
      lift: this.liftUp,
      drag: (point) => { if (this.dragging !== null) { this.dragging.point = point; } },
      drop: this.drop,
      cancel: () => { this.change(() => { this.endDrag(); }); },
      band: this.band,
      bandEnd: () => { this.banded = null; this.bandBox.hidden = true; },
      pan: (x, y) => { this.view.pan(x, y); this.draw(); },
      zoom: (factor, about) => { this.view.zoom(factor, about); this.draw(); }
    });
  }

  show (grid: Grid): void {
    this.stop();
    this.grid = grid;
    this.selected = [];
    this.cursor = { x: 0, y: 0 };
    this.direction = 'across';
    this.typing = false;
    this.faults = null;
    this.tray.ids = [];
    this.tiles.forEach((tile) => { tile.remove(); });
    this.tiles.clear();
    this.message.replaceChildren();
    this.matchTiles(grid);
    this.arrange();
    this.fit();
  }

  /** Call when letters were drawn or put back, or the status changed. What's being dragged stays in hand. */
  update (status: Status): void {
    this.status = status;
    const { grid } = this;
    if (grid === undefined) {
      return;
    }
    const drawn = this.matchTiles(grid);
    this.change(() => {});
    if (!reducedMotion()) {
      drawn.forEach((tile) => {
        const at = tile.style.transform;
        tile.animate?.([{ transform: `${at} scale(0)` }, { transform: `${at} scale(1.15)`, offset: 0.7 }, { transform: at }], 260);
      });
    }
  }

  /** Shows a few words for a moment */
  say (text: string): void {
    this.message.replaceChildren(el('span', {}, text));
  }

  /** Shows something for as long as it's so, or stops */
  notice (text: string | null): void {
    this.standing.textContent = text;
    this.standing.hidden = text === null;
  }

  /** Digs, or shows why not. Nothing says a word is wrong before this. */
  dig (): void {
    const { grid, status: { isWord } } = this;
    if (grid === undefined || isWord === null || grid.letters.length === 0) {
      return;
    }
    if (this.tray.ids.length > 0) {
      this.say('Place all your letters first');
      return;
    }
    const faults = check(grid, isWord);
    if (faults.joined && faults.wrong.length === 0) {
      this.handlers.onDig();
      return;
    }
    this.faults = faults;
    this.handlers.onWrong();
    const words = [...new Set(faults.wrong.map((run) => grid.spell(run)))];
    this.say(words.length > 1 ? `Not words: ${words.join(', ')}` : words.length === 1 ? `${words[0]} isn’t a word` : 'Join all the letters up');
    this.draw();
  }

  /** The order of the loose letters, for a saved game */
  get order (): readonly number[] {
    return this.tray.ids;
  }

  set order (ids: readonly number[]) {
    this.tray.ids = [...ids];
    this.change(() => {});
  }

  private replant (id: number): void {
    if (this.status.canReplant) {
      this.selected = [];
      this.handlers.onReplant(id);
    } else {
      this.say('There are too few letters in the bag');
    }
  }

  /** Makes tiles for new letters, which it returns, and drops the ones for letters that are gone */
  private matchTiles (grid: Grid): HTMLElement[] {
    const ids = new Set(grid.letters.map(({ id }) => id));
    for (const [id, tile] of this.tiles) {
      if (!ids.has(id)) {
        tile.remove();
        this.tiles.delete(id);
      }
    }
    return grid.letters.filter(({ id }) => !this.tiles.has(id)).map(({ id, letter }) => {
      const tile = el('div', { className: `tile ${KINDS[id % KINDS.length]}` });
      tile.dataset.letter = letter; // drawn by CSS, as the browser's find would highlight it if it were text
      this.tiles.set(id, tile);
      this.element.append(tile);
      return tile;
    });
  }

  /** Lets go of what's being dragged */
  stop (): void {
    this.gestures.stop();
  }

  /** Call when its size may have changed. The header is how much of its right side that takes, if it's over it. */
  resize (game: { width: number, height: number }, header: number): void {
    const { clientWidth: width, clientHeight: height } = this.element;
    if (width === 0 || height === 0) {
      return; // it isn't showing
    }
    this.stop();
    const first = this.width === 0;
    const centre = middle(this.room);
    this.width = width;
    this.height = height;
    this.unit = Math.max(1, Math.min(game.width / 1000, game.height / 800)); // --px in the shell's styles
    this.sideways = header > 0;
    this.header = header;
    this.arrange();
    if (first) {
      this.fit();
    } else {
      const now = middle(this.room);
      this.view.pan(now.x - centre.x, now.y - centre.y); // the same letters stay in the middle
      this.draw();
    }
  }

  /** Typing goes along the last arrow pressed. Enter digs, and a letter with Shift is replanted. Returns whether the key did something. */
  press (key: string, shift = false): boolean {
    const { grid } = this;
    if (grid === undefined || this.dragging !== null || this.banded !== null) {
      return false;
    }
    const arrow = arrows[key];
    if (arrow !== undefined) {
      const [direction, by] = arrow;
      this.type(() => {
        if (!shift && this.typing) {
          this.cursor = step(this.cursor, direction, by);
        }
        this.direction = direction;
      });
    } else if (key === 'Enter') {
      this.dig();
    } else if (shift && /^[a-z]$/i.test(key)) {
      const id = this.tray.ids.find((loose) => this.letter(loose) === key.toUpperCase());
      if (id !== undefined) {
        this.replant(id);
      }
    } else if (/^[a-z]$/i.test(key)) {
      this.type(() => { this.typeLetter(grid, key.toUpperCase()); });
    } else if (key === 'Backspace') {
      this.type(() => {
        if (grid.at(this.cursor) === undefined) {
          this.cursor = step(this.cursor, this.direction, -1);
        }
        this.takeAt(grid, this.cursor);
      });
    } else if (key === 'Delete') {
      this.type(() => { this.takeAt(grid, this.cursor); });
    } else {
      return false;
    }
    return true;
  }

  private typeLetter (grid: Grid, letter: string): void {
    const there = grid.at(this.cursor);
    if (there === undefined || this.letter(there) !== letter) {
      const id = this.tray.ids.find((loose) => this.letter(loose) === letter);
      if (id === undefined) {
        this.shake();
        return;
      }
      grid.move([id], this.cursor);
    }
    this.cursor = step(this.cursor, this.direction);
  }

  private takeAt (grid: Grid, square: Square): void {
    const id = grid.at(square);
    if (id !== undefined) {
      grid.lift(id);
    }
  }

  private type (action: () => void): void {
    this.change(() => {
      this.selected = [];
      action();
      this.typing = true;
      this.view.reveal(this.cursor, this.room);
    });
  }

  private shake (): void {
    if (!reducedMotion()) {
      const at = this.cursorBox.style.transform;
      this.cursorBox.animate?.([0, -4, 4, -3, 0].map((x) => ({ transform: `${at} translateX(${x}px)` })), 200);
    }
  }

  private letter (id: number): string {
    return this.grid?.letters.find((letter) => letter.id === id)?.letter ?? '';
  }

  /** The part of the board that the tray leaves clear */
  private get room (): Box {
    const { box } = this.layout;
    return this.sideways
      ? { left: 0, top: 0, width: this.width - box.width, height: this.height }
      : { left: 0, top: 0, width: this.width, height: this.height - box.height };
  }

  private fit (): void {
    this.change(() => { this.view.fit(this.grid?.placed ?? [], this.room, 44 * this.unit); }, true);
  }

  /** Makes a change, and has the letters it moves glide there. Ones that only moved with the view don't, unless it's all of them. */
  private change (action: () => void, all = false): void {
    const before = this.spots;
    const letters = this.grid?.letters;
    const squares = new Map([...this.tiles.keys()].map((id) => [id, this.grid?.where(id)]));
    const held = this.dragging?.held.ids ?? [];
    action();
    this.arrange();
    this.showDig();
    const moved = letters?.some(({ id }) => this.grid?.where(id) !== squares.get(id)) === true;
    if (moved || this.tray.ids.length > 0) {
      this.faults = null;
    }
    this.draw();
    if (moved) {
      const placed = letters?.some(({ id }) => this.grid?.where(id) !== undefined && this.grid.where(id) !== squares.get(id)) === true;
      this.handlers.onChange(placed ? 'grid' : 'tray');
    }
    if (reducedMotion()) {
      return;
    }
    for (const [id, to] of this.spots) {
      const square = this.grid?.where(id);
      if (!all && square !== undefined && square === squares.get(id) && !held.includes(id)) {
        continue;
      }
      const from = before.get(id);
      if (from !== undefined && Math.hypot(from.x - to.x, from.y - to.y) > 1) {
        const scale = from.size / to.size;
        this.tiles.get(id)?.animate?.([
          { transform: `translate(${from.x}px, ${from.y}px) scale(${scale})`, zIndex: 5 },
          { transform: `translate(${to.x}px, ${to.y}px)`, zIndex: 5 }
        ], { duration: GLIDE, easing: 'ease-out' });
      }
    }
  }

  /** Fits the tray to the letters in it */
  private arrange (): void {
    this.tray.update(this.grid?.letters.filter(({ id }) => this.grid?.where(id) === undefined).map(({ id }) => id) ?? []);
    const board = { left: 0, top: 0, width: this.width, height: this.height };
    this.layout = layTray(this.tray.ids.length, board, this.sideways, this.unit, this.header);
  }

  /** Dig is in the tray's place once that's empty */
  private showDig (): void {
    const { isWord, last } = this.status;
    this.finish.hidden = this.tray.ids.length > 0 || this.grid?.letters.length === 0;
    this.digButton.hidden = isWord === null;
    this.digButton.textContent = last ? 'Kūmara!' : 'Dig!';
    this.loadingText.hidden = isWord !== null;
  }

  private draw (): void {
    const { grid, view, layout } = this;
    if (grid === undefined || this.width === 0) {
      return;
    }
    this.squares.style.backgroundSize = `${view.cell}px ${view.cell}px`;
    this.squares.style.backgroundPosition = `${view.x}px ${view.y}px`;
    const { box } = layout;
    Object.assign(this.panel.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });

    const spots = new Map<number, Spot>();
    this.tray.ids.forEach((id, slot) => { spots.set(id, { ...slotCorner(slot, layout, this.tray.ids.length), size: layout.size }); });
    for (const { id } of grid.letters) {
      const square = grid.where(id);
      if (square !== undefined) {
        spots.set(id, { ...view.corner(square), size: view.cell });
      }
    }
    const held = this.dragging?.held.ids ?? [];
    if (this.dragging !== null) {
      const { x, y } = this.dragCorner(this.dragging);
      grid.targets(held, { x: 0, y: 0 }).forEach((square, i) => {
        spots.set(held[i], { x: x + square.x * view.cell, y: y + square.y * view.cell, size: view.cell });
      });
    }
    this.spots = spots;
    const swap = this.dragging === null ? undefined : this.displaced(this.dragging, grid);
    for (const [id, tile] of this.tiles) {
      const spot = spots.get(id);
      if (spot !== undefined) {
        place(tile, spot);
        tile.classList.toggle('loose', grid.where(id) === undefined);
        tile.classList.toggle('held', held.includes(id));
        tile.classList.toggle('wrong', this.faults?.wrong.some((run) => run.includes(id)) === true);
        tile.classList.toggle('selected', this.selected.includes(id));
        tile.classList.toggle('swap', id === swap);
      }
    }
    this.replantButton.ariaDisabled = String(!this.status.canReplant);
    this.replantButton.classList.toggle('over', this.dragging !== null && this.dropAt(this.dragging) === 'replant');
    this.drawTargets(grid);
    this.drawHandles(grid);
    this.cursorBox.hidden = !this.typing || this.dragging !== null;
    this.cursorBox.classList.toggle('down', this.direction === 'down');
    place(this.cursorBox, { ...view.corner(this.cursor), size: view.cell });
  }

  /** Where the letters would go if they were dropped now */
  private drawTargets (grid: Grid): void {
    const { dragging, view } = this;
    const over = dragging === null ? null : this.dropAt(dragging);
    this.panel.classList.toggle('over', over === 'tray');
    if (dragging === null || over === null || typeof over === 'string') {
      this.targets.replaceChildren();
      return;
    }
    const { ids } = dragging.held;
    this.targets.classList.toggle('blocked', !grid.fits(ids, over));
    const targets = grid.targets(ids, over);
    while (this.targets.childElementCount < targets.length) {
      this.targets.append(el('div'));
    }
    targets.forEach((square, i) => { place(this.targets.children[i] as HTMLElement, { ...view.corner(square), size: view.cell }); });
  }

  private drawHandles (grid: Grid): void {
    for (const direction of ['across', 'down'] as const) {
      const square = this.dragging === null ? this.handleSquare(grid, direction) : undefined;
      this.handles[direction].hidden = square === undefined;
      if (square !== undefined) {
        place(this.handles[direction], { ...this.view.corner(square), size: this.view.cell });
      }
    }
  }

  /** A word's handle is on the square before it, which is always empty */
  private handleSquare (grid: Grid, direction: Direction): Square | undefined {
    const run = this.handleRun(grid, direction);
    const first = run.length === 0 ? undefined : grid.where(run[0]);
    return first === undefined ? undefined : step(first, direction, -1);
  }

  /** The words of the selected letter, or the word that's selected */
  private handleRun (grid: Grid, direction: Direction): number[] {
    const [first] = this.selected;
    const run = first === undefined ? [] : grid.run(first, direction);
    return this.selected.length === 1 || (this.selected.length === run.length && this.selected.every((id) => run.includes(id))) ? run : [];
  }

  private looseAt (point: Point): number | undefined {
    return this.tray.ids[slotAt(point, this.layout, this.tray.ids.length)];
  }

  /** The loose letter that the one being dragged would swap with. One from the grid just goes at the end. */
  private swapWith (drag: Drag, grid: Grid): number | undefined {
    const [id] = drag.held.ids;
    const other = this.dropAt(drag) === 'tray' && grid.where(id) === undefined ? this.looseAt(this.aim(drag)) : undefined;
    return other === id ? undefined : other;
  }

  /** The letter that would make way if the one being dragged were dropped now */
  private displaced (drag: Drag, grid: Grid): number | undefined {
    const over = this.dropAt(drag);
    const other = over === null || typeof over === 'string' || drag.held.ids.length > 1 ? this.swapWith(drag, grid) : grid.at(over);
    return other === drag.held.ids[0] ? undefined : other;
  }

  private hold (ids: readonly number[]): Held | null {
    const spot = this.spots.get(ids[0]);
    return spot === undefined ? null : { ids, corner: spot, size: spot.size };
  }

  private readonly find = (point: Point): Held | null => {
    const { grid, layout, view } = this;
    if (grid === undefined) {
      return null;
    }
    if (inside(point, layout.box)) {
      const id = this.looseAt(point);
      return id === undefined ? null : this.hold([id]);
    }
    const id = grid.at(view.squareAt(point));
    if (id !== undefined) {
      // Any letter of several that are selected moves them all
      return this.hold(this.selected.length > 1 && this.selected.includes(id) ? [id, ...this.selected.filter((other) => other !== id)] : [id]);
    }
    for (const direction of ['across', 'down'] as const) {
      const square = this.handleSquare(grid, direction);
      if (square !== undefined) {
        const { x, y } = view.corner(square);
        if (Math.hypot(point.x - x - view.cell / 2, point.y - y - view.cell / 2) < Math.max(view.cell / 2, REACH)) {
          return this.hold(this.handleRun(grid, direction));
        }
      }
    }
    return null;
  };

  private readonly tap = (point: Point, found: Held | null, pointerType: string, more: boolean): void => {
    const { grid, selected } = this;
    if (grid === undefined) {
      return;
    }
    if (more && !inside(point, this.layout.box)) { // those in the tray are only moved one at a time
      if (found !== null) {
        const id = grid.at(this.view.squareAt(point));
        this.selectMore(grid, id === undefined ? found.ids : [id]); // or it's a handle, for its word
      }
      return;
    }
    this.change(() => {
      this.typing = false;
      if (found !== null) {
        const same = found.ids.length === selected.length && found.ids.every((id) => selected.includes(id));
        this.selected = same ? [] : found.ids;
        this.cursor = grid.where(found.ids[0]) ?? this.cursor;
      } else if (inside(point, this.layout.box)) {
        selected.forEach((id) => { grid.lift(id); });
        this.selected = [];
      } else {
        const square = this.view.squareAt(point);
        if (selected.length === 0) {
          this.cursor = square;
          this.typing = pointerType === 'mouse'; // there's a keyboard, most likely
        } else if (grid.move(selected, square)) {
          this.selected = [];
        }
      }
    });
  };

  /** The letters on the grid that are selected, as loose ones can't move with them */
  private selectedOn (grid: Grid): number[] {
    return this.selected.filter((id) => grid.where(id) !== undefined);
  }

  /** Adds letters to what's selected, or takes them out if they all were */
  private selectMore (grid: Grid, ids: readonly number[]): void {
    const before = this.selectedOn(grid);
    const others = before.filter((id) => !ids.includes(id));
    this.typing = false;
    this.selected = ids.every((id) => before.includes(id)) ? others : [...others, ...ids];
    this.draw();
  }

  /** Selects every letter that a rectangle touches, where the tray isn't over them */
  private readonly band = (from: Point, to: Point): void => {
    const { grid, room, view } = this;
    if (grid === undefined) {
      return;
    }
    const before = this.banded ??= this.selectedOn(grid);
    const within = ({ x, y }: Point): Point => ({
      x: Math.min(Math.max(x, room.left), room.left + room.width - 1),
      y: Math.min(Math.max(y, room.top), room.top + room.height - 1)
    });
    const [a, b] = [within(from), within(to)];
    const [left, top] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
    const [width, height] = [Math.abs(a.x - b.x), Math.abs(a.y - b.y)];
    const first = view.squareAt({ x: left, y: top });
    const last = view.squareAt({ x: left + width, y: top + height });
    const touched = grid.letters.map(({ id }) => id).filter((id) => {
      const square = grid.where(id);
      return square !== undefined && square.x >= first.x && square.x <= last.x && square.y >= first.y && square.y <= last.y;
    });
    this.typing = false;
    this.selected = [...new Set([...before, ...touched])];
    Object.assign(this.bandBox.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    this.bandBox.hidden = false;
    this.draw();
  };

  private readonly liftUp = (held: Held, from: Point, pointerType: string): void => {
    const now = performance.now();
    this.typing = false;
    this.selected = [];
    this.dragging = {
      held,
      grip: { x: (from.x - held.corner.x) / held.size, y: (from.y - held.corner.y) / held.size },
      lift: pointerType === 'mouse' ? 0 : LIFT,
      start: now,
      point: from,
      last: now,
      edge: null
    };
    this.frame = requestAnimationFrame(this.tick);
  };

  /** Each frame of a drag, as it rises and pans the board even while the pointer is still */
  private readonly tick = (): void => {
    const { dragging } = this;
    if (dragging === null) {
      return;
    }
    const now = performance.now();
    const aim = this.aim(dragging);
    const { left, top, width, height } = this.room;
    const toward = (at: number, start: number, length: number): number => at < start + EDGE ? 1 : at > start + length - EDGE ? -1 : 0;
    const x = toward(aim.x, left, width);
    const y = toward(aim.y, top, height);
    if ((x === 0 && y === 0) || !inside(aim, this.room)) {
      dragging.edge = null;
    } else {
      dragging.edge ??= now;
      if (now - dragging.edge > EDGE_WAIT) {
        const by = EDGE_SPEED * Math.min(now - dragging.last, 50);
        this.view.pan(x * by, y * by);
      }
    }
    dragging.last = now;
    this.draw();
    this.frame = requestAnimationFrame(this.tick);
  };

  private endDrag (): void {
    cancelAnimationFrame(this.frame);
    this.dragging = null;
  }

  /** Where it's held, once it has risen above the finger */
  private aim ({ point, lift, start }: Drag): Point {
    return { x: point.x, y: point.y - lift * Math.min((performance.now() - start) / LIFT_TIME, 1) };
  }

  private dragCorner (drag: Drag): Point {
    const { x, y } = this.aim(drag);
    return { x: x - drag.grip.x * this.view.cell, y: y - drag.grip.y * this.view.cell };
  }

  /** What it's over: a square for the first letter, the tray, Replant if it's one letter, or nothing */
  private dropAt (drag: Drag): Square | 'tray' | 'replant' | null {
    const aim = this.aim(drag);
    const { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = this.replantButton;
    if (drag.held.ids.length === 1 && this.status.canReplant && inside(aim, { left, top, width, height })) {
      return 'replant';
    }
    if (inside(aim, this.layout.box)) {
      return 'tray';
    }
    const { x, y } = this.dragCorner(drag);
    const half = this.view.cell / 2;
    return inside(aim, this.room) ? this.view.squareAt({ x: x + half, y: y + half }) : null;
  }

  private readonly drop = (point: Point): void => {
    const { dragging, grid } = this;
    if (dragging === null || grid === undefined) {
      return;
    }
    dragging.point = point;
    const { ids } = dragging.held;
    const to = this.dropAt(dragging);
    const swap = this.swapWith(dragging, grid);
    this.change(() => {
      this.endDrag();
      if (swap !== undefined) {
        this.tray.swap(ids[0], swap);
      } else if (to === 'tray') {
        ids.forEach((id) => { grid.lift(id); });
      } else if (to !== 'replant' && (to === null || !grid.move(ids, to)) && ids.length > 1) {
        this.selected = ids; // still, to try again
      }
    });
    if (to === 'replant') {
      this.replant(ids[0]);
    }
  };
}

const middle = ({ left, top, width, height }: Box): Point => ({ x: left + width / 2, y: top + height / 2 });

function viewButton (text: string, ariaLabel: string, onClick: () => void, className = ''): HTMLButtonElement {
  const button = el('button', { type: 'button', className, ariaLabel }, text);
  button.addEventListener('click', () => {
    button.blur(); // or it would take Space and Enter from the game
    onClick();
  });
  return button;
}

function place (element: HTMLElement, { x, y, size }: Spot): void {
  element.style.transform = `translate(${x}px, ${y}px)`;
  element.style.setProperty('--size', `${size}px`);
}
