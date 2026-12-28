import { el } from '@dbulk/game-shell';
import { Shell, type Content } from '@dbulk/game-shell/shell';
import styles from './styles.ts';

class KumaraGame extends Shell {
  private readonly board = el('div', { className: 'board' });

  constructor () {
    super({
      name: 'Kūmara',
      prefix: 'kumara:',
      styles,
      channels: [] // no sounds yet
    });
    this.page.append(this.board);
  }

  protected newGame (): void {
    // The board is always empty so far
  }

  protected setPlaying (): void {
    // Nothing moves yet
  }

  protected helpContent (): Content {
    return ['Build a crossword from your letters. When they all fit, dig up another. There are no turns.'];
  }

  protected creditsContent (): Content {
    return ['Made by Dave Bulkin\nCode under the MIT license'];
  }

  protected pauseContent (): Content {
    return [];
  }
}

customElements.define('kumara-game', KumaraGame);
