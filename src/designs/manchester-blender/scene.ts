// Manchester with models made in Blender. They are fetched only by screens that show this look; the flat view is the first Manchester's.
import type { Words } from '../../client/contract.ts';

export { default } from '../manchester/scene.ts';
export const solid = async (words: Words) => (await import('./solid.ts')).solid(words);
export const cast = async (words: Words) => (await import('./cast.ts')).cast(words);
