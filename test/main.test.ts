import assert from 'node:assert/strict';
import { test } from 'node:test';
import { look, press, wait } from './browser.ts';

await import('../src/main.ts'); // once there's a browser for it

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
