# Kūmara

Dig up letters and race to build a crossword, against a simulated player. There are no turns: whenever all your letters make words you dig, and everyone draws another. Playing with a friend is next.

## Put it on your site

Unzip the [latest release](https://github.com/dbulk/kumara/releases/latest) into a folder on your site, load its script, and put the game where you want it:

```html
<script type="module" src="/kumara/kumara.js"></script>
<kumara-game style="height: 700px"></kumara-game>
```

It fills the box it's given, so give it a height, and follows the light or dark setting. The `index.html` in the folder plays it on a page of its own. `icon.svg` and `apple-touch-icon.png` are the game's icons, for your pages to use. Keep the `assets` folder beside the script, as the words and the simulated player are in it.

The game being played, the last choices and the sound setting are kept in `localStorage`, under keys starting with `kumara:`. Nothing is sent anywhere.

### Your name or logo

Set `byline`, `byline-logo` or both, and the start screen shows them under the game's name. With `byline-logo-dark` too, it shows whichever logo suits its background:

```html
<kumara-game byline="by Us" byline-logo="/logo.svg"></kumara-game>
```

### Sound

By itself the game has its own sound button. Set `effects-volume`, from 0 to 1, and it uses that and hides its button. The element's `channels` property lists the sounds it has, `['effects']` here.

```js
document.querySelector('kumara-game').setAttribute('effects-volume', '0.5');
```

## Development

`npm install`, then `npm start` to play it, `npm test` and `npm run lint` to check it, and `npm run build` to write it to `dist/`. `node scripts/words.mjs` makes the list of words again, and `node scripts/bots.mjs` plays simulated players against each other. Pushing a version tag publishes a release.

## License

[MIT](LICENSE), except for the word list. It is made by `scripts/words.mjs` from Kevin Atkinson's [SCOWL](https://wordlist.aspell.net/), under [its own terms](LICENSE-words), and the ENABLE list, which is in the public domain. Keep that file with the game. The logo is in outlines of [Titan One](https://fonts.google.com/specimen/Titan+One), by Rodrigo Fuenzalida, under the SIL Open Font License.
