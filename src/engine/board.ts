// The board, prices, rents and cards. Data only. Names and card wording are our own; the numbers are the classic ones.
export type Space =
  | { kind: 'go' | 'jail' | 'parking' | 'gotojail'; name: string }
  | { kind: 'card'; name: string; deck: number }
  | { kind: 'tax'; name: string; amount: number }
  | { kind: 'street'; name: string; group: number; price: number; rent: number[] }
  | { kind: 'station' | 'utility'; name: string; price: number };

/** `house` is the price of each house, and of the hotel on top of four houses. */
export const GROUPS = [
  { name: 'Brown', color: '#8a5434', house: 50 },
  { name: 'Light blue', color: '#8fd0ec', house: 50 },
  { name: 'Pink', color: '#d63f94', house: 100 },
  { name: 'Orange', color: '#ee8a1d', house: 100 },
  { name: 'Red', color: '#d9302c', house: 150 },
  { name: 'Yellow', color: '#f5d71e', house: 150 },
  { name: 'Green', color: '#1f9a4d', house: 200 },
  { name: 'Dark blue', color: '#1d4fa3', house: 200 },
];
export const DECKS = ['Chance', 'Town Fund'];
const CHANCE = 0, FUND = 1;

const street = (name: string, group: number, price: number, ...rent: number[]): Space => ({ kind: 'street', name, group, price, rent });
const station = (name: string): Space => ({ kind: 'station', name, price: 200 });
const card = (deck: number): Space => ({ kind: 'card', name: DECKS[deck], deck });

