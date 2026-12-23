// The board, prices and cards. Data only: change numbers here, then run `npm run simulate`.
export type Space =
  | { kind: 'gate' | 'card' | 'fog' | 'fair' | 'lost'; name: string }
  | { kind: 'dues'; name: string; amount: number }
  | { kind: 'pier'; name: string; district: number; price: number }
  | { kind: 'ferry' | 'works'; name: string; price: number };

export const DISTRICTS = [
  { name: 'Netmenders', color: '#8a5a3c', lantern: 50 },
  { name: 'Saltworks', color: '#5aa9c9', lantern: 60 },
  { name: 'Spice Wharf', color: '#e08a1e', lantern: 90 },
  { name: 'Glassblowers', color: '#c8385a', lantern: 110 },
  { name: 'Silk Landing', color: '#7a4bb0', lantern: 140 },
  { name: 'Clockmakers', color: '#2f8f5b', lantern: 160 },
  { name: 'High Lookout', color: '#26365e', lantern: 200 },
];

const pier = (name: string, district: number, price: number): Space => ({ kind: 'pier', name, district, price });
const card: Space = { kind: 'card', name: 'Tide Bottle' };

export const BOARD: Space[] = [
  { kind: 'gate', name: 'Harbour Gate' },
  pier('Cork Lane', 0, 70), pier('Twine Steps', 0, 70), card, pier('Bobbin Yard', 0, 85),
  pier('Brine Row', 1, 105), { kind: 'ferry', name: 'Gull Ferry', price: 180 },
  pier('Pan Street', 1, 105), pier('Crystal Slip', 1, 125),
  { kind: 'dues', name: 'Harbour Dues', amount: 110 },
  pier('Clove Court', 2, 150), { kind: 'fog', name: 'Fog Bank' },
  pier('Saffron Walk', 2, 150), pier('Pepper Stair', 2, 160), { kind: 'works', name: 'Ice House', price: 140 },
  pier('Anise Arch', 2, 175), card, pier('Ember Alley', 3, 200), { kind: 'ferry', name: 'Heron Ferry', price: 180 },
  pier('Prism Place', 3, 200), pier('Bottle Bridge', 3, 220), { kind: 'fair', name: 'Night Fair' },
  pier('Loom Landing', 4, 250), card, pier('Indigo Quay', 4, 250), pier('Satin Square', 4, 270),
  { kind: 'works', name: 'Tide Mill', price: 140 }, { kind: 'ferry', name: 'Tern Ferry', price: 180 },
  { kind: 'lost', name: 'Lost Bearings' }, pier('Pendulum Pier', 5, 300), pier('Mainspring', 5, 300), card,
  pier('Chime Tower', 5, 325), pier('Compass Rise', 6, 370),
  { kind: 'dues', name: 'Lamp-Oil Levy', amount: 90 }, pier('Starboard Hall', 6, 420),
];
export const N = BOARD.length;
export const FOG = BOARD.findIndex(s => s.kind === 'fog');
export const FAIR = BOARD.findIndex(s => s.kind === 'fair');

export const WAGE = 180;
export const PILOT_FEE = 60;
export const LANTERNS = 24;
export const BEACONS = 7;
export const BEACON_LEVEL = 4; // 1-3 are lanterns, 4 is a beacon
export const FERRY_TOLL = [0, 30, 75, 160];
export const WORKS_MULT = [0, 5, 12];
/** Pier toll as a share of the price, by level 0-4. */
const TOLL_SHARE = [0.09, 0.45, 1.25, 2.5, 3.6];
export const pierToll = (price: number, level: number) => Math.round((price * TOLL_SHARE[level]) / 2) * 2;
export const districtSpaces = (d: number) =>
  BOARD.flatMap((s, i) => (s.kind === 'pier' && s.district === d ? [i] : []));
export const priceOf = (i: number) => { const s = BOARD[i]; return s && 'price' in s ? s.price : 0; };

export type CardFx =
  | { k: 'gain' | 'pay' | 'fromEach' | 'toEach' | 'back' | 'poorest'; n: number }
  | { k: 'goto'; to: number }
  | { k: 'ferry' | 'fog' | 'flare' }
  | { k: 'upkeep'; lantern: number; beacon: number };
const at = (name: string) => BOARD.findIndex(s => s.name === name);
export const CARDS: { text: string; fx: CardFx }[] = [
  { text: 'A fair wind carries you home. Sail to Harbour Gate.', fx: { k: 'goto', to: 0 } },
  { text: 'You promised to judge the pie contest. Sail to the Night Fair.', fx: { k: 'goto', to: FAIR } },
  { text: 'An invitation, sealed in blue wax. Sail to Starboard Hall.', fx: { k: 'goto', to: at('Starboard Hall') } },
  { text: 'Someone is paying double for saffron. Sail to Saffron Walk.', fx: { k: 'goto', to: at('Saffron Walk') } },
  { text: 'You catch the last boat. Sail on to the next ferry.', fx: { k: 'ferry' } },
  { text: 'The anchor was never down. Drift back 4 spaces.', fx: { k: 'back', n: 4 } },
  { text: 'The compass spins and will not stop. You are fogbound.', fx: { k: 'fog' } },
  { text: 'A dry signal flare! Keep it to leave the fog for free.', fx: { k: 'flare' } },
  { text: 'A second-hand flare, slightly damp. Keep it to leave the fog for free.', fx: { k: 'flare' } },
  { text: 'An octopus pays its bar tab at last. Collect 70.', fx: { k: 'gain', n: 70 } },
  { text: 'A crate washes up with your name on it. Collect 130.', fx: { k: 'gain', n: 130 } },
  { text: 'A seagull took your ledger. Pay 60 for a new one.', fx: { k: 'pay', n: 60 } },
  { text: 'Moths have found the lamps. Pay 20 for each lantern and 70 for each beacon.', fx: { k: 'upkeep', lantern: 20, beacon: 70 } },
  { text: 'You practise the accordion at midnight. Every captain pays you 25 to stop.', fx: { k: 'fromEach', n: 25 } },
  { text: 'Your parrot has been telling secrets. Hush each captain with 20.', fx: { k: 'toEach', n: 20 } },
  { text: 'The guild helps whoever has least. The captain with the fewest coins collects 120.', fx: { k: 'poorest', n: 120 } },
];
