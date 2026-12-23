// What travels between a screen or phone and the server.
import type { Command, SeatKind, Status, TableErrorCode, View } from './table.ts';
import type { Refusal } from '../engine/types.ts';

/** A game that ended here within the last day and can be picked up again. */
export interface RecentGame { id: string; status: Status; seats: { name: string; kind: SeatKind; token: number }[]; round: number; ended: string }
export type ErrorCode = Refusal | TableErrorCode;
export type ToServer =
  /** A big screen opens a table: the one it had if it still exists, otherwise a new one. */
  | { m: 'host'; code?: string; key?: string }
  | { m: 'join'; code: string; name: string; token?: string; rejoin?: boolean }
  /** `id` makes sending the same command twice harmless. */
  | { m: 'cmd'; id: string; c: Command }
  | { m: 'shown'; seq: number }
  | { m: 'recent' }
  /** Asks whether the line still works. A browser is never told when one dies silently. */
  | { m: 'ping' };
export type ToClient =
  | { m: 'hosted'; code: string; key: string; url: string; version: string }
  | { m: 'joined'; code: string; token: string; version: string }
  /** `busy`: a big screen is still showing this, so a phone should hold its buttons back. */
  | { m: 'view'; v: View; busy: boolean }
  | { m: 'shown'; seq: number }
  | { m: 'ok'; id: string }
  | { m: 'pong' }
  | { m: 'recent'; games: RecentGame[] }
  | { m: 'error'; code: ErrorCode; id?: string }
  /** The table or the seat no longer exists. */
  | { m: 'gone'; code: ErrorCode };
