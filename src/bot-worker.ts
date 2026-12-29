import { Bot } from './bot.ts';
import type { Ask, Answer } from './rival.ts';

// Runs the simulated player away from the page, as it can think for a while

let bot: Bot | null = null;

const scope = self as unknown as { onmessage: (event: MessageEvent<Ask>) => void, postMessage: (answer: Answer) => void };

scope.onmessage = ({ data: ask }) => {
  if (ask.type === 'sit') {
    bot = new Bot(ask.state, ask.known);
  }
  if (bot !== null) {
    const placed = bot.placed(ask.now); // before it thinks again
    if (ask.type === 'hear') {
      bot.hear(ask.news, ask.now);
    } else {
      bot.think(ask.now, ask.type === 'sit');
    }
    scope.postMessage({ id: ask.id, state: bot.state, placed });
  }
};
