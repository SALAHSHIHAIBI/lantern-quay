export interface Config {
  startCash: number;
  /** Finish after this many rounds, richest captain wins. 0 = no limit. */
  roundCap: number;
  /** Finish at the end of the round in which someone's fortune reaches this. 0 = off. */
  target: number;
  /** Tolls rise by 25% every this many rounds. 0 = never. */
  tideEvery: number;
  /** Refused piers go to auction. */
  auctions: boolean;
  /** House rule: dues and fees collect at the Night Fair, and whoever lands there takes them. */
  fairPot: boolean;
  /** Free deeds dealt to each captain at the start. */
  dealt: number;
  /** Extra coins for each place later in the turn order, because going first is an advantage. */
  lateBonus: number;
}
export const DEFAULT_CONFIG: Config = {
  startCash: 1300, roundCap: 20, target: 0, tideEvery: 4, auctions: true, fairPot: true, dealt: 1, lateBonus: 40,
};
export interface Player {
  name: string; cash: number; pos: number; out: boolean;
  fog: boolean; fogTries: number; flares: number;
}
export interface Deed { owner: number; level: number; pawned: boolean } // owner -1 = for sale
export interface Side { cash: number; deeds: number[]; flares: number }
export interface Debt { from: number; to: number; amount: number; why: string } // to -1 = harbour
export type Phase =
  | { k: 'roll' } | { k: 'manage' } | { k: 'debt' }
  | { k: 'buy'; space: number }
  | { k: 'auction'; space: number; bid: number; leader: number; act: number; passed: number[] }
  | { k: 'trade'; from: number; to: number; give: Side; get: Side; back: 'roll' | 'manage' }
  | { k: 'over'; winner: number; reason: string };
export interface State {
  config: Config; rng: number; players: Player[]; deeds: Record<number, Deed>;
  deck: number[]; discard: number[]; pot: number; lanterns: number; beacons: number;
  round: number; turn: number; doubles: number; again: boolean; dice: [number, number];
  offers: number; debts: Debt[]; moveAfter: number; phase: Phase;
}
export type Action =
  | { t: 'roll' | 'payPilot' | 'useFlare' | 'buy' | 'decline' | 'pass' | 'accept' | 'reject' | 'endTurn' | 'giveUp' }
  | { t: 'bid'; amount: number }
  | { t: 'build' | 'sell' | 'pawn' | 'redeem'; space: number }
  | { t: 'strip'; district: number }
  | { t: 'offer'; to: number; give: Side; get: Side };
export type Event =
  | { e: 'turn'; p: number; round: number; tide: boolean }
  | { e: 'dice'; p: number; dice: [number, number]; double: boolean }
  | { e: 'move'; p: number; from: number; to: number; how: 'sail' | 'back' | 'fog' }
  | { e: 'card'; p: number; card: number }
  | { e: 'pay'; from: number; to: number; amount: number; why: string }
  | { e: 'owe'; p: number; amount: number; why: string }
  | { e: 'deed'; p: number; space: number; price: number; how: 'bought' | 'auction' | 'dealt' }
  | { e: 'auction'; space: number } | { e: 'bid'; p: number; amount: number } | { e: 'pass'; p: number } | { e: 'unsold'; space: number }
  | { e: 'build' | 'sell' | 'pawn' | 'redeem'; p: number; space: number }
  | { e: 'strip'; p: number; district: number }
  | { e: 'offer'; from: number; to: number } | { e: 'traded'; from: number; to: number } | { e: 'refused'; from: number; to: number }
  | { e: 'fogOut'; p: number; how: 'doubles' | 'fee' | 'flare' } | { e: 'fogStay'; p: number }
  | { e: 'out'; p: number; to: number } | { e: 'over'; winner: number; reason: string };
