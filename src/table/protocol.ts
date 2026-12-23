// What travels between a screen or phone and the server.
import type { Command, SeatKind, Status, TableErrorCode, View } from './table.ts';
import type { Refusal } from '../engine/types.ts';

/** A game that ended here within the last day and can be picked up again. */
export interface RecentGame { id: string; status: Status; seats: { name: string; kind: SeatKind; token: number }[]; round: number; ended: string }
/** A table this browser may go back to. */
export interface MyGame { code: string; host: boolean; seat: number; status: Status; paused: boolean; round: number; seats: { name: string; token: number }[]; here: number }
export type ErrorCode = Refusal | TableErrorCode;
export type ToServer =
  /** A big screen opens a table: the one it had if it still exists, otherwise a new one. */
  | { m: 'host'; code?: string; key?: string }
  | { m: 'join'; code: string; name: string; token?: string; rejoin?: boolean; /** Joins from a computer that shows the board as well. */ board?: boolean }
  /** Shows the board without playing. */
  | { m: 'watch'; code: string }
  /** Asks for a short code that puts this seat, or this big screen, on another device as well. */
  | { m: 'share'; secret: string; name: string }
  | { m: 'use'; pass: string }
  /** The host's answer to someone who has lost their device and asks for their seat back. */
  | { m: 'admit'; id: number; ok: boolean; seat?: number }
  /** Asks about the tables this browser has keys for. */
  | { m: 'mine'; list: { code: string; secret: string }[] }
  /** `id` makes sending the same command twice harmless. */
  | { m: 'cmd'; id: string; c: Command }
  | { m: 'shown'; seq: number; idle?: boolean }
  /** The dice are in this player's hand, shaken this hard: 0 to 100, or -1 when they are put back. `x` and `y` say where the hand is, -100 to 100 from where it picked them up. It is only passed on, for the look of it. */
  | { m: 'hold'; n: number; x: number; y: number }
  | { m: 'recent' }
  /** Asks whether the line still works. A browser is never told when one dies silently. */
  | { m: 'ping' };
export type ToClient =
  | { m: 'hosted'; code: string; key: string; url: string; version: string }
  | { m: 'joined'; code: string; token: string; version: string }
  /** `busy`: a big screen is still showing this, so a phone should hold its buttons back. */
  | { m: 'view'; v: View; busy: boolean; /** Only for the host: people asking to join, or for the seat of someone who is away. */ knocks: { id: number; name: string; seat: number }[] }
  | { m: 'knocking' }
  | { m: 'mine'; games: MyGame[] }
  | { m: 'shared'; pass: string }
  /** What a short code stood for. */
  | { m: 'pass'; code: string; screen: boolean; secret: string; name: string }
  | { m: 'shown'; seq: number }
  | { m: 'hold'; p: number; n: number; x: number; y: number }
  | { m: 'ok'; id: string }
  | { m: 'pong' }
  | { m: 'recent'; games: RecentGame[] }
  | { m: 'error'; code: ErrorCode; id?: string }
  /** The table or the seat no longer exists. */
  | { m: 'gone'; code: ErrorCode };
