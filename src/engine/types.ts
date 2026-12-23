/** Everything the rules know about a player. Names and looks belong to the table and the design. */
export interface Player {
  cash: number; pos: number; out: boolean;
  jail: boolean; tries: number;
  /** Get-out-of-jail cards held, by the deck each came from. */
  passes: number[];
}
export interface Deed { owner: number; level: number; mortgaged: boolean } // owner -1 = the bank
export interface Side { cash: number; deeds: number[]; passes: number }
/** What a payment is for. `space` says where, for rent, tax and mortgages. */
export const WHYS = ['go', 'fine', 'rent', 'tax', 'card', 'repairs', 'mortgage'] as const;
export type Why = (typeof WHYS)[number];
export interface Debt { from: number; to: number; amount: number; why: Why; space?: number } // to -1 = the bank
/** Why an action was refused. Each design supplies a sentence for every one. */
export const REFUSALS = [
  'player-count', 'unknown', 'over', 'out', 'not-turn', 'not-now', 'already-turn', 'already-next', 'no-money', 'no-pass', 'bid-low',
  'not-owner', 'streets-only', 'need-group', 'group-mortgaged', 'has-hotel', 'build-evenly', 'no-houses', 'no-hotels', 'cannot-place',
  'already-mortgaged', 'not-mortgaged', 'sell-first', 'nothing-to-sell', 'sell-evenly', 'few-houses', 'sell-singly', 'no-group', 'can-raise',
  'pick-player', 'bad-offer', 'both-give', 'trade-buildings', 'trade-short',
  'give-cash', 'get-cash', 'give-pass', 'get-pass', 'give-deed', 'get-deed', 'give-interest', 'get-interest', 'finish-first', 'out-of-auction', 'leading',
] as const;
export type Refusal = (typeof REFUSALS)[number];
export type Lot = 'deed' | 'house' | 'hotel';
export type Phase =
  | { k: 'roll' } | { k: 'manage' } | { k: 'debt' }
  /** Someone other than the player about to roll is building or dealing between turns. */
  | { k: 'between'; act: number }
  | { k: 'buy'; space: number }
  /** For a house or hotel, `space` is where the player who asked for it wants it. `who` is everyone still in: leaving takes a player off it, while `passed` only lasts until the next bid. */
  | { k: 'auction'; lot: Lot; space: number; bid: number; leader: number; act: number; passed: number[]; who: number[] }
  /** The bank is short of buildings: does anyone else want this one? */
  | { k: 'claim'; lot: Lot; space: number; by: number; act: number; ask: number[]; want: number[] }
  | { k: 'place'; lot: Lot; act: number }
  | { k: 'trade'; from: number; to: number; give: Side; get: Side }
  /** A mortgaged deed has changed hands: pay 10% now, or lift the mortgage. */
  | { k: 'transfer'; act: number; space: number }
  | { k: 'over'; winner: number };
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
/** How somebody threw the dice, in whole numbers: how hard (0 to 100), which way in degrees (0 is straight ahead, 90 is right), how much they were swirled and which way round (-100 to 100), and how long they were in the hand, in milliseconds. */
export interface Throw { speed: number; turn: number; spin: number; held: number }
export type Action =
  /** `luck` is a fresh secret number the table adds when a person rolls. With `how` it decides the dice, so every throw counts but none can be aimed. */
  | { t: 'roll'; how?: Throw; luck?: number }
  | { t: 'payFine' | 'usePass' | 'buy' | 'decline' | 'pass' | 'leave' | 'want' | 'skip' | 'accept' | 'reject' | 'keep' | 'lift' | 'endTurn' | 'giveUp' | 'call' | 'done' | 'surrender' }
  | { t: 'bid'; amount: number }
  | { t: 'build' | 'sell' | 'mortgage' | 'unmortgage' | 'place'; space: number }
  | { t: 'strip'; group: number }
  | { t: 'offer'; to: number; give: Side; get: Side };
export type Event =
  | { e: 'turn' | 'call' | 'between'; p: number }
  | { e: 'dice'; p: number; dice: [number, number]; double: boolean; how?: Throw }
  | { e: 'move'; p: number; from: number; to: number; how: 'walk' | 'back' | 'jail' }
  | { e: 'card'; p: number; deck: number; card: number }
  | { e: 'pay'; from: number; to: number; amount: number; why: Why; space?: number }
  | { e: 'owe'; p: number; amount: number; why: Why; space?: number }
  | { e: 'deed'; p: number; space: number; price: number; how: 'bought' | 'auction' }
  | { e: 'auction'; lot: Lot; space: number } | { e: 'bid'; p: number; amount: number } | { e: 'pass' | 'leave'; p: number } | { e: 'unsold'; lot: Lot; space: number }
  | { e: 'claim'; p: number; lot: Lot } | { e: 'want'; p: number; lot: Lot } | { e: 'won'; p: number; lot: Lot; price: number }
  | { e: 'build' | 'sell' | 'mortgage' | 'unmortgage'; p: number; space: number }
  | { e: 'strip'; p: number; group: number }
  | { e: 'offer' | 'traded' | 'refused'; from: number; to: number }
  | { e: 'free'; p: number; how: 'doubles' | 'fine' | 'card' } | { e: 'stay'; p: number }
  | { e: 'out'; p: number; to: number } | { e: 'quit'; p: number } | { e: 'over'; winner: number };
