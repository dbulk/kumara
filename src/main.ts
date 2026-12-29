import { el } from '@dbulk/game-shell';
import { Shell, type Content } from '@dbulk/game-shell/shell';
import { Board } from './board.ts';
import { Clock } from './clock.ts';
import { Grid } from './grid.ts';
import { Choices } from './options.ts';
import { LocalTable, type Seat } from './seat.ts';
import styles from './styles.ts';
import { Table, type News, type Options, type Placed, type TableState } from './table.ts';
import { loadWords, type Words } from './words.ts';

/** The game being played, as the screen knows it */
interface Game {
  readonly options: Options;
  readonly seat: Seat;
  readonly grid: Grid;
  player: number;
  players: number;
  bag: number;
  over: boolean;
}

interface Saved {
  readonly version: 1;
  readonly table: TableState;
  readonly played: number; // ms
  readonly grid: readonly Placed[];
  readonly tray: readonly number[];
}

const PLAYER = 0; // the person's seat at a table in this browser
const REPLANT_NEEDS = 3;

class KumaraGame extends Shell {
  private readonly board = new Board({
    onChange: () => { this.save(); },
    onDig: () => { this.game?.seat.send({ type: 'dig', grid: this.placed }); },
    onReplant: (id) => { this.game?.seat.send({ type: 'replant', id }); }
  });
  private readonly bag = el('p', { className: 'bag' });
  private readonly picker = new Choices(this.store);
  protected readonly choices = this.picker.element;
  private readonly sizes = new ResizeObserver(() => { this.fitBox(); });

  private words: Words | null = null;
  private loading: Promise<void> | null = null;
  private game: Game | null = null;
  private local: LocalTable | null = null;
  private clock = new Clock();

  constructor () {
    super({
      name: 'Kūmara',
      prefix: 'kumara:',
      styles,
      channels: [] // no sounds yet
    });
    this.page.prepend(this.board.element); // before the header, which goes over it on a phone held sideways
    this.page.querySelector('header h1')?.after(this.bag);
    this.sizes.observe(this.board.element);
  }

  /** Play waits for this, so it waits for the words too. If they don't load, setPlaying tries again. */
  protected async findSaved (): Promise<boolean> {
    await this.load().catch(() => {});
    return this.game?.over === false || this.restore();
  }

  protected newGame (): void {
    this.clock = new Clock();
    const local = new LocalTable(Table.start(this.picker.chosen, 1, Math.floor(Math.random() * 2 ** 32), 0), () => this.clock.now);
    this.sit(local);
    local.open();
  }

  protected setPlaying (playing: boolean): void {
    this.clock.run(playing);
    this.board.element.classList.toggle('covered', this.state === 'paused');
    if (!playing) {
      this.board.stop();
      this.save();
      return;
    }
    this.fitBox();
    if (this.words === null) {
      this.load().then(() => { this.refresh(); }, () => {
        if (this.state === 'playing') {
          this.interrupt('No words', ['The list of words didn’t load. Check your connection.'], 'Try Again');
        }
      });
    }
  }

  protected keyDown (event: KeyboardEvent): void {
    if (this.board.press(event.key, event.shiftKey)) {
      event.preventDefault();
    }
  }

  protected helpContent (): Content {
    return [
      'Build a crossword from your letters. Every run of two or more, across and down, has to be a word. There are no turns.',
      'When all your letters are in place, Dig! for another. That’s when the words are checked. Use up the bag to win.',
      'Stuck with a letter? Tap it and then Replant, or drag it there. It goes back in the bag, and you draw three.',
      'Drag a letter, or tap it and then a square. To move a word, tap one of its letters, then drag the round handle at its start. Pinch to zoom.',
      'With a keyboard, move with the arrows and type. Words go the way of the last arrow. Enter digs, and Shift with a letter replants it.'
    ];
  }

  protected creditsContent (): Content {
    return [
      'Made by Dave Bulkin\nCode under the MIT license',
      'Words from SCOWL, copyright 2000-2018 by Kevin Atkinson, and ENABLE'
    ];
  }

  protected pauseContent (): Content {
    return [];
  }

  private load (): Promise<void> {
    this.loading ??= loadWords(new URL('./words.txt', import.meta.url)).then((words) => { this.words = words; }).finally(() => {
      this.loading = this.words === null ? null : this.loading;
    });
    return this.loading;
  }

  /** Takes the person's seat, to hear the news from it */
  private sit (local: LocalTable): void {
    this.local = local;
    const seat = local.seats[PLAYER];
    seat.onnews = (news) => { this.hear(seat, news); };
  }

  private hear (seat: Seat, news: News): void {
    if (news.type === 'start') {
      const { options, player, players, bag, letters } = news;
      this.game = { options, seat, player, players, bag, grid: new Grid(letters), over: false };
      this.board.show(this.game.grid);
      this.refresh();
      this.save();
      return;
    }
    const { game } = this;
    if (game === null) {
      return;
    }
    switch (news.type) {
      case 'replanted':
        if (news.lost !== undefined) {
          game.grid.remove(news.lost);
        }
      // falls through
      case 'dug':
        game.grid.add(news.letters);
        game.bag = news.bag;
        this.refresh();
        break;
      case 'over':
        game.over = true;
        this.save();
        this.finish(news.winner === game.player ? 'Kūmara!' : 'They got there first', { note: `It took ${duration(news.seconds)}.` });
        break;
    }
    this.save();
  }

  /** Shows what's changed besides the player's own moves */
  private refresh (): void {
    const { game, words } = this;
    if (game !== null) {
      this.bag.textContent = `${game.bag} in the bag`;
      this.board.update({
        isWord: words === null ? null : (word) => words.has(word, game.options.english),
        last: game.bag < game.players,
        canReplant: game.bag >= REPLANT_NEEDS
      });
    }
  }

  private get placed (): Placed[] {
    const { grid } = this.game ?? {};
    return grid?.letters.flatMap(({ id }): Placed[] => {
      const square = grid.where(id);
      return square === undefined ? [] : [[id, square.x, square.y]];
    }) ?? [];
  }

  private save (): void {
    if (this.game === null || this.local === null) {
      return;
    }
    const saved: Saved | null = this.game.over
      ? null
      : { version: 1, table: this.local.table.state, played: this.clock.now, grid: this.placed, tray: this.board.order };
    this.store.save('game', saved);
  }

  /** Brings back the saved game, if there's one */
  private restore (): boolean {
    const saved = this.store.load('game') as Saved | null;
    if (saved?.version !== 1) {
      return false;
    }
    const { table, played, grid: placed, tray } = saved;
    const grid = new Grid(table.hands[PLAYER]);
    placed.forEach(([id, x, y]) => { grid.move([id], { x, y }); });
    this.clock = new Clock(played);
    const local = new LocalTable(new Table(table), () => this.clock.now);
    this.game = { options: table.options, seat: local.seats[PLAYER], player: PLAYER, players: table.hands.length, bag: table.bag.length, grid, over: false };
    this.sit(local);
    this.board.show(grid);
    this.board.order = tray;
    this.refresh();
    return true;
  }

  private fitBox (): void {
    const header = this.page.querySelector('header') as HTMLElement;
    const over = window.getComputedStyle(header).position === 'absolute';
    this.board.resize({ width: this.clientWidth, height: this.clientHeight }, over ? header.offsetHeight : 0);
  }
}

function duration (seconds: number): string {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

customElements.define('kumara-game', KumaraGame);
