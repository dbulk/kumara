import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layTray, slotAt, slotCorner, Tray } from '../src/tray.ts';
import { View } from '../src/view.ts';

test('zooming keeps what is under the fingers there', () => {
  const view = new View();
  view.pan(13, -40);
  const point = { x: 200, y: 120 };
  const before = view.squareAt(point);
  view.zoom(1.5, point);
  assert.equal(view.cell, 66);
  assert.deepEqual(view.squareAt(point), before);
});

test('fitting shows every letter', () => {
  const view = new View();
  const box = { left: 0, top: 0, width: 375, height: 400 };
  view.fit([{ x: -4, y: 2 }, { x: 14, y: 9 }], box, 44);
  const first = view.corner({ x: -4, y: 2 });
  const last = view.corner({ x: 15, y: 10 });
  assert.ok(first.x >= 0 && first.y >= 0 && last.x <= 375 && last.y <= 400);
});

for (const [name, width, height, sideways, header] of [
  ['a phone upright', 375, 560, false, 0], ['a phone sideways', 740, 340, true, 54], ['a desktop', 1400, 850, false, 0]
] as const) {
  for (const count of [21, 40, 72]) {
    test(`${count} letters fit in the tray on ${name}, without overlapping`, () => {
      const layout = layTray(count, { left: 0, top: 0, width, height }, sideways, 1, header);
      const { box, size } = layout;
      const corners = Array.from({ length: count }, (_, slot) => slotCorner(slot, layout, count));
      for (const { x, y } of corners) {
        assert.ok(x >= box.left && x + size <= box.left + box.width && y >= box.top && y + size <= box.top + box.height + 0.01);
      }
      assert.deepEqual(corners.map(({ x, y }) => slotAt({ x: x + 1, y: y + 1 }, layout, count)), corners.map((_, slot) => slot));
      assert.equal(new Set(corners.map(({ x, y }) => `${x},${y}`)).size, count);
      assert.ok(size >= 18, `letters are ${size}px`);
    });
  }
}

test('the tray closes up when a letter leaves, and new ones go at the end', () => {
  const tray = new Tray();
  tray.update([1, 2, 3, 4]);
  tray.update([1, 3, 4]);
  assert.deepEqual(tray.ids, [1, 3, 4]);
  tray.update([1, 2, 3, 4]);
  assert.deepEqual(tray.ids, [1, 3, 4, 2]);
});

test('swapped letters keep their new places', () => {
  const tray = new Tray();
  tray.update([1, 2, 3]);
  tray.swap(1, 3);
  tray.update([1, 2, 3, 4]);
  assert.deepEqual(tray.ids, [3, 2, 1, 4]);
});
