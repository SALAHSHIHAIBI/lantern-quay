// The characters up close, in the Blender look. The wall and the boards they hold are the first Manchester's.
import type { CastLook, Words } from '../../client/contract.ts';
import { cast as first } from '../manchester/cast.ts';
import { Puppet, load } from './models.ts';
import { MOVES } from './moves.ts';

export async function cast(words: Words): Promise<CastLook> {
  const [look, ...made] = await Promise.all([first(words), ...MOVES.map(m => load(m.model))] as const);
  return {
    ...look,
    piece(i) { const p = new Puppet(made[i]); p.o.userData.puppet = p; MOVES[i].move(p, 0); return p.o; },
    trick(o, i, t) { const p = o.userData.puppet as Puppet; p.still(); if (t > 0 && t < 1) MOVES[i].trick(p, t); else MOVES[i].move(p, 0); },
  };
}
