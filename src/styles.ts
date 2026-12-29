import { SIDE } from './tray.ts';

export default `
:host { --board: #eceef0; --square: #d9dcdf; --tray: #cfd3d7; --tile: #fbfbfb; --edge: #8d9399; --mark: #2f6fbd; --bad: #c0392b; }
@media (prefers-color-scheme: dark) {
  :host { --board: #1f2123; --square: #2c2f32; --tray: #34383c; --tile: #5a6066; --edge: #101112; --mark: #7db4f0; --bad: #ff8375; }
}
.page { position: relative; display: flex; flex-direction: column; height: 100%; }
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
.views { position: absolute; z-index: 2; top: calc(8 * var(--px)); left: calc(8 * var(--px)); display: flex; gap: calc(6 * var(--px)); }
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
/* A phone held sideways: the header is above the tray, beside the board */
@container (orientation: landscape) and (max-height: 500px) {
  .page > header { position: absolute; top: 0; right: 0; width: calc(${SIDE} * var(--px)); justify-content: flex-end; background: var(--tray); }
  .page > header h1 { display: none; }
  .page > header button { flex: 1; }
}
`;
