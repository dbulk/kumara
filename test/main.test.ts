import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GameRoom, type Sending } from '../src/room.ts';
import type { Room, Rooms } from '../src/online.ts';
import { look, press, settle, wait } from './browser.ts';

await import('../src/main.ts'); // once there's a browser for it

for (const side of ['clientWidth', 'clientHeight']) {
  Object.defineProperty(HTMLElement.prototype, side, { get: () => 600 }); // jsdom lays nothing out
}

const wordFile = readFileSync(new URL('../src/words.txt', import.meta.url), 'utf8');
let online = true;
globalThis.fetch = () => online ? Promise.resolve(new Response(wordFile)) : Promise.reject(new Error('offline'));

/** A simulated player that never gets round to anything. rival.test.ts has one that does. */
globalThis.Worker = class { postMessage (): void {} terminate (): void {} } as unknown as typeof Worker;

type Kumara = HTMLElement & { state: string, rooms?: Rooms };

async function open (keep = false): Promise<Kumara> {
  document.body.replaceChildren(); // the last one saves as it goes
  if (!keep) {
    localStorage.clear();
  }
  const element = document.createElement('kumara-game') as Kumara;
  document.body.replaceChildren(element);
  wait(1);
  await settle();
  await settle();
  return element;
}

const find = (element: Kumara, selector: string): HTMLElement[] => [...element.shadowRoot?.querySelectorAll<HTMLElement>(selector) ?? []];
const loose = (element: Kumara): string => find(element, '.tile.loose').map((tile) => tile.dataset.letter).join('');
const bag = (element: Kumara): string => find(element, '.bag')[0].textContent ?? '';

interface Saved { table: { hands: Array<Array<{ id: number, letter: string }>>, bag: string[] }, grid: number[][], tray: number[] }
const saved = (): Saved => JSON.parse(localStorage.getItem('kumara:game') ?? 'null') as Saved;

/** Starts a game, then opens it again with these letters and this bag */
async function deal (letters: string, inBag: string): Promise<Kumara> {
  look(await open()).click('Play');
  const game = saved();
  game.table.hands[0] = [...letters].map((letter, id) => ({ id, letter }));
  game.table.bag = [...inBag];
  document.body.replaceChildren();
  localStorage.setItem('kumara:game', JSON.stringify({ ...game, grid: [], tray: [] }));
  const element = await open(true);
  look(element).click('Resume');
  return element;
}

const type = (letters: string): void => { [...letters].forEach((letter) => { press(letter); }); };

test('it opens on the start screen, and Play deals', async () => {
  const element = await open();
  assert.equal(element.state, 'title');
  assert.equal(look(element).title, 'Kūmara');
  look(element).click('Play');
  assert.equal(element.state, 'playing');
  assert.equal(loose(element).length, 21);
});

test('a short game has fewer letters', async () => {
  const element = await open();
  look(element).click('Short');
  look(element).click('Play');
  assert.equal(loose(element).length, 15);
});

test('a paused game hides its letters, and can be left for the menu and resumed from there', async () => {
  const element = await open();
  look(element).click('Play');
  const letters = loose(element);
  press('Escape');
  assert.equal(look(element).title, 'Paused');
  assert.equal(find(element, '.board.covered').length, 1);
  wait(1);
  look(element).click('Menu');
  await settle();
  look(element).click('Resume');
  assert.equal(element.state, 'playing');
  assert.equal(find(element, '.board.covered').length, 0);
  assert.equal(loose(element), letters);
});

test('typing puts letters from the tray on the board, and Backspace takes them back', async () => {
  const element = await deal('CATS', 'EEE');
  type('caz'); // there's no Z
  assert.equal(loose(element), 'TS');
  press('Backspace');
  assert.equal(loose(element).length, 3);
});

test('with all the letters in words, digging draws another', async () => {
  const element = await deal('CAT', 'EES');
  assert.equal(find(element, '.finish:not([hidden])').length, 0);
  type('cat');
  look(element).click('Dig!');
  assert.equal(loose(element), 'S');
  assert.equal(find(element, '.tile').length, 4);
  assert.equal(bag(element), '1 in the bag');
});

const message = (element: Kumara): string => find(element, '.message')[0].textContent ?? '';

test('words are only checked at the dig, and stay marked until a letter moves', async () => {
  const element = await deal('CTA', 'EES');
  type('cta');
  assert.equal(find(element, '.tile.wrong').length, 0);
  look(element).click('Dig!');
  assert.equal(find(element, '.tile.wrong').length, 3);
  assert.equal(message(element), 'CTA isn’t a word');
  assert.equal(bag(element), '3 in the bag');
  press('Backspace');
  assert.equal(find(element, '.tile.wrong').length, 0);
});

test('letters that are not joined up cannot be dug with', async () => {
  const element = await deal('ATON', 'EES');
  type('at');
  press('ArrowRight');
  type('on');
  press('Enter');
  assert.equal(message(element), 'Join all the letters up');
  assert.equal(bag(element), '3 in the bag');
});

