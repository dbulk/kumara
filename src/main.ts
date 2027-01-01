import { el, link } from '@dbulk/game-shell';
import { Shell, type Content } from '@dbulk/game-shell/shell';
import { makeGarden } from './backdrop.ts';
import { Board } from './board.ts';
import { Bot, skills, type BotState } from './bot.ts';
import { Clock } from './clock.ts';
import { Grid } from './grid.ts';
import { Online, type Room, type Rooms } from './online.ts';
import { Choices } from './options.ts';
import { COLORS, finalGrid, Peeks, type Color } from './pictures.ts';
import { Rival } from './rival.ts';
import { LONGEST_NAME, type RoomNews, type SyncNews } from './room.ts';
import { LocalTable, type Seat } from './seat.ts';
import { LOGO } from './logo.ts';
import { Sound } from './sound.ts';
import styles from './styles.ts';
import { Table, type News, type Options, type Placed, type Shown, type TableState } from './table.ts';
import { loadWords, type Words } from './words.ts';

/** The game being played, as the screen knows it */
interface Game {
  readonly options: Options;
  readonly seat: Seat;
  readonly grid: Grid;
  player: number;
  /** The numbers of those playing, with this one */
  players: readonly number[];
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

/** Kept for as long as the tab is open, to come back to a room with */
interface SavedRoom {
  readonly code: string;
  readonly grid: readonly Placed[];
  readonly tray: readonly number[];
}

type Shape = Pick<Extract<News, { type: 'shape' }>, 'squares' | 'left'>;

// The seats at a table in this browser
const PLAYER = 0;
const RIVAL = 1;
const REPLANT_NEEDS = 3;

const REPO = 'https://github.com/dbulk/kumara';

const credits = (): Content => [
  el('p', {}, 'Made by ', link('Dave Bulkin', 'https://dave.bulkin.net'),
    '\nCode on ', link('GitHub', REPO), ', under the ', link('MIT license', `${REPO}/blob/main/LICENSE`)),
  el('p', {}, 'Words from ', link('SCOWL', 'https://wordlist.aspell.net/'), ', copyright 2000-2018 by Kevin Atkinson, and ENABLE'),
  el('p', {}, 'The logo is in ', link('Titan One', 'https://fonts.google.com/specimen/Titan+One'), ', copyright 2011 by Rodrigo Fuenzalida, under the SIL Open Font License')
];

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
  private readonly peeks = new Peeks();
  private readonly finals = el('div', { className: 'finals', tabIndex: 0 });
  /** Says when the other wants to play again */
  private readonly again = el('p', { className: 'again', role: 'status' });
  /** One for all the room's dialogs, so that what's being typed isn't lost when they change */
  private readonly nameBox = el('input', {
    className: 'field', type: 'text', maxLength: LONGEST_NAME, placeholder: 'Your name, if you like', ariaLabel: 'Your name', autocomplete: 'off', spellcheck: false, enterKeyHint: 'done'
  });
  private introduced = false;
  private readonly picker = new Choices(this.store);
  protected readonly choices = this.picker.element;
  private readonly sizes = new ResizeObserver(() => { this.fitBox(); });

  private words: Words | null = null;
  private loading: Promise<void> | null = null;
  private game: Game | null = null;
  private local: LocalTable | null = null;
  private clock = new Clock();
  private rival: Rival | null = null;
  /** What was last seen of the simulated player's grid */
  private shape: Shape = { squares: [], left: 0 };
  private winner = 0;
  /** Until the words have loaded, as it can't play without them */
  private rivalState: BotState | null = null;
  private hosted: Rooms | undefined;
  private online: Online | null = null;
  /** Whether Play was pressed and a room is on its way */
  private opening = false;
  /** What the dialog's button does, once it has closed */
  private onContinue: (() => void) | null = null;
  /** Which of the room's dialogs is open, as opening it again would lose a click on it */
  private asking: string | null = null;
  /** Whether Start was pressed for a game in the room, which may not have heard yet */
  private pressed = false;

