// The recordings are Manchester's own files.
import type { Talk } from '../../client/contract.ts';
import first from '../manchester/sounds.ts';

const from = (x: unknown): unknown => (Array.isArray(x) ? x.map(from) : x && typeof x === 'object' ? ('text' in x ? { folder: 'manchester', ...x } : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, from(v)]))) : x);
export default { ...first, talk: from(first.talk) as Talk };
