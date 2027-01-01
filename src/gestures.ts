import type { Point } from './view.ts';

const SLOP = 7; // px a pointer can move and still be a tap
const PINCH_WITHIN = 250; // ms after a drag began in which a second finger makes it a pinch instead

export interface Handlers<T> {
  /** What's there to drag, if anything */
  find: (point: Point) => T | null;
  /** With Shift held, it's to select more */
  tap: (point: Point, found: T | null, pointerType: string, more: boolean) => void;
  lift: (found: T, from: Point, pointerType: string) => void;
  drag: (point: Point) => void;
  drop: (point: Point) => void;
  /** Puts back what was being dragged */
  cancel: () => void;
  /** Draws a rectangle around what to select */
  band: (from: Point, to: Point) => void;
  bandEnd: () => void;
  pan: (x: number, y: number) => void;
  zoom: (factor: number, about: Point) => void;
}

type Doing<T> =
  | { readonly type: 'press', readonly found: T | null, readonly more: boolean }
  | { readonly type: 'drag', readonly since: number }
  | { readonly type: 'band' }
  | { readonly type: 'pan' }
  | { readonly type: 'none' }; // until every finger is up

/** Tells taps, drags, pans and pinches apart. One finger drags what's under it, or pans, or with Shift selects. Two pan and zoom. */
export class Gestures<T> {
  private readonly element: HTMLElement;
  private readonly handlers: Handlers<T>;
  private readonly pointers = new Map<number, Point>();
  private from: Point = { x: 0, y: 0 };
  private doing: Doing<T> = { type: 'none' };

  constructor (element: HTMLElement, handlers: Handlers<T>) {
    this.element = element;
    this.handlers = handlers;
    element.addEventListener('pointerdown', this.down);
    element.addEventListener('pointermove', this.move);
    element.addEventListener('pointerup', this.up);
    element.addEventListener('pointercancel', this.lose);
    element.addEventListener('wheel', this.wheel, { passive: false });
  }

  /** Lets go of everything, such as for a pause */
  stop (): void {
    if (this.doing.type === 'drag') {
      this.handlers.cancel();
    } else if (this.doing.type === 'band') {
      this.handlers.bandEnd();
    }
    this.pointers.clear();
    this.doing = { type: 'none' };
  }

  private point ({ clientX, clientY }: MouseEvent): Point {
    const { left, top } = this.element.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  }

  private readonly down = (event: PointerEvent): void => {
    if (event.button > 1 || (event.target as Element).closest('button') !== null) {
      return;
    }
    const point = this.point(event);
    if (this.pointers.size === 0) {
      this.from = point;
      // The middle button pans wherever it is
      this.doing = event.button === 1 ? { type: 'pan' } : { type: 'press', found: this.handlers.find(point), more: event.shiftKey };
      if (event.button === 1) {
        event.preventDefault(); // or some browsers scroll
      }
    } else if (this.pointers.size === 1 && this.doing.type !== 'band') {
      if (this.doing.type === 'drag') {
        if (event.timeStamp - this.doing.since > PINCH_WITHIN) {
          return; // a palm, most likely
        }
        this.handlers.cancel(); // the first finger only slipped before the second was down
      }
      this.doing = { type: 'pan' };
    } else {
      return;
    }
    this.pointers.set(event.pointerId, point);
    this.element.setPointerCapture(event.pointerId);
  };

  private readonly move = (event: PointerEvent): void => {
    const last = this.pointers.get(event.pointerId);
    if (last === undefined) {
      return;
    }
    const point = this.point(event);
    if (this.doing.type === 'press') {
      if (Math.hypot(point.x - this.from.x, point.y - this.from.y) < SLOP) {
        return;
      }
      const { found, more } = this.doing;
      if (found === null) {
        this.doing = { type: more ? 'band' : 'pan' };
      } else {
        this.doing = { type: 'drag', since: event.timeStamp };
        this.handlers.lift(found, this.from, event.pointerType);
      }
    }
    this.pointers.set(event.pointerId, point);
    if (this.doing.type === 'drag') {
      this.handlers.drag(point);
    } else if (this.doing.type === 'band') {
      this.handlers.band(this.from, point);
    } else if (this.doing.type === 'pan') {
      const other = [...this.pointers].find(([id]) => id !== event.pointerId)?.[1];
      if (other === undefined) {
        this.handlers.pan(point.x - last.x, point.y - last.y);
      } else {
        const apart = (a: Point): number => Math.max(Math.hypot(a.x - other.x, a.y - other.y), 1);
        this.handlers.pan((point.x - last.x) / 2, (point.y - last.y) / 2);
        this.handlers.zoom(apart(point) / apart(last), { x: (point.x + other.x) / 2, y: (point.y + other.y) / 2 });
      }
    }
  };

  private readonly up = (event: PointerEvent): void => {
    if (!this.pointers.delete(event.pointerId)) {
      return;
    }
    const { doing } = this;
    if (this.pointers.size === 0) {
      this.doing = { type: 'none' };
    }
    if (doing.type === 'press') {
      this.handlers.tap(this.from, doing.found, event.pointerType, doing.more);
    } else if (doing.type === 'drag') {
      this.handlers.drop(this.point(event));
    } else if (doing.type === 'band') {
      this.handlers.bandEnd();
    }
  };

  private readonly lose = (event: PointerEvent): void => {
    if (this.pointers.has(event.pointerId)) {
      this.stop();
    }
  };

  /** A mouse's wheel zooms. So do two fingers on a trackpad, as nothing tells them apart. Pinching them comes as a wheel with Ctrl held. */
  private readonly wheel = (event: WheelEvent): void => {
    event.preventDefault();
    const by = event.deltaY * (event.deltaMode === 1 ? 33 : 1); // some browsers count in lines, three to a notch
    const pinch = event.ctrlKey || event.metaKey;
    const [most, speed] = pinch ? [30, 0.01] : [120, 0.002]; // a notch is about 100, far more than a pinch
    if (by !== 0) {
      this.handlers.zoom(Math.exp(-Math.min(Math.max(by, -most), most) * speed), this.point(event));
    }
  };
}
