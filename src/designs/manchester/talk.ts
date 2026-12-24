// What the two commentators say in Manchester. F is Mr Finch and D is Don Ricco.
// What they say to anybody comes from Classic, with Classic's recordings. The lines about these pieces and about mills are Manchester's own, and are recorded in talk/.
import type { Line, Talk } from '../../client/contract.ts';
import classic from '../classic/talk.ts';

const F = (text: string) => ({ who: 0, text }), D = (text: string) => ({ who: 1, text });
/** The same lines, played from Classic's folder. */
const borrow = <T>(x: T): T => (Array.isArray(x) ? x.map(borrow) : x && typeof x === 'object' ? { ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, borrow(v)])), ...('text' in x && { folder: 'classic' }) } : x) as T;
/** What they say about a Car or a Teapot does not fit here, and neither do the hotels, because here they are mills. */
const fits = (list?: Line[][]) => list?.filter(x => !x.some(l => /houses|Sheets/.test(l.text)));
const { own: _, any, adults, ...rest } = classic;
const talk: Talk = {
  ...borrow(rest),
  any: {
    ...borrow(any),
    hotel: [
      [F('The mill is open. Once, it made cotton. Now, it makes everybody else nervous.')],
      [D('A mill! Big chimney, small windows, terrible prices. I love it.')],
    ],
  },
  adults: borrow({ ...adults!, any: { ...adults!.any, rent: fits(adults!.any.rent), hotel: fits(adults!.any.hotel) } }),
  own: [
    { // Bee
      call: D('I am talking to the Bee.'),
      rent: [[F('The Bee has given up its honey. All of it. Forty workers would like a word.')]],
      jail: [[D('They lock up the Bee. Good luck with the bars. She goes between them.')]],
    },
    { // Tram
      call: D('I am talking to the Tram.'),
      rent: [[F('The Tram has been charged the full fare. For once, it knows how everybody else feels.')]],
      jail: [[D('The Tram is in jail. Now it is late, and it has a very good excuse.')]],
    },
    { // Bucket hat
      call: D('I am talking to the Bucket hat.'),
      jail: [[F('The Bucket hat has gone inside. It says it was only holding this for a mate.')]],
      out: [[D('The Bucket hat is finished. He owes me a tenner. He owes everybody a tenner.')]],
    },
    { // Brew
      call: D('I am talking to the Brew.'),
      rent: [[F('The Brew has been drained, down to the last soggy biscuit.')]],
      over: [[D('The Brew wins! Somebody put the kettle on. Not you. The winner does not make the tea.')]],
    },
    { // Chip barm
      call: D('I am talking to the Chip barm.'),
      rent: [[F('The Chip barm has been relieved of its filling. What remains is, essentially, bread.')]],
      set: [[D('The Chip barm owns the whole street. I call it a sandwich. Now I have to move house.')]],
    },
    { // Goose
      call: D('I am talking to the Goose.'),
      set: [[F('The Goose has claimed the entire towpath. Nobody is brave enough to discuss it.')]],
      jail: [[D('Who arrested the Goose? This is a brave man. Send him my doctor.')]],
    },
    { // Trolley
      call: D('I am talking to the Trolley.'),
      rent: [[F('The Trolley has lost a great deal more than its pound.')]],
      out: [[F('The Trolley returns to the canal, where it was always happiest.')]],
    },
    { // Record
      call: D('I am talking to the Record.'),
      rent: [[F('The Record has been scratched, quite deeply, in the wallet.')]],
      over: [[D('The Record wins! In thirty years, everybody will say they were here.')]],
    },
  ],
};
export default talk;
