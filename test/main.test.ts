import assert from 'node:assert/strict';
import { test } from 'node:test';
import { look, press, wait } from './browser.ts';

await import('../src/main.ts'); // once there's a browser for it

for (const side of ['clientWidth', 'clientHeight']) {
  Object.defineProperty(HTMLElement.prototype, side, { get: () => 600 }); // jsdom lays nothing out
}

type Kumara = HTMLElement & { state: string };

function open (): Kumara {
  const element = document.createElement('kumara-game') as Kumara;
  document.body.replaceChildren(element);
  wait(1);
  return element;
}

test('it opens on the start screen, and Play shows the board', () => {
  const element = open();
  assert.equal(element.state, 'title');
  assert.equal(look(element).title, 'Kūmara');
  look(element).click('Play');
  assert.equal(element.state, 'playing');
  assert.ok(element.shadowRoot?.querySelector('.page:not([hidden]) .board'));
});

test('a paused game can be left for the menu, and resumed from there', () => {
  const element = open();
  look(element).click('Play');
  press('Escape');
  assert.equal(element.state, 'paused');
  assert.equal(look(element).title, 'Paused');
  wait(1);
  look(element).click('Menu');
  assert.equal(element.state, 'title');
  look(element).click('Resume');
  assert.equal(element.state, 'playing');
});

test('typing puts letters from the tray on the board, and Backspace takes them back', () => {
  const element = open();
  look(element).click('Play');
  const loose = (): number => element.shadowRoot?.querySelectorAll('.tile.loose').length ?? 0;
  assert.equal(loose(), 21);
  press('k');
  press('u');
  assert.equal(loose(), 19);
  press('z'); // there isn't one
  assert.equal(loose(), 19);
  press('Backspace');
  assert.equal(loose(), 20);
});
