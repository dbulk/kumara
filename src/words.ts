export type English = 'us' | 'uk';

export const US = 1;
export const UK = 2;

export interface Word {
  readonly word: string;
  /** US, UK or both */
  readonly regions: number;
  /** 1 for the most common, to 3. 0 is never played by the simulated player. */
  readonly level: number;
}

const FIRST = 'A'.charCodeAt(0);
const DIGIT = '0'.charCodeAt(0);

/**
 * Packs words in alphabetical order. Each is how many letters it shares with the start of the one before, the rest of its
 * letters, and a capital for its mark.
 */
export function encodeWords (words: readonly Word[]): string {
  let last = '';
  return words.map(({ word, regions, level }) => {
    let shared = 0;
    while (shared < word.length && word[shared] === last[shared]) {
      shared++;
    }
    last = word;
    return `${shared}${word.slice(shared)}${String.fromCharCode(FIRST + regions + 4 * level)}`;
  }).join('');
}

/** Every word there is, in both kinds of English */
export class Words {
  private readonly marks = new Map<string, number>();

  constructor (packed: string) {
    let word = '';
    let shared = 0;
    let start = 0; // of the letters that aren't shared
    for (let i = 0; i < packed.length; i++) {
      const code = packed.charCodeAt(i);
      if (code >= DIGIT && code < DIGIT + 10) {
        shared = shared * 10 + code - DIGIT;
        start = i + 1;
      } else if (code >= FIRST && code < FIRST + 26) {
        word = word.slice(0, shared) + packed.slice(start, i);
        this.marks.set(word, code - FIRST);
        shared = 0;
      }
    }
  }

  has (word: string, english: English): boolean {
    return ((this.marks.get(word.toLowerCase()) ?? 0) & (english === 'us' ? US : UK)) !== 0;
  }

  /** The words that a simulated player of this level knows, from 1 to 3 */
  known (english: English, level: number): string[] {
    const region = english === 'us' ? US : UK;
    return [...this.marks].filter(([, mark]) => (mark & region) !== 0 && mark >> 2 > 0 && mark >> 2 <= level).map(([word]) => word);
  }
}

export async function loadWords (url: string | URL): Promise<Words> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`The words didn't load: ${response.status}`);
  }
  return new Words(await response.text());
}
