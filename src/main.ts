import { el } from '@dbulk/game-shell';
import { Shell, type Content } from '@dbulk/game-shell/shell';
import { makeGarden } from './backdrop.ts';
import { Board } from './board.ts';
import { Bot, skills, type BotState } from './bot.ts';
import { Clock } from './clock.ts';
import { Grid } from './grid.ts';
import { Choices } from './options.ts';
import { finalGrid, Peek } from './pictures.ts';
import { Rival } from './rival.ts';
import { LocalTable, type Seat } from './seat.ts';
import { LOGO } from './logo.ts';
import { Sound } from './sound.ts';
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
  readonly version: 2;
  readonly table: TableState;
  readonly played: number; // ms
  readonly grid: readonly Placed[];
  readonly tray: readonly number[];
  readonly rival: BotState;
  /** What was last seen of the other grid */
  readonly shape: Shape;
}

type Shape = Pick<Extract<News, { type: 'shape' }>, 'squares' | 'left'>;

// The seats at a table in this browser
const PLAYER = 0;
const RIVAL = 1;
const REPLANT_NEEDS = 3;

class KumaraGame extends Shell {
  protected readonly sound = new Sound(this.volume);
  protected readonly logo = LOGO;
  protected readonly backdrop = makeGarden();
  private readonly board = new Board({
    onChange: (to) => {
      this.sound.play(to === 'grid' ? 'place' : 'back');
      this.save();
    },
    onWrong: () => { this.sound.play('wrong'); },
    onDig: () => { this.game?.seat.send({ type: 'dig', grid: this.placed }); },
    onReplant: (id) => { this.game?.seat.send({ type: 'replant', id }); }
  });
  private readonly bag = el('p', { className: 'bag' });
  private readonly peek = new Peek();
  private readonly finals = el('div', { className: 'finals', tabIndex: 0 });
  private readonly picker = new Choices(this.store);
  protected readonly choices = this.picker.element;
  private readonly sizes = new ResizeObserver(() => { this.fitBox(); });

  private words: Words | null = null;
  private loading: Promise<void> | null = null;
  private game: Game | null = null;
  private local: LocalTable | null = null;
  private clock = new Clock();
  private rival: Rival | null = null;
  private shape: Shape = { squares: [], left: 0 };
  /** Until the words have loaded, as it can't play without them */
  private rivalState: BotState | null = null;

  constructor () {
    super({
      name: 'Kūmara',
      prefix: 'kumara:',
      styles
    });
    this.page.prepend(this.board.element); // before the header, which goes over it on a phone held sideways
    this.board.element.append(this.peek.element);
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
    const { english, length, level } = this.picker.chosen;
    const seed = (): number => Math.floor(Math.random() * 2 ** 32);
    const local = new LocalTable(Table.start({ english, length }, 2, seed(), 0), () => this.clock.now);
    const table = local.table.state;
    this.sit(local, { ...Bot.fresh(level, seed()), hand: [...table.hands[RIVAL]], bag: table.bag.length });
    local.open();
    this.seatRival();
  }

