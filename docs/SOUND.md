# Where sound plugs in

Sound belongs to a design. Its `sounds.ts` lists recordings for the moments below, music, and what commentators say. All of it is optional: a moment without a recording plays the short notes in `words.ts`. `src/client/sound.ts` plays everything through three volumes: music, effects and voices. Settings in the menu changes them, and each browser remembers its own. `music` lists the songs: all of them play in turn until someone chooses one under Settings, Song, where their credits are shown too. The chosen song repeats. Only the song that plays is fetched. Where every recording comes from is in `src/designs/classic/audio/SOURCES.md` and `src/designs/classic/talk/README.md`.

## Moments with a sound

| Name | When | Called from |
|---|---|---|
| `turn` | Someone's turn starts | `screen.ts`, `showEvent` |
| `shake` | Dice rattle in the hand. When a player shakes them by hand it follows them: faster and louder the harder they swirl | `held.ts`, and `roll` in `table3d.ts` |
| `hit` | A die touches the felt or something else, or a new house lands. Loudness 0 to 1 is how hard | `table3d.ts`, `roll` and `build`, and `phone.ts` when dice bump in the player's hand |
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

- Commentators speak at the moments in `MOMENTS`, about once a minute, and never about the same kind of moment twice running. `PAUSE` in `story.ts` says how much silence each moment needs before it. Lines in `any` name no piece, so that another design can share them. A design's `talk.ts` holds short exchanges for each: `any` for everybody, `own` for one piece. The recording of a line is `talk/<clip(line)>`, a name made from its words, so a changed line needs a new recording. `test/story.test.ts` finds missing and forgotten ones.
- `Story` in `story.ts` follows the events and says what is worth a word. `Chooser` picks the words and leaves pauses. It says nothing twice in a game, and remembers in the browser what was heard, so that the next game starts with the rest. A moment with few lines goes quiet more often. Neither touches the page, so both are tested without a browser.
- `adults` holds strong language, which replaces `any` and `own` where somebody turned on Adults only in Settings. It is off until then, and its recordings are not fetched. The two never mix, except that the clean reminders follow when the others have all been heard.
- `nudge` holds reminders for a player who has not rolled or not ended their turn. Only these may come back in the same game, when all of them were heard. They get less friendly each time, `GAPS` in `story.ts` says when, and they stop when somebody presses anything, shakes the dice or moves. `call`, in `own`, says which piece is meant.
- `comment()` in `screen.ts` joins them to `speak()`. Players are called by their piece, because the recordings are made beforehand.
- `line.on` in `screen.ts` hears the line-up before a game: `land`, `picture` and `sure`. Commentators could introduce people there.
- `remark()` in `screen.ts` picks what a computer player says, from `remarks` in the design's words. Every screen picks the same line. `board.speak()` shows it.

## Rules to keep

- The game never waits for a sound. It waits for `board.run()`, which follows the pace the host chose.
- Skip ends whatever is being shown. While `skipping` or `hurry` is set, start nothing long, and stop what is playing when `skip(true)` is called.
- Pace changes how long things take (1, 1.6 or 2.6 times as fast), so a long sound should be able to end early.
- Browsers allow sound only after a press. `wake()` is called on every press.
- Several screens can stand in one room. Music and voices start off everywhere except on the screen that opened the table (`lead`). The board inside a phone's page never has either.
- A design may not import from `sound.ts`: it supplies names, notes, words and files, and the client plays them. `test/split.test.ts` checks this.
