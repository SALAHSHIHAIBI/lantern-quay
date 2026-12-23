# Where sound plugs in

Sound belongs to a design. Its `sounds.ts` lists recordings for the moments below and music. All of it is optional: a moment without a recording plays the short notes in `words.ts`. `src/client/sound.ts` plays everything through two volumes: music and effects. Settings in the menu changes them, and each browser remembers its own. Where every recording comes from is in `src/designs/classic/audio/SOURCES.md`.

## Moments with a sound

| Name | When | Called from |
|---|---|---|
| `turn` | Someone's turn starts | `screen.ts`, `showEvent` |
| `shake` | Dice rattle in the hand. When a player shakes them by hand it follows them: faster and louder the harder they swirl | `held.ts`, and `roll` in `table3d.ts` |
| `hit` | A die touches the felt or something else, or a new house lands. Loudness 0 to 1 is how hard | `table3d.ts`, `roll` and `build` |
| `dice` | A die lands, in the 2D view | `board.ts`, `roll` |
| `step` | A piece lands on a space | both views, `move` |
| `jail` | Someone is sent to jail | `screen.ts` |
| `card` | A card is shown to read, and a trade is announced | `screen.ts` |
| `pay` | Money leaves a player | `screen.ts` |
| `gain` | Money reaches a player, or a deed is bought | `screen.ts` |
| `note` | A banknote or a deed lands at someone's place | `table3d.ts`, `pay`, `give` and `trade` |
| `lift` | A card or a deed is picked up | `table3d.ts`, `draw`, `give` and `trade` |
| `build` | A house or hotel is bought | `screen.ts` |
| `bid` | A bid, and someone asking to join | `screen.ts` |
| `win` | The game is over | `screen.ts` |
| `snap` | The camera at the line-up takes a picture | `screen.ts`, `line.on` |
| `cry` of a piece (its own notes in `tokens`) | The piece is tapped while choosing, or its player locks it in | `pick.ts`, and `line.on` in `screen.ts` |

`shake`, `hit`, `note`, `lift` and `snap` are optional. A design without them gets a soft knock.

## Voices and commentary

There are none yet. These are the places to start:

- `showEvent` in `screen.ts` is the one place that goes through what happened, in order, one thing at a time. `describe()` in `say.ts` gives the sentence on the screen for each event.
- `line.on` in `screen.ts` hears the line-up before a game: `land`, `picture` and `sure`. `alias` and `past` in the design's `tokens` say who a piece is.
- `remark()` in `screen.ts` picks what a computer player says, from `remarks` in the design's words. Every screen picks the same line. `board.speak()` shows it.

## Rules to keep

- The game never waits for a sound. It waits for `board.run()`, which follows the pace the host chose.
- Skip ends whatever is being shown. While `skipping` or `hurry` is set, start nothing long, and stop what is playing when `skip(true)` is called.
- Pace changes how long things take (1, 1.6 or 2.6 times as fast), so a long sound should be able to end early.
- Browsers allow sound only after a press. `wake()` is called on every press.
- Several screens can stand in one room. Music starts off everywhere except on the screen that opened the table (`lead`), and any voice should do the same. The board inside a phone's page never has music.
- A design may not import from `sound.ts`: it supplies names, notes and files, and the client plays them. `test/split.test.ts` checks this.
