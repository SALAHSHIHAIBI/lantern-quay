// The same Manchester, with models made in Blender: only what you see is different.
import type { Words } from '../../client/contract.ts';
import manchester from '../manchester/words.ts';

const words: Words = { ...manchester, id: 'manchester-blender' };
export default words;
