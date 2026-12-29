import type { BotState } from './bot.ts';
import type { Clock } from './clock.ts';
import type { Seat } from './seat.ts';
import type { News, Placed } from './table.ts';

export type Ask = { readonly id: number, readonly now: number } & (
  | { readonly type: 'sit', readonly state: BotState, readonly known: readonly string[] }
  | { readonly type: 'hear', readonly news: News }
  | { readonly type: 'think' });

/** What the simulated player will do, once it has heard everything up to this ask */
export interface Answer {
  readonly id: number;
  readonly state: BotState;
  /** What it had placed when it heard the news */
  readonly placed: readonly Placed[];
}

/** Plays a simulated player's plans at its seat, when they're due by the game's clock. That stops with the game, and so does it. */
export class Rival {
  state: BotState;
  private readonly seat: Seat;
  private readonly clock: Clock;
  private readonly worker = new Worker(new URL('./bot-worker.ts', import.meta.url), { type: 'module' });
  private asked = 0;
  private answered = 0;
  private running = false;
  private over = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor (seat: Seat, clock: Clock, state: BotState, known: readonly string[]) {
    this.seat = seat;
    this.clock = clock;
    this.state = state;
    this.worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      this.answered = data.id;
      this.state = data.state;
      if (this.over) {
        this.seat.send({ type: 'show', grid: data.placed });
        this.stop();
        return;
      }
      // If there's been another dig since, the table ignores this, and hears of that one's soon
      this.seat.send({ type: 'shape', squares: data.placed.map(([, x, y]) => [x, y]), left: this.state.hand.length - data.placed.length });
      this.schedule();
    };
    seat.onnews = (news) => {
      if (news.type === 'over') {
        this.over = true;
      }
      if (news.type !== 'shown' && news.type !== 'shape') {
        this.ask({ type: 'hear', news });
      }
    };
    this.ask({ type: 'sit', state, known });
  }

  run (running: boolean): void {
    this.running = running;
    this.schedule();
  }

  /** Leaves the table */
  stop (): void {
    this.run(false);
    this.seat.onnews = null;
    this.worker.terminate();
  }

  private ask (ask: { type: 'sit', state: BotState, known: readonly string[] } | { type: 'hear', news: News } | { type: 'think' }): void {
    this.worker.postMessage({ ...ask, id: ++this.asked, now: this.clock.now });
    clearTimeout(this.timer); // its plan is from before this
  }

  private schedule (): void {
    clearTimeout(this.timer);
    const { plan } = this.state;
    if (this.running && !this.over && plan !== null && this.answered === this.asked) {
      this.timer = setTimeout(() => {
        if (plan.move === null) {
          this.ask({ type: 'think' });
        } else {
          this.seat.send(plan.move);
        }
      }, Math.max(plan.at - this.clock.now, 0));
    }
  }
}
