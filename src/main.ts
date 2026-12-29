import { choose } from '@dbulk/game-shell';
import { Shell, type Content } from '@dbulk/game-shell/shell';
import { Board } from './board.ts';
import { practice, type Size } from './practice.ts';
import styles from './styles.ts';

class KumaraGame extends Shell {
  private readonly board = new Board();
  private size: Size = '21';
  protected readonly choices = choose<Size>('Letters', [['21', '21 letters'], ['40', '40'], ['72', '72']], '21', (size) => { this.size = size; });
  private readonly sizes = new ResizeObserver(() => { this.fitBox(); });

  constructor () {
    super({
      name: 'Kūmara',
      prefix: 'kumara:',
      styles,
      channels: [] // no sounds yet
    });
    this.page.prepend(this.board.element); // before the header, which goes over it on a phone held sideways
    this.sizes.observe(this.board.element);
  }

  protected newGame (): void {
    this.board.show(practice(this.size));
  }

  protected setPlaying (playing: boolean): void {
    if (playing) {
      this.fitBox();
    } else {
      this.board.stop();
    }
  }

  protected keyDown (event: KeyboardEvent): void {
    if (this.board.press(event.key, event.shiftKey)) {
      event.preventDefault();
    }
  }

  protected helpContent (): Content {
    return [
      'Build a crossword from your letters. There are no turns.',
      'Drag a letter to a square, or tap it and then the square. Drag the board to move around it, and pinch to zoom.',
      'To move a word, tap one of its letters, then drag the round handle at its start. Drop letters on the tray to put them back.',
      'With a keyboard, move with the arrows and type. Words go the way of the last arrow.'
    ];
  }

  protected creditsContent (): Content {
    return ['Made by Dave Bulkin\nCode under the MIT license'];
  }

  protected pauseContent (): Content {
    return [];
  }

  private fitBox (): void {
    const header = this.page.querySelector('header') as HTMLElement;
    const over = window.getComputedStyle(header).position === 'absolute';
    this.board.resize({ width: this.clientWidth, height: this.clientHeight }, over ? header.offsetHeight : 0);
  }
}

customElements.define('kumara-game', KumaraGame);
