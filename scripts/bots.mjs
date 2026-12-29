// Plays simulated players against each other, to tune the bag, the letter mix and the levels:
// node scripts/bots.mjs [games] [full|short] [level] [level]. With one level it plays alone.
/* global console, performance, process, URL */
import { readFileSync } from 'node:fs';
import { playOut } from '../test/playout.ts';
import { Words } from '../src/words.ts';

const [games = '10', length = 'full', ...levels] = process.argv.slice(2);
const words = new Words(readFileSync(new URL('../src/words.txt', import.meta.url), 'utf8'));
const results = [];
const before = performance.now();
for (let seed = 1; seed <= Number(games); seed++) {
  results.push(playOut(words, { english: 'uk', length }, levels.length === 0 ? ['medium', 'medium'] : levels, seed));
}
const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
console.log(`${levels.join(' against ')}, ${length}: ${results.filter(({ winner }) => winner !== null).length} of ${games} finished, ` +
  `${levels.map((_, i) => results.filter(({ winner }) => winner === i).length).join(' to ')}, ` +
  `${(average(results.map(({ seconds }) => seconds)) / 60).toFixed(1)} minutes, replants ${average(results.map(({ replants }) => replants)).toFixed(1)}, ` +
  `longest thought ${Math.max(...results.map(({ longest }) => longest)).toFixed(0)} ms, ran in ${((performance.now() - before) / 1000).toFixed(1)} s`);