test('replanting puts a letter back for three', async () => {
  const element = await deal('CAT', 'EEES');
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'C', shiftKey: true, bubbles: true }));
  assert.equal(loose(element), 'ATEES');
  assert.equal(bag(element), '2 in the bag');
});

test('using up the bag wins, and leaves nothing to resume', async () => {
  const element = await deal('CAT', '');
  type('cat');
  look(element).click('Kūmara!');
  assert.equal(look(element).title, 'Kūmara!');
  assert.equal(find(element, 'dialog .finals text').map((letter) => letter.textContent).join(''), 'CAT');
  assert.equal(element.state, 'over');
  assert.equal(saved(), null);
});

test('a game survives closing the page', async () => {
  const before = await open();
  look(before).click('Play');
  press(loose(before)[0]);
  const letters = loose(before);
  document.body.replaceChildren();
  const element = await open(true);
  look(element).click('Resume');
  assert.equal(loose(element), letters);
  assert.equal(find(element, '.tile:not(.loose)').length, 1);
});

test('without the words it says so, and tries again', async () => {
  online = false;
  const element = await open();
  look(element).click('Play');
  await settle();
  assert.equal(look(element).title, 'No words');
  online = true;
  wait(1);
  look(element).click('Try Again');
  await settle();
  assert.equal(element.state, 'playing');
});

/** A page that connects this player, 0, to a room whose others are played by hand */
class Host implements Rooms {
  readonly invited = null;
  room: GameRoom | null = null;
  private readonly connection: Room = {
    code: 'abc', link: 'https://example.com/?room=abc', onmessage: null, onclose: null, leave () {},
    send: (message) => { this.pass(this.server.receive(0, message, 0)); }
  };

  get server (): GameRoom {
    assert.ok(this.room !== null);
    return this.room;
  }

  async create (options: object): Promise<Room> {
    this.room = GameRoom.create(options, 1);
    const joined = this.server.join('0', 0);
    setImmediate(() => { this.pass(joined?.sendings ?? []); });
    return this.connection;
  }

  async join (): Promise<Room> {
    throw new Error('It has gone');
  }

  come (key: string): void {
    this.pass(this.server.join(key, 0)?.sendings ?? []);
  }

  send (player: number, message: object): void {
    this.pass(this.server.receive(player, JSON.stringify(message), 0));
  }

  private pass (sendings: readonly Sending[]): void {
    sendings.filter(({ to }) => to === 0).forEach(({ message }) => { this.connection.onmessage?.(message); });
  }
}

async function openRoom (players: string): Promise<{ element: Kumara, host: Host }> {
  const element = await open();
  const host = new Host();
  element.rooms = host;
  await settle();
  look(element).click(players);
  look(element).click('Play');
  await settle();
  await settle();
  wait(1);
  return { element, host };
}

const peeks = (element: Kumara): string[] => find(element, '.peek').map((peek) => peek.textContent ?? '');

test('a room for four can be started by its maker with three, and goes on when one leaves', async () => {
  const { element, host } = await openRoom('4');
  assert.equal(look(element).title, 'Play with friends');
  host.come('1');
  host.come('2');
  assert.equal(look(element).title, '3 of 4 are here');
  host.send(1, { type: 'ready', ready: true });
  host.send(2, { type: 'ready', ready: true });
  wait(1);
  look(element).click('Start Now');
  assert.equal(element.state, 'playing');
  assert.deepEqual(peeks(element), ['Gold21 left', 'Purple21 left']);
  host.send(1, { type: 'leave' });
  assert.equal(message(element), 'Gold has left the game');
  assert.deepEqual(peeks(element), ['Purple21 left']);
  host.send(2, { type: 'leave' });
  assert.equal(look(element).title, 'Everyone else left, so you win');
});

test('with only two they have no names', async () => {
  const { element, host } = await openRoom('2 Players');
  host.come('1');
  assert.equal(look(element).title, 'You’re both here');
  wait(1);
  look(element).click('Start');
  host.send(1, { type: 'ready', ready: true });
  assert.deepEqual(peeks(element), ['They have 21 left']);
  host.send(1, { type: 'leave' });
  assert.equal(look(element).title, 'They left, so you win');
});

test('names are used where there are any, and one being typed survives someone coming', async () => {
  const { element, host } = await openRoom('3');
  const box = (): HTMLInputElement => find(element, 'dialog input[type=text]')[0] as HTMLInputElement;
  box().focus();
  box().value = 'Ana';
  host.come('1');
  host.send(1, { type: 'name', name: 'Sam' });
  assert.equal(box().value, 'Ana');
  assert.equal(element.shadowRoot?.activeElement, box());
  assert.match(look(element).text, /You’re Red, with Sam\./);
  wait(1);
  box().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
  assert.equal(element.state, 'paused');
  host.come('2');
  wait(1);
  look(element).click('Start');
  assert.equal(host.server.state.seats[0]?.name, 'Ana');
  assert.equal(localStorage.getItem('kumara:name'), '"Ana"');
  host.send(1, { type: 'ready', ready: true });
  host.send(2, { type: 'ready', ready: true });
  assert.deepEqual(peeks(element), ['Sam21 left', 'Purple21 left']);
});
