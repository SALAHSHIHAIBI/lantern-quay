// The commentators in Manchester. They say what they say to anybody in Classic, from Classic's recordings.
import type { Talk } from '../../client/contract.ts';
import classic from '../classic/talk.ts';

/** What they say about a Car or a Teapot does not fit here, and neither do the hotels, because here they are mills. */
const { hotel: _, ...any } = classic.any, talk: Talk = { names: classic.names, folder: 'classic', any };
export default talk;
