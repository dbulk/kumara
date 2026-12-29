import { choose, el, type Store } from '@dbulk/game-shell';
import type { Level } from './bot.ts';
import type { Options } from './table.ts';

interface Chosen extends Options {
  /** Whether to play a friend, when the page can connect players */
  readonly friend: boolean;
  /** How many a game with friends is for */
  readonly players: number;
  /** The simulated player's, if not */
  readonly level: Level;
}

const levels: ReadonlyArray<readonly [Level, string]> = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];

const defaults = (): Chosen => ({ english: /^en-(US|PH|LR)$/i.test(navigator.language) ? 'us' : 'uk', length: 'full', friend: true, players: 2, level: 'easy' });

/** What's chosen on the start screen for the next game, and remembered */
export class Choices {
  chosen: Chosen;
  readonly element: HTMLElement;
  private opponents: HTMLElement;
  private readonly players: HTMLElement;
  private offered = false;
  private readonly store: Store;

  constructor (store: Store) {
    const { english, length, friend, players, level } = { ...defaults(), ...(store.load('options') as Partial<Chosen> | null) };
    this.store = store;
    this.chosen = {
      english: english === 'us' ? 'us' : 'uk', length: length === 'short' ? 'short' : 'full', friend: friend !== false, players: players === 3 || players === 4 ? players : 2, level: levels.some(([known]) => known === level) ? level : 'easy'
    };
    this.opponents = this.chooseOpponent();
    this.players = choose('Players', [['2', '2 Players'], ['3', '3'], ['4', '4']], String(this.chosen.players), (count) => { this.set({ players: Number(count) }); });
    this.players.hidden = true;
    this.element = el('div', { className: 'options' },
      this.opponents,
      this.players,
      choose('English', [['us', 'US English'], ['uk', 'UK English']], this.chosen.english, (english) => { this.set({ english }); }),
      choose('Length', [['full', 'Full game'], ['short', 'Short']], this.chosen.length, (length) => { this.set({ length }); }));
  }

  /** A friend is only offered when the page can connect players */
  offerFriend (offered: boolean): void {
    this.offered = offered;
    const opponents = this.chooseOpponent();
    this.opponents.replaceWith(opponents);
    this.opponents = opponents;
    this.players.hidden = !offered || !this.chosen.friend;
  }

  private chooseOpponent (): HTMLElement {
    const { chosen } = this;
    return this.offered
      ? choose<Level | 'friend'>('Opponent', [['friend', 'Friends'], ...levels], chosen.friend ? 'friend' : chosen.level, (opponent) => {
        this.set(opponent === 'friend' ? { friend: true } : { friend: false, level: opponent });
        this.players.hidden = opponent !== 'friend';
      })
      : choose('Simulated player', levels, chosen.level, (level) => { this.set({ level }); });
  }

  private set (change: Partial<Chosen>): void {
    this.chosen = { ...this.chosen, ...change };
    this.store.save('options', this.chosen);
  }
}
