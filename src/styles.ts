import { SIDE } from './tray.ts';

export default `
:host {
  --fg: #241a13;
  --bg: #ece3d2;
  --line: #c9baa0;
  --key: #d5c7ab;
  --accent: #3f6b2f;
  --go: #3f6b2f;
  --soil: #cfb68e;
  --row: #bda27a;
  --furrow: #c2a981;
  --weave: #7c6a3c;
  --weave-2: #6b5a31;
  --strand: #4a3d20;
  --mark: #1558b0;
  --bad: #c01f2e;
  --sky: #c9d6d8;
  --soil-1: #6b4c34;
  --soil-2: #553a27;
  --soil-3: #412b1d;
  --leaf: #4a6f33;
  --leaf-2: #345226;
  /* The skins of real ones: red, purple, gold and orange kūmara */
  --red: #7d2b40;
  --purple: #512847;
  --gold: #8f6428;
  --orange: #a34a26;
  --letter: #fff1d6;
}
@media (prefers-color-scheme: dark) {
  :host {
    --fg: #efe6d6;
    --bg: #17120e;
    --line: #3b3026;
    --key: #3e3328;
    --accent: #4a7d38;
    --go: #4a7d38;
    --soil: #241b15;
    --row: #1b140f;
    --furrow: #32271e;
    --weave: #453a21;
    --weave-2: #39301a;
    --strand: #241d0f;
    --mark: #7dbcff;
    --bad: #e0344a;
    --sky: #1b2529;
    --soil-1: #3a2a1e;
    --soil-2: #2d2017;
    --soil-3: #211710;
    --leaf: #3d5e2b;
    --leaf-2: #2a431f;
    --red: #96384f;
    --purple: #704064;
    --gold: #a07333;
    --orange: #b5562d;
  }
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
/* A kete, plainly woven from strips of flax */
.tray {
  position: absolute;
  z-index: 2;
  border-top: calc(4 * var(--px)) solid var(--strand);
  background:
    repeating-linear-gradient(45deg, transparent 0 calc(var(--strands) * .92), rgb(0 0 0 / .3) 0 var(--strands)),
    repeating-linear-gradient(-45deg, transparent 0 calc(var(--strands) * .92), rgb(0 0 0 / .3) 0 var(--strands)),
    repeating-linear-gradient(45deg, var(--weave) 0 var(--strands), var(--weave-2) 0 calc(2 * var(--strands)));
}
.tray.over { box-shadow: inset 0 0 0 calc(3 * var(--px)) var(--mark); }
/* The other grids. What's under them can still be reached. */
.peeks { --skin: var(--orange); position: absolute; z-index: 2; top: calc(8 * var(--px)); left: calc(8 * var(--px)); display: flex; gap: calc(4 * var(--px)); pointer-events: none; }
.peek {
  width: calc(100 * var(--px));
  padding: calc(4 * var(--px));
  border-radius: calc(6 * var(--px));
  background: color-mix(in srgb, var(--bg) 85%, transparent);
  font-size: calc(12 * var(--px));
  text-align: center;
}
.peek svg { display: block; width: 100%; height: calc(76 * var(--px)); fill: var(--skin); }
.peek p { margin: calc(3 * var(--px)) 0 0; }
.peek .name { overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.peek .name + p { margin: 0; }
/* More than one share the room that one has, or near enough */
.peek:not(:only-child) { width: calc(62 * var(--px)); }
.peek:not(:only-child) svg { height: calc(54 * var(--px)); }

/* All the grids at the end: side by side, or one at a time to swipe between on a phone held upright */
dialog:has(.finals) { width: min(calc(860 * var(--px)), calc(100% - calc(16 * var(--px)))); padding: calc(10 * var(--px)); }
dialog .finals { display: flex; gap: calc(12 * var(--px)); margin-bottom: calc(14 * var(--px)); overflow-x: auto; scroll-snap-type: x mandatory; }
/* What it's over is always dark */
.finals { --red: #96384f; --purple: #704064; --gold: #a07333; --orange: #b5562d; }
.finals figure { --skin: var(--red); flex: 1 0 calc(190 * var(--px)); min-width: 0; margin: 0; scroll-snap-align: center; }
.finals figcaption { font-weight: 600; }
.finals svg { display: block; width: 100%; height: min(46cqh, calc(420 * var(--px))); margin: calc(6 * var(--px)) 0; fill: var(--skin); }
.finals text { fill: var(--letter); font: 700 .72px system-ui, sans-serif; text-anchor: middle; }
.finals p { margin: 0; font-size: calc(14 * var(--px)); }
@container (max-width: 600px) { .finals figure { flex-basis: 88%; } }
.finish { height: 100%; display: flex; align-items: center; justify-content: center; padding: 0 calc(10 * var(--px)); text-align: center; }
.finish p { margin: 0; }
.dig { width: min(calc(180 * var(--px)), 100%); min-height: calc(46 * var(--px)); background: var(--go); color: #fff; font-size: calc(22 * var(--px)); }
.replant { position: absolute; z-index: 2; top: calc(8 * var(--px)); right: calc(8 * var(--px)); min-height: calc(44 * var(--px)); }
.replant.over { outline: calc(3 * var(--px)) solid var(--mark); }
.message { position: absolute; z-index: 5; top: calc(118 * var(--px)); left: 0; right: 0; text-align: center; pointer-events: none; }
.standing {
  position: absolute;
  z-index: 3;
  inset: auto 0 33%;
  width: fit-content;
  max-width: 90%;
  margin: 0 auto;
  padding: calc(8 * var(--px)) calc(16 * var(--px));
  border-radius: calc(8 * var(--px));
  background: var(--bg);
  text-align: center;
  pointer-events: none;
}
.field { box-sizing: border-box; width: 100%; margin: 0 0 calc(16 * var(--px)); padding: calc(8 * var(--px)); border: 0; border-radius: calc(6 * var(--px)); background: var(--key); color: var(--fg); font: inherit; text-align: center; }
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
.board:has(.peek:nth-child(2)) .views { left: calc(144 * var(--px)); }
.board:has(.peek:nth-child(3)) .views { left: calc(210 * var(--px)); }
.views button { opacity: .85; }
@container (max-width: 350px) { .board:has(.peek:nth-child(3)) .views { top: calc(112 * var(--px)); left: calc(8 * var(--px)); } }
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
  border-radius: var(--shape);
  /* Creases in the skin, a shine, and the letter's side away from the light */
  background:
    linear-gradient(8deg, transparent 47%, rgb(0 0 0 / .3) 47% 53%, transparent 53%) 14% 20% / 20% 14% no-repeat,
    linear-gradient(-9deg, transparent 47%, rgb(0 0 0 / .3) 47% 53%, transparent 53%) 90% 78% / 22% 14% no-repeat,
    linear-gradient(6deg, transparent 47%, rgb(0 0 0 / .25) 47% 53%, transparent 53%) 16% 88% / 26% 12% no-repeat,
    radial-gradient(ellipse at 38% 16%, rgb(255 255 255 / .2), transparent 48%),
    var(--skin);
  box-shadow: inset 0 calc(var(--size) * -.09) calc(var(--size) * .06) rgb(0 0 0 / .32), 0 1px 1px rgb(0 0 0 / .45);
  color: var(--letter);
  text-shadow: 0 calc(var(--size) * .03) 0 rgb(0 0 0 / .45);
}
.tile.purple { --skin: var(--purple); --shape: 44% 30% 40% 27% / 32% 42% 27% 38%; }
.tile.red { --skin: var(--red); --shape: 28% 43% 30% 42% / 40% 29% 41% 30%; }
.tile.gold { --skin: var(--gold); --shape: 40% 27% 45% 31% / 29% 38% 31% 43%; }
.tile.orange { --skin: var(--orange); --shape: 30% 41% 27% 44% / 42% 31% 38% 28%; }
.tile.loose { z-index: 3; }
.tile.held { z-index: 4; cursor: grabbing; filter: drop-shadow(0 6px 5px rgb(0 0 0 / .35)); }
.tile:is(.selected, .swap)::before { box-shadow: 0 0 0 2px #fff, 0 0 0 max(4px, calc(var(--size) * .12)) var(--mark); }
.tile.selected, .tile.swap { z-index: 2; }
.tile.loose:is(.selected, .swap) { z-index: 3; }
.tile.swap::before { background: var(--mark); }
.targets div { border: 2px solid var(--mark); border-radius: calc(var(--size) * .25); background: color-mix(in srgb, var(--mark) 35%, transparent); }
.targets.blocked div { border-color: var(--bad); background: color-mix(in srgb, var(--bad) 25%, transparent); }
.cursor { z-index: 1; border: 2px solid var(--mark); border-radius: calc(var(--size) * .25); pointer-events: none; }
/* Drawn around letters to select them */
.band { position: absolute; z-index: 1; box-sizing: border-box; border: 2px dashed var(--mark); background: color-mix(in srgb, var(--mark) 15%, transparent); pointer-events: none; }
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
  background: linear-gradient(to top right, transparent 46%, color-mix(in srgb, var(--bad) 35%, transparent) 46% 54%, transparent 54%), #fff;
  box-shadow: inset 0 0 0 max(1.5px, calc(var(--size) * .06)) var(--bad);
  color: var(--bad);
  text-shadow: none;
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
.start h1 svg { width: min(90cqw, 118cqh); }
.start .byline p { opacity: 1; }

@container (max-width: 700px) { .page > header h1 { display: none; } .page > header .bag { flex: 1; } } /* the start screen has it */
/* On the start screen. Each choice keeps to a line, or they share one if there's room. */
.options { display: flex; flex-wrap: wrap; justify-content: center; gap: calc(6 * var(--px)) calc(24 * var(--px)); }
.options .choices { display: flex; gap: calc(6 * var(--px)); }
.options { row-gap: calc(4 * var(--px)); }
.start .options button { min-height: calc(38 * var(--px)); }
@container (max-height: 600px) { .start .options { row-gap: calc(3 * var(--px)); } .start .options button { min-height: calc(32 * var(--px)); } }

/* A phone held sideways: the header is above the tray, beside the board */
@container (orientation: landscape) and (max-height: 500px) {
  .page > header { position: absolute; top: 0; right: 0; width: calc(${SIDE} * var(--px)); flex-wrap: wrap; gap: calc(4 * var(--px)); padding: calc(6 * var(--px)); background: var(--bg); }
  .page > header button { flex: 1; padding: 0 calc(4 * var(--px)); font-size: calc(13 * var(--px)); white-space: nowrap; }
  .page > header h1 { display: none; }
  .page > header .bag { flex: 1 0 100%; font-size: calc(13 * var(--px)); text-align: center; }
  dialog:has(.field) { width: min(calc(480 * var(--px)), calc(100% - calc(16 * var(--px)))); }
  dialog:has(.field) > p, .field { margin-bottom: calc(8 * var(--px)); }
  dialog:has(.finals) h2 { margin: 0; font-size: calc(20 * var(--px)); }
  dialog:has(.finals) > p { margin: 0 0 calc(4 * var(--px)); }
  dialog .finals { margin-bottom: calc(8 * var(--px)); font-size: calc(14 * var(--px)); }
  .finals svg { height: 44cqh; margin: calc(3 * var(--px)) 0; }
  .finals p { font-size: calc(12 * var(--px)); }
  .replant { right: calc(${SIDE + 8} * var(--px)); }
}
`;
