// Writes src/words.txt, LICENSE-words and the letter counts to base src/mix.ts on. Only needed to change the words:
// node scripts/words.mjs (uses curl and tar)
//   SCOWL:  https://wordlist.aspell.net/
//   ENABLE: in the public domain
/* global console, URL */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { encodeWords, UK, US } from '../src/words.ts';

const SCOWL = 'https://downloads.sourceforge.net/wordlist/scowl-2020.12.07.tar.gz';
const ENABLE = 'https://raw.githubusercontent.com/dolph/dictionary/694bf9529e986f9175dcbf5fe5875d111941b708/enable1.txt';

// SCOWL grades words from 10, the most common, to 95
const HIGHEST = 80;
const LEVELS = [35, 50, 70]; // up to which a word is known to the easy, medium and hard simulated player

const regions = { english: US | UK, american: US, british: UK, british_z: UK };

// SCOWL has abbreviations and plurals of letters such as "cs" and "mb", which would make it too easy to finish
const noVowels = new Set('brr cwm hm hmm mm nth pst sh shh tsk zzz'.split(' '));
const allowed = (word) => word.length > 3 || /[aeiouy]/.test(word) || noVowels.has(word);

const dir = mkdtempSync(path.join(tmpdir(), 'words-'));
const fetchTo = (file, url) => { execFileSync('curl', ['-fsSL', '-o', path.join(dir, file), url]); };
const read = (file) => readFileSync(path.join(dir, file), 'latin1').split(/\s+/).filter((word) => /^[a-z]{2,}$/.test(word) && allowed(word));

try {
  fetchTo('scowl.tar.gz', SCOWL);
  fetchTo('enable.txt', ENABLE);
  execFileSync('tar', ['-xzf', `${dir}/scowl.tar.gz`, '-C', dir]);

  const marks = new Map(); // where each word is accepted
  const grades = new Map();
  const add = (word, region) => { marks.set(word, (marks.get(word) ?? 0) | region); };

  const folder = 'scowl-2020.12.07/final';
  for (const file of readdirSync(path.join(dir, folder))) {
    const [, list, grade] = /^(\w+)-words\.(\d+)$/.exec(file) ?? [];
    if (Object.hasOwn(regions, list ?? '') && Number(grade) <= HIGHEST) {
      for (const word of read(`${folder}/${file}`)) {
        add(word, regions[list]);
        grades.set(word, Math.min(grades.get(word) ?? HIGHEST, Number(grade)));
      }
    }
  }
  const enable = new Set(read('enable.txt'));
  for (const word of enable) {
    if (!marks.has(word)) { // else SCOWL knows whose it is
      add(word, US | UK);
    }
  }
  let region = 0;
  for (const line of readFileSync(new URL('extra-words.txt', import.meta.url), 'utf8').split('\n')) {
    if (line.startsWith('[')) {
      region = line === '[us]' ? US : US | UK;
    } else if (!line.startsWith('#')) {
      line.split(/\s+/).filter(Boolean).forEach((word) => { add(word, region); });
    }
  }

  /** 1 for the words everyone knows, to 3, or 0 for ones the simulated player never plays */
  const level = (word) => {
    const odd = word.length <= 3 && !enable.has(word); // SCOWL calls "un" and "ing" common
    return odd ? 0 : LEVELS.findIndex((highest) => (grades.get(word) ?? 99) <= highest) + 1;
  };
  const words = [...marks].sort(([a], [b]) => a < b ? -1 : 1).map(([word, accepted]) => ({ word, regions: accepted, level: level(word) }));
  writeFileSync(new URL('../src/words.txt', import.meta.url), encodeWords(words));
  writeFileSync(new URL('../LICENSE-words', import.meta.url), readFileSync(path.join(dir, 'scowl-2020.12.07/Copyright'))); // it has to go wherever the words do

  console.log(`US ${words.filter((word) => word.regions & US).length}, UK ${words.filter((word) => word.regions & UK).length}`);
  console.log(`known at each level: ${[1, 2, 3].map((most) => words.filter((word) => word.level > 0 && word.level <= most).length).join(', ')}`);
  const letters = words.filter(({ word, level }) => level === 1 && word.length >= 3 && word.length <= 7).flatMap(({ word }) => [...word]);
  const share = (letter) => letters.filter((other) => other === letter).length / letters.length;
  console.log('in 144 letters:', [...'abcdefghijklmnopqrstuvwxyz'].map((letter) => `${letter} ${(share(letter) * 144).toFixed(1)}`).join(', '));
} finally {
  rmSync(dir, { recursive: true });
}
