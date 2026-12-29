import { choose, el, type Store } from '@dbulk/game-shell';
import type { Options } from './table.ts';

const defaults = (): Options => ({ english: /^en-(US|PH|LR)$/i.test(navigator.language) ? 'us' : 'uk', length: 'full' });

/** What's chosen on the start screen for the next game, and remembered */
export class Choices {
  chosen: Options;
  readonly element: HTMLElement;

  constructor (store: Store) {
    const { english, length } = { ...defaults(), ...(store.load('options') as Partial<Options> | null) };
    this.chosen = { english: english === 'us' ? 'us' : 'uk', length: length === 'short' ? 'short' : 'full' };
    const set = (change: Partial<Options>): void => {
      this.chosen = { ...this.chosen, ...change };
      store.save('options', this.chosen);
    };
    this.element = el('div', { className: 'options' },
      choose('English', [['us', 'US English'], ['uk', 'UK English']], this.chosen.english, (english) => { set({ english }); }),
      choose('Length', [['full', 'Full game'], ['short', 'Short']], this.chosen.length, (length) => { set({ length }); }));
  }
}