  constructor () {
    super({
      name: 'Kūmara',
      prefix: 'kumara:',
      styles
    });
    this.page.prepend(this.board.element); // before the header, which goes over it on a phone held sideways
    this.board.element.append(this.peeks.element);
    this.page.querySelector('header h1')?.after(this.bag);
    const name = this.store.load('name');
    this.nameBox.value = typeof name === 'string' ? name : '';
    this.nameBox.addEventListener('change', () => { this.sayName(); });
    this.nameBox.addEventListener('keydown', (event) => {
      event.stopPropagation(); // Escape would press the dialog's button
      if (event.key === 'Enter' || event.key === 'Escape') {
        this.nameBox.blur();
      }
    });
    this.sizes.observe(this.board.element);
    // A game with a friend goes on, so nothing pauses it, and the button only opens a dialog
    const pause = this.pause;
    const pauseOnline = (event?: Event): void => {
      if (this.online === null) {
        pause();
      } else if (event === undefined && this.state === 'playing') {
        this.interrupt('Still going', ['A game with friends doesn’t stop. Menu leaves it.'], 'Back to It');
      }
    };
    Object.assign(this, { pause: pauseOnline });
  }

  disconnectedCallback (): void {
    super.disconnectedCallback();
    this.leaveRoom();
  }

  /** Set by a page that can connect players. Without it, there's only the simulated one. */
  get rooms (): Rooms | undefined {
    return this.hosted;
  }

  set rooms (rooms: Rooms | undefined) {
    this.hosted = rooms;
    this.picker.offerFriend(rooms !== undefined);
    if (rooms !== undefined) {
      void this.joinRoom(rooms);
    }
  }

  /** Play waits for this, so it waits for the words too. If they don't load, setPlaying tries again. */
  protected async findSaved (): Promise<boolean> {
    await this.load().catch(() => {});
    return this.game?.over === false || this.restore();
  }

  protected newGame (): void {
    if (this.online !== null) { // Play Again
      this.clearTable();
      this.getReady(true);
      return;
    }
    if (this.hosted !== undefined && this.picker.chosen.friend) {
      this.putAway();
      this.board.notice('Opening a game…');
      void this.invite(this.hosted);
      return;
    }
    this.startAlone();
  }

