// The same Manchester, with models made in Blender: only what you see is different.
import type { Words } from '../../client/contract.ts';
import manchester from '../manchester/words.ts';

const words: Words = {
  ...manchester, id: 'manchester-blender',
  flip: { button: 'Flip the board', left: '{n} left', said: ['{p} has flipped the board. Nobody look at them', '{p} has had enough and tipped Manchester over', 'That is {p} told, and the whole city paid for it', '{p} would like it known that they are fine'] },
};
export default words;
