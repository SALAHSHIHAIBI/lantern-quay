# Lantern Quay

An original property-trading game for a big screen. 2 to 6 captains play with phones, game controllers, a TV remote, or against the computer.

## Run it
Needs Node 22.18 or newer.

```
npm install
npm run dev
```
Open the printed address on the PC or TV browser. Phones scan the code, on the same Wi-Fi. If phones cannot connect, allow Node through the computer's firewall. Use `PORT=8090` for another port, and `PUBLIC_URL=https://…` if it is hosted online or the wrong address is shown.

`dist/lantern-quay.html` is the big screen as one file with no server: computer players and shared controllers, but no phones.

Other commands: `npm test`, `npm run typecheck`, `npm run simulate -- 1000 4 steady` (or `easy`, `sharp`, `mixed`).

## How it fits together
| Folder | Job |
|---|---|
| `src/engine` | Rules, board data, seeded random numbers, computer players. No graphics, clock or network. |
| `src/room` | One table: seats, settings, timing of computer players. Runs in the server or in the page. |
| `src/server` | Serves pages, relays messages over WebSocket, saves tables so a restart loses nothing. |
| `src/ui` | Shared look and the control panel, used by both the phone and the big screen. |
| `src/tv`, `src/phone` | The two pages. |

The flow is always: a client sends an action, `check()` accepts or refuses it, `apply()` returns the next state plus events, and the screens animate the events. Screens never decide a rule.

## Decisions
- **TypeScript and plain web pages, no game engine.** One language for rules, server and screens. Phones need no install, and TVs and PCs already have browsers.
- **The server is in charge.** Phones cannot cheat, and never receive the dice seed or card order.
- **Browser target is Chrome 85**, which covers Samsung and LG TVs from 2022 on.
- **An original game**, with its own name, board, cards and art, so it can be released.
- **"Lantern Quay" is a working title.** One web search found no game by that name. That is not a trademark check.

## Platforms
- **PC:** any browser. Controllers use the browser's Gamepad API.
- **Smart TV:** its browser, or later a packaged app for Samsung (Tizen) and LG (webOS).
- **PS5:** no normal browser. The hidden one cannot be given an address to type and is limited, so treat it as unsupported. A real PS5 version means joining PlayStation Partners and building a native client. The rules and server can stay, and the big screen would be rebuilt.

## Not done yet
- Testing on real TVs, real phones and real controllers. So far: automated Chromium runs, with a simulated controller.
- Desktop installer, TV store packages, and online hosting.
- Music, renaming a sofa player, and choosing a boat.
- Balance: High Lookout is completed far more often than Spice Wharf (see `npm run simulate`).