/** Rents run: empty, 1 house, 2, 3, 4, hotel. */
export const BOARD: Space[] = [
  { kind: 'go', name: 'Go' },
  street('Tanner Row', 0, 60, 2, 10, 30, 90, 160, 250),
  card(FUND),
  street('Cinder Lane', 0, 60, 4, 20, 60, 180, 320, 450),
  { kind: 'tax', name: 'Income Tax', amount: 200 },
  station('South Station'),
  street('Mill Street', 1, 100, 6, 30, 90, 270, 400, 550),
  card(CHANCE),
  street('Canal Street', 1, 100, 6, 30, 90, 270, 400, 550),
  street('Chapel Road', 1, 120, 8, 40, 100, 300, 450, 600),
  { kind: 'jail', name: 'Jail' },
  street('Orchard Way', 2, 140, 10, 50, 150, 450, 625, 750),
  { kind: 'utility', name: 'Electric Company', price: 150 },
  street('College Road', 2, 140, 10, 50, 150, 450, 625, 750),
  street('Abbey Avenue', 2, 160, 12, 60, 180, 500, 700, 900),
  station('West Station'),
  street('Market Street', 3, 180, 14, 70, 200, 550, 750, 950),
  card(FUND),
  street('Foundry Road', 3, 180, 14, 70, 200, 550, 750, 950),
  street('Cooper Street', 3, 200, 16, 80, 220, 600, 800, 1000),
  { kind: 'parking', name: 'Free Parking' },
  street('Theatre Row', 4, 220, 18, 90, 250, 700, 875, 1050),
  card(CHANCE),
  street('Museum Street', 4, 220, 18, 90, 250, 700, 875, 1050),
  street('Guildhall Square', 4, 240, 20, 100, 300, 750, 925, 1100),
  station('North Station'),
  street('Garden Place', 5, 260, 22, 110, 330, 800, 975, 1150),
  street('Fountain Court', 5, 260, 22, 110, 330, 800, 975, 1150),
  { kind: 'utility', name: 'Water Works', price: 150 },
  street('Crescent Hill', 5, 280, 24, 120, 360, 850, 1025, 1200),
  { kind: 'gotojail', name: 'Go to Jail' },
  street('Minster Close', 6, 300, 26, 130, 390, 900, 1100, 1275),
  street('Palace Road', 6, 300, 26, 130, 390, 900, 1100, 1275),
  card(FUND),
  street('Embassy Row', 6, 320, 28, 150, 450, 1000, 1200, 1400),
  station('East Station'),
  card(CHANCE),
  street('Royal Terrace', 7, 350, 35, 175, 500, 1100, 1300, 1500),
  { kind: 'tax', name: 'Super Tax', amount: 100 },
  street('Crown Gate', 7, 400, 50, 200, 600, 1400, 1700, 2000),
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
const at = (name: string) => BOARD.findIndex(s => s.name === name);
export const CARDS: { text: string; fx: CardFx }[][] = [
  [
    { text: 'Only the best address will do. Go to Crown Gate.', fx: { k: 'goto', to: at('Crown Gate') } },
    { text: 'Back to where it all began. Go to Go and collect £200.', fx: { k: 'goto', to: 0 } },
    { text: 'You are wanted at the town hall. Go to Guildhall Square. Collect £200 if you pass Go.', fx: { k: 'goto', to: at('Guildhall Square') } },
    { text: 'The apples are ripe. Go to Orchard Way. Collect £200 if you pass Go.', fx: { k: 'goto', to: at('Orchard Way') } },
    { text: 'Run for the train! Go to the next station. If it is owned, pay double the rent.', fx: { k: 'station' } },
    { text: 'Your connection is leaving. Go to the next station. If it is owned, pay double the rent.', fx: { k: 'station' } },
    { text: 'Your meter needs reading. Go to the next utility. If it is owned, throw the dice and pay ten times the total.', fx: { k: 'utility' } },
    { text: 'Your savings did well this year. Collect £50.', fx: { k: 'gain', n: 50 } },
    { text: 'A friend in high places. Keep this card to get out of jail free.', fx: { k: 'pass' } },
    { text: 'You left the oven on. Go back 3 spaces.', fx: { k: 'back', n: 3 } },
    { text: 'Caught red-handed. Go straight to jail. Do not pass Go or collect £200.', fx: { k: 'jail' } },
    { text: 'The roofs are leaking. Pay £25 for each house and £100 for each hotel.', fx: { k: 'repairs', house: 25, hotel: 100 } },
    { text: 'Flashed by a speed camera. Pay £15.', fx: { k: 'pay', n: 15 } },
    { text: 'A day trip to the seaside. Go to South Station. Collect £200 if you pass Go.', fx: { k: 'goto', to: at('South Station') } },
    { text: 'You are the new head of the residents\' committee, and lunch is on you. Pay each player £50.', fx: { k: 'toEach', n: 50 } },
    { text: 'The developer finally pays you back. Collect £150.', fx: { k: 'gain', n: 150 } },
  ],
  [
    { text: 'A lift home from a neighbour. Go to Go and collect £200.', fx: { k: 'goto', to: 0 } },
    { text: 'The cash machine is feeling generous. Collect £200.', fx: { k: 'gain', n: 200 } },
    { text: 'New glasses. Pay £50.', fx: { k: 'pay', n: 50 } },
    { text: 'You sell your old record collection. Collect £50.', fx: { k: 'gain', n: 50 } },
    { text: 'The judge was your old teacher. Keep this card to get out of jail free.', fx: { k: 'pass' } },
    { text: 'Too many parking tickets. Go straight to jail. Do not pass Go or collect £200.', fx: { k: 'jail' } },
    { text: 'The street party made a profit. Collect £100.', fx: { k: 'gain', n: 100 } },
    { text: 'The tax office owes you, for once. Collect £20.', fx: { k: 'gain', n: 20 } },
    { text: 'Another year older. Every player gives you £10.', fx: { k: 'fromEach', n: 10 } },
    { text: 'An old policy pays out. Collect £100.', fx: { k: 'gain', n: 100 } },
    { text: 'A long stay and a short bill. Pay £100.', fx: { k: 'pay', n: 100 } },
    { text: 'New uniforms for the children. Pay £50.', fx: { k: 'pay', n: 50 } },
    { text: 'You gave some good advice. Collect £25.', fx: { k: 'gain', n: 25 } },
    { text: 'The council is mending the pavements. Pay £40 for each house and £115 for each hotel.', fx: { k: 'repairs', house: 40, hotel: 115 } },
    { text: 'Third place in the vegetable show. Collect £10.', fx: { k: 'gain', n: 10 } },
    { text: 'A great-aunt remembered you. Collect £100.', fx: { k: 'gain', n: 100 } },
  ],
];
export const PASS_CARD = CARDS.map(d => d.findIndex(c => c.fx.k === 'pass'));
