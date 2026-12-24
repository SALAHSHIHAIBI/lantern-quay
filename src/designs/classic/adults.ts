// What the two commentators say when somebody turned on Adults only in Settings: strong language, and nothing for children. Written by Grok, and picked by hand.
// F is Mr Finch and D is Don Ricco. The recordings are in talk/ with the others, and none is fetched while the switch is off.
import type { Talk } from '../../client/contract.ts';

const F = (text: string) => ({ who: 0, text }), D = (text: string) => ({ who: 1, text });
const adults: NonNullable<Talk['adults']> = {
  any: {
    start: [[D('Trousers optional from here on.')], [D('Friendships ending tonight. Guaranteed.')], [F('One of you will cry.')]],
    rent: [
      [D('You handled that rather well.'), F('You\'ve been taken from behind by rent.')],
      [F('You landed rather heavily there.'), D('You\'ve funded their next erection of houses.')],
      [F('That bill just undressed you.')],
      [F('Your deposit just went somewhere very tight.')],
      [F('Rent just took you for a ride.')],
      [F('They appreciate your loyalty.')],
      [F('You absolute fucking donkey, that was rent money!')],
    ],
    third: [[D('They should name a bench after you.')], [F('You keep coming back for more.')]],
    back: [[F('Paying to visit your own mistake.')], [F('Sold the cow and buying the milk.')]],
    buy: [
      [F('You bought a turd with pride.')],
      [D('Most action you\'ll get tonight.')],
      [F('You bought a damp little dump.')],
      [D('Bragging about a pile of shite.')],
      [F('Overpaid and underwhelmed. Classic you.')],
    ],
    auction: [[D('Look at you all, salivating.')], [D('Who\'s desperate enough for this?')]],
    bargain: [[F('You filthy little thief.')], [D('Nobody else wanted it for a reason.')]],
    trade: [
      [F('One of you just got done.')],
      [F('Wash your hands after that.')],
      [D('You\'ll regret it in the morning.')],
      [F('That handshake felt greasy.')],
      [D('You both think you won. Idiots.')],
    ],
    refused: [[F('Try begging next time.')], [D('Nobody wants what you\'re selling.')]],
    set: [[F('You finally finished something.')], [D('All yours and still lonely.')]],
    house: [[F('Size matters and this is small.')]],
    hotel: [[F('Massive erection on the board.')], [D('Sheets included. Dignity not.')]],
    tax: [[F('Bend over. It\'s the government.')]],
    mortgage: [[F('Flogging your knickers for a taxi.')], [D('The bank owns your arse now.')], [D('Dignity sold separately.')]],
    debt: [[D('Sell a kidney if you must.')]],
    broke: [[D('Still a few notes left at least.'), F('Your money has pulled out and left you soft.')], [F('Selling feet pictures next.')]],
    rich: [[F('Money can\'t buy you a personality.')], [D('Everyone hates you now.')]],
    jail: [
      [D('The bunk bed looks quite sturdy.'), F('Enjoy the shower while the soap lasts.')],
      [F('Someone finally wants you in their bed.')],
      [F('You\'re popular in the shower already.')],
      [D('Everyone shares the soap eventually.')],
      [D('Free meals and a bucket. Luxury.')],
    ],
    stay: [[D('Prison suits you perfectly.')], [D('The soap is waiting.')]],
    free: [[F('You\'re walking funny already.')], [F('Nobody noticed you were gone.')]],
    quiet: [[F('Another dull minute.'), D('Made better by your silence.')]],
    out: [
      [F('Go and put the kettle on.')],
      [F('The only smart move you\'ve made.')],
      [D('I\'ve had longer relationships with a packet of crisps.')],
      [D('Nobody will miss you.')],
    ],
    over: [[D('Game over! Kiss my ring!')]],
  },
  /** Reminders, from friendly to impatient. The clean ones follow when these have all been heard. */
  nudge: {
    roll: [[[F('The dice miss you.')]], [[F('Stop wanking and roll.')], [D('Stop caressing the dice.')], [D('Playing with yourself again.')]]],
    end: [[[F('The turn ended. You didn\'t.')]], [[F('Pull out and end it.')]]],
    late: [[[F('I\'ve aged waiting for you.')]], [[F('Move your arse or I will narrate your funeral.')]]],
  },
};
export default adults;
