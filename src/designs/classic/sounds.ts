// What Classic sounds like. Where each file comes from, and its licence, is in audio/SOURCES.md.
import type { Sounds } from '../../client/contract.ts';
import card from './audio/card.mp3';
import cheer from './audio/cheer.mp3';
import clang from './audio/clang.mp3';
import coins from './audio/coins.mp3';
import countdown from './audio/countdown.mp3';
import door from './audio/door.mp3';
import eye from './audio/eye.mp3';
import hammer from './audio/hammer.mp3';
import heist from './audio/heist.mp3';
import house from './audio/house.mp3';
import lofi from './audio/lofi.mp3';
import notes from './audio/notes.mp3';
import oliver from './audio/oliver.mp3';
import planta from './audio/planta.mp3';
import register from './audio/register.mp3';
import shake1 from './audio/shake1.mp3';
import shake2 from './audio/shake2.mp3';
import shake3 from './audio/shake3.mp3';
import souci from './audio/souci.mp3';
import step1 from './audio/step1.mp3';
import step2 from './audio/step2.mp3';
import step3 from './audio/step3.mp3';
import step4 from './audio/step4.mp3';
import strange from './audio/strange.mp3';
import talk from './talk.ts';
import toss from './audio/throw.mp3';
import softer from './audio/throw2.mp3';

const FMA = 'https://freemusicarchive.org/music/';
const sounds: Sounds = {
  talk,
  music: [
    { name: 'Lo-fi', file: lofi, about: 'Slow and easy', by: 'Kevin MacLeod, “Study and Relax”', from: 'https://freepd.com', licence: 'CC0' },
    { name: 'Heist', file: heist, about: 'Crime jazz', by: 'Bryan Teoh, “Patron Saint of Heists”', from: 'https://freepd.com', licence: 'CC0' },
    { name: 'Sans Souci', file: souci, about: 'Live gypsy-jazz guitar', by: 'Reynold Philipsek', from: `${FMA}Reynold_Philipsek/Reynold_Philipsek_Live_at_Barbes_on_Rob_Weisbergs_Show_5172008/Sans_Souci`, licence: 'CC BY-NC 4.0' },
    { name: 'Planta Baja', file: planta, about: 'Small tango band', by: 'Tres Tristes Tangos', from: `${FMA}Tres_Tristes_Tangos/single/Planta_Baja/`, licence: 'CC BY-NC 4.0' },
    { name: 'Blues for Oliver', file: oliver, about: 'Jazz blues', by: 'Benny Golbin', from: `${FMA}Benny_Golbin/single/Blues_for_Oliver/`, licence: 'CC BY-NC 4.0' },
    { name: 'Strange Italian Song', file: strange, about: 'Retro party band', by: 'Juanitos', from: `${FMA}Juanitos/Exotica/juanitos_-_10_-_strange_italian_song`, licence: 'CC BY 2.0 FR' },
    { name: 'Private Eye', file: eye, about: 'Detective funk', by: 'Kevin MacLeod', from: `${FMA}Kevin_MacLeod/Funk_Sampler/Private_Eye`, licence: 'CC BY 3.0' },
    { name: 'Reverse Countdown', file: countdown, about: 'Spy groove', by: 'Cosmic Analog Ensemble', from: 'https://hisstology.bandcamp.com/album/deltas-of-matacumbo-2', licence: 'CC BY 4.0' },
  ],
  effects: {
    shake: { files: [shake1, shake2, shake3] },
    dice: { files: [toss, softer] }, step: { files: [step1, step2, step3, step4] }, card: { files: [card] }, build: { files: [house] }, jail: { files: [door, clang], together: true },
    pay: { files: [notes] }, gain: { files: [coins, register] }, bid: { files: [hammer], loud: 0.8 }, win: { files: [cheer] }, note: { files: [notes], loud: 0.6 }, lift: { files: [card], loud: 0.5 },
  },
};
export default sounds;
