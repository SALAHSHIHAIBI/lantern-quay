# Manchester: paused on 2026-12-23

Paused so that Classic can be finished first. The design is built and sits on top of 0.8.0 (6d229b5). It has not been released.

## Before it can go out
- One browser check fails: `manchester: a crowded late game is cheap to draw, and fits small windows` in `test/browser/play.test.ts`. It counted 170 draw calls and the limit is under 170. Merging the things lying on the table into one shape did not bring the number down, and the reason has not been looked into.
- That check stops at the draw calls, so its later steps (small windows) have not run on this version.
- Rebase on main. 0.9.0 changes the lobby in `screen.ts` and `phone.ts`, and adds `choose` and `room.choosing` in `table.ts`. Then run every check again.

## Last run, on 0.8.0
Unit 65 of 65. Browser 46 of 47: play, show, cast, phone, leave, online and throw, with only the check above failing.

## Changes outside this folder
- `alive` in `client/contract.ts` and `client/three/table3d.ts`: a middle that keeps moving. It rests when animations are off and while the board is put away on a phone.
- Tests for it in `show`, `phone`, `cast`, `throw` and `split`.

## Would be nice
- Look at the board again since the last pictures: smaller pictures on the side spaces, and Strangeways' name on a plain dark band.
- The preview page still shows the first version of the board.
