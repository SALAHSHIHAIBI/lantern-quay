# Dodgy Investors

The classic property trading game in 3D, for two to eight players. One big screen shows the board. Phones are the controllers. You can also share a keyboard, a mouse or game controllers at the screen, or play against the computer.

One engine runs every design. A design is a folder that changes the words, colours, pieces, dice, board and movement. It can't change a rule.

## Run it
Needs Node 22.18 or newer, and a current Chrome, Edge, Safari or Firefox with WebGL.

```
npm install
npm run dev
```
Open the printed address on the big screen. Phones on the same Wi-Fi scan the code. Games are kept in `saves/`. Set `PGDATABASE` (and the other `PG*` settings) to use PostgreSQL instead, `PORT` for another port, and `PUBLIC_URL` when it is hosted online.

| Command | What it does |
|---|---|
| `npm test` | Every rule, saved games, the server and the split between engine and designs |
| `npm run test:browser` | Plays each design in a real browser, on a big screen and a phone, and one game across several computers and phones (uses Edge, or set `BROWSER_CHANNEL=chrome`) |
| `npm run simulate -- 1000 4 mixed` | Computer games, with the rules checked after every action |
| `npm run typecheck` | Types |
| `npm run release` | Puts the version online after its checks. A small change gets the types, the unit tests, the browser tests for the parts it touches (`scripts/affected.mjs`) and one real game. Anything else gets all of the above, and so does `npm run release -- full` |
| `node scripts/private.mjs install` | Run once in every new copy: git then refuses a commit or push with somebody's own email address in it |

## Playing from different places

Whoever starts a table is its host. Friends open the link, scan the code or type the four letters, and are in straight away; the host can remove anyone before the game starts. Once a game is running, the host decides who may take the seat of somebody who is away. On a computer they see the board and their own controls. On a phone they see the controls, and **Board** is one of the tabs: it stays close to whoever is moving, one finger moves it and two zoom. The host sets the table up, can pause, and decides when a paused game goes on. If the host is gone, the next player looks after the table, and a paused game goes on once all the other players present (two or more) ask.

When everyone leaves, the game waits. The start page lists the games a browser has a place in. A place can be opened on another device with six numbers that work once, or with a private link. There are no accounts: the browser keeps the keys, and the server stores only their hashes.

## How it looks

The board is a solid table: dice are thrown over felt, each piece walks in its own way, and banknotes and deeds go from one place to another. The camera stays as close as it can with the whole board in view. The space of whoever's turn it is has a frame; while a piece walks, its way stays bright, the frame goes along with it, and the rest is shaded. The menu has a plain **2D view** for anyone who prefers it, and an **Animations** setting: full, reduced (the camera holds still) or off. Both are remembered on each computer. A computer that asks for less motion starts with reduced, and the game says so once. The host sets the **pace** for everyone, and whether the game waits while an agreed **trade** is shown. The dice are thrown **by hand**: hold them, swirl and flick, with a finger on the phone, a mouse on the board or in the panel, or a controller's right stick. The board shows the shaking, the direction, the strength and the spin, and there is a Roll button for anyone who prefers it. Every throw changes the result, but nobody can aim for a number: the server mixes the throw with a secret number of its own, and saves both with the move, so a game can be played back exactly.

**Skip**, or a press on a key or controller, goes straight to the next turn on that screen.

**Manchester comes in two looks**, picked under Board: **Manchester**, and **Manchester in Blender**, with modelled characters, buildings and traffic. Rules, places, cards and voices are the same. Its models are only fetched when somebody picks it. In the Blender one the board drops in and the city puts itself together when a game starts, and each player can **flip the board** three times a game, from their own controls. Everything lands back where it was: it is only for show, and the game itself never knows.

## Choosing who to be

There are two steps before a game. First everyone joins: the big screen shows the code and who is in. When all are there, the host presses **Choose characters**, and the line-up takes the whole screen. On their phones, players swipe through the eight pieces, turn one round, tap it to see what it does, and lock it in, or press **Surprise me**. The first to lock in a piece has it. Everyone already has a free piece, so the host can start without waiting. Pieces have no powers: the characters are only for laughs.

## How it fits together
| Folder | Job | May use |
|---|---|---|
| `src/engine` | Rules, prices, seeded dice and cards, computer players. Numbers and codes only: no names, currency or sentences | nothing |
| `src/table` | One table: seats, starting, stopping and picking up games, and when the computer plays | engine |
| `src/server` | Pages, messages, limits and the database | table, engine |
| `src/client` | The big screen, the phone, the shared 3D parts, and the design contract (`contract.ts`) | table, engine |
| `src/designs/*` | One folder for each design | the contract, the shared 3D parts and the board's numbers |
| `deploy` | Release and rollback | |

`test/split.test.ts` fails when a folder uses something it may not. A client sends an action, the engine's `check()` accepts or refuses it, `apply()` returns the next state and what happened, the server saves both, and only then do the screens show it.

## Add a design
Make `src/designs/<name>/` with `words.ts`, `scene.ts` and `style.css`. The types and the build list anything missing. Export `solid` from `scene.ts` as well to give it a solid table, as Classic does; without it, the design has the plain view only. Everything on a space must be readable: print it upright, keep the words, the pieces (`stand`) and the buildings (`site`) apart, and put anything tall in the middle, clear of the dice. `frame` says what the everyday view must show, and `gait` how each piece walks. Who its pieces are (`alias`, `past` and `cry` in the words) and how they look up close (`cast` in `scene.ts`) belong to the design too; without `cast` there is no line-up and the picker shows flat pictures. A solid table that says how it comes `apart` puts itself together at the start, and `flip` in the words lets players throw it over. [docs/SOUND.md](docs/SOUND.md) lists the moments that can have a sound. `test/designs/pond` is a small round example that is never released.

## Good to know
- The engine picks the dice. The 3D dice are thrown in a physics world, and each is turned so that it lands on that number.
- The dice seed and the card order never leave the server.
- Unfinished games are kept for a week after they were last played. Finished and stopped games are kept for a day and can be picked up again.
- Changes to the database only ever add things, so the previous version still works after a rollback.
- The names, card wording and artwork are original. The rules are in [docs/RULES.md](docs/RULES.md).
- Fonts: Josefin Sans and Figtree, both under the SIL Open Font License.
