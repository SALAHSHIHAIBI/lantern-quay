export interface Player {
  name: string; cash: number; pos: number; out: boolean;
  jail: boolean; tries: number;
  /** Get-out-of-jail cards held, by the deck each came from. */
  passes: number[];
}
export interface Deed { owner: number; level: number; mortgaged: boolean } // owner -1 = the bank
export interface Side { cash: number; deeds: number[]; passes: number }
export interface Debt { from: number; to: number; amount: number; why: string } // to -1 = the bank
export type Lot = 'deed' | 'house' | 'hotel';
export type Phase =
  | { k: 'roll' } | { k: 'manage' } | { k: 'debt' }
  /** Someone other than the player about to roll is building or dealing between turns. */
  | { k: 'between'; act: number }
  | { k: 'buy'; space: number }
  /** For a house or hotel, `space` is where the player who asked for it wants it. */
  | { k: 'auction'; lot: Lot; space: number; bid: number; leader: number; act: number; passed: number[]; who: number[] }
  /** The bank is short of buildings: does anyone else want this one? */
  | { k: 'claim'; lot: Lot; space: number; by: number; act: number; ask: number[]; want: number[] }
  | { k: 'place'; lot: Lot; act: number }
  | { k: 'trade'; from: number; to: number; give: Side; get: Side }
  /** A mortgaged deed has changed hands: pay 10% now, or lift the mortgage. */
  | { k: 'transfer'; act: number; space: number }
  | { k: 'over'; winner: number; reason: string };
export interface State {
  rng: number; players: Player[]; deeds: Record<number, Deed>;
  decks: number[][]; houses: number; hotels: number;
  round: number; turn: number; doubles: number; again: boolean; dice: [number, number];
  offers: number; debts: Debt[]; moveAfter: number;
  /** Work waiting its turn: mortgaged deeds just received, and deeds the bank must auction. */
  transfers: { p: number; space: number }[]; sales: number[];
  /** Players waiting to build or deal between turns, and those who already have before this roll. */
  calls: number[]; called: number[];
  /** Where to go back to after a trade or a building auction. */
  back: Phase | null;
  phase: Phase;
}
export type Action =
  | { t: 'roll' | 'payFine' | 'usePass' | 'buy' | 'decline' | 'pass' | 'want' | 'skip' | 'accept' | 'reject' | 'keep' | 'lift' | 'endTurn' | 'giveUp' | 'call' | 'done' }
  | { t: 'bid'; amount: number }
  | { t: 'build' | 'sell' | 'mortgage' | 'unmortgage' | 'place'; space: number }
  | { t: 'strip'; group: number }
  | { t: 'offer'; to: number; give: Side; get: Side };
export type Event =
  | { e: 'turn' | 'call' | 'between'; p: number }
  | { e: 'dice'; p: number; dice: [number, number]; double: boolean }
  | { e: 'move'; p: number; from: number; to: number; how: 'walk' | 'back' | 'jail' }
  | { e: 'card'; p: number; deck: number; card: number }
  | { e: 'pay'; from: number; to: number; amount: number; why: string }
  | { e: 'owe'; p: number; amount: number; why: string }
  | { e: 'deed'; p: number; space: number; price: number; how: 'bought' | 'auction' }
  | { e: 'auction'; lot: Lot; space: number } | { e: 'bid'; p: number; amount: number } | { e: 'pass'; p: number } | { e: 'unsold'; lot: Lot; space: number }
  | { e: 'claim'; p: number; lot: Lot } | { e: 'want'; p: number; lot: Lot } | { e: 'won'; p: number; lot: Lot; price: number }
  | { e: 'build' | 'sell' | 'mortgage' | 'unmortgage'; p: number; space: number }
  | { e: 'strip'; p: number; group: number }
  | { e: 'offer' | 'traded' | 'refused'; from: number; to: number }
  | { e: 'free'; p: number; how: 'doubles' | 'fine' | 'card' } | { e: 'stay'; p: number }
  | { e: 'out'; p: number; to: number } | { e: 'over'; winner: number; reason: string };
