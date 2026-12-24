// What every design must supply. The types make the build fail when anything is missing.
// A design folder holds words.ts (used by phones and the big screen), scene.ts (3D, big screen only) and style.css.
import type { Gait } from './three/walk.ts';
import type { Matrix4, Mesh, Object3D, Scene, BufferGeometry, Material, Vector3 } from 'three';
import type { ErrorCode } from '../table/protocol.ts';

/** Game wording. {curly} parts are filled in: p, q = players, n = money, space, a, b, thing. */
export type PhraseKey =
  // What just happened
  | 'e-turn' | 'e-call' | 'e-between' | 'e-dice' | 'e-double' | 'e-walk' | 'e-visit' | 'e-back' | 'e-jail' | 'e-go' | 'e-rent' | 'e-tax' | 'e-fine' | 'e-repairs' | 'e-interest'
  | 'e-gain' | 'e-cost' | 'e-gift' | 'e-owe' | 'e-bought' | 'e-auctioned' | 'e-auction' | 'e-lot-auction' | 'e-bid' | 'e-pass' | 'e-leave' | 'e-unsold' | 'e-lot-unsold' | 'e-claim' | 'e-want'
  | 'e-won' | 'e-build' | 'e-build-hotel' | 'e-sell' | 'e-strip' | 'e-mortgage' | 'e-unmortgage' | 'e-offer' | 'e-traded' | 'e-refused'
  | 'e-free-doubles' | 'e-free-fine' | 'e-free-card' | 'e-stay' | 'e-out' | 'e-out-bank' | 'e-quit' | 'b-quit' | 'h-quit' | 'e-over'
  // Things
  | 'house' | 'hotel' | 'pass-card' | 'bank' | 'mortgaged' | 'full-set' | 'others'
  // What an amount is for
  | 'w-go' | 'w-fine' | 'w-rent' | 'w-tax' | 'w-card' | 'w-repairs' | 'w-mortgage'
  // A deed
  | 'd-rent' | 'd-set' | 'd-houses' | 'd-hotel' | 'd-station' | 'd-utility' | 'd-utility-n' | 'd-build' | 'd-mortgage' | 'd-price' | 'd-owner' | 'd-unowned'
  // A player's choices: titles, hints and buttons
  | 't-roll' | 't-again' | 't-jail' | 'h-jail' | 't-manage' | 't-manage-jail' | 't-buy' | 'h-short' | 't-auction' | 't-lot-auction' | 'h-bid' | 'h-no-bid' | 'h-pass' | 'b-pass' | 'b-leave' | 'q-title' | 'q-leads' | 'q-now' | 'q-in' | 'q-passed' | 'q-short' | 'q-out' | 't-claim' | 'h-claim' | 't-place'
  | 't-transfer' | 'h-transfer' | 't-debt' | 'h-debt' | 't-between' | 'h-between' | 't-out' | 'h-out' | 't-win' | 't-lose' | 'h-build' | 'h-no-deeds' | 'h-stock'
  | 'h-throw' | 'h-throw-stick' | 'b-roll' | 'b-try' | 'b-fine' | 'b-pass-card' | 'b-buy' | 'b-decline' | 'b-build' | 'b-hotel' | 'b-sell' | 'b-strip' | 'b-mortgage' | 'b-unmortgage' | 'b-want' | 'b-skip'
  | 'b-keep' | 'b-lift' | 'b-end' | 'b-call' | 'b-done' | 'b-give-up'
  | 's-jail' | 's-out';
export interface TokenLook { /** Who this piece is, what they have done, and the noise they make when tapped. */ alias?: string; past?: string; cry?: Note[]; name: string; color: string; /** Dark or light, whichever reads on `color`. */ ink: string; /** The inside of an <svg viewBox="0 0 24 24">. */ icon: string }
export type SoundName = 'dice' | 'step' | 'gain' | 'pay' | 'card' | 'build' | 'turn' | 'jail' | 'bid' | 'win';
/** Things that touch, on the solid table: dice in the hand, dice on the felt, a banknote or deed landing, a card or deed picked up, and the camera at the line-up. A design may leave them out. */
export type TouchName = 'shake' | 'hit' | 'note' | 'lift' | 'snap';
/** When a computer player has something to say: it got rent, it paid a lot, it bought, it built, it went to jail. */
export type RemarkKey = 'gloat' | 'ouch' | 'buy' | 'build' | 'jail';
/** [pitch in Hz, start in seconds, length in seconds, shape, loudness from 0 to 1] */
export type Note = [number, number, number, OscillatorType?, number?];

