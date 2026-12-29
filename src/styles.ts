import { SIDE } from './tray.ts';

export default `
:host {
  --fg: #2b1d15;
  --bg: #f6efe0;
  --line: #d9ccb4;
  --key: #e6d9bf;
  --accent: #3b7a3a;
  --go: #3b7a3a;
  --soil: #a98762;
  --row: #987753;
  --furrow: #9b7a56;
  --weave: #d3b878;
  --weave-2: #c2a563;
  --strand: #a98a4a;
  --mark: #1f63b8;
  --bad: #c01f2e;
  --sky: #dcecf0;
  --soil-1: #a07a55;
  --soil-2: #8d6846;
  --soil-3: #7a583a;
  --leaf: #4f9440;
  --leaf-2: #37722f;
  --vine: #6b4a2c;
}
@media (prefers-color-scheme: dark) {
  :host {
    --fg: #f5ecdc;
    --bg: #1c1612;
    --line: #43372c;
    --key: #46392d;
    --accent: #3f8a41;
    --go: #3f8a41;
    --soil: #33271e;
    --row: #2a2018;
    --furrow: #42342a;
    --weave: #57492f;
    --weave-2: #4a3e27;
    --strand: #362c1a;
    --mark: #7dbcff;
    --bad: #e0344a;
    --sky: #16222c;
    --soil-1: #463426;
    --soil-2: #3a2a1e;
    --soil-3: #2e2117;
    --leaf: #3f7a35;
    --leaf-2: #2b5a26;
    --vine: #8a6a45;
  }
}
/* Slices of real kūmara, for the letters: flesh, and the skin round it. The letters on them are dark in both. */
:host {
  --ink: #2b1a14;
  --purple: #e3c9e8; --purple-skin: #6d2c7c;
  --red: #fbeed6; --red-skin: #b02a45;
  --gold: #fadb7c; --gold-skin: #b57a17;
  --orange: #f9b981; --orange-skin: #c9541a;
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
  background: var(--soil);
  touch-action: none; /* every finger is for the game */
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.squares {
  position: absolute;
  inset: 0;
  /* Rows of a garden bed: each has a shaded side */
  background-image:
    linear-gradient(90deg, var(--furrow) 1px, transparent 1px),
    linear-gradient(var(--furrow) 1px, transparent 1px, transparent 62%, var(--row));
}
.tray, .page > header { --strands: calc(14 * var(--px)); }
/* A kete, plainly woven, over one and under one */
.tray {
  position: absolute;
  z-index: 2;
  border-top: calc(3 * var(--px)) solid var(--strand);
  background:
    linear-gradient(90deg, transparent 90%, var(--strand)) 0 0 / var(--strands) var(--strands),
    linear-gradient(transparent 90%, var(--strand)) 0 0 / var(--strands) var(--strands),
    repeating-conic-gradient(var(--weave) 0 25%, var(--weave-2) 0 50%) 0 0 / calc(2 * var(--strands)) calc(2 * var(--strands));
}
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
  background: color-mix(in srgb, var(--bg) 85%, transparent);
  font-size: calc(12 * var(--px));
  text-align: center;
  pointer-events: none;
}
.peek svg { display: block; width: 100%; height: calc(76 * var(--px)); fill: var(--orange-skin); }
.peek p { margin: calc(3 * var(--px)) 0 0; }

/* Both grids at the end: side by side, or one at a time to swipe between on a phone held upright */
dialog:has(.finals) { width: min(calc(860 * var(--px)), calc(100% - calc(16 * var(--px)))); padding: calc(10 * var(--px)); }
dialog .finals { display: flex; gap: calc(12 * var(--px)); margin-bottom: calc(14 * var(--px)); overflow-x: auto; scroll-snap-type: x mandatory; }
.finals figure { flex: 1 0 0; min-width: 0; margin: 0; scroll-snap-align: center; }
.finals figcaption { font-weight: 600; }
.finals svg { display: block; width: 100%; height: min(46cqh, calc(420 * var(--px))); margin: calc(6 * var(--px)) 0; fill: var(--red); }
.finals text { fill: var(--ink); font: 700 .72px system-ui, sans-serif; text-anchor: middle; }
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
  border: max(1.5px, calc(var(--size) * .07)) solid var(--skin);
  border-bottom-width: max(2px, calc(var(--size) * .12));
  border-radius: var(--shape);
  background: var(--flesh);
  color: var(--ink);
}
.tile.purple { --flesh: var(--purple); --skin: var(--purple-skin); --shape: 32% 26% 30% 24%; }
.tile.red { --flesh: var(--red); --skin: var(--red-skin); --shape: 25% 32% 26% 31%; }
.tile.gold { --flesh: var(--gold); --skin: var(--gold-skin); --shape: 30% 24% 33% 27%; }
.tile.orange { --flesh: var(--orange); --skin: var(--orange-skin); --shape: 24% 31% 25% 33%; }
.tile.loose { z-index: 3; }
.tile.held { z-index: 4; cursor: grabbing; filter: drop-shadow(0 6px 5px rgb(0 0 0 / .35)); }
.tile:is(.selected, .swap)::before { box-shadow: 0 0 0 2px #fff, 0 0 0 max(4px, calc(var(--size) * .12)) var(--mark); }
.tile.selected, .tile.swap { z-index: 2; }
.tile.loose:is(.selected, .swap) { z-index: 3; }
.tile.swap::before { background: color-mix(in srgb, var(--mark) 45%, var(--flesh)); }
.targets div { border: 2px solid var(--mark); border-radius: calc(var(--size) * .25); background: color-mix(in srgb, var(--mark) 35%, transparent); }
.targets.blocked div { border-color: var(--bad); background: color-mix(in srgb, var(--bad) 25%, transparent); }
.cursor { z-index: 1; border: 2px solid var(--mark); border-radius: calc(var(--size) * .25); pointer-events: none; }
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
/* No kūmara is white with a stripe through it, so it isn't only the red that says so */
.tile.wrong::before {
  border-color: var(--bad);
  background: linear-gradient(to top right, transparent 46%, color-mix(in srgb, var(--bad) 35%, transparent) 46% 54%, transparent 54%), #fff;
  color: var(--bad);
}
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

.start { background: linear-gradient(var(--sky), var(--bg) 60cqh); --veil: color-mix(in srgb, var(--bg) 92%, transparent); }
.start h1 svg { width: min(88cqw, 105cqh); }
.start .byline p { opacity: 1; }

@container (max-width: 700px) { .page > header h1 { display: none; } .page > header .bag { flex: 1; } } /* the start screen has it */
/* On the start screen. Each choice keeps to a line, or they share one if there's room. */
.options { display: flex; flex-wrap: wrap; justify-content: center; gap: calc(6 * var(--px)) calc(24 * var(--px)); }
.options .choices { display: flex; gap: calc(6 * var(--px)); }

/* A phone held sideways: the header is above the tray, beside the board */
@container (orientation: landscape) and (max-height: 500px) {
  .page > header { position: absolute; top: 0; right: 0; width: calc(${SIDE} * var(--px)); flex-wrap: wrap; gap: calc(4 * var(--px)); padding: calc(6 * var(--px)); background: var(--bg); }
  .page > header button { flex: 1; padding: 0 calc(4 * var(--px)); font-size: calc(13 * var(--px)); white-space: nowrap; }
  .page > header h1 { display: none; }
  .page > header .bag { flex: 1 0 100%; font-size: calc(13 * var(--px)); text-align: center; }
  dialog:has(.finals) h2 { margin: 0; font-size: calc(20 * var(--px)); }
  dialog:has(.finals) > p { margin: 0 0 calc(4 * var(--px)); }
  dialog .finals { margin-bottom: calc(8 * var(--px)); font-size: calc(14 * var(--px)); }
  .finals svg { height: 44cqh; margin: calc(3 * var(--px)) 0; }
  .finals p { font-size: calc(12 * var(--px)); }
  .replant { right: calc(${SIDE + 8} * var(--px)); }
}
`;
