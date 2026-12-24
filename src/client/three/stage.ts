// What the big screen asks of a 3D view. The solid table and the flat board both do it, each in its own way, so the screen shows a game the same way on either.
import type { Side, State, Throw } from '../../engine/types.ts';
import type { SoundName, TouchName } from '../contract.ts';

export interface Who { token: number; name: string; color: string; ink: string }
/** Full: everything moves. Reduced: dice, pieces and money still move, but the camera holds still. Off: things go straight to their place, with time to read. */
export const MOTIONS = ['full', 'reduced', 'off'] as const;
export type Motion = (typeof MOTIONS)[number];
/** Plays a sound at the moment something happens in the picture. */
export type Play = (name: SoundName | TouchName, loud?: number) => void;

export interface Stage {
  motion: Motion; /** 1 is relaxed; bigger is quicker. */ speed: number;
  start(): Promise<void>; stop(): void;
  /** The window, and the part of it no panel covers. */
  resize(w: number, h: number, free: { x: number; y: number; w: number; h: number }): void;
  info(): { calls: number; triangles: number; scale: number };
  players(who: Who[]): void;
  /** Puts everything where the state says it is. `now` is whose move it is, or -1. */
  sync(s: State | null, now: number): void;
  /** Back to the whole board. */
  rest(): void; focus(p: number): Promise<void>;
  /** With `how`, the dice go the way somebody threw them. Which numbers come up is already settled. */
  roll(p: number, want: [number, number], seed?: number, how?: Throw): Promise<void>;
  /** Somebody has the dice in their hand and shakes them this hard: 0 to 100, or -1 to put them back. `x` and `y` are where the hand is, -100 to 100. */
  hold(n: number, x: number, y: number): void;
  /** Whether a point of the window is on the dice. */
  onDice(x: number, y: number): boolean;
  move(p: number, to: number, how: 'walk' | 'back' | 'jail'): Promise<void>;
  /** The newest building on a space. `again`: one of several in a row, so it goes quicker. */
  build(s: State, space: number, again?: boolean): Promise<void>;
  /** -1 is the bank. `again`: one of several in a row. */
  pay(from: number, to: number, amount: number, text: string, again?: boolean): Promise<void>;
  give(space: number, to: number): Promise<void>;
  trade(a: number, b: number, give: Side, get: Side, money: (n: number) => string): Promise<void>;
  /** The top card comes up. `read` shows the words and says when there has been time to read them. */
  draw(deck: number, read: () => Promise<void>): Promise<void>;
  /** Something a player says. It holds nothing up. */
  speak(p: number, text: string): void;
  /** How far to the right someone's place is. */
  sideOf(p: number): number;
  highlight(space: number | null): void; pick(x: number, y: number): number | null;
  /** Waits on the picture's own clock, so that pace and skipping reach every pause. */
  run(ms: number): Promise<void>;
  /** Straight to the end of everything that is moving, and of what follows, until `jump(false)`. */
  jump(on: boolean): void;
  /** For boards that come apart: it puts itself together at the start of a game. */ open?(): Promise<void>;
  /** An angry player throws it over, and everything comes back to where it was. `n` makes each time a little different. */ flip?(n: number): Promise<void>;
}
