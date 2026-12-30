# Kūmara

Dig up letters and race to build a crossword, against up to three friends, or a simulated player. There are no turns: whenever all your letters make words you dig, and everyone draws another.

## Put it on your site

Unzip the [latest release](https://github.com/dbulk/kumara/releases/latest) into a folder on your site, load its script, and put the game where you want it:

```html
<script type="module" src="/kumara/kumara.js"></script>
<kumara-game style="height: 700px"></kumara-game>
```

It fills the box it's given, so give it a height, and follows the light or dark setting. The `index.html` in the folder plays it on a page of its own. `icon.svg` and `apple-touch-icon.png` are the game's icons, for your pages to use. Keep the `assets` folder beside the script, as the words and the simulated player are in it.

The game being played, the last choices, the name typed for games with friends and the sound setting are kept in `localStorage`, under keys starting with `kumara:`. During a game with friends, its code and where your letters are go in `sessionStorage`, to come back with after a reload. The game sends nothing anywhere by itself. If you connect players, as below, their moves go through your server.

### Your name or logo

Set `byline` for a text under the game's name, and `credits-logo` for a logo on the credits page. With `credits-logo-dark` too, it shows whichever logo suits its background:

```html
<kumara-game byline="by Us" credits-logo="/logo.svg"></kumara-game>
```

### Sound

By itself the game has its own sound button. Set `effects-volume`, from 0 to 1, and it uses that and hides its button. The element's `channels` property lists the sounds it has, `['effects']` here.

```js
document.querySelector('kumara-game').setAttribute('effects-volume', '0.5');
```

### Playing with friends

Two to four people can play if your page can connect them. Set the element's `rooms` property, and the start screen offers friends first. Without it, there's only the simulated player.

```ts
interface Rooms {
  readonly invited: string | null;              // the code in the link that opened the page, if one did
  create (options: RoomOptions): Promise<Room>; // the game's choices, with how many players, to pass on to the server
  join (code: string): Promise<Room>;           // also comes back to a room; rejects if it's full or gone
}
interface Room {
  readonly code: string;
  readonly link: string;                        // for friends to open
  send (message: string): void;
  onmessage: ((message: string) => void) | null; // keep what comes before it's set
  onclose: (() => void) | null;                 // the connection was lost; the game then joins again
  leave (): void;
}
```

The server runs `room.js` from the release, which has all the rules, no dependencies, and no timers or connections of its own:

```js
import { GameRoom } from './room.js';

const room = GameRoom.create(options, seed);    // null if the options are no good; the seed is a random whole number under 2 ** 32
const joined = room.join(key, Date.now());      // { player, sendings }, or null if it's full
room.receive(player, message, Date.now());      // sendings
room.drop(player, Date.now());                  // sendings, when a connection is lost
room.wakeAt;                                    // when to call wake(), or null; look again after every call
room.wake(Date.now());                          // sendings
room.empty;                                     // nobody is connected
JSON.stringify(room.state);                     // all there is to it, and new GameRoom(state) carries on
```

- `sendings` is a list of `{ to, message }`: a player's number, and a string to send them.
- The key is a random string that the browser makes up for one room and keeps to come back with. Keep it from the other players.
- The game starts when everyone who's there is ready, so whoever opened the room can start it before it's full. Nobody can join while it's going.
- Players can type a name of up to 12 characters, which everyone in the room sees. It's in the room's state, so delete that when the room is done with, and don't log it.
- With three or four, the rest play on without someone who leaves, or is away for a minute.
- If a player joins again before their old connection is known to be lost, close the old one without calling `drop`.
- The room checks every message, and that players hold the letters they place. It trusts them on whether their words are words. Limiting how many messages and rooms there are is up to your server.

`src/dev-rooms.ts` is a small example, which joins tabs of one browser with no server. `npm start` uses it.

## Development

`npm install`, then `npm start` to play it, `npm test` and `npm run lint` to check it, and `npm run build` to write it to `dist/`. `node scripts/words.mjs` makes the list of words again, and `node scripts/bots.mjs` plays simulated players against each other. Pushing a version tag publishes a release.

## License

[MIT](LICENSE), except for the word list. It is made by `scripts/words.mjs` from Kevin Atkinson's [SCOWL](https://wordlist.aspell.net/), under [its own terms](LICENSE-words), and the ENABLE list, which is in the public domain. Keep that file with the game. The logo is in outlines of [Titan One](https://fonts.google.com/specimen/Titan+One), by Rodrigo Fuenzalida, under the SIL Open Font License.
