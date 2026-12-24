// The characters up close, in the Blender look. Those without a model yet are the first Manchester's.
import type { CastLook, Words } from '../../client/contract.ts';
import { cast as first } from '../manchester/cast.ts';
import { goose, honk } from './goose.ts';
import { Puppet, load } from './models.ts';

const GOOSE = 5;
export async function cast(words: Words): Promise<CastLook> {
  const [look, bird] = await Promise.all([first(words), load('goose')]);
  return {
    ...look,
    piece(i) { if (i !== GOOSE) return look.piece(i); const p = new Puppet(bird); p.o.userData.puppet = p; goose(p, 0); return p.o; },
    trick(o, i, t) { const p = o.userData.puppet as Puppet | undefined; if (!p) look.trick(o, i, t); else if (t > 0 && t < 1) honk(p, t); else goose(p, 0); },
  };
}
