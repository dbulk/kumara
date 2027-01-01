import assert from 'node:assert/strict';
import { test } from 'node:test';
import './browser.ts';
import { Gestures } from '../src/gestures.ts';

/** Records what a series of pointer events is taken for. Anything left of x = 100 can be dragged. */
function record (): { log: string[], element: HTMLElement, send: (type: string, id: number, x: number, y: number, button?: number, shiftKey?: boolean) => void } {
  const log: string[] = [];
  const element = document.createElement('div');
  element.setPointerCapture = () => {};
  new Gestures<string>(element, {
    find: ({ x }) => x < 100 ? 'letter' : null,
    tap: (_, found, _type, more) => { log.push(`${more ? 'more' : 'tap'} ${found ?? 'board'}`); },
    lift: (found) => { log.push(`lift ${found}`); },
    drag: () => {},
    drop: ({ x, y }) => { log.push(`drop ${x},${y}`); },
    cancel: () => { log.push('cancel'); },
    band: (from, to) => { log.push(`band ${from.x},${from.y} ${to.x},${to.y}`); },
    bandEnd: () => { log.push('band end'); },
    pan: (x, y) => { log.push(`pan ${x},${y}`); },
    zoom: (factor) => { log.push(`zoom ${factor}`); }
  });
  return {
    log,
    element,
    send (type, pointerId, clientX, clientY, button = 0, shiftKey = false) {
      element.dispatchEvent(Object.assign(new MouseEvent(`pointer${type}`, { clientX, clientY, button, shiftKey, bubbles: true }), { pointerId, pointerType: 'touch' }));
    }
  };
}

test('a finger that hardly moves is a tap', () => {
  const { log, send } = record();
  send('down', 1, 50, 50);
  send('move', 1, 53, 52);
  send('up', 1, 53, 52);
  assert.deepEqual(log, ['tap letter']);
});

test('one finger drags a letter, or pans where there is none', () => {
  const { log, send } = record();
  send('down', 1, 50, 50);
  send('move', 1, 70, 50);
  send('up', 1, 90, 60);
  send('down', 1, 150, 50);
  send('move', 1, 170, 50);
  send('up', 1, 170, 50);
  assert.deepEqual(log, ['lift letter', 'drop 90,60', 'pan 20,0']);
});

test('a second finger soon after makes it a pinch, and the letter goes back', () => {
  const { log, send } = record();
  send('down', 1, 50, 0);
  send('move', 1, 60, 0);
  send('down', 2, 160, 0);
  send('move', 2, 260, 0);
  send('up', 2, 260, 0);
  send('up', 1, 60, 0);
  assert.deepEqual(log, ['lift letter', 'cancel', 'pan 50,0', 'zoom 2']);
});

test('when the browser takes the pointer away, the letter goes back', () => {
  const { log, send } = record();
  send('down', 1, 50, 50);
  send('move', 1, 70, 50);
  send('cancel', 1, 70, 50);
  send('up', 1, 70, 50);
  assert.deepEqual(log, ['lift letter', 'cancel']);
});

test('with Shift, a drag from an empty square selects, one from a letter moves it, and a tap selects more', () => {
  const { log, send } = record();
  send('down', 1, 150, 50, 0, true);
  send('move', 1, 190, 80);
  send('up', 1, 190, 80);
  send('down', 1, 50, 50, 0, true);
  send('move', 1, 70, 50);
  send('up', 1, 70, 50);
  send('down', 1, 50, 50, 0, true);
  send('up', 1, 50, 50);
  assert.deepEqual(log, ['band 150,50 190,80', 'band end', 'lift letter', 'drop 70,50', 'more letter']);
});

test('the wheel zooms, by as much for a notch whether it counts in pixels or lines, and never pans', () => {
  const { log, element } = record();
  const wheel = (props: object): void => {
    element.dispatchEvent(Object.assign(new MouseEvent('wheel', { bubbles: true, cancelable: true }), { deltaX: 0, deltaY: 0, deltaMode: 0, ...props }));
  };
  wheel({ deltaY: -99 });
  wheel({ deltaY: -3, deltaMode: 1 });
  wheel({ deltaX: 50 });
  assert.deepEqual(log, [`zoom ${Math.exp(0.198)}`, `zoom ${Math.exp(0.198)}`]);
});
