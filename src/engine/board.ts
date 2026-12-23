// The classic board as numbers: what each space is, what it costs and what it earns. Names, colours and card wording belong to the designs,
// which list them in the same order.
export type Space =
  | { kind: 'go' | 'jail' | 'parking' | 'gotojail' }
  | { kind: 'card'; deck: number }
  | { kind: 'tax'; amount: number }
  | { kind: 'street'; group: number; price: number; rent: number[] }
  | { kind: 'station' | 'utility'; price: number };

/** `house` is the price of each house, and of the hotel on top of four houses. */
export const GROUPS = [
  { house: 50 },
  { house: 50 },
  { house: 100 },
  { house: 100 },
  { house: 150 },
  { house: 150 },
  { house: 200 },
  { house: 200 },
];
const CHANCE = 0, FUND = 1;

const street = (group: number, price: number, ...rent: number[]): Space => ({ kind: 'street', group, price, rent });
const station: Space = { kind: 'station', price: 200 }, utility: Space = { kind: 'utility', price: 150 };
const card = (deck: number): Space => ({ kind: 'card', deck });

/** Rents run: empty, 1 house, 2, 3, 4, hotel. */
export const BOARD: Space[] = [
  { kind: 'go' },
  street(0, 60, 2, 10, 30, 90, 160, 250),
  card(FUND),
  street(0, 60, 4, 20, 60, 180, 320, 450),
  { kind: 'tax', amount: 200 },
  station,
  street(1, 100, 6, 30, 90, 270, 400, 550),
  card(CHANCE),
  street(1, 100, 6, 30, 90, 270, 400, 550),
  street(1, 120, 8, 40, 100, 300, 450, 600),
  { kind: 'jail' },
  street(2, 140, 10, 50, 150, 450, 625, 750),
  utility,
  street(2, 140, 10, 50, 150, 450, 625, 750),
  street(2, 160, 12, 60, 180, 500, 700, 900),
  station,
  street(3, 180, 14, 70, 200, 550, 750, 950),
  card(FUND),
  street(3, 180, 14, 70, 200, 550, 750, 950),
  street(3, 200, 16, 80, 220, 600, 800, 1000),
  { kind: 'parking' },
  street(4, 220, 18, 90, 250, 700, 875, 1050),
  card(CHANCE),
  street(4, 220, 18, 90, 250, 700, 875, 1050),
  street(4, 240, 20, 100, 300, 750, 925, 1100),
  station,
  street(5, 260, 22, 110, 330, 800, 975, 1150),
  street(5, 260, 22, 110, 330, 800, 975, 1150),
  utility,
  street(5, 280, 24, 120, 360, 850, 1025, 1200),
  { kind: 'gotojail' },
  street(6, 300, 26, 130, 390, 900, 1100, 1275),
  street(6, 300, 26, 130, 390, 900, 1100, 1275),
  card(FUND),
  street(6, 320, 28, 150, 450, 1000, 1200, 1400),
  station,
  card(CHANCE),
  street(7, 350, 35, 175, 500, 1100, 1300, 1500),
  { kind: 'tax', amount: 100 },
  street(7, 400, 50, 200, 600, 1400, 1700, 2000),
];
export const N = BOARD.length;
export const JAIL = BOARD.findIndex(s => s.kind === 'jail');

export const START_CASH = 1500;
export const GO_PAY = 200;
export const JAIL_FEE = 50;
export const HOUSES = 32;
export const HOTELS = 12;
export const HOTEL = 5; // levels 1-4 are houses, 5 is a hotel
export const STATION_RENT = [0, 25, 50, 100, 200];
export const UTILITY_MULT = [0, 4, 10];
export const MAX_PLAYERS = 8;

export const groupSpaces = (g: number) => BOARD.flatMap((s, i) => (s.kind === 'street' && s.group === g ? [i] : []));
export const priceOf = (i: number) => { const s = BOARD[i]; return s && 'price' in s ? s.price : 0; };
export const streetRent = (i: number, level: number) => { const s = BOARD[i]; return s?.kind === 'street' ? s.rent[level] : 0; };

export type CardFx =
  | { k: 'gain' | 'pay' | 'fromEach' | 'toEach' | 'back'; n: number }
  | { k: 'goto'; to: number }
  /** Nearest station pays double rent; nearest utility pays ten times a fresh throw. */
  | { k: 'station' | 'utility' | 'jail' | 'pass' }
  | { k: 'repairs'; house: number; hotel: number };
/** What each card does. The designs hold the wording, in this order. */
export const CARDS: CardFx[][] = [
  [
    { k: 'goto', to: 39 },
    { k: 'goto', to: 0 },
    { k: 'goto', to: 24 },
    { k: 'goto', to: 11 },
    { k: 'station' },
    { k: 'station' },
    { k: 'utility' },
    { k: 'gain', n: 50 },
    { k: 'pass' },
    { k: 'back', n: 3 },
    { k: 'jail' },
    { k: 'repairs', house: 25, hotel: 100 },
    { k: 'pay', n: 15 },
    { k: 'goto', to: 5 },
    { k: 'toEach', n: 50 },
    { k: 'gain', n: 150 },
  ],
  [
    { k: 'goto', to: 0 },
    { k: 'gain', n: 200 },
    { k: 'pay', n: 50 },
    { k: 'gain', n: 50 },
    { k: 'pass' },
    { k: 'jail' },
    { k: 'gain', n: 100 },
    { k: 'gain', n: 20 },
    { k: 'fromEach', n: 10 },
    { k: 'gain', n: 100 },
    { k: 'pay', n: 100 },
    { k: 'pay', n: 50 },
    { k: 'gain', n: 25 },
    { k: 'repairs', house: 40, hotel: 115 },
    { k: 'gain', n: 10 },
    { k: 'gain', n: 100 },
  ],
];
export const PASS_CARD = CARDS.map(d => d.findIndex(c => c.k === 'pass'));