export interface Words {
  id: string; title: string; tagline: string;
  money(n: number): string;
  /** In board order. */
  spaces: string[]; groups: { name: string; color: string }[]; kinds: { station: string; utility: string; stationColor: string; utilityColor: string };
  decks: { name: string; color: string }[]; cards: string[][]; tokens: TokenLook[];
  phrases: Record<PhraseKey, string>; errors: Record<ErrorCode, string>; sounds: Record<SoundName, Note[]> & Partial<Record<TouchName, Note[]>>;
  /** What computer players say now and then. Leave it out for a quiet table. */
  remarks?: Record<RemarkKey, string[]>;
  /** For a look whose board can be thrown over by an angry player: the button, how many are left, and what is said about {p}. */ flip?: { button: string; left: string; said: string[] };
}

/** Recordings, in a design's sounds.ts. All of it is optional: a sound without a recording plays the notes in `Words`. */
export interface Sounds {
  /** One of `files` is picked each time, or all of them follow each other when `together`. `loud` is 1 unless it says otherwise. */
  effects?: Partial<Record<SoundName | TouchName, { files: string[]; loud?: number; together?: boolean }>>;
  /** Played quietly for as long as the table is open. All of them play in turn until somebody chooses one. */
  music?: Song[];
  talk?: Talk;
}
/** `by` and `from` are shown as a credit, with the licence, which some of them require. */
export interface Song { name: string; file: string; about: string; by: string; from: string; licence: 'CC0' | 'CC BY 3.0' | 'CC BY 4.0' }
/** What commentators speak about. `third` is rent on the same street for the third time, `back` is rent on a street somebody traded away, and `quiet` is for when nothing has been said for a while. */
export const MOMENTS = ['start', 'jail', 'free', 'stay', 'set', 'rent', 'third', 'back', 'hotel', 'house', 'buy', 'auction', 'bargain', 'trade', 'refused', 'mortgage', 'tax', 'debt', 'broke', 'rich', 'quiet', 'out', 'over'] as const;
export type Moment = (typeof MOMENTS)[number];
/** `who` is a place in `names`. `folder` is the design whose talk folder has the recording, when it is not this one. */
export interface Line { who: number; text: string; folder?: string }
/** Commentators. Each entry is a short exchange: one line, or a few that answer each other. The recordings are in the design's talk folder. */
export interface Talk { names: string[]; any: Partial<Record<Moment, Line[][]>>; /** For one piece, in the order of `tokens`. */ own?: (Partial<Record<Moment, Line[][]>> & { /** Tells the players which one is meant. */ call?: Line })[]; nudge?: Nudges; /** Strong language, said instead of `any` and `own` where somebody turned it on. */ adults?: { any: Partial<Record<Moment, Line[][]>>; nudge: Nudges } }
/** Reminders for a player who has not rolled or has not ended their turn. `roll` and `end` go from friendly to impatient, and `late` goes on from there for both. */
export interface Nudges { roll: Line[][][]; end: Line[][][]; late: Line[][][] }
/** The name of a line's recording. It comes from the words, so a changed line can never play an old recording. */
export function clip(l: Line) { let h = 2166136261; for (const c of `${l.who}${l.text}`) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); return `${(h >>> 0).toString(36)}.mp3`; }