  protected setPlaying (playing: boolean): void {
    this.clock.run(playing);
    this.rival?.run(playing);
    this.board.element.classList.toggle('covered', !playing); // at the end too, as both grids are shown over it
    if (!playing) {
      this.board.stop();
      this.save();
      return;
    }
    this.fitBox();
    if (this.words === null) {
      this.load().then(() => {
        this.refresh();
        this.seatRival();
      }, () => {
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
      'Race to build a crossword from your letters. Every run of two or more, across and down, has to be a word. There are no turns.',
      'When all your letters are in place, Dig! That’s when the words are checked. Then everyone draws a letter. When there are too few left to go around, the next to finish wins.',
      'Stuck with a letter? Tap it and then Replant, or drag it there. It goes back in the bag, and you draw three.',
      'The small picture is the shape of the other grid when someone last dug.',
      'Drag a letter, or tap it and then a square. To move a word, tap one of its letters, then drag the round handle at its start. Pinch to zoom.',
      'With a keyboard, move with the arrows and type. Words go the way of the last arrow. Enter digs, and Shift with a letter replants it.'
    ];
  }

  protected creditsContent (): Content {
    return [
      'Made by Dave Bulkin\nCode under the MIT license',
      'Words from SCOWL, copyright 2000-2018 by Kevin Atkinson, and ENABLE',
      'The logo is in Titan One, copyright 2011 by Rodrigo Fuenzalida, under the SIL Open Font License'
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
  private sit (local: LocalTable, rivalState: BotState): void {
    this.rival?.stop();
    this.rival = null;
    this.rivalState = rivalState;
    this.local = local;
    const seat = local.seats[PLAYER];
    seat.onnews = (news) => { this.hear(seat, news); };
  }

  private seatRival (): void {
    const { local, words, rivalState } = this;
    if (local !== null && words !== null && rivalState !== null && this.rival === null) {
      const { english } = local.table.state.options;
      this.rival = new Rival(local.seats[RIVAL], this.clock, rivalState, words.known(english, skills[rivalState.level].words));
      this.rival.run(this.state === 'playing');
    }
  }

  private hear (seat: Seat, news: News): void {
    if (news.type === 'start') {
      const { options, player, players, bag, letters } = news;
      this.game = { options, seat, player, players, bag, grid: new Grid(letters), over: false };
      this.board.show(this.game.grid);
      this.showShape({ squares: [], left: letters.length });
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
        if (news.by === game.player) {
          this.sound.play(news.type === 'dug' ? 'dig' : 'replant');
        } else if (news.type === 'dug') {
          this.sound.play('rival');
        }
        if (news.type === 'dug') {
          const { placed } = this;
          game.seat.send({ type: 'shape', squares: placed.map(([, x, y]) => [x, y]), left: game.grid.letters.length - placed.length });
        }
        if (news.type === 'dug' && news.by !== game.player) {
          this.board.say(`They dug! You draw ${news.letters[0].letter}`);
        }
        break;
      case 'shape':
        this.showShape(news);
        break;
      case 'shown':
        this.finals.append(finalGrid(news.player === game.player ? 'You' : 'Them', news.shown));
        break;
      case 'over':
        game.over = true;
        this.sound.play(news.winner === game.player ? 'won' : 'lost');
        this.finals.replaceChildren(finalGrid(news.winner === game.player ? 'You' : 'Them', news.shown));
        if (news.winner !== game.player) {
          game.seat.send({ type: 'show', grid: this.placed });
        }
        this.finish(news.winner === game.player ? 'Kūmara!' : 'They got there first', { note: `It took ${duration(news.seconds)}.` });
        this.shadowRoot?.querySelector('dialog > .primary')?.before(this.finals); // the shell only takes text
        break;
    }
    this.save();
  }

  private showShape ({ squares, left }: Shape): void {
    this.shape = { squares, left };
    this.peek.show(squares, left);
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
    const rival = this.rival?.state ?? this.rivalState;
    if (this.game === null || this.local === null || rival === null) {
      return;
    }
    const saved: Saved | null = this.game.over
      ? null
      : { version: 2, table: this.local.table.state, played: this.clock.now, grid: this.placed, tray: this.board.order, rival, shape: this.shape };
    this.store.save('game', saved);
  }

  /** Brings back the saved game, if there's one */
  private restore (): boolean {
    const saved = this.store.load('game') as Saved | null;
    if (saved?.version !== 2) {
      return false;
    }
    const { table, played, grid: placed, tray, rival, shape } = saved;
    const grid = new Grid(table.hands[PLAYER]);
    placed.forEach(([id, x, y]) => { grid.move([id], { x, y }); });
    this.clock = new Clock(played);
    const local = new LocalTable(new Table(table), () => this.clock.now);
    this.game = { options: table.options, seat: local.seats[PLAYER], player: PLAYER, players: table.hands.length, bag: table.bag.length, grid, over: false };
    this.sit(local, rival);
    this.board.show(grid);
    this.board.order = tray;
    this.showShape(shape);
    this.refresh();
    this.seatRival();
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
