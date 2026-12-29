import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { encodeWords, UK, US, Words } from '../src/words.ts';

const words = new Words(readFileSync(new URL('../src/words.txt', import.meta.url), 'utf8'));

test('words come back as they were packed', () => {
  const packed = new Words(encodeWords([
    { word: 'colour', regions: UK, level: 1 }, { word: 'colours', regions: UK, level: 2 }, { word: 'zap', regions: US | UK, level: 0 }
  ]));
  assert.ok(packed.has('COLOURS', 'uk') && !packed.has('COLOURS', 'us'));
  assert.ok(packed.has('ZAP', 'us') && !packed.has('ZA', 'us'));
  assert.deepEqual(packed.known('uk', 1), ['colour']);
  assert.deepEqual(packed.known('uk', 3), ['colour', 'colours']);
});

test('US and UK English differ', () => {
  for (const [word, us, uk] of [['color', true, false], ['colour', false, true], ['grey', true, true], ['garden', true, true], ['jandal', true, true]] as const) {
    assert.deepEqual([words.has(word, 'us'), words.has(word, 'uk')], [us, uk], word);
  }
});

test('abbreviations are not words', () => {
  for (const word of ['cs', 'mb', 'lx', 'xyz']) {
    assert.ok(!words.has(word, 'us') && !words.has(word, 'uk'), word);
  }
});

test('the simulated player knows more words at each level, and no crude ones', () => {
  const known = [1, 2, 3].map((level) => new Set(words.known('uk', level)));
  assert.ok(known[0].size > 30000 && known[1].size > known[0].size && known[2].size > known[1].size);
  assert.ok(known[2].has('garden') && !known[2].has('shit') && words.has('shit', 'uk'));
});