/** An area on the board. `turn` is which way someone standing there faces, in radians. */
export interface Place { x: number; y: number; z: number; w: number; d: number; turn: number }
export interface Shot { from: [number, number, number]; at: [number, number, number] }
export interface Model { geometry: BufferGeometry; material: Material }
export interface Look {
  /** Puts the board, its surroundings and its lights in the scene. */
  build(scene: Scene, sharp: boolean): Promise<void> | void;
  /** Where pieces stand on a space, and where players in jail stand. */
  stand(space: number, jail: boolean): Place;
  /** The whole space, for highlights and for pressing on it. */
  area(space: number): Place;
  token(i: number): Object3D;
  /** Where building number k (0-3) of a space goes. A hotel goes at `hotel`. */
  site(space: number, k: number | 'hotel'): Place;
  house: Model; hotel: Model;
  /** Shows who owns a space, tinted in their colour. */
  marker: Model; markerAt(space: number): Place;
  dice: {
    make(): Object3D; size: number;
    /** Which way each face points on the model, from 1 to 6. */
    faces: Vector3[];
    tray: Place; gravity: number; bounce: number;
  };
  /** One step of a journey. `t` goes from 0 to 1. */
  step(token: Object3D, from: Vector3, to: Vector3, t: number, lift: number): void;
  stepMs: number;
  /** The corners the resting camera must keep in view, and its direction. */
  corners: [number, number, number][]; angle: [number, number, number];
  /** How far the camera sits from a piece it follows. */
  follow: number;
}
export type MakeLook = (words: Words) => Look | Promise<Look>;
/** What scene.ts exports. A design with `solid` can also be shown as a solid table. */
export interface SceneModule { default: MakeLook; solid?: (words: Words) => Promise<SolidLook>; /** Without it, choosing a piece shows flat pictures and there is no line-up. */ cast?: (words: Words) => Promise<CastLook>; }

export type { Gait, Going } from './three/walk.ts';
/** A board in pieces. Everything on it is in its place unless it is moved with `put`, which is what a part does on top of standing there. */
export interface Apart {
  /** Turns over in one piece, about the middle of the table. */ board: Object3D; /** Loose things of the look's own that stand on it. */ riders: Object3D[];
  /** The parts of the middle: where each stands, how far it reaches and how high it is. */ parts: { at: [number, number, number]; r: number; h: number }[];
  put(part: number, m: Matrix4): void;
  /** Takes the middle apart, or makes one thing of it again. */ open(on: boolean): void;
  /** Everything alive in the middle: 0 is not there, 1 as always. */ life(k: number): void;
}
export interface Rise { material: Material; ms: number; parts: { geometry: BufferGeometry; from: [number, number, number]; at: number; land: number }[] }
export interface Box { x: number; y: number; z: number; w: number; h: number; d: number }
/** What the solid table needs on top of the flat one. */
/** The pieces up close, for choosing one and for the line-up of everyone who has joined. */
export interface CastLook {
  /** A piece about one unit high that stands at 0 and looks along x. */ piece(i: number): Object3D;
  /** What it does when somebody taps it. It is at rest at 0 and at 1. */ trick(piece: Object3D, i: number, t: number): void;
  /** Little clouds it gives off meanwhile, and from where. */ puffs: ({ color: string; at: [number, number, number] } | null)[];
  /** What they stand against. */ wall(): Object3D;
  /** What each one holds up. */ board(n: number, name: string, alias: string, color: string): Mesh;
}
export interface SolidLook extends Look {
  /** What the everyday view must show, usually only the board, so that it can be read. `corners` is the whole table, for when things go from one place to another. */ frame?: [number, number, number][];
  /** A middle that is never still: called about 30 times a second with the time that has passed, while animations are on. */ alive?(seconds: number): void;
  /** How a piece moves along in its own way. Without it, pieces glide. */ gait?(token: number): Gait;
  /** For a board that can put itself together and be thrown over. */ apart?: Apart;
  /** How a building goes up: its parts in one material, each with where it comes from and when it starts and lands (0 to 1). Without it, buildings drop from above. */ rise?(hotel: boolean): Rise | null;
  /** Where a player's money and deeds lie, or the bank's (-1), for a table of `n`. `w` is how much room there is. */
  seat(i: number, n: number): Place;
  plaque(name: string, color: string, ink: string, back: boolean): Mesh;
  /** How far a name stands from the middle of its place. At the back it goes behind the money, or the board would hide it. */
  standAt(z: number): number;
  note: { geometry: BufferGeometry; w: number; thick: number; material(value: number): Material };
  deed(space: number): Mesh;
  card(deck: number): Mesh; deck(deck: number): Place;
  felt: Box; solids: Box[];
}
