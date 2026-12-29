# Kūmara

Dig up letters and race to build a crossword.

It is still being built: so far you can lay letters out on a board, with no rules. The plan is a game for one, against a simulated player, and then for two.

## Put it on your site

There is no release yet. `npm run build` writes the game to `dist/`. Copy that into a folder on your site, load its script, and put the game where you want it:

```html
<script type="module" src="/kumara/kumara.js"></script>
<kumara-game style="height: 700px"></kumara-game>
```

It fills the box it's given, so give it a height, and follows the light or dark setting. The `index.html` in the folder plays it on a page of its own. `icon.svg` and `apple-touch-icon.png` are the game's icons, for your pages to use. It has no sounds and stores nothing yet.

### Your name or logo

Set `byline`, `byline-logo` or both, and the start screen shows them under the game's name. With `byline-logo-dark` too, it shows whichever logo suits its background:

```html
<kumara-game byline="by Us" byline-logo="/logo.svg"></kumara-game>
```

## Development

`npm install`, then `npm start` to play it, `npm test` and `npm run lint` to check it, and `npm run build` to write it to `dist/`. Pushing a version tag publishes a release.

## License

[MIT](LICENSE)