  private startAlone (): void {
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
      if (this.state === 'title') {
        this.leaveRoom();
      }
      return;
    }
    this.fitBox();
    const { onContinue } = this;
    this.onContinue = null;
    this.asking = null;
    if (onContinue === null) {
      this.showRoom();
    } else {
      onContinue();
    }
    if (this.words === null) {
      this.load().then(() => {
        this.refresh();
        this.seatRival();
      }, () => {
        if (this.state === 'playing') {
          this.onContinue = null;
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
      'The small pictures are the shapes of the other grids when someone last dug.',
      'Drag a letter, or tap it and then a square. To move a word, tap one of its letters, then drag the round handle at its start. Pinch to zoom.',
      'With a mouse, hold Shift and click letters, or drag around them, to move several together.',
      'With a keyboard, move with the arrows and type. Words go the way of the last arrow. Enter digs, and Shift with a letter replants it.'
    ];
  }

  protected creditsContent (): Content {
    return credits();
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

  private hear (seat: Seat, news: News | SyncNews): void {
    if (news.type === 'sync') {
      this.catchUp(seat, news);
      return;
    }
    if (news.type === 'start') {
      const { options, player, players, bag, letters } = news;
      this.game = { options, seat, player, players, bag, grid: new Grid(letters), over: false };
      this.board.show(this.game.grid);
      this.pressed = false;
      this.showShapes(this.game);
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
          this.board.say(`${this.nameOf(news.by) ?? 'They'} dug! You draw ${news.letters[0].letter}`);
        }
        break;
      case 'shape':
        this.showShape(news.player, news);
        break;
      case 'left':
        game.players = news.players;
        game.bag = news.bag;
        this.peeks.keep(news.players);
        this.refresh();
        this.board.say(`${this.nameOf(news.player) ?? 'Someone'} has left the game`);
        break;
      case 'shown':
        this.showFinal(game, news.player, news.shown);
        break;
      case 'over': {
        if (game.over) {
          break; // it's told again to one who comes back
        }
        game.over = true;
        this.onContinue = null; // whatever was being asked, this goes over it
        this.asking = null;
        const won = news.winner === game.player;
        this.board.notice(null);
        this.sound.play(won ? 'won' : 'lost');
        this.finals.replaceChildren();
        this.winner = news.winner;
        if (news.shown !== null) {
          this.showFinal(game, news.winner, news.shown);
        }
        if (!won || news.shown === null) {
          game.seat.send({ type: 'show', grid: this.placed });
        }
        const title = news.shown === null ? won ? `${this.isParty ? 'Everyone else' : this.nameOf(1 - game.player) ?? 'They'} left, so you win` : 'You were away too long' : won ? 'Kūmara!' : `${this.nameOf(news.winner) ?? 'They'} got there first`;
        this.finish(title, { note: `It took ${duration(news.seconds)}.` });
        this.again.textContent = '';
        this.shadowRoot?.querySelector('dialog > .primary')?.before(this.finals, this.again); // the shell only takes text
        break;
      }
    }
    this.save();
  }

  /** The winner's goes first */
  private showFinal (game: Game, player: number, shown: Shown): void {
    const name = this.nameOf(player);
    const picture = finalGrid(player === game.player ? 'You' : name ?? 'Them', this.colorOf(player), shown);
    picture.dataset.player = String(player);
    this.finals.querySelector(`[data-player="${player}"]`)?.remove();
    this.finals[player === this.winner ? 'prepend' : 'append'](picture);
  }

  /** Whether there can be more than two in the room */
  private get isParty (): boolean {
    return (this.online?.view?.players.length ?? 2) > 2;
  }

  /** Null when there are only two, as there's just one other */
  private colorOf (player: number): Color | null {
    return this.isParty ? COLORS[player] : null;
  }

  /** What they said, or their color, or null if it's enough to say "they" */
  private nameOf (player: number): string | null {
    return this.online?.view?.players[player]?.name || this.colorOf(player);
  }

  /** Keeps the name for next time, and tells the room if it doesn't know it */
  private sayName (): void {
    const name = this.nameBox.value.trim();
    const { view } = this.online ?? {};
    this.store.save('name', name);
    if (view !== null && view !== undefined && !view.playing && view.players[view.you]?.name !== name) {
      this.online?.send({ type: 'name', name });
    }
  }

  /** One of the room's dialogs, with the name box in it. They can change while someone's typing. */
  private ask (title: string, content: Content, action: string): void {
    const typing = this.shadowRoot?.activeElement === this.nameBox;
    this.interrupt(title, [...content, this.nameBox], action);
    if (typing) {
      this.nameBox.focus();
    }
  }

  private getReady (ready: boolean): void {
    if (ready) {
      this.sayName();
    }
    this.pressed = ready;
    this.online?.send({ type: 'ready', ready });
  }

  /** Opens a room, for someone else to come to by its link */
  private async invite (hosted: Rooms): Promise<void> {
    if (this.opening) {
      return;
    }
    this.opening = true;
    try {
      const { english, length, players } = this.picker.chosen;
      this.enterRoom(hosted, await hosted.create({ english, length, players }));
    } catch {
      if (this.state !== 'title') {
        this.sayAlone('No connection', 'A game with friends couldn’t be opened.');
      }
    } finally {
      this.opening = false;
    }
  }

  /** Goes to the room in the link that opened the page, or back to the one this tab was in */
  private async joinRoom (rooms: Rooms): Promise<void> {
    const code = rooms.invited ?? loadRoom()?.code;
    if (code === undefined || this.online !== null) {
      return;
    }
    try {
      this.enterRoom(rooms, await rooms.join(code));
    } catch {
      saveRoom(null);
      if (rooms.invited !== null) {
        this.sayAlone('That game has gone', 'It’s over, full, or already being played.');
      }
    }
  }

  private enterRoom (rooms: Rooms, room: Room): void {
    if (!this.isConnected || this.online !== null || this.opening === (this.state === 'title')) { // they've gone elsewhere since
      room.send(JSON.stringify({ type: 'leave' }));
      room.leave();
      return;
    }
    this.putAway();
    this.setPauseLabel('Menu');
    // Its messages can come at once, so there's no telling whose it is until it's here
    const waiting: Array<() => void> = [];
    const soon = <T>(hear: (value: T) => void) => (value: T): void => {
      if (this.online === null) {
        waiting.push(() => { hear(value); });
      } else {
        hear(value);
      }
    };
    const online: Online = new Online(rooms, room, {
      onnews: soon((news) => { this.hear(online, news); }),
      onroom: soon(() => { this.showRoom(); }),
      onlost: soon((lost) => {
        this.pressed = false; // the room forgets, so it's asked again
        this.board.notice(lost ? 'Connection lost. Getting back…' : null);
      }),
      onfail: () => {
        this.leaveRoom();
        this.sayAlone('Connection lost', 'The game couldn’t be reached.');
      }
    });
    this.online = online;
    if (loadRoom()?.code !== room.code) {
      saveRoom({ code: room.code, grid: [], tray: [] });
    }
    waiting.forEach((hear) => { hear(); });
  }

  /** Puts away the game against the simulated player, which stays saved */
  private putAway (): void {
    this.save();
    this.rival?.stop();
    this.rival = null;
    this.rivalState = null;
    this.local = null;
    this.clearTable();
  }

  private leaveRoom (): void {
    if (this.online !== null) {
      this.online.leave();
      this.online = null;
      this.onContinue = null;
      this.asking = null;
      this.pressed = false;
      this.introduced = false;
      saveRoom(null);
      this.clearTable();
      this.setPauseLabel('Pause');
    }
  }

  private clearTable (): void {
    this.game = null;
    this.bag.textContent = '';
    this.board.notice(null);
    this.board.show(new Grid([]));
    this.peeks.keep([]);
  }

  /** The shell's own button, which is the last in the header */
  private setPauseLabel (label: string): void {
    const buttons = this.page.querySelectorAll('header button');
    buttons[buttons.length - 1].textContent = label;
  }

  /** Who's here, and what's to be done about it */
  private showRoom (): void {
    const view = this.online?.view;
    if (view === null || view === undefined) {
      return;
    }
    const { you, maker, players, options } = view;
    if (!this.introduced && !view.playing) {
      this.introduced = true;
      this.sayName();
    }
    const others = players.flatMap((seat, player) => seat === null || player === you ? [] : [{ ...seat, name: this.nameOf(player) }]);
    const here = others.filter((other) => other.here);
    const names = (some: typeof others): string[] => some.map(({ name }) => name ?? 'They');
    const party = this.isParty;
    const known = others.length > 0 && others.every(({ name }) => name !== null);
    if (view.playing) {
      const away = others.filter((other) => !other.here);
      this.board.notice(away.length === 0 ? null
        : known ? `${count(names(away), 'has', 'have')} dropped out, with a minute to come back` : 'They’ve dropped out, and have a minute to come back');
    } else if (this.state === 'over') {
      const eager = here.filter(({ ready }) => ready);
      this.again.textContent = here.length === 0 ? party ? 'Everyone else has gone.' : 'They’ve gone.'
        : eager.length === 0 ? '' : known ? `${count(names(eager), 'wants', 'want')} to play again!` : 'They want to play again!';
    } else if (here.length === 0) {
      if (this.pressed || players[you]?.ready === true) {
        this.getReady(false); // or the next to come would start it while the link is still showing
      }
      if (this.asking !== 'invite') {
        this.showInvite(view);
      }
    } else if (this.pressed || players[you]?.ready === true) {
      const slow = here.filter(({ ready }) => !ready);
      const away = others.filter((other) => !other.here);
      this.board.notice(!known ? 'Waiting for them to press Start'
        : slow.length > 0 ? `Waiting for ${listed(names(slow))} to press Start`
          : away.length > 0 ? `Waiting for ${listed(names(away))} to come back` : null);
    } else {
      const missing = players.length - here.length - 1;
      const company = listed(names(here));
      const asking = `start ${here.length} ${you === maker} ${company}`; // opened again only if it says something else
      if (this.asking === asking) {
        return;
      }
      this.asking = asking;
      this.onContinue = () => {
        this.getReady(true);
        this.showRoom();
      };
      const what = `${describe(options)}. The first to use up the bag wins.`;
      if (!party) {
        this.ask('You’re both here', [known ? `You’re playing ${company}. ${what}` : what], 'Start');
        return;
      }
      const me = `You’re ${this.colorOf(you) ?? ''}, with ${company}.`;
      if (missing === 0) {
        this.ask('You’re all here', [`${me} ${what}`], 'Start');
        return;
      }
      const how = you === maker ? 'Start without the rest, or send them this link:'
        : `${maker === null ? 'Whoever opened the game' : this.nameOf(maker) ?? ''} can start it without the rest. This is the link for them:`;
      this.ask(`${here.length + 1} of ${players.length} are here`, [`${me} ${what}`, how, linkBox(this.online?.link ?? '')], you === maker ? 'Start Now' : 'I’m Ready');
    }
  }

  private showInvite ({ options, players }: RoomNews, copied = false): void {
    this.asking = 'invite';
    const link = this.online?.link ?? '';
    this.onContinue = () => {
      const share = matchMedia('(pointer: coarse)').matches && typeof navigator.share === 'function' ? navigator.share({ url: link }) : navigator.clipboard?.writeText(link);
      share?.catch(() => {}); // the link is there to copy by hand
      const { view } = this.online ?? {};
      if (view !== null && view !== undefined) {
        this.showInvite(view, true);
      }
    };
    const many = players.length > 2;
    this.ask(many ? 'Play with friends' : 'Play with a friend', [
      !copied ? `${describe(options)}${many ? ` for ${players.length}` : ''}. Send them this link:`
        : many ? 'You can start once someone has opened the link, or wait for everyone.' : 'It starts once they’ve opened the link and you’re both ready.',
      linkBox(link)
    ], copied ? 'Copy Again' : 'Copy Link');
  }

  /** Says what went wrong, and offers the game that always works */
  private sayAlone (title: string, text: string): void {
    this.onContinue = () => {
      if (!this.restore()) {
        this.startAlone();
      }
      this.board.notice(null);
      this.rival?.run(true);
    };
    this.interrupt(title, [`${text} You can still play the simulated player.`], 'Play Alone');
  }

  /** Back in a game that went on without this tab. The letters are the room's to say, and where they are is this tab's. */
  private catchUp (seat: Seat, { player, players, options, letters, bag }: SyncNews): void {
    const { game } = this;
    if (game !== null) {
      const ids = new Set(letters.map(({ id }) => id));
      const known = new Set(game.grid.letters.map(({ id }) => id));
      if ([...known].some((id) => ids.has(id))) {
        known.forEach((id) => { if (!ids.has(id)) { game.grid.remove(id); } });
        game.grid.add(letters.filter(({ id }) => !known.has(id)));
        game.bag = bag;
        game.players = players;
        this.peeks.keep(players);
        this.refresh();
        return;
      }
    }
    const saved = loadRoom();
    const grid = new Grid(letters);
    saved?.grid.filter(([id]) => letters.some((letter) => letter.id === id)).forEach(([id, x, y]) => { grid.move([id], { x, y }); });
    this.game = { options, seat, player, players, bag, grid, over: false };
    this.board.show(grid);
    this.board.order = saved?.tray ?? [];
    this.showShapes(this.game);
    this.refresh();
    if (this.state !== 'playing') {
      this.onContinue = null;
      this.interrupt('Welcome back', ['The game is still going.'], 'Carry On');
    }
  }

  private showShape (player: number, { squares, left }: Shape): void {
    this.shape = { squares, left };
    this.peeks.show(player, this.nameOf(player), this.colorOf(player), squares, left);
  }

  /** The others' grids before anything has been seen of them */
  private showShapes ({ player, players, grid }: Game): void {
    this.peeks.keep([]);
    players.filter((other) => other !== player).forEach((other) => { this.showShape(other, { squares: [], left: grid.letters.length }); });
  }

  /** Shows what's changed besides the player's own moves */
  private refresh (): void {
    const { game, words } = this;
    if (game !== null) {
      this.bag.textContent = `${game.bag} in the bag`;
      this.board.update({
        isWord: words === null ? null : (word) => words.has(word, game.options.english),
        last: game.bag < game.players.length,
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
    if (this.online !== null) {
      if (this.game !== null) {
        saveRoom({ code: this.online.code, grid: this.placed, tray: this.board.order });
      }
      return;
    }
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
    this.game = { options: table.options, seat: local.seats[PLAYER], player: PLAYER, players: [PLAYER, RIVAL], bag: table.bag.length, grid, over: false };
    this.sit(local, rival);
    this.board.show(grid);
    this.board.order = tray;
    this.peeks.keep([]);
    this.showShape(RIVAL, shape);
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

const listed = (names: readonly string[]): string => names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
/** Such as "Gold has" and "Gold and Red have" */
const count = (names: readonly string[], one: string, more: string): string => `${listed(names)} ${names.length === 1 ? one : more}`;

function linkBox (link: string): HTMLInputElement {
  const box = el('input', { className: 'field', readOnly: true, value: link, ariaLabel: 'Link' });
  box.addEventListener('focus', () => { box.select(); });
  return box;
}

const describe = ({ english, length }: Options): string => `${english === 'us' ? 'US' : 'UK'} English, ${length === 'full' ? 'a full game' : 'a short game'}`;

// Only this tab's, unlike the rest of what's saved, or two tabs would be in one seat
const ROOM_KEY = 'kumara:room';

function saveRoom (room: SavedRoom | null): void {
  try {
    if (room === null) {
      sessionStorage.removeItem(ROOM_KEY);
    } else {
      sessionStorage.setItem(ROOM_KEY, JSON.stringify(room));
    }
  } catch { /* It's blocked, so there's no coming back after a reload */ }
}

function loadRoom (): SavedRoom | null {
  try {
    return JSON.parse(sessionStorage.getItem(ROOM_KEY) ?? 'null') as SavedRoom | null;
  } catch {
    return null;
  }
}

function duration (seconds: number): string {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

customElements.define('kumara-game', KumaraGame);
