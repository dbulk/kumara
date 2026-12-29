import { SIDE } from './tray.ts';

export default `
:host { --board: #eceef0; --square: #d9dcdf; --tray: #cfd3d7; --tile: #fbfbfb; --edge: #8d9399; --mark: #2f6fbd; --bad: #c0392b; --go: #2e7d43; }
@media (prefers-color-scheme: dark) {
  :host { --board: #1f2123; --square: #2c2f32; --tray: #34383c; --tile: #5a6066; --edge: #101112; --mark: #7db4f0; --bad: #ff8375; --go: #3f9a58; }
}
.page { position: relative; display: flex; flex-direction: column; height: 100%; }
header .bag { margin: 0; opacity: .8; font-variant-numeric: tabular-nums; }
header { order: -1; padding: calc(8 * var(--px)) calc(10 * var(--px)); }
.board {
  position: relative;
  flex: 1;
  min-height: 0;
  isolation: isolate; /* or its tray would be over the pause screen */
  overflow: hidden;
  background: var(--board);
  touch-action: none; /* every finger is for the game */
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.squares {
  position: absolute;
  inset: 0;
  background-image: linear-gradient(var(--square) 1px, transparent 1px), linear-gradient(90deg, var(--square) 1px, transparent 1px);
}
.tray { position: absolute; z-index: 2; background: var(--tray); }
.tray.over { box-shadow: inset 0 0 0 calc(3 * var(--px)) var(--mark); }
/* The other grid. What's under it can still be reached. */
.peek {
  position: absolute;
  z-index: 2;
  top: calc(8 * var(--px));
  left: calc(8 * var(--px));
  width: calc(100 * var(--px));
  padding: calc(4 * var(--px));
  border-radius: calc(6 * var(--px));
  background: color-mix(in srgb, var(--tray) 88%, transparent);
  font-size: calc(12 * var(--px));
  text-align: center;
  pointer-events: none;
}
.peek svg { display: block; width: 100%; height: calc(76 * var(--px)); fill: var(--fg); }
.peek p { margin: calc(3 * var(--px)) 0 0; }

/* Both grids at the end: side by side, or one at a time to swipe between on a phone held upright */
dialog:has(.finals) { width: min(calc(860 * var(--px)), calc(100% - calc(16 * var(--px)))); padding: calc(10 * var(--px)); }
dialog .finals { display: flex; gap: calc(12 * var(--px)); margin-bottom: calc(14 * var(--px)); overflow-x: auto; scroll-snap-type: x mandatory; }
.finals figure { flex: 1 0 0; min-width: 0; margin: 0; scroll-snap-align: center; }
.finals figcaption { font-weight: 600; }
.finals svg { display: block; width: 100%; height: min(46cqh, calc(420 * var(--px))); margin: calc(6 * var(--px)) 0; fill: #f4ead2; }
.finals text { fill: #1b1b1b; font: 700 .72px system-ui, sans-serif; text-anchor: middle; }
.finals p { margin: 0; font-size: calc(14 * var(--px)); }
@container (max-width: 600px) { .finals figure { flex-basis: 88%; } }
.finish { height: 100%; display: flex; align-items: center; justify-content: center; padding: 0 calc(10 * var(--px)); text-align: center; }
.finish p { margin: 0; }
.dig { width: min(calc(180 * var(--px)), 100%); min-height: calc(46 * var(--px)); background: var(--go); color: #fff; font-size: calc(22 * var(--px)); }
.replant { position: absolute; z-index: 2; top: calc(8 * var(--px)); right: calc(8 * var(--px)); min-height: calc(44 * var(--px)); }
.replant.over { outline: calc(3 * var(--px)) solid var(--mark); }
.message { position: absolute; z-index: 5; top: calc(118 * var(--px)); left: 0; right: 0; text-align: center; pointer-events: none; }
.message span {
  display: inline-block;
  padding: calc(6 * var(--px)) calc(14 * var(--px));
  border-radius: calc(20 * var(--px));
  background: var(--fg);
  color: var(--bg);
  animation: message 2.6s both;
}
@keyframes message { 0% { opacity: 0; } 8%, 75% { opacity: 1; } 100% { opacity: 0; visibility: hidden; } }
.views { position: absolute; z-index: 2; top: calc(8 * var(--px)); left: calc(116 * var(--px)); display: flex; gap: calc(6 * var(--px)); }
.views button { opacity: .85; }
@media (pointer: coarse) { .zoom { display: none; } } /* fingers pinch */

/* These are put in place with a transform, and --size is a square's or a letter's width */
.tile, .cursor, .targets div, .handle { position: absolute; top: 0; left: 0; width: var(--size); height: var(--size); }
.tile {
  z-index: 1;
  display: grid;
  place-items: center;
  transform-origin: 0 0;
  cursor: grab;
  font: 700 calc(var(--size) * .62) / 1 system-ui, sans-serif;
}
.tile::before {
  content: attr(data-letter);
  display: grid;
  place-items: center;
  width: calc(100% - 2px);
  height: calc(100% - 2px);
  border-radius: calc(var(--size) * .14);
  background: var(--tile);
  box-shadow: inset 0 calc(var(--size) * -.06) 0 rgb(0 0 0 / .18), 0 0 0 1px var(--edge);
}
.tile.loose { z-index: 3; }
.tile.held { z-index: 4; cursor: grabbing; filter: drop-shadow(0 6px 5px rgb(0 0 0 / .35)); }
.tile.selected::before { box-shadow: inset 0 0 0 max(2px, calc(var(--size) * .08)) var(--mark), 0 0 0 1px var(--mark); }
.tile.swap::before {
  background: color-mix(in srgb, var(--mark) 35%, var(--tile));
  box-shadow: inset 0 0 0 max(2px, calc(var(--size) * .08)) var(--mark), 0 0 0 1px var(--mark);
}
.targets div { border: 2px solid var(--mark); border-radius: calc(var(--size) * .14); background: color-mix(in srgb, var(--mark) 25%, transparent); }
.targets.blocked div { border-color: var(--bad); background: color-mix(in srgb, var(--bad) 25%, transparent); }
.cursor { z-index: 1; border: 2px solid var(--mark); border-radius: calc(var(--size) * .14); pointer-events: none; }
/* Which way typing goes */
.cursor::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 100%;
  border: calc(var(--size) * .13) solid transparent;
  border-left-color: var(--mark);
  translate: 2px -50%;
}
.cursor.down::after { top: 100%; left: 50%; border-color: var(--mark) transparent transparent; translate: -50% 2px; }
.tile.wrong::before { color: var(--bad); box-shadow: inset 0 0 0 2px var(--bad), 0 0 0 1px var(--bad); }
/* No thinking while it's paused */
.board.covered :is(.tile, .handle, .cursor, .finish, .peek, .message) { visibility: hidden; }
/* Moves a whole word */
.handle { z-index: 1; display: grid; place-items: center; cursor: grab; }
.handle::before {
  content: '';
  width: max(22px, calc(var(--size) * .7));
  height: max(22px, calc(var(--size) * .7));
  border-radius: 50%;
  background: radial-gradient(circle, #fff 1.5px, transparent 2px) 50% 50% / 6px 6px var(--mark);
}
@media (prefers-color-scheme: dark) { .handle::before { background-image: radial-gradient(circle, #111 1.5px, transparent 2px); } }

@container (max-width: 700px) { header h1 { font-size: calc(18 * var(--px)); } }
/* On the start screen. Each choice keeps to a line, or they share one if there's room. */
.options { display: flex; flex-wrap: wrap; justify-content: center; gap: calc(6 * var(--px)) calc(24 * var(--px)); }
.options .choices { display: flex; gap: calc(6 * var(--px)); }

/* A phone held sideways: the header is above the tray, beside the board */
@container (orientation: landscape) and (max-height: 500px) {
  .page > header { position: absolute; top: 0; right: 0; width: calc(${SIDE} * var(--px)); background: var(--tray); }
  .page > header h1 { display: none; }
  .page > header .bag { flex: 1; font-size: calc(14 * var(--px)); }
  dialog:has(.finals) h2 { margin: 0; font-size: calc(20 * var(--px)); }
  dialog:has(.finals) > p { margin: 0 0 calc(4 * var(--px)); }
  dialog .finals { margin-bottom: calc(8 * var(--px)); font-size: calc(14 * var(--px)); }
  .finals svg { height: 44cqh; margin: calc(3 * var(--px)) 0; }
  .finals p { font-size: calc(12 * var(--px)); }
  .replant { right: calc(${SIDE + 8} * var(--px)); }
}
`;
