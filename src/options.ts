import { choose, el, type Store } from '@dbulk/game-shell';
import type { Level } from './bot.ts';
import type { Options } from './table.ts';

/** For a game against a simulated player */
export interface SoloOptions extends Options { readonly level: Level }

const levels: ReadonlyArray<readonly [Level, string]> = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];

const defaults = (): SoloOptions => ({ english: /^en-(US|PH|LR)$/i.test(navigator.language) ? 'us' : 'uk', length: 'full', level: 'easy' });

/** What's chosen on the start screen for the next game, and remembered */
export class Choices {
  chosen: SoloOptions;
  readonly element: HTMLElement;

  /** The button is only there when the page can connect players */
  constructor (store: Store, friend: HTMLElement) {
    const { english, length, level } = { ...defaults(), ...(store.load('options') as Partial<SoloOptions> | null) };
    this.chosen = { english: english === 'us' ? 'us' : 'uk', length: length === 'short' ? 'short' : 'full', level: levels.some(([known]) => known === level) ? level : 'easy' };
    const set = (change: Partial<SoloOptions>): void => {
      this.chosen = { ...this.chosen, ...change };
      store.save('options', this.chosen);
    };
    this.element = el('div', { className: 'options' },
      choose('Simulated player', levels, this.chosen.level, (level) => { set({ level }); }),
      choose('English', [['us', 'US English'], ['uk', 'UK English']], this.chosen.english, (english) => { set({ english }); }),
      choose('Length', [['full', 'Full game'], ['short', 'Short']], this.chosen.length, (length) => { set({ length }); }),
      friend);
  }
}
