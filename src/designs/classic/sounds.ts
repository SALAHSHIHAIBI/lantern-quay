// What Classic sounds like. Where each file comes from, and its licence, is in audio/SOURCES.md.
import type { Sounds } from '../../client/contract.ts';
import card from './audio/card.mp3';
import cheer from './audio/cheer.mp3';
import clang from './audio/clang.mp3';
import coins from './audio/coins.mp3';
import door from './audio/door.mp3';
import hammer from './audio/hammer.mp3';
import heist from './audio/heist.mp3';
import house from './audio/house.mp3';
import notes from './audio/notes.mp3';
import register from './audio/register.mp3';
import shake1 from './audio/shake1.mp3';
import shake2 from './audio/shake2.mp3';
import shake3 from './audio/shake3.mp3';
import step1 from './audio/step1.mp3';
import step2 from './audio/step2.mp3';
import step3 from './audio/step3.mp3';
import step4 from './audio/step4.mp3';
import talk from './talk.ts';
import toss from './audio/throw.mp3';
import softer from './audio/throw2.mp3';

const sounds: Sounds = {
  talk,
  music: [{ name: 'Heist', file: heist }],
  effects: {
    shake: { files: [shake1, shake2, shake3] },
    dice: { files: [toss, softer] }, step: { files: [step1, step2, step3, step4] }, card: { files: [card] }, build: { files: [house] }, jail: { files: [door, clang], together: true },
    pay: { files: [notes] }, gain: { files: [coins, register] }, bid: { files: [hammer], loud: 0.8 }, win: { files: [cheer] }, note: { files: [notes], loud: 0.6 }, lift: { files: [card], loud: 0.5 },
  },
};
export default sounds;
