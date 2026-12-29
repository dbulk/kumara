import { Bot, skills, type Level } from '../src/bot.ts';
import { check, Grid } from '../src/grid.ts';
import { Table, type Delivery, type Options } from '../src/table.ts';
import type { Words } from '../src/words.ts';

export interface Result { winner: number | null, seconds: number, digs: number, replants: number, /** ms it really took */ longest: number }

/** Plays simulated players against each other without waiting, and throws if one digs with a bad grid */
export function playOut (words: Words, options: Options, levels: readonly Level[], seed: number): Result {
  const table = Table.start(options, levels.length, seed, 0);
  const bots = levels.map((level, i) => new Bot(Bot.fresh(level, seed * 10 + i), words.known(options.english, skills[level].words)));
  const result: Result = { winner: null, seconds: 0, digs: 0, replants: 0, longest: 0 };
  const time = (action: () => void): void => {
    const before = performance.now();
    action();
    result.longest = Math.max(result.longest, performance.now() - before);
  };
  const tell = (news: readonly Delivery[], now: number): void => {
    bots.forEach((bot, i) => {
      const seen = bot.placed(now).length;
      if (seen > table.state.hands[i].length) {
        throw new Error('It placed more letters than it has');
      }
    });
    news.forEach(({ to, news }) => { time(() => { bots[to].hear(news, now); }); });
  };
  tell(table.opening(), 0);
  for (let turn = 0; turn < 2000 && table.state.winner === null; turn++) {
    const next = bots.reduce((first, bot) => (bot.state.plan?.at ?? Infinity) < (first.state.plan?.at ?? Infinity) ? bot : first);
    const { plan } = next.state;
    if (plan === null) {
      break;
    }
    const player = bots.indexOf(next);
    result.seconds = plan.at / 1000;
    if (plan.move === null) {
      time(() => { next.think(plan.at); });
      continue;
    }
    if (plan.move.type === 'dig') {
      const grid = new Grid(table.state.hands[player]);
      plan.move.grid.forEach(([id, x, y]) => { grid.move([id], { x, y }); });
      const { joined, wrong } = check(grid, (word) => words.has(word, options.english));
      if (!joined || wrong.length > 0 || grid.placed.length !== grid.letters.length) {
        throw new Error(`A bad grid from seed ${seed}: ${wrong.map((run) => grid.spell(run)).join(', ')}`);
      }
      result.digs++;
    } else {
      result.replants++;
    }
    const news = table.move(player, plan.move, plan.at);
    if (news.length === 0) {
      throw new Error(`The table ignored a ${plan.move.type} from seed ${seed}`);
    }
    tell(news, plan.at);
  }
  result.winner = table.state.winner;
  return result;
}
